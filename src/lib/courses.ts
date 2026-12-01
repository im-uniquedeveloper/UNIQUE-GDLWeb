// Course definitions: a course groups whole roadmap stages into chapters.
// Chapters, topic summaries and topic "parts" are a website addition for navigation and
// lesson organisation only. Every topic keeps its roadmap ID, number, title and learning
// order, and every subtopic keeps its ID (the progress key). validateCourse() fails the
// build if the grouping ever drifts from the roadmap.
import { archivedTopicIds, getStage, topicUrl, type Stage, type Topic, type Subtopic } from './roadmap';
import fundamentalsData from '../data/courses/fundamentals.json';
import dsaData from '../data/courses/dsa.json';
import mathData from '../data/courses/math.json';
import physicsData from '../data/courses/physics.json';
import unityData from '../data/courses/unity.json';
import careerData from '../data/courses/career.json';

export interface PartDef {
  title: string;
  intro: string;
  subtopics: string[]; // subtopic slugs, contiguous and in roadmap order
}

export interface ChapterDef {
  title: string;
  description: string;
  topicIds: string[]; // full roadmap topic IDs, in roadmap order
}

export interface TopicMeta {
  summary?: string;
  parts?: PartDef[];
  /** Count each named Part as one learner-facing progress section. */
  progressMode?: 'parts';
  /** Existing roadmap sections that are optional reading and excluded from required progress totals. */
  optionalSubtopics?: string[];
}

export interface CourseDef {
  key: string; // also the top-nav group key
  url: string;
  title: string;
  /** Short name used in breadcrumbs, e.g. "Fundamentals". */
  navLabel: string;
  description: string;
  intro: string;
  /** One short line of study guidance shown under the progress card. */
  tip: string;
  stageIds: string[];
  learn: string[];
  /** 'authored': every topic has a hand-written summary (validated).
   *  'subtopics': no summaries are written; the overview shows the topic's roadmap subtopic titles. */
  summaries: 'authored' | 'subtopics';
  chapters: ChapterDef[];
  topics: Record<string, TopicMeta>;
}

interface CourseData {
  chapters: { title: string; description: string; topics: string[] }[];
  topics: Record<string, TopicMeta>;
}
const fromData = (d: CourseData) => ({
  chapters: d.chapters.map((c) => ({ title: c.title, description: c.description, topicIds: c.topics })),
  topics: d.topics,
});

export const fundamentals: CourseDef = {
  key: 'fundamentals',
  url: '/courses/fundamentals/',
  title: 'Fundamentals – C# Programming',
  navLabel: 'Fundamentals',
  summaries: 'authored',
  tip: 'Work through the chapters in order: Stage 1 builds on the tools you set up in Stage 0.',
  description:
    'Build a strong foundation in C# programming and prepare your development environment for Unity game development.',
  intro:
    'Fundamentals combines the first two stages of the roadmap. You set up your tools and working habits first (Stage 0), then learn C# as a language through small console programs (Stage 1), so the Unity API later feels like an extension of what you already know.',
  stageIds: ['stage-00-setup', 'stage-01-csharp'],
  learn: [
    'Set up Unity 6.3 LTS, a code editor with a working debugger, and a Git + GitHub workflow made for Unity projects.',
    'Read and write C# with confidence: types, operators, strings, control flow and methods.',
    'Store and manage game data with arrays, List<T>, and value vs reference types.',
    'Model game objects with classes, encapsulation, inheritance, interfaces and composition.',
    'Use generics, delegates, events, lambdas and LINQ — the patterns Unity’s API is built on.',
    'Debug with breakpoints, handle exceptions, avoid GC spikes, and know Unity’s C# 9 limits.',
  ],
  ...fromData(fundamentalsData as unknown as CourseData),
};

// The remaining courses reuse roadmap text only: the description is the homepage course
// card text, the intro is the roadmap's stage summaries, and "What you'll learn" is each
// stage's "ready when" checkpoint. Chapters are a proposed grouping (see the JSON files).
const stageSummaries = (ids: string[]) => ids.map((id) => getStage(id)!.summary).join(' ');
const readyWhen = (ids: string[]) => ids.map((id) => getStage(id)!.readyWhen).filter((r): r is string => !!r);
function roadmapCourse(
  key: string, navLabel: string, title: string, description: string, tip: string, stageIds: string[], data: unknown,
): CourseDef {
  return {
    key, navLabel, title, description, tip, stageIds,
    url: `/courses/${key}/`,
    intro: stageSummaries(stageIds),
    learn: readyWhen(stageIds),
    summaries: 'subtopics',
    ...fromData(data as CourseData),
  };
}

