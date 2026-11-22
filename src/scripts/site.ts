// Client behaviour shared by every page. All storage access is wrapped so the
// site still works when localStorage is blocked (private mode, etc.).

const ARCHIVED_PROGRESS_PREFIX = 'stage-05-maths/spaces/';
const PROGRESS_KEY = 'ugdl-progress';
const EDITOR_LEGACY_IDS = [
  'stage-03-engine/editor/windows',
  'stage-03-engine/editor/navigation',
  'stage-03-engine/editor/play-mode',
  'stage-03-engine/editor/layouts',
  'stage-03-engine/editor/settings',
];

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

function progressUnits(element: HTMLElement): string[][] {
  const encoded = element.dataset.progressUnits;
  if (encoded !== undefined) {
    return encoded.split('|').map((unit) => unit.split(',').filter(Boolean)).filter((unit) => unit.length > 0);
  }
  return (element.dataset.progressGroup ?? '').split(',').filter(Boolean).map((id) => [id]);
}
const completedUnits = (units: string[][]) => units.filter((ids) => ids.every((id) => progress[id] === true)).length;

/* ---------- Progress (keyed by the PDF's subtopic IDs) ---------- */
let progress: Record<string, boolean> = load(PROGRESS_KEY, {});

const groupedLessonProgress: Record<string, string[]> = {
  'stage-03-engine/assets/project-folders': ['stage-03-engine/assets/folders', 'stage-03-engine/assets/special-folders'],
  'stage-03-engine/assets/asset-import': ['stage-03-engine/assets/importing', 'stage-03-engine/assets/import-settings'],
  'stage-03-engine/packages/basics': ['stage-03-engine/packages/registry', 'stage-03-engine/packages/package-versions'],
};
const groupedLegacyIds = Object.values(groupedLessonProgress).flat();
let lessonProgressMigrated = false;
for (const [id, oldIds] of Object.entries(groupedLessonProgress)) {
  if (!Object.hasOwn(progress, id) && oldIds.every((oldId) => progress[oldId] === true)) {
    progress[id] = true;
    lessonProgressMigrated = true;
  }
}
if (lessonProgressMigrated) {
  save(PROGRESS_KEY, progress);
}

// Keep the five historical Editor progress keys. Carry a checkmark to a new
// grouped subtopic only when every old section represented by it was complete.
const groupedEditorProgress: Record<string, string[]> = {
  'stage-03-engine/editor/windows-workspace': [EDITOR_LEGACY_IDS[0], EDITOR_LEGACY_IDS[3]],
  'stage-03-engine/editor/scene-navigation-tools': [EDITOR_LEGACY_IDS[1]],
  'stage-03-engine/editor/play-mode-settings': [EDITOR_LEGACY_IDS[2], EDITOR_LEGACY_IDS[3], EDITOR_LEGACY_IDS[4]],
};
let editorProgressMigrated = false;
for (const [newId, oldIds] of Object.entries(groupedEditorProgress)) {
  if (oldIds.every((id) => progress[id]) && !progress[newId]) {
    progress[newId] = true;
    editorProgressMigrated = true;
  }
}
if (editorProgressMigrated) save(PROGRESS_KEY, progress);

