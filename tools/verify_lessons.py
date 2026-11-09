#!/usr/bin/env python3
"""Verify the C# examples in the written lessons.

RUN THIS INSIDE UBUNTU (WSL) ONLY:
    python3 "/mnt/g/UNIQUE-GDL Website/tools/verify_lessons.py"

It refuses to compile on Windows, where Smart App Control blocks unsigned test programs.
Lesson text is copied to ~/ugdl-verify and compiled and run there with Linux .NET at C# 9.
The only file it writes outside Ubuntu is tools/verify-results.txt.

    --list   parse the lessons and print what would be checked; compiles nothing.
"""
import glob
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LESSONS = ROOT / "src" / "content" / "lessons"
RESULTS = ROOT / "tools" / "verify-results.txt"
LIST_ONLY = "--list" in sys.argv

STUB = """using System;
namespace UnityEngine {
  public class SerializeField : Attribute { }
  public class Object { public string name; }
  public class Component : Object { public Transform transform => null; }
  public struct Vector3 {
    public float x, y, z;
    public Vector3(float x, float y, float z) { this.x = x; this.y = y; this.z = z; }
    public float sqrMagnitude => 0f;
    public float magnitude => 0f;
    public Vector3 normalized => this;
    public static float Distance(Vector3 a, Vector3 b) => 0f;
    public static Vector3 operator *(Vector3 a, float d) => a;
    public static Vector3 operator -(Vector3 a, Vector3 b) => a;
    public static Vector3 operator +(Vector3 a, Vector3 b) => a;
  }
  public struct Vector2 { public float x, y; public Vector2(float x, float y) { this.x = x; this.y = y; } }
  public struct Vector2Int { public int x, y; public Vector2Int(int x, int y) { this.x = x; this.y = y; } }
  public static class Debug { public static void DrawLine(Vector3 a, Vector3 b) { } }
  public struct Ray { }
  public enum RigidbodyType2D { Dynamic, Kinematic, Static }
  public class Rigidbody2D : Component { public RigidbodyType2D bodyType; }
  public class Transform : Component {
    public Vector3 position;
    public Vector3 TransformPoint(Vector3 p) => p;
    public Vector3 InverseTransformPoint(Vector3 p) => p;
    public Vector3 TransformDirection(Vector3 d) => d;
  }
  public class Camera : Component {
    public Vector3 ScreenToWorldPoint(Vector3 p) => p;
    public Vector3 WorldToScreenPoint(Vector3 p) => p;
    public Ray ScreenPointToRay(Vector3 p) => new Ray();
  }
  public class Behaviour : Component { public bool enabled; }
  public class MonoBehaviour : Behaviour { }
  public static class Time { public static float time => 0f; public static float deltaTime => 0.016f; }
  public static class AudioListener { public static float volume; }
  public static class PlayerPrefs {
    public static void SetString(string k, string v) { }
    public static string GetString(string k) => "";
  }
  public static class Mathf {
    public static float Max(float a, float b) => a > b ? a : b;
    public static int Max(int a, int b) => a > b ? a : b;
    public static float Min(float a, float b) => a < b ? a : b;
    public static int Min(int a, int b) => a < b ? a : b;
    public static int FloorToInt(float f) => (int)Math.Floor(f);
    public static int CeilToInt(float f) => (int)Math.Ceiling(f);
    public static int RoundToInt(float f) => (int)Math.Round(f);
    public static bool Approximately(float a, float b) => Math.Abs(a - b) < 1e-5f;
  }
}
"""