export const dsa = roadmapCourse(
  'dsa', 'DSA', 'Data Structures & Algorithms',
  'Pick the right collection, measure its cost, then use graphs and A* pathfinding to drive enemy AI.',
  'This course spans two roadmap stages: Stage 2 (chapters 1–4) comes after C#, and Stage 8 (chapters 5–6) comes after Gameplay Programming, right where Game AI uses it.',
  ['stage-02-dsa-core', 'stage-08-ai'], dsaData,
);
export const math = roadmapCourse(
  'math', 'Math', 'Mathematics for Unity',
  'Vectors, dot and cross products, interpolation and quaternions: the practical maths behind movement and aiming.',
  'This is Stage 5 of the roadmap. It comes after Unity Scripting Basics, where you first use the vectors it explains.',
  ['stage-05-maths'], mathData,
);
export const physics = roadmapCourse(
  'physics', 'Physics', 'Physics for Unity',
  'Rigidbodies, colliders, forces and raycasts. Know when to push, when to set velocity and when to go kinematic.',
  'This is Stage 6 of the roadmap. It builds on Maths for Unity (Stage 5); the 2D and 3D tracks later add only what is specific to them.',
  ['stage-06-physics'], physicsData,
);
export const unity = roadmapCourse(
  'unity', 'Unity Engine', 'Unity Engine',
  'The Editor, scripting, gameplay systems, and the 2D and 3D tracks: everything that turns code into a game.',
  'This course collects Stages 3, 4, 7, 9A and 9B. In the roadmap, Maths, Physics and DSA II come between them, and the 2D and 3D tracks can be done in either order.',
  ['stage-03-engine', 'stage-04-scripting', 'stage-07-gameplay', 'stage-09a-2d', 'stage-09b-3d'], unityData,
);
export const career = roadmapCourse(
  'career', 'Career & Beyond', 'Career & Beyond',
  'Testing, profiling, shipping and teamwork, then finishing and presenting your work, plus optional electives beyond junior level.',
  'Stages 10 and 11 come last in the roadmap. The electives are optional and can be picked after Gameplay Programming (Stage 7), based on the jobs you target.',
  ['stage-10-professional', 'stage-11-portfolio', 'electives'], careerData,
);

export const allCourses: CourseDef[] = [fundamentals, dsa, math, physics, unity, career];
export const courseByKey = (key: string) => allCourses.find((c) => c.key === key);

export interface ResolvedPart extends PartDef {
  num: number;
  id: string; // anchor id, e.g. "part-2"
  subs: Subtopic[];
}
export interface ResolvedTopic {
  stage: Stage;
  topic: Topic;
  url: string;
  hasLesson: boolean;
  summary: string;
  parts: ResolvedPart[];
  progressGroups: ProgressGroup[];
}
export interface ProgressGroup { id: string; subtopicIds: string[] }
export interface ResolvedChapter extends ChapterDef {
  num: number;
  id: string;
  stages: Stage[];
  topics: ResolvedTopic[];
  subtopicCount: number;
}

/** Throws (failing the build) unless chapters, summaries and parts match the roadmap exactly. */
export function validateCourse(def: CourseDef) {
  const stageTopics = def.stageIds.flatMap((id) => getStage(id)!.topics);
  const expected = stageTopics.map((t) => t.id);
  const actual = def.chapters.flatMap((c) => c.topicIds).filter((id) => !archivedTopicIds.has(id));
  if (expected.join('|') !== actual.join('|')) {
    const missing = expected.filter((id) => !actual.includes(id));
    const extra = actual.filter((id) => !expected.includes(id));
    throw new Error(
      `Course "${def.key}" chapters do not match the roadmap. Missing: ${missing.join(', ') || 'none'}; ` +
        `unknown/duplicate: ${extra.join(', ') || 'none'}; or the order differs.`,
    );
  }
  for (const t of stageTopics) {
    const meta = def.topics[t.id];
    const optional = new Set(meta?.optionalSubtopics ?? []);
    const unknownOptional = [...optional].filter((slug) => !t.subtopics.some((sub) => sub.slug === slug));
    const requiredOptional = [...optional].filter((slug) => t.subtopics.find((sub) => sub.slug === slug)?.priority !== 'later');
    if (unknownOptional.length || requiredOptional.length)
      throw new Error(`Course "${def.key}": ${t.num} optionalSubtopics must reference existing Later roadmap sections. Invalid: ${[...unknownOptional, ...requiredOptional].join(', ')}`);
    if (meta?.progressMode === 'parts' && !meta.parts?.length)
      throw new Error(`Course "${def.key}": topic ${t.num} uses part-based progress but has no parts.`);
    if (def.summaries === 'authored' && !meta?.summary)
      throw new Error(`Course "${def.key}": topic ${t.num} (${t.id}) has no summary.`);
    if (meta?.parts) {
      const grouped = meta.parts.flatMap((p) => p.subtopics);
      const slugs = t.subtopics.map((s) => s.slug);
      if (grouped.join('|') !== slugs.join('|'))
        throw new Error(
          `Course "${def.key}": parts of topic ${t.num} must list every subtopic exactly once, in roadmap order. ` +
            `Expected ${slugs.join(', ')}; got ${grouped.join(', ')}.`,
        );
      if (meta.parts.some((p) => !p.title || !p.intro || p.subtopics.length === 0))
        throw new Error(`Course "${def.key}": every part of topic ${t.num} needs a title, an intro and subtopics.`);
    }
  }
  const unknown = Object.keys(def.topics).filter((id) => !expected.includes(id) && !archivedTopicIds.has(id));
  if (unknown.length) throw new Error(`Course "${def.key}": metadata for topics outside the course: ${unknown.join(', ')}`);
}