function renderProgress() {
  // Checkboxes
  document.querySelectorAll<HTMLInputElement>('input[data-progress-id]').forEach((cb) => {
    cb.checked = !!progress[cb.dataset.progressId!];
  });
  // TOC ticks
  document.querySelectorAll<HTMLElement>('[data-progress-ref]').forEach((a) => {
    const done = !!progress[a.dataset.progressRef!];
    a.classList.toggle('done', done);
    const status = a.querySelector('[data-sidebar-subtopic-status]');
    if (status) status.textContent = done ? 'Completed' : 'Not completed';
  });
  document.querySelectorAll<HTMLElement>('[data-progress-refs]').forEach((a) => {
    const ids = (a.dataset.progressRefs ?? '').split(',').filter(Boolean);
    const done = ids.length > 0 && ids.every((id) => progress[id] === true);
    a.classList.toggle('done', done);
    const status = a.querySelector('[data-sidebar-subtopic-status]');
    if (status) status.textContent = done ? 'Completed' : 'Not completed';
  });
  // Sidebar topic dots
  document.querySelectorAll<HTMLElement>('.sidebar [data-subs]').forEach((a) => {
    const units = progressUnits(a);
    const done = completedUnits(units);
    const complete = units.length > 0 && done === units.length;
    const count = a.querySelector('[data-sidebar-count]');
    if (count) {
      count.textContent = `${done}/${units.length}`;
      count.setAttribute('aria-label', `${done} of ${units.length} learning sections completed`);
    }
    a.classList.toggle('is-done', complete);
    a.classList.toggle('is-started', done > 0 && !complete);
    const dot = a.querySelector<HTMLElement>('.dot');
    if (dot) dot.dataset.state = complete ? 'done' : done > 0 ? 'partial' : '';
  });
  document.querySelectorAll<HTMLElement>('[data-cs-chprog]').forEach((chip) => {
    const topics = chip.closest('[data-cs-chapter]')?.querySelectorAll('.cs-topic[data-subs]');
    if (!topics) return;
    const done = [...topics].filter((topic) => topic.classList.contains('is-done')).length;
    chip.hidden = done === 0;
    chip.textContent = `· ${done}/${topics.length} done`;
  });
  // Progress groups (lesson header, TOC box, stage page)
  document.querySelectorAll<HTMLElement>('[data-progress-group], [data-progress-units]').forEach((g) => {
    const units = progressUnits(g);
    const done = completedUnits(units);
    const text = g.querySelector('[data-progress-text]');
    const bar = g.querySelector<HTMLElement>('[data-progress-bar]');
    const label = g.dataset.progressUnitLabel ?? 'subtopics';
    if (text) text.textContent = `${done} of ${units.length} ${label} understood`;
    if (bar) bar.style.width = units.length ? `${(done / units.length) * 100}%` : '0';
    // Opt-in: only show the group once the learner has real progress in it
    if (g.hasAttribute('data-hide-empty')) g.hidden = done === 0;
  });
  const overall = document.querySelector('[data-overall-progress]');
  if (overall) {
    const legacyIds = new Set([...EDITOR_LEGACY_IDS, ...groupedLegacyIds]);
    const aggregates = (document.body.dataset.progressAggregateGroups ?? '')
      .split('|').map((group) => group.split(',').filter(Boolean)).filter((group) => group.length > 1);
    const aggregateIds = new Set(aggregates.flat());
    const individualDone = Object.keys(progress).filter((id) => progress[id] && !legacyIds.has(id) &&
      !aggregateIds.has(id) && !id.startsWith(ARCHIVED_PROGRESS_PREFIX)).length;
    const aggregateDone = completedUnits(aggregates);
    const total = Number(document.body.dataset.progressTotal) || 0;
    overall.textContent = `${individualDone + aggregateDone} / ${total}`;
  }
}

document.addEventListener('change', (e) => {
  const cb = e.target as HTMLInputElement;
  if (!cb.matches?.('input[data-progress-id]')) return;
  const id = cb.dataset.progressId!;
  // An explicit unchecked state prevents a legacy checkmark from returning on reload.
  if (Object.hasOwn(groupedLessonProgress, id)) progress[id] = cb.checked;
  else if (cb.checked) progress[id] = true;
  else delete progress[id];
  save(PROGRESS_KEY, progress);
  renderProgress();
});
window.addEventListener('storage', (e) => {
  if (e.key === PROGRESS_KEY) {
    progress = load(PROGRESS_KEY, {});
    renderProgress();
  }
});

/* ---------- Theme + Unity version ---------- */
const root = document.documentElement;
const themeToggle = document.querySelector('[data-theme-toggle]');
// The button toggles "dark theme", so aria-pressed carries the current state and
// the accessible name stays fixed (a name that changes under focus is not announced).
const syncThemeToggle = () => themeToggle?.setAttribute('aria-pressed', String(root.dataset.theme === 'dark'));
syncThemeToggle();
themeToggle?.addEventListener('click', () => {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = next;
  save('ugdl-theme', next);
  syncThemeToggle();
});
const versionSelect = document.querySelector<HTMLSelectElement>('[data-unity-select]');
if (versionSelect) {
  versionSelect.value = root.dataset.unity || '6';
  versionSelect.addEventListener('change', () => {
    root.dataset.unity = versionSelect.value;
    save('ugdl-unity', versionSelect.value);
  });
}

