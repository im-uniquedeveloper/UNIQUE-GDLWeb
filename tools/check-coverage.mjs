// Fails the build if a written lesson is missing any of its roadmap subtopics,
// or references a subtopic ID that does not exist in roadmap.json.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const roadmap = JSON.parse(readFileSync('src/data/roadmap.json', 'utf8'));
const topics = new Map();
for (const s of roadmap.stages) for (const t of s.topics) topics.set(t.id, t);

// Learner-facing parts from course data (src/data/courses/*.json): topicId -> [[subtopic slugs], ...]
const partsByTopic = new Map();
for (const f of readdirSync('src/data/courses')) {
  if (!f.endsWith('.json')) continue;
  const course = JSON.parse(readFileSync(join('src/data/courses', f), 'utf8'));
  for (const [id, meta] of Object.entries(course.topics ?? {}))
    if (meta.parts) partsByTopic.set(id, meta.parts.map((p) => p.subtopics));
}

/** Which part each <Subtopic> sits in: 0 = outside any <Part>. Also returns the part numbers in order. */
function partLayout(src) {
  // Attribute-tolerant: <Part> and <Subtopic> may carry extra props (e.g. level).
  const tokens = [...src.matchAll(/<Part\s+topic="([^"]+)"[^>]*?\sn=\{(\d+)\}[^>]*>|<\/Part>|<Subtopic\s+id="([^"]+)"/g)];
  let current = 0;
  const order = [];
  const placement = [];
  const partTopics = new Set();
  for (const m of tokens) {
    if (m[2]) { current = Number(m[2]); order.push(current); partTopics.add(m[1]); }
    else if (m[0] === '</Part>') current = 0;
    else placement.push({ id: m[3], part: current });
  }
  return { order, placement, partTopics };
}

const files = [];
const walk = (dir) => {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.mdx')) files.push(p);
  }
};
walk('src/content/lessons');

let errors = 0;
for (const file of files) {
  const src = readFileSync(file, 'utf8');
  const topicId = /^topic:\s*["']?([^"'\n]+)["']?/m.exec(src)?.[1]?.trim();
  const topic = topics.get(topicId);
  if (!topic) { console.error(`✗ ${file}: unknown topic "${topicId}"`); errors++; continue; }
  const used = [...src.matchAll(/<Subtopic\s+id="([^"]+)"/g)].map((m) => m[1]);
  const expected = topic.subtopics.map((s) => s.id);
  const missing = expected.filter((id) => !used.includes(id));
  const unknown = used.filter((id) => !expected.includes(id));
  const order = used.filter((id) => expected.includes(id)).join() === expected.filter((id) => used.includes(id)).join();
  if (missing.length) { console.error(`✗ ${topic.num} missing subtopics: ${missing.join(', ')}`); errors++; }
  if (unknown.length) { console.error(`✗ ${topic.num} unknown subtopics: ${unknown.join(', ')}`); errors++; }
  if (!order) { console.error(`✗ ${topic.num} subtopics are not in roadmap order`); errors++; }

  // Parts: when the course data splits this topic, the lesson must wrap its subtopics to match.
  const expectedParts = partsByTopic.get(topic.id);
  const layout = partLayout(src);
  let partsOk = true;
  if (expectedParts) {
    const wantOrder = expectedParts.map((_, i) => i + 1).join();
    if (layout.order.join() !== wantOrder) {
      console.error(`✗ ${topic.num} expects <Part> n=${wantOrder} in order; found n=${layout.order.join() || 'none'}`); partsOk = false;
    }
    if ([...layout.partTopics].some((t) => t !== topic.id)) {
      console.error(`✗ ${topic.num} has a <Part> whose topic attribute is not "${topic.id}"`); partsOk = false;
    }
    expectedParts.forEach((slugs, i) => {
      const got = layout.placement.filter((p) => p.part === i + 1).map((p) => p.id.split('/').pop());
      if (got.join() !== slugs.join()) {
        console.error(`✗ ${topic.num} part ${i + 1} should contain ${slugs.join(', ')}; found ${got.join(', ') || 'nothing'}`); partsOk = false;
      }
    });
    const outside = layout.placement.filter((p) => p.part === 0).map((p) => p.id);
    if (outside.length) { console.error(`✗ ${topic.num} subtopics outside any part: ${outside.join(', ')}`); partsOk = false; }
  } else if (layout.order.length) {
    console.error(`✗ ${topic.num} uses <Part> but the course data defines no parts for it`); partsOk = false;
  }
  if (!partsOk) errors++;

  if (!missing.length && !unknown.length && order && partsOk)
    console.log(`✓ ${topic.num} ${topic.title}: ${expected.length}/${expected.length} subtopics` +
      (expectedParts ? ` in ${expectedParts.length}/${expectedParts.length} parts` : ''));
}
const total = [...topics.values()].length;
console.log(`Lessons written: ${files.length} of ${total} topics.`);
process.exit(errors ? 1 : 0);