# Code a fragment needs around it in order to compile.
CONTEXTS = [
    (r"NearlyEqual|Mathf\.Approximately\(total", "float total = 0f; for (int i = 0; i < 10; i++) total += 0.1f;"),
    (r"^timer -= Time", "float timer = 1f; void Explode() {}"),
    (r"int amount = int\.Parse\(input\)", 'string input = "1";'),
    (r"!int\.TryParse\(input", 'string input = "1"; void ShowError(string s) {}'),
    (r"PlayerPrefs", "float volume = .75f;"),
    (r"int\.TryParse\(text, out int number\)", 'string text = "1";'),
    (r"target", "Transform target = new Transform();"),
    (r"(?s)\A(?!.*\bclass\b).*transform\.", "Transform transform = new Transform();"),
    (r"(?s)\A(?!.*\bclass\b).*cam\.", "Camera cam = new Camera();"),
    (r"(?s)\A(?!.*\bclass\b).*\brb\.", "Rigidbody2D rb = new Rigidbody2D();"),
]
TEMPLATES = r"dataType variableName|valueIfTrue"
EXPECTED_ERRORS = [
    (r"^float speed = 5\.5;", {"CS0664"}),
    (r"bool isLast = lives = 1", {"CS0029"}),
    (r"^float jumpForce = 7\.5;", {"CS0145"}),
]
# Checks for code that has no <Output> in the lesson: (pattern, kind, value)
CHECKS = [
    (r'"Kaito"', "exact", "Kaito the M  |  Level 12/50\nHP 76.5/120  |  MP 40\nAlive: True  |  In guild: False"),
    (r'string baseText = "12\.5"', "exact", "True\nTrue\n21.875\n21\n22"),
    (r"float jumpForce = 7\.5f;", "exact", "0"),
    (r"while \(time != 2f\)", "never2", None),
    (r"Fix 1: compare", "contains", ["Done!"]),
    (r"string Save\(float volume", "contains", ["0.65;1.25;3;True;", "best=87s", "Broken field: music volume", "Broken field: mouse sensitivity", "Broken field: fullscreen"]),
    (r"int coins = 17;", "exact", "3\n2\n3.4"),
    (r"int a = 0;\nint b = 0;", "exact", "16\n256\n4"),
    (r"int total = 0;\n\nfor \(int round", "exact", "10\n30\n60\n100"),
    (r"static int Pairs", "exact", "495000\n49950000\n283"),
    (r"int\[\] inventory = new int\[5\]", "exact", "5\n7\n9\n0"),
    (r"new int\[8, 8\]", "exact", "8\n8\n64\n1"),
    (r"float cellSize = 2\.5f", "exact", "11.25\n6.25\n3\n1"),
    (r"static int CountOpen", "exact", "2\n4"),
    (r"bool\[,\] mines", "exact", "*211\n12*1\n0111"),
    (r"Console\.WriteLine\(2 \+ 3 \* 4\);", "exact", "14\n20\n3\n3.5\n1\nFalse\nTrue\nFalse"),
    (r"bool canOpen = isAlive", "exact", "False"),
    (r"int turn = 6;", "exact", "2\nTrue\n3\nFalse"),
    (r"float percent = health \* 100f", "exact", "Player\n0\n18\nCritical"),
]
CLAIMS = [
    ("1.2 int to float loses exactness", "int big = 16777217; float f = big; Console.WriteLine((int)f);", "16777216"),
    ("1.2 float sum is not exactly 1", "float t = 0f; for (int i = 0; i < 10; i++) t += 0.1f; Console.WriteLine(t == 1f);", "False"),
    ("2.2 mistake 1 wrong", "int[,] map = new int[4, 2]; int x = 3; int y = 1; int tile = map[y, x];", "THROW IndexOutOfRangeException"),
    ("2.2 mistake 2 right", "int[,] map = new int[3, 3]; int x = -1; bool open = x >= 0 && map[x, 0] == 0; Console.WriteLine(open);", "False"),
    ("2.2 mistake 3 wrong", "int[] s = new int[3]; for (int i = 0; i <= s.Length; i++) { s[i] = 1; }", "THROW IndexOutOfRangeException"),
    ("2.2 mistake 4 wrong", "float p = -1f; float c = 2f; Console.WriteLine((int)(p / c));", "0"),
    ("2.2 mistake 4 right", "float p = -1f; float c = 2f; Console.WriteLine((int)Math.Floor(p / c));", "-1"),
    ("2.2 mistake 5 wrong", "int[,] m = new int[3, 2]; for (int x = 0; x < m.Length; x++) { m[x, 0] = 1; }", "THROW IndexOutOfRangeException"),
    ("1.3 mistake 1 wrong", "int health = 75; int maxHealth = 100; float fill = health / maxHealth; Console.WriteLine(fill);", "0"),
    ("1.3 mistake 1 right", "int health = 75; int maxHealth = 100; float fill = (float)health / maxHealth; Console.WriteLine(fill);", "0.75"),
    ("1.3 mistake 3 wrong", 'string tag = null; bool ok = tag.Length > 0 && tag != null; Console.WriteLine(ok);', "THROW NullReferenceException"),
    ("1.3 mistake 4 wrong", "bool hasKey = true; bool hasPass = false; bool isAlive = false; bool canEnter = hasKey || hasPass && isAlive; Console.WriteLine(canEnter);", "True"),
    ("1.3 mistake 4 right", "bool hasKey = true; bool hasPass = false; bool isAlive = false; bool canEnter = (hasKey || hasPass) && isAlive; Console.WriteLine(canEnter);", "False"),
    ("1.3 mistake 5 wrong", "int level = 1; int newLevel = level++; Console.WriteLine(newLevel);", "1"),
    ("1.3 mistake 5 right", "int level = 1; level++; int newLevel = level; Console.WriteLine(newLevel);", "2"),
    ("1.3 int divide by zero", "int none = 0; Console.WriteLine(10 / none);", "THROW DivideByZeroException"),
    ("1.3 exercise 3 at level 5", "bool isAlive = true; bool hasKey = true; int level = 5; bool hasMasterPass = false; Console.WriteLine(isAlive && ((hasKey && level >= 5) || hasMasterPass));", "True"),
    ("1.3 exercise 5 second run", 'string nickname = "Ayla"; int health = 60; int maxHealth = 100; float percent = health * 100f / maxHealth; Console.WriteLine(nickname ?? "Player"); Console.WriteLine(nickname?.Length ?? 0); Console.WriteLine(percent); Console.WriteLine(percent < 25f ? "Critical" : "Stable");', "Ayla\n4\n60\nStable"),
]
OUTPUT_RE = re.compile(r'<Output text=(?:"([^"]*)"|\{`(.*?)`\}|\{"((?:[^"\\]|\\.)*)"\})', re.S)
USING_RE = re.compile(r"^using [\w.]+;[ \t]*$", re.M)
ERROR_RE = re.compile(r"^([ \t]*)// (.+?;)\s*// error (CS\d+).*$", re.M)
DIAG_RE = re.compile(r"p\.cs\(\d+,\d+\): (error|warning) (CS\d+): (.*)")