/* ---------- Mobile drawer ----------
   The drawer covers the page, so it behaves as a modal: focus moves into it,
   the page behind it is inert and does not scroll, and focus returns to the
   button on close. Without this, Tab walks straight through the drawer into
   the hidden page behind it. */
const menuBtn = document.querySelector<HTMLButtonElement>('[data-menu-toggle]');
const drawer = document.querySelector<HTMLElement>('#sidebar');
// Everything the drawer covers. The drawer itself lives outside these.
const behindDrawer = () =>
  [...document.querySelectorAll<HTMLElement>('.site-header, .content, .toc-rail, main')]
    .filter((el) => !el.contains(drawer as Node));

function setNav(open: boolean) {
  const wasOpen = document.body.classList.contains('nav-open');
  document.body.classList.toggle('nav-open', open);
  menuBtn?.setAttribute('aria-expanded', String(open));
  for (const el of behindDrawer()) el.toggleAttribute('inert', open);
  if (open) {
    // Two reasons this is deferred: the drawer transitions out of
    // visibility:hidden (focus() is ignored while hidden), and marking the
    // header inert makes the browser's focus-fixup reset focus to <body> during
    // the rendering steps. A task runs after both, so this focus sticks.
    setTimeout(() => drawer?.querySelector<HTMLElement>('a, button, input, summary')?.focus(), 0);
  } else if (wasOpen) {
    menuBtn?.focus();
  }
}
document.querySelectorAll('[data-menu-toggle]').forEach((b) =>
  b.addEventListener('click', () => setNav(!document.body.classList.contains('nav-open'))),
);
document.querySelector('[data-menu-close]')?.addEventListener('click', () => setNav(false));
document.addEventListener('keydown', (e) => e.key === 'Escape' && setNav(false));
document.querySelectorAll('.sidebar a').forEach((a) => a.addEventListener('click', () => setNav(false)));

document.querySelectorAll<HTMLButtonElement>('[data-sidebar-toggle]').forEach((button) => {
  button.addEventListener('click', () => {
    const children = document.getElementById(button.getAttribute('aria-controls') ?? '');
    if (!children) return;
    const open = children.hidden;
    children.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  });
});

function highlightSidebarSubtopic() {
  const path = location.pathname.replace(/\/$/, '');
  document.querySelectorAll<HTMLAnchorElement>('[data-sidebar-subtopic]').forEach((link) => {
    const samePage = link.pathname.replace(/\/$/, '') === path;
    const hash = decodeURIComponent(location.hash.slice(1));
    const grouped = link.dataset.readerGroup;
    const groupSlugs = (link.dataset.readerSlugs ?? '').split(',');
    const isCurrent = samePage && (grouped ? link.hash.slice(1) === hash || groupSlugs.includes(hash) : link.hash === location.hash);
    if (isCurrent) {
      link.setAttribute('aria-current', 'location');
    } else {
      link.removeAttribute('aria-current');
    }
  });
}
highlightSidebarSubtopic();
window.addEventListener('hashchange', highlightSidebarSubtopic);

// Keep the current topic visible in the sidebar
document.querySelector('.side-topic[aria-current="page"]')?.scrollIntoView({ block: 'center' });

