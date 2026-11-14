// Single source of truth: src/data/roadmap.json, generated from the roadmap PDF
// by tools/parse_roadmap.py. Every URL and progress key uses the PDF's own IDs.
import data from '../data/roadmap.json';

export type Marker = '2022.3-differs' | 'unity6-only' | 'legacy';
export type Priority = 'core' | 'later' | 'elective';

export interface Subtopic {
  num: string;
  id: string;
  slug: string;
  title: string;
  priority: Priority;
  markers: Marker[];
  versionNote?: string;
}

export interface Topic {
  num: string;
  id: string;
  slug: string;
  title: string;
  priority: Priority;
  markers: Marker[];
  subtopics: Subtopic[];
  docs?: { title: string; url: string }[];
}

export interface Stage {
  id: string;
  label: string;
  title: string;
  track: string;
  order: number;
  prerequisites: string[];
  summary: string;
  topics: Topic[];
  miniProject?: { title: string; description: string };
  readyWhen?: string;
}

export const roadmap = data as unknown as { title: string; target: string; stages: Stage[] };
// Archived MDX and curriculum records remain available for future restoration.
export const archivedTopicIds = new Set(['stage-05-maths/spaces']);
export const stages: Stage[] = roadmap.stages.map((stage) => ({
  ...stage,
  topics: stage.topics.filter((topic) => !archivedTopicIds.has(topic.id)),
}));

export const stageUrl = (s: Stage) => `/learn/${s.id}/`;
export const topicUrl = (s: Stage, t: Topic) => `/learn/${s.id}/${t.slug}/`;

export const stageName = (s: Stage) => (s.label === 'Electives' ? 'Electives' : `Stage ${s.label}`);

export function trackKey(s: Stage): 'shared' | '2d' | '3d' | 'electives' {
  if (s.track.startsWith('2D')) return '2d';
  if (s.track.startsWith('3D')) return '3d';
  if (s.track.startsWith('Electives')) return 'electives';
  return 'shared';
}

export function getStage(id: string): Stage | undefined {
  return stages.find((s) => s.id === id);
}

export function getTopic(stageId: string, slug: string): { stage: Stage; topic: Topic } | undefined {
  const stage = getStage(stageId);
  const topic = stage?.topics.find((t) => t.slug === slug);
  return stage && topic ? { stage, topic } : undefined;
}

export function findSubtopic(fullId: string): { stage: Stage; topic: Topic; sub: Subtopic } | undefined {
  for (const stage of stages)
    for (const topic of stage.topics)
      for (const sub of topic.subtopics) if (sub.id === fullId) return { stage, topic, sub };
  return undefined;
}

/** All topics in PDF learning order (9A before 9B, electives last). */
export const flatTopics = stages.flatMap((stage) => stage.topics.map((topic) => ({ stage, topic })));

export function neighbours(topicId: string) {
  const i = flatTopics.findIndex((x) => x.topic.id === topicId);
  return { prev: i > 0 ? flatTopics[i - 1] : undefined, next: i >= 0 ? flatTopics[i + 1] : undefined };
}

export const totals = {
  stages: stages.length,
  topics: flatTopics.length,
  subtopics: flatTopics.reduce((n, x) => n + x.topic.subtopics.length, 0),
};

export const markerLabel: Record<Marker, string> = {
  '2022.3-differs': '2022.3 differs',
  'unity6-only': 'Unity 6 only',
  legacy: 'Legacy',
};

export const priorityLabel: Record<Priority, string> = { core: 'Core', later: 'Later', elective: 'Elective' };

/**
 * Display titles used on the homepage and in the sidebar (the user's wording).
 * The PDF's original titles stay in roadmap.json and on stage pages.
 */
export const stageDisplayTitle: Record<string, string> = {
  'stage-00-setup': 'Setup and Professional Habits',
  'stage-01-csharp': 'C# Fundamentals',
  'stage-02-dsa-core': 'DSA I: Core Data Structures & Algorithms',
  'stage-03-engine': 'Unity Engine Fundamentals',
  'stage-04-scripting': 'Unity Scripting Basics',
  'stage-05-maths': 'Maths for Unity',
  'stage-06-physics': 'Physics for Unity',
  'stage-07-gameplay': 'Gameplay Programming',
  'stage-08-ai': 'DSA II and Game AI',
  'stage-09a-2d': 'Intermediate Unity: 2D Development',
  'stage-09b-3d': 'Intermediate Unity: 3D Development',
  'stage-10-professional': 'Professional Skills',
  'stage-11-portfolio': 'Portfolio and Job Readiness',
  electives: 'Beyond Junior – Electives',
};
export const displayTitle = (s: Stage) => stageDisplayTitle[s.id] ?? s.title;

/**
 * Top navigation: stages grouped by subject. Only the grouping is new; stage IDs,
 * titles and the learning order in the roadmap are unchanged. Every stage appears exactly once.
 */