function resolveParts(topic: Topic, parts: PartDef[] | undefined): ResolvedPart[] {
  return (parts ?? []).map((p, i) => ({
    ...p,
    num: i + 1,
    id: `part-${i + 1}`,
    subs: p.subtopics.map((slug) => topic.subtopics.find((s) => s.slug === slug)!),
  }));
}

export function progressGroupsForTopic(topic: Topic, meta: TopicMeta = {}): ProgressGroup[] {
  const optional = new Set(meta.optionalSubtopics ?? []);
  const parts = resolveParts(topic, meta.parts);
  if (meta.progressMode === 'parts' && parts.length) {
    return parts
      .map((part) => ({ ...part, subs: part.subs.filter((sub) => !optional.has(sub.slug)) }))
      .filter((part) => part.subs.length > 0)
      .map((part) => ({ id: part.id, subtopicIds: part.subs.map((sub) => sub.id) }));
  }
  return topic.subtopics
    .filter((sub) => !optional.has(sub.slug))
    .map((sub) => ({ id: sub.slug, subtopicIds: [sub.id] }));
}

export function progressGroupsForTopicId(topicId: string): ProgressGroup[] {
  const [stageId] = topicId.split('/');
  const topic = getStage(stageId)?.topics.find((candidate) => candidate.id === topicId);
  if (!topic) return [];
  const meta = allCourses.find((course) => course.stageIds.includes(stageId))?.topics[topicId];
  return progressGroupsForTopic(topic, meta);
}

export const encodeProgressGroups = (groups: ProgressGroup[]) =>
  groups.map((group) => group.subtopicIds.join(',')).join('|');

/** The course chapter a roadmap topic belongs to (number + title), if any. */
export function chapterForTopic(topicId: string): { course: CourseDef; num: number; title: string } | undefined {
  for (const course of allCourses) {
    const i = course.chapters.findIndex((c) => c.topicIds.includes(topicId));
    if (i >= 0) return { course, num: i + 1, title: course.chapters[i].title };
  }
  return undefined;
}

/** Parts for one roadmap topic (empty when the topic is not split), for lesson pages. */
export function partsForTopic(topicId: string): ResolvedPart[] {
  for (const def of allCourses) {
    const meta = def.topics[topicId];
    if (!meta) continue;
    const [stageId] = topicId.split('/');
    const topic = getStage(stageId)?.topics.find((t) => t.id === topicId);
    return topic ? resolveParts(topic, meta.parts) : [];
  }
  return [];
}

export function resolveCourse(def: CourseDef, lessonTopicIds: Set<string>) {
  validateCourse(def);
  const stages = def.stageIds.map((id) => getStage(id)!);
  const find = (id: string) => {
    for (const stage of stages) {
      const topic = stage.topics.find((t) => t.id === id);
      if (topic) return { stage, topic };
    }
    throw new Error(`Unknown topic ${id}`);
  };
  const chapters: ResolvedChapter[] = def.chapters.map((c, i) => {
    const topics = c.topicIds.filter((id) => !archivedTopicIds.has(id)).map((id) => {
      const { stage, topic } = find(id);
      const meta = def.topics[id];
      const parts = resolveParts(topic, meta?.parts);
      const progressGroups = progressGroupsForTopic(topic, meta);
      return {
        stage,
        topic,
        url: topicUrl(stage, topic),
        hasLesson: lessonTopicIds.has(id),
        // Hand-written summary, or the roadmap's own subtopic titles (empty when the roadmap lists none).
        summary: meta?.summary ?? topic.subtopics.map((s) => s.title).join(' · '),
        parts,
        progressGroups,
      };
    });
    return {
      ...c,
      num: i + 1,
      id: `chapter-${i + 1}`,
      topics,
      stages: [...new Set(topics.map((t) => t.stage))],
      subtopicCount: topics.reduce((n, t) => n + t.progressGroups.length, 0),
    };
  });
  const allTopics = chapters.flatMap((c) => c.topics);
  return {
    ...def,
    stages,
    chapters,
    topicCount: allTopics.length,
    subtopicCount: allTopics.reduce((n, t) => n + t.progressGroups.length, 0),
    subtopicIds: allTopics.flatMap((t) => t.topic.subtopics.map((s) => s.id)),
    progressGroups: allTopics.flatMap((t) => t.progressGroups),
    lessonsReady: allTopics.filter((t) => t.hasLesson).length,
    firstLesson: allTopics.find((t) => t.hasLesson),
  };
}

export const allProgressGroups = allCourses.flatMap((course) =>
  course.stageIds.flatMap((stageId) => getStage(stageId)!.topics.filter((topic) => !archivedTopicIds.has(topic.id)).map((topic) =>
    progressGroupsForTopic(topic, course.topics[topic.id]),
  )).flat(),
);