/* ---------- Sidebar filter ---------- */
const filter = document.querySelector<HTMLInputElement>('[data-side-filter]');
filter?.addEventListener('input', () => {
  const q = filter.value.trim().toLowerCase();
  let any = false;
  document.querySelectorAll<HTMLDetailsElement>('.side-stage').forEach((stage) => {
    let hits = 0;
    stage.querySelectorAll<HTMLElement>('.side-topic').forEach((a) => {
      const show = !q || a.dataset.filter!.includes(q);
      const row = a.closest<HTMLElement>('[data-sidebar-topic-row]');
      if (row) row.hidden = !show;
      if (show) hits++;
    });
    stage.querySelectorAll<HTMLElement>('.side-group, .side-overview').forEach((el) => (el.style.display = q ? 'none' : ''));
    stage.style.display = hits ? '' : 'none';
    if (q && hits) stage.open = true;
    if (hits) any = true;
  });
  const empty = document.querySelector<HTMLElement>('[data-side-empty]');
  if (empty) empty.style.display = any ? 'none' : 'block';
});
/* ---------- Header search (stages, topics, subtopics) ---------- */
type Hit = { n: string; t: string; s: string; u: string };
const searchInput = document.querySelector<HTMLInputElement>('[data-site-search]');
const searchBox = document.querySelector<HTMLElement>('[data-search-results]');
let index: Hit[] | null = null;
let sel = -1;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function runSearch() {
  if (!searchInput || !searchBox) return;
  index ??= JSON.parse(document.getElementById('search-index')?.textContent || '[]') as Hit[];
  const q = searchInput.value.trim().toLowerCase();
  sel = -1;
  if (!q) return closeSearch();
  const words = q.split(/\s+/);
  const hits = index
    .map((h) => {
      const hay = `${h.n} ${h.t}`.toLowerCase();
      if (!words.every((w) => hay.includes(w) || h.s.toLowerCase().includes(w))) return null;
      const score = (hay.startsWith(q) ? 0 : h.t.toLowerCase().includes(q) ? 1 : 2) + h.n.split('.').length * 0.1;
      return { h, score };
    })
    .filter((x): x is { h: Hit; score: number } => !!x)
    .sort((a, b) => a.score - b.score)
    .slice(0, 12);
  searchBox.innerHTML = hits.length
    ? hits.map(({ h }, i) => `<a id="search-opt-${i}" href="${h.u}" role="option" aria-selected="false"><span class="r-num">${esc(h.n)}</span><span class="r-main">${esc(h.t)}<span class="r-sub">${esc(h.s)}</span></span></a>`).join('')
    : `<div class="r-empty">No topics match “${esc(searchInput.value)}”.</div>`;
  searchBox.classList.add('open');
  searchInput.setAttribute('aria-expanded', 'true');
  searchInput.removeAttribute('aria-activedescendant');
}
function closeSearch() {
  searchBox?.classList.remove('open');
  searchInput?.setAttribute('aria-expanded', 'false');
  searchInput?.removeAttribute('aria-activedescendant');
}
/** Point the combobox at the highlighted option so it is announced while arrowing. */
function setSearchSelection(links: HTMLAnchorElement[], i: number) {
  links.forEach((a, n) => {
    a.classList.toggle('sel', n === i);
    a.setAttribute('aria-selected', String(n === i));
  });
  const active = links[i];
  if (active) searchInput?.setAttribute('aria-activedescendant', active.id);
  else searchInput?.removeAttribute('aria-activedescendant');
}
function openSearch() {
  document.body.classList.add('search-open');
  searchInput?.focus();
}
searchInput?.addEventListener('input', runSearch);
searchInput?.addEventListener('focus', () => searchInput.value && runSearch());
searchInput?.addEventListener('keydown', (e) => {
  const links = [...(searchBox?.querySelectorAll<HTMLAnchorElement>('a') ?? [])];
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (!links.length) return;
    sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length;
    setSearchSelection(links, sel);
    links[sel].scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter' && links.length) {
    e.preventDefault();
    location.href = (links[sel] ?? links[0]).href;
  } else if (e.key === 'Escape') {
    closeSearch();
    document.body.classList.remove('search-open');
    searchInput.blur();
  }
});
document.addEventListener('click', (e) => {
  const t = e.target as Element;
  if (t.closest('[data-search-toggle]')) {
    document.body.classList.contains('search-open') ? document.body.classList.remove('search-open') : openSearch();
    return;
  }
  if (!t.closest('.header-search')) {
    closeSearch();
    document.body.classList.remove('search-open');
  }
});
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openSearch();
  }
});