def parse(path):
    lines = path.read_text(encoding="utf8").split("\n")
    blocks, i = [], 0
    while i < len(lines):
        if lines[i].strip() != "```csharp":
            i += 1
            continue
        j = i + 1
        while lines[j].strip() != "```":
            j += 1
        after = "\n".join(lines[j + 1 : j + 14]).split("```")[0]
        m = OUTPUT_RE.search(after)
        expected = None
        if m:
            expected = m.group(1) if m.group(1) is not None else m.group(2)
            if m.group(3) is not None:
                expected = json.loads('"' + m.group(3) + '"')
        blocks.append({"line": i + 2, "code": "\n".join(lines[i + 1 : j]), "expected": expected})
        i = j + 1
    return blocks


def is_library(code):
    return bool(re.match(r"(\s*using [\w.]+;\s*)*(public )?class ", code)) or code.strip().startswith("[SerializeField]")


def assemble(code):
    usings = "\n".join(m.group(0) for m in USING_RE.finditer(code))
    rest = USING_RE.sub("", code)
    head = []
    if not re.search(r"^using System;", code, re.M):
        head.append("using System;")
    if not re.search(r"^using System\.Globalization;", code, re.M):
        head.append("using System.Globalization;")
    if re.search(r"Time\.|Mathf\.|PlayerPrefs|SerializeField|MonoBehaviour|AudioListener|target|transform\.|cam\.|Vector[23]|\brb\.", code) and not re.search(r"^using UnityEngine;", code, re.M):
        head.append("using UnityEngine;")
    prefix = "\n".join(head) + "\n" + usings + "\n"
    if rest.strip().startswith("[SerializeField]"):
        return prefix + "class Holder : MonoBehaviour {\n" + rest + "\n}\n"
    context = "\n".join(p for pattern, p in CONTEXTS if re.search(pattern, code, re.M))
    return prefix + context + "\n" + rest + "\n"


def check_for(code):
    return next((c for c in CHECKS if re.search(c[0], code)), None)