export interface NavGroup { key: string; label: string; stageIds: string[]; courseUrl?: string }
export const navGroups: NavGroup[] = [
  { key: 'fundamentals', label: 'Fundamentals', stageIds: ['stage-00-setup', 'stage-01-csharp'], courseUrl: '/courses/fundamentals/' },
  { key: 'dsa', label: 'DSA', stageIds: ['stage-02-dsa-core', 'stage-08-ai'], courseUrl: '/courses/dsa/' },
  { key: 'math', label: 'Math', stageIds: ['stage-05-maths'], courseUrl: '/courses/math/' },
  { key: 'physics', label: 'Physics', stageIds: ['stage-06-physics'], courseUrl: '/courses/physics/' },
  { key: 'unity', label: 'Unity Engine', stageIds: ['stage-03-engine', 'stage-04-scripting', 'stage-07-gameplay', 'stage-09a-2d', 'stage-09b-3d'], courseUrl: '/courses/unity/' },
  { key: 'career', label: 'Career & Beyond', stageIds: ['stage-10-professional', 'stage-11-portfolio', 'electives'], courseUrl: '/courses/career/' },
];
export const navGroupForStage = (stageId?: string) => navGroups.find((g) => stageId && g.stageIds.includes(stageId));
/** "Stage 9A" / "Electives" label used in navigation menus. */
export const navStageLabel = (s: Stage) => (s.label === 'Electives' ? 'Electives' : `Stage ${s.label}`);
/** Full menu label, e.g. "Stage 9A – Intermediate Unity: 2D Development" or "Electives – Beyond Junior". */
export const navStageName = (s: Stage) =>
  s.label === 'Electives' ? 'Electives – Beyond Junior' : `${navStageLabel(s)} – ${displayTitle(s)}`;

/** The five courses. Course pages are not built yet ("Coming soon"); each maps to roadmap stages. */
export interface Course {
  key: 'csharp' | 'dsa' | 'math' | 'physics' | 'unity';
  title: string;
  navLabel: string;
  tag: string;
  description: string;
  stageIds: string[];
  available: boolean;
}
export const courses: Course[] = [
  {
    key: 'csharp', title: 'C# Programming', navLabel: 'C# Programming', tag: 'Start here',
    description: 'Learn the language Unity speaks. Variables to events, with small console programs you can explain line by line.',
    stageIds: ['stage-01-csharp'], available: false,
  },
  {
    key: 'dsa', title: 'Data Structures & Algorithms', navLabel: 'DSA', tag: 'Think like a programmer',
    description: 'Pick the right collection, measure its cost, then use graphs and A* pathfinding to drive enemy AI.',
    stageIds: ['stage-02-dsa-core', 'stage-08-ai'], available: false,
  },
  {
    key: 'math', title: 'Mathematics', navLabel: 'Mathematics', tag: 'Your math toolkit',
    description: 'Vectors, dot and cross products, interpolation and quaternions: the practical maths behind movement and aiming.',
    stageIds: ['stage-05-maths'], available: false,
  },
  {
    key: 'physics', title: 'Physics', navLabel: 'Physics', tag: 'Game physics',
    description: 'Rigidbodies, colliders, forces and raycasts. Know when to push, when to set velocity and when to go kinematic.',
    stageIds: ['stage-06-physics'], available: false,
  },
  {
    key: 'unity', title: 'Unity Engine', navLabel: 'Unity Engine', tag: 'Build in the editor',
    description: 'The Editor, scripting, gameplay systems, and the 2D and 3D tracks: everything that turns code into a game.',
    stageIds: ['stage-03-engine', 'stage-04-scripting', 'stage-07-gameplay', 'stage-09a-2d', 'stage-09b-3d'], available: false,
  },
];
export function courseStats(c: Course) {
  const ss = c.stageIds.map((id) => getStage(id)!);
  return {
    stages: ss,
    topics: ss.reduce((n, s) => n + s.topics.length, 0),
    subtopics: ss.reduce((n, s) => n + s.topics.reduce((m, t) => m + t.subtopics.length, 0), 0),
  };
}

/** Compact search index: stages, topics and subtopics. */
export const searchIndex = stages.flatMap((s) => [
  { n: stageName(s), t: displayTitle(s), s: s.track, u: stageUrl(s) },
  ...s.topics.map((t) => ({ n: t.num, t: t.title, s: `${stageName(s)} · ${displayTitle(s)}`, u: topicUrl(s, t) })),
  ...s.topics.flatMap((t) =>
    t.subtopics.map((x) => ({ n: x.num, t: x.title, s: `${t.num} ${t.title}`, u: `${topicUrl(s, t)}#${x.slug}` })),
  ),
]);

/**
 * Sidebar sub-groups for long stages. These labels are a website addition
 * (not part of the PDF) to make long stages easier to scan.
 */
export const sidebarGroups: Record<string, { label: string; from: string; to: string }[]> = {
  'stage-01-csharp': [
    { label: 'Basics', from: '1.1', to: '1.8' },
    { label: 'Object-oriented C#', from: '1.9', to: '1.18' },
    { label: 'Advanced C#', from: '1.19', to: '1.27' },
  ],
  'stage-04-scripting': [
    { label: 'Scripts & lifecycle', from: '4.1', to: '4.3' },
    { label: 'Objects & movement', from: '4.4', to: '4.8' },
    { label: 'Input, timing & communication', from: '4.9', to: '4.11' },
    { label: 'Debugging & async', from: '4.12', to: '4.13' },
  ],
  'stage-07-gameplay': [
    { label: 'Flow & data', from: '7.1', to: '7.3' },
    { label: 'Behaviour', from: '7.4', to: '7.6' },
    { label: 'Player-facing', from: '7.7', to: '7.8' },
    { label: 'Core systems', from: '7.9', to: '7.13' },
    { label: 'Architecture', from: '7.14', to: '7.14' },
  ],
};

export function groupTopics(stage: Stage): { label?: string; topics: Topic[] }[] {
  const groups = sidebarGroups[stage.id];
  if (!groups) return [{ topics: stage.topics }];
  const idx = (num: string) => stage.topics.findIndex((t) => t.num === num);
  return groups.map((g) => ({ label: g.label, topics: stage.topics.slice(idx(g.from), idx(g.to) + 1) }));
}