/* ---------- Top-nav dropdowns ---------- */
const dropdowns = [...document.querySelectorAll<HTMLElement>('[data-nav-dd]')];
function setDropdown(dd: HTMLElement, open: boolean) {
  dd.classList.toggle('open', open);
  dd.querySelector('.dd-trigger')?.setAttribute('aria-expanded', String(open));
}
const closeDropdowns = (except?: HTMLElement) => dropdowns.forEach((d) => d !== except && setDropdown(d, false));
dropdowns.forEach((dd) => {
  const trigger = dd.querySelector<HTMLButtonElement>('.dd-trigger')!;
  const items = () => [...dd.querySelectorAll<HTMLAnchorElement>('.dd-item')];
  trigger.addEventListener('click', () => {
    const open = !dd.classList.contains('open');
    closeDropdowns(dd);
    setDropdown(dd, open);
  });
  // Mirror hover state into aria-expanded for assistive tech on pointer devices
  dd.addEventListener('mouseenter', () => matchMedia('(hover: hover)').matches && trigger.setAttribute('aria-expanded', 'true'));
  dd.addEventListener('mouseleave', () => !dd.classList.contains('open') && trigger.setAttribute('aria-expanded', 'false'));
  dd.addEventListener('keydown', (e) => {
    const list = items();
    const i = list.indexOf(document.activeElement as HTMLAnchorElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setDropdown(dd, true);
      list[(i + 1) % list.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setDropdown(dd, true);
      list[(i - 1 + list.length) % list.length]?.focus();
    } else if (e.key === 'Escape') {
      setDropdown(dd, false);
      trigger.focus();
    }
  });
  dd.addEventListener('focusout', (e) => {
    if (!dd.contains(e.relatedTarget as Node)) setDropdown(dd, false);
  });
});
document.addEventListener('click', (e) => {
  if (!(e.target as Element).closest('[data-nav-dd]')) closeDropdowns();
});

/* ---------- Coming-soon items: no navigation ---------- */
document.querySelectorAll<HTMLElement>('[aria-disabled="true"]').forEach((el) =>
  el.addEventListener('click', (e) => e.preventDefault()),
);

/* ---------- TOC scroll-spy ---------- */
const tocTargets = [...new Set([...document.querySelectorAll<HTMLElement>('[data-toc-link]')].map((a) => a.dataset.tocLink!))]
  .map((id) => document.getElementById(id))
  .filter((el): el is HTMLElement => !!el);
if (tocTargets.length) {
  const setActive = () => {
    const visible = tocTargets.filter((el) => !el.closest('[hidden]'));
    let current = visible[0]?.id;
    const scrollPadding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    for (const el of visible) {
      const scrollMargin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
      if (el.getBoundingClientRect().top <= Math.max(120, scrollPadding + scrollMargin + 2)) current = el.id;
    }
    document.querySelectorAll<HTMLElement>('[data-toc-link]').forEach((a) => {
      const active = a.dataset.tocLink === current && !a.closest('li[hidden]');
      a.classList.toggle('active', active);
      if (active) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    });
  };
  window.addEventListener('scroll', setActive, { passive: true });
  document.addEventListener('lesson:section-changed', setActive);
  setActive();
}

/* ---------- Copy buttons on code blocks ---------- */
document.querySelectorAll<HTMLPreElement>('pre.astro-code').forEach((pre) => {
  // Code.astro already provides its own editor header and copy control.
  if (pre.closest('.code-editor')) return;

  // Keep this enhancement limited to C# fences rendered inside a Unity course lesson.
  const unityLesson = pre.closest<HTMLElement>('.unity-course-code');
  const language = (pre.dataset.language || '').toLowerCase();
  if (unityLesson && (language === 'csharp' || language === 'cs')) {
    const source = pre.textContent ?? '';
    const className = source.match(/\bclass\s+([A-Za-z_]\w*)\s*(?::\s*[\w.,<>\s]+)?\s*\{/m)?.[1];
    const sourceLines = source.split('\n').filter((line) => line.trim().length > 0).length;
    const isCompleteScript = Boolean(className && (sourceLines >= 7 || /\busing\s+UnityEngine\s*;/.test(source)));
    const editor = document.createElement('figure');
    editor.className = `code-editor ${isCompleteScript ? 'is-unity' : 'is-snippet'}${!isCompleteScript && sourceLines <= 4 ? ' no-lines' : ''}`;

    const header = document.createElement('figcaption');
    header.className = 'ce-head';
    const label = document.createElement('span');
    label.className = 'ce-label';
    label.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m8 7-5 5 5 5"/><path d="m16 7 5 5-5 5"/></svg>';
    const title = document.createElement('span');
    title.textContent = isCompleteScript ? `${className}.cs` : 'C# snippet';
    label.append(title);

    const tools = document.createElement('span');
    tools.className = 'ce-tools';
    const kind = document.createElement('span');
    kind.className = 'ce-kind';
    kind.textContent = isCompleteScript ? 'UNITY' : 'SNIPPET';
    const lang = document.createElement('span');
    lang.className = 'ce-lang';
    lang.textContent = 'C#';
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'ce-copy';
    copy.setAttribute('aria-label', `Copy ${title.textContent}`);
    copy.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg><span data-ce-copy-text aria-live="polite">Copy</span>';
    copy.addEventListener('click', async () => {
      const copyLabel = copy.querySelector<HTMLElement>('[data-ce-copy-text]');
      try {
        await navigator.clipboard.writeText(pre.textContent ?? '');
        if (copyLabel) copyLabel.textContent = 'Copied';
      } catch {
        if (copyLabel) copyLabel.textContent = 'Select to copy';
      }
      setTimeout(() => { if (copyLabel) copyLabel.textContent = 'Copy'; }, 1600);
    });
    tools.append(kind, lang, copy);
    header.append(label, tools);
    pre.parentNode?.insertBefore(editor, pre);
    editor.append(header, pre);
    return;
  }

  const wrap = document.createElement('div');
  wrap.className = 'code-wrap';
  pre.parentNode!.insertBefore(wrap, pre);
  wrap.appendChild(pre);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'copy-btn';
  btn.textContent = 'Copy';
  btn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(pre.innerText);
      btn.textContent = 'Copied';
    } catch {
      btn.textContent = 'Press Ctrl+C';
    }
    setTimeout(() => (btn.textContent = 'Copy'), 1500);
  });
  wrap.appendChild(btn);
});