def list_only():
    total = 0
    used = set()
    for path in sorted(LESSONS.rglob("*.mdx")):
        blocks = parse(path)
        total += len(blocks)
        stated = sum(b["expected"] is not None for b in blocks)
        for b in blocks:
            c = check_for(b["code"])
            if c:
                used.add(c[0])
            assemble(b["code"])
        print(f"{path.name}: {len(blocks)} blocks, {stated} stated outputs")
    missing = [c[0] for c in CHECKS if c[0] not in used]
    print(f"total blocks {total}; exercise checks matched {len(used)} of {len(CHECKS)}; claims {len(CLAIMS)}")
    print("unmatched checks:", missing or "none")


def run(cmd, **kw):
    return subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, **kw)


def main():
    if LIST_ONLY:
        return list_only()
    if platform.system() != "Linux":
        sys.exit("Stopped: run this inside Ubuntu (WSL), not on Windows.")
    dotnet = shutil.which("dotnet")
    if not dotnet or os.path.realpath(dotnet).startswith("/mnt/"):
        sys.exit("Stopped: Linux .NET was not found. Install it with: sudo apt-get install -y dotnet-sdk-8.0")

    work = Path.home() / "ugdl-verify"
    shutil.rmtree(work, ignore_errors=True)
    (work / "build").mkdir(parents=True)
    env = dict(os.environ, LANG="en_US.UTF-8", LC_ALL="en_US.UTF-8", DOTNET_CLI_TELEMETRY_OPTOUT="1", DOTNET_NOLOGO="1")
    env.pop("DOTNET_SYSTEM_GLOBALIZATION_INVARIANT", None)

    sdk = run([dotnet, "--list-sdks"], env=env).stdout.strip().splitlines()[-1]
    sdk_ver, sdk_dir = re.match(r"(\S+) \[(.+)\]", sdk).groups()
    rt = [l for l in run([dotnet, "--list-runtimes"], env=env).stdout.splitlines() if l.startswith("Microsoft.NETCore.App ")][-1]
    fx_ver, fx_base = re.match(r"\S+ (\S+) \[(.+)\]", rt).groups()
    fx = Path(fx_base) / fx_ver
    csc = Path(sdk_dir) / sdk_ver / "Roslyn" / "bincore" / "csc.dll"
    refs = [f"-r:{f}" for f in sorted(glob.glob(str(fx / "*.dll"))) if re.match(r"(System\.|netstandard|mscorlib)", os.path.basename(f))]
    stub = work / "UnityStub.cs"
    stub.write_text(STUB, encoding="utf8")
    counter = [0]

    def compile_cs(text, lib=False):
        counter[0] += 1
        d = work / "build" / str(counter[0])
        d.mkdir()
        (d / "p.cs").write_text(text, encoding="utf8")
        r = run([dotnet, "exec", str(csc), "-nologo", "-langversion:9", "-nullable:disable", "-warn:4",
                 f"-target:{'library' if lib else 'exe'}", f"-out:{d / 'p.dll'}", *refs, str(d / "p.cs"), str(stub)], env=env)
        (d / "p.runtimeconfig.json").write_text(json.dumps({"runtimeOptions": {"tfm": "net8.0", "framework": {"name": "Microsoft.NETCore.App", "version": fx_ver}}}))
        errors = {m.group(2) for m in DIAG_RE.finditer(r.stdout) if m.group(1) == "error"}
        return r.returncode == 0, errors, d / "p.dll", d

    def execute(dll, d, limit=8):
        out = d / "stdout.txt"
        timed_out = False
        with open(out, "wb") as f:
            p = subprocess.Popen([dotnet, str(dll)], stdout=f, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, env=env)
            try:
                p.wait(timeout=limit)
            except subprocess.TimeoutExpired:
                p.kill()
                p.wait()
                timed_out = True
        with open(out, "rb") as f:
            text = f.read(2_000_000).decode("utf8", "replace").strip()
        return text, timed_out, p.returncode

    results, tally = [], {"pass": 0, "fail": 0}

    def report(ok, label, detail=""):
        tally["pass" if ok else "fail"] += 1
        if not ok:
            results.append(f"FAIL {label}" + (f"\n     {detail}" if detail else ""))

    uname = run(["uname", "-a"]).stdout.strip()
    results.append(f"Platform: {uname}\nSDK {sdk_ver}, runtime {fx_ver}, C# 9\nUnity code is checked against stand-in classes, not Unity.\n")
    started = time.time()

    for path in sorted(LESSONS.rglob("*.mdx")):
        blocks = parse(path)
        print(f"Checking {path.name} ({len(blocks)} blocks)...", flush=True)
        name = path.stem
        stats = {"compiled": 0, "outputs": 0, "errors": 0, "checks": 0}
        for b in blocks:
            code, where = b["code"], f"{name} line {b['line']}"
            if re.search(TEMPLATES, code):
                continue
            if "Declaring and assigning" in code:
                code = re.sub(r"readonly string _playerId;.*\n", "", code)
            lib = is_library(code)
            ok, errors, dll, d = compile_cs(assemble(code), lib)
            wanted = next((e for p, e in EXPECTED_ERRORS if re.search(p, code, re.M)), None)
            if wanted is not None:
                report(errors == wanted, f"{where}: expected {sorted(wanted)}", f"got {sorted(errors)}")
                stats["errors"] += 1
            else:
                report(ok, f"{where}: should compile", f"got {sorted(errors)}")
                stats["compiled"] += ok
            for m in ERROR_RE.finditer(code):
                body = code.replace(m.group(0), m.group(1) + m.group(2))
                _, errs, _, _ = compile_cs(assemble(body), lib)
                report(errs == {m.group(3)}, f"{where}: documented {m.group(3)} for `{m.group(2).strip()}`", f"got {sorted(errs)}")
                stats["errors"] += 1
            if not ok or lib:
                continue
            check = check_for(code)
            if b["expected"] is not None:
                got, timed, _ = execute(dll, d)
                report(not timed and got == b["expected"].strip(), f"{where}: stated output", f"got {got[:200]!r}, expected {b['expected'].strip()[:200]!r}")
                stats["outputs"] += 1
            elif check:
                got, timed, _ = execute(dll, d, 4 if check[1] == "never2" else 8)
                _, kind, value = check
                if kind == "exact":
                    passed = not timed and got == value
                elif kind == "contains":
                    passed = not timed and all(v in got for v in value)
                else:
                    passed = timed and "2" not in got.split("\n")
                report(passed, f"{where}: exercise check", f"got {got[:200]!r}")
                stats["checks"] += 1

        unity = next((b for b in blocks if "MonoBehaviour" in b["code"] and "public class" in b["code"]), None)
        src = path.read_text(encoding="utf8")
        notes = re.findall(r'"line": "([\d–]+)",\s*"code": "((?:[^"\\]|\\.)*)"', src)
        if unity:
            lines = unity["code"].split("\n")
            for ln, raw in notes:
                want = json.loads('"' + raw + '"')
                have = re.sub(r"\s+//.*$", "", lines[int(re.match(r"\d+", ln).group()) - 1]).strip()
                good = have.startswith(want.split("{")[0].strip()) if "–" in ln else have == want
                report(good, f"{name} Unity note line {ln}", f"script has {have!r}")
        results.append(f"{name}: {stats['compiled']} compiled, {stats['outputs']} stated outputs run, {stats['errors']} expected errors, {stats['checks']} exercise checks, {len(notes)} Unity notes")

    ex2 = next((b["code"] for p in LESSONS.rglob("*.mdx") for b in parse(p) if b["code"].startswith("float jumpForce = 7.5;")), None)
    if ex2:
        _, first, _, _ = compile_cs(assemble(ex2))
        fixed = ex2.replace("const float Gravity;", "const float Gravity = 1f;")
        _, second, _, _ = compile_cs(assemble(fixed))
        report(first == {"CS0145"} and second == {"CS0664", "CS0029", "CS0818", "CS0165"}, "1.2 exercise 2: two rounds", f"{sorted(first)} then {sorted(second)}")

    for label, body, want in CLAIMS:
        ok, errors, dll, d = compile_cs("using System;\n" + body + "\n")
        if not ok:
            report(False, label, f"compile {sorted(errors)}")
            continue
        got, timed, code = execute(dll, d)
        if want.startswith("THROW "):
            report(code != 0 and want[6:] in got, label, got[:200])
        else:
            report(not timed and got == want, label, f"got {got[:200]!r}")

    results.append(f"\nTOTAL: {tally['pass']} passed, {tally['fail']} failed, in {int(time.time() - started)} seconds")
    text = "\n".join(results) + "\n"
    print(text)
    RESULTS.write_text(text, encoding="utf8")
    print("Saved to tools/verify-results.txt")


if __name__ == "__main__":
    main()
