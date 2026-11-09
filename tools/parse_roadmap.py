"""Parse the pdftotext output of the Unity roadmap PDF into roadmap.json."""
import json
import re
import sys

src, out = sys.argv[1], sys.argv[2]
raw = open(src, "rb").read().decode("cp1252", errors="replace")
lines = [l.rstrip() for l in raw.replace("\f", "\n").split("\n")]

# Drop page furniture
skip = re.compile(r"^(Generated 6 November 2026.*|Unique Learning Hub.*|Unity 6\.3 LTS.*|Page \d+|\s*)$")
lines = [l.replace("\u00b7", "\u2022").replace("\x95", "\u2022") for l in lines if not skip.match(l)]

# Start at the body (first Stage 0 header without TOC dots), stop at Appendix A
start = next(i for i, l in enumerate(lines) if l.startswith("Stage 0 -- ") and ". ." not in l)
end = next(i for i, l in enumerate(lines) if l.startswith("Appendix A --") and ". ." not in l)
lines = lines[start:end]

MINI = {
    "stage-01-csharp": "Turn-based console battle",
    "stage-02-dsa-core": "Console grid game",
    "stage-03-engine": "No-code diorama",
    "stage-04-scripting": "Collector",
    "stage-05-maths": "Turret and sentry",
    "stage-06-physics": "Physics playground",
    "stage-07-gameplay": "Arena game",
    "stage-08-ai": "Pathfinding visualizer",
    "stage-09a-2d": "2D capstone",
    "stage-09b-3d": "3D capstone",
}

stage_re = re.compile(r"^(Stage (\w+)|Electives) -- (.+)$")
topic_re = re.compile(r"^((?:\d+|9A|9B|E)\.\d+) (.+)$")
sub_re = re.compile(r"^((?:\d+|9A|9B)\.\d+\.\d+) (.+)$")
idpath_re = re.compile(r"^(?:\[Unity 6 only\] )?((?:stage-[\w-]+|electives)/[\w-]+/[\w-]+)(.*)$")
MARKERS = {"[Later]": "later", "[2022.3 differs]": "2022.3-differs", "[Legacy]": "legacy", "[Unity 6 only]": "unity6-only"}

def fix_arrow(s):
    return re.sub(r"\s{2,}", " → ", s.strip())

def take_markers(title):
    flags = []
    for m, key in MARKERS.items():
        if m in title:
            flags.append(key)
            title = title.replace(m, "")
    return title.strip(), flags

stages, stage, topic, sub = [], None, None, None
mode = None  # 'stage-head', 'sub-title', 'mini', 'ready'
buf = []

def flush_buf():
    global buf, mode
    text = " ".join(x.strip() for x in buf).strip()
    if mode == "stage-head":
        head = text
        m = re.search(r"(\d+) topics • (\d+) subtopics", head)
        head_wo = head[: m.start()].strip() if m else head
        stage["prerequisites"] = re.findall(r"\(((?:stage-[\w-]+))\)", head_wo)
        track = re.search(r"Order \d+ • ([^•]+?) • Prerequisites", head_wo)
        stage["track"] = track.group(1).strip() if track else ""
        order = re.search(r"Order (\d+)", head_wo)
        stage["order"] = int(order.group(1)) if order else None
        pr = head_wo.split("Prerequisites:", 1)[1]
        if pr.strip().startswith("None"):
            summ = pr.strip()[4:]
        else:
            pm2 = re.match(r"\s*(?:Stage \w+ \([\w-]+\),?\s*)+", pr)
            summ = pr[pm2.end():]
        stage["summary"] = summ.strip()
    elif mode == "mini":
        title = MINI[stage["id"]]
        desc = text.replace("Mini-project --", "").strip()
        assert desc.startswith(title), (title, desc)
        stage["miniProject"] = {"title": title, "description": desc[len(title):].strip()}
    elif mode == "ready":
        stage["readyWhen"] = text.replace("Ready to move on when", "").strip()
    buf, mode = [], None