/* ---------- Quiz ---------- */
document.querySelectorAll<HTMLElement>('.quiz-q').forEach((q) => {
  const answer = Number(q.dataset.answer);
  const opts = [...q.querySelectorAll<HTMLButtonElement>('button.opt')];
  opts.forEach((btn, i) =>
    btn.addEventListener('click', () => {
      const verdict = (b: HTMLButtonElement, text: string) => {
        const tag = document.createElement('span');
        tag.className = 'opt-verdict';
        tag.textContent = text;
        b.append(tag);
      };
      opts.forEach((b, j) => {
        b.disabled = true;
        if (j === answer) {
          b.classList.add('correct');
          verdict(b, 'Correct');
        }
      });
      if (i !== answer) {
        btn.classList.add('wrong');
        verdict(btn, 'Incorrect');
      }
      q.classList.add('answered');
      q.dataset.result = i === answer ? 'right' : 'wrong';
      updateQuizScore(q.closest('[data-quiz]'));
      // The clicked button is now disabled: move focus to the explanation so keyboard users keep their place.
      const explain = q.querySelector<HTMLElement>('.explain');
      if (explain) {
        const result = document.createElement('strong');
        result.textContent = i === answer ? 'Correct. ' : 'Not quite. ';
        explain.prepend(result);
        explain.focus();
      }
    }),
  );
});
function updateQuizScore(quiz: Element | null) {
  if (!quiz) return;
  const qs = quiz.querySelectorAll<HTMLElement>('.quiz-q');
  const answered = [...qs].filter((q) => q.dataset.result);
  const right = answered.filter((q) => q.dataset.result === 'right').length;
  const out = quiz.querySelector('[data-quiz-score]');
  if (out) out.textContent = answered.length === qs.length ? `Score: ${right} / ${qs.length}` : `${answered.length} of ${qs.length} answered`;
}

/* ---------- Remember last visited lesson ---------- */
const lessonMeta = document.querySelector<HTMLElement>('[data-lesson-url]');
if (lessonMeta) save('ugdl-last', JSON.stringify({ url: lessonMeta.dataset.lessonUrl, title: lessonMeta.dataset.lessonTitle }));
const last = load<{ url: string; title: string } | null>('ugdl-last', null);
const continueLink = document.querySelector<HTMLAnchorElement>('[data-continue]');
if (continueLink && last?.url) {
  continueLink.href = last.url;
  continueLink.textContent = `Continue: ${last.title} →`;
}
document.querySelectorAll<HTMLAnchorElement>('[data-continue-href]').forEach((a) => {
  if (last?.url) {
    a.href = last.url;
    a.title = `Continue: ${last.title}`;
  }
});

renderProgress();