i = 0
while i < len(lines):
    l = lines[i].strip()
    sm = stage_re.match(l)
    if sm and (i + 1 < len(lines)) and lines[i + 1].strip().startswith("ID "):
        flush_buf()
        label = sm.group(2) or "Electives"
        stage = {"label": label, "title": sm.group(3).strip(), "topics": []}
        idl = lines[i + 1].strip()
        stage["id"] = idl.split()[1]
        stages.append(stage)
        mode, buf = "stage-head", [idl]
        i += 2
        continue
    if mode == "stage-head":
        if l.startswith(tuple(f"{p}." for p in ["0","1","2","3","4","5","6","7","8","9","10","11","9A","9B","E"])) and topic_re.match(l) and i + 1 < len(lines) and lines[i+1].strip().startswith("ID "):
            flush_buf()
        else:
            buf.append(l)
            i += 1
            continue
    if l.startswith("Mini-project --"):
        flush_buf(); mode, buf = "mini", [l]; i += 1; continue
    if l.startswith("Ready to move on when"):
        flush_buf(); mode, buf = "ready", [l]; i += 1; continue
    if l.startswith("Official docs:") and topic is not None:
        topic.setdefault("docs", []).extend(x.strip() for x in l[len("Official docs:"):].split("•"))
        i += 1; continue
    tm = topic_re.match(l)
    if tm and not sub_re.match(l) and i + 1 < len(lines) and lines[i + 1].strip().startswith("ID "):
        flush_buf()
        idl = lines[i + 1].strip()
        title, flags = take_markers(tm.group(2))
        pm = re.search(r"Priority: (\w+)", idl)
        topic = {"num": tm.group(1), "id": idl.split()[1], "slug": idl.split()[1].split("/")[-1],
                 "title": title, "priority": pm.group(1).lower(), "subtopics": []}
        stage["topics"].append(topic)
        rest = idl[pm.end():].strip()
        i += 2
        if rest.startswith("No subtopics"):
            continue
        if rest:
            lines.insert(i, rest)
        continue
    if mode in ("mini", "ready"):
        buf.append(l); i += 1; continue
    ssm = sub_re.match(l)
    if ssm:
        title_parts = [ssm.group(2)]
        j = i + 1
        while not idpath_re.match(lines[j].strip()):
            title_parts.append(lines[j].strip()); j += 1
        idm = idpath_re.match(lines[j].strip())
        full_title = " ".join(title_parts)
        title, flags = take_markers(full_title)
        if lines[j].strip().startswith("[Unity 6 only]"):
            flags.append("unity6-only")
        s = {"num": ssm.group(1), "id": idm.group(1), "slug": idm.group(1).split("/")[-1],
             "title": title, "priority": "later" if "later" in flags else "core",
             "markers": [f for f in flags if f != "later"]}
        tail = idm.group(2).strip()
        if "Official docs:" in tail:
            tail, docs = tail.split("Official docs:", 1)
            topic.setdefault("docs", []).extend(x.strip() for x in docs.split("•"))
        if tail.startswith("Version note:"):
            s["versionNote"] = fix_arrow(tail[len("Version note:"):])
        topic["subtopics"].append(s)
        i = j + 1
        continue
    i += 1
flush_buf()

DOCS = {
    "Unity 6 support and LTS policy": "https://unity.com/releases/unity-6/support",
    "C# compiler (Unity 6)": "https://docs.unity.com/en-us/engine/6000.0/manual/programming-environment/overview-of-dot-net-in-unity/csharp-compiler",
    "C# compiler (2022.3)": "https://docs.unity3d.com/2022.3/Documentation/Manual/CSharpCompiler.html",
    "Render pipelines strategy for 2026": "https://unity.com/topics/render-pipelines-strategy-for-2026",
    "Object.FindObjectOfType (2022.3)": "https://docs.unity3d.com/2022.3/Documentation/ScriptReference/Object.FindObjectOfType.html",
    "Input System 1.8 changelog": "https://docs.unity3d.com/Packages/com.unity.inputsystem@1.8/changelog/CHANGELOG.html",
    "Awaitable (Unity 6)": "https://docs.unity.com/en-us/engine/6000.0/script-reference/unityengine/awaitable",
    "MonoBehaviour.destroyCancellationToken (2022.3)": "https://docs.unity3d.com/2022.3/Documentation/ScriptReference/MonoBehaviour-destroyCancellationToken.html",
    "Rigidbody (Unity 6)": "https://docs.unity.com/en-us/engine/6000.0/script-reference/unityengine/rigidbody",
    "Rigidbody2D (Unity 6)": "https://docs.unity.com/en-us/engine/6000.0/script-reference/unityengine/rigidbody2d",
    "Rigidbody (2022.3)": "https://docs.unity3d.com/2022.3/Documentation/ScriptReference/Rigidbody.html",
    "PhysicsMaterial (Unity 6)": "https://docs.unity.com/en-us/engine/6000.0/script-reference/unityengine/physicsmaterial",
    "Cinemachine 3 upgrade guide": "https://docs.unity3d.com/Packages/com.unity.cinemachine@3.1/manual/CinemachineUpgradeFrom2.html",
    "Collider2D.usedByComposite (2022.3)": "https://docs.unity3d.com/2022.3/Documentation/ScriptReference/Collider2D-usedByComposite.html",
    "AI Navigation upgrade guide": "https://docs.unity3d.com/Packages/com.unity.ai.navigation@2.0/manual/UpgradeGuide.html",
}
for st in stages:
    for t in st["topics"]:
        if "docs" in t:
            t["docs"] = [{"title": d, "url": DOCS[d]} for d in t["docs"] if d]
        t["markers"] = sorted({m for s in t["subtopics"] for m in s["markers"]})

data = {
    "title": "Unity Development Roadmap",
    "target": "Unity 6.3 LTS with URP",
    "stages": stages,
}
nt = sum(len(s["topics"]) for s in stages)
ns = sum(len(t["subtopics"]) for s in stages for t in s["topics"])
for s in stages:
    print(s["label"], s["id"], len(s["topics"]), sum(len(t["subtopics"]) for t in s["topics"]), s.get("prerequisites"), "|mini:", bool(s.get("miniProject")), "|ready:", bool(s.get("readyWhen")))
print("TOTAL", nt, ns)
json.dump(data, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
