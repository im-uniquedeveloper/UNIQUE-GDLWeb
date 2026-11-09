// Client behaviour shared by every page. All storage access is wrapped so the
// site still works when localStorage is blocked (private mode, etc.).

const TOTAL_SUBTOPICS = 599;
const PROGRESS_KEY = 'ugdl-progress';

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

/* ---------- Progress (keyed by the PDF's subtopic IDs) ---------- */
let progress: Record<string, true> = load(PROGRESS_KEY, {});

function renderProgress() {
  // Checkboxes
  document.querySelectorAll<HTMLInputElement>('input[data-progress-id]').forEach((cb) => {
    cb.checked = !!progress[cb.dataset.progressId!];
  });
  // TOC ticks
  document.querySelectorAll<HTMLElement>('[data-progress-ref]').forEach((a) => {
    a.classList.toggle('done', !!progress[a.dataset.progressRef!]);
  });
  // Sidebar topic dots
  document.querySelectorAll<HTMLElement>('.side-topic[data-subs]').forEach((a) => {
    const ids = a.dataset.subs ? a.dataset.subs.split(',') : [];
    const done = ids.filter((id) => progress[id]).length;
    const dot = a.querySelector<HTMLElement>('.dot');
    if (dot) dot.dataset.state = ids.length && done === ids.length ? 'done' : done > 0 ? 'partial' : '';
  });
  // Progress groups (lesson header, TOC box, stage page)
  document.querySelectorAll<HTMLElement>('[data-progress-group]').forEach((g) => {
    const ids = g.dataset.progressGroup!.split(',').filter(Boolean);
    const done = ids.filter((id) => progress[id]).length;
    const text = g.querySelector('[data-progress-text]');
    const bar = g.querySelector<HTMLElement>('[data-progress-bar]');
    if (text) text.textContent = `${done} of ${ids.length} subtopics understood`;
    if (bar) bar.style.width = ids.length ? `${(done / ids.length) * 100}%` : '0';
    // Opt-in: only show the group once the learner has real progress in it
    if (g.hasAttribute('data-hide-empty')) g.hidden = done === 0;
  });
  const overall = document.querySelector('[data-overall-progress]');
  if (overall) overall.textContent = `${Object.keys(progress).length} / ${TOTAL_SUBTOPICS}`;
}

document.addEventListener('change', (e) => {
  const cb = e.target as HTMLInputElement;
  if (!cb.matches?.('input[data-progress-id]')) return;
  const id = cb.dataset.progressId!;
  if (cb.checked) progress[id] = true;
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
document.querySelector('[data-theme-toggle]')?.addEventListener('click', () => {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = next;
  save('ugdl-theme', next);
});
const versionSelect = document.querySelector<HTMLSelectElement>('[data-unity-select]');
if (versionSelect) {
  versionSelect.value = root.dataset.unity || '6';
  versionSelect.addEventListener('change', () => {
    root.dataset.unity = versionSelect.value;
    save('ugdl-unity', versionSelect.value);
  });
}

/* ---------- Mobile drawer ---------- */
const menuBtn = document.querySelector<HTMLButtonElement>('[data-menu-toggle]');
function setNav(open: boolean) {
  document.body.classList.toggle('nav-open', open);
  menuBtn?.setAttribute('aria-expanded', String(open));
}
document.querySelectorAll('[data-menu-toggle]').forEach((b) =>
  b.addEventListener('click', () => setNav(!document.body.classList.contains('nav-open'))),
);
document.querySelector('[data-menu-close]')?.addEventListener('click', () => setNav(false));
document.addEventListener('keydown', (e) => e.key === 'Escape' && setNav(false));
document.querySelectorAll('.sidebar a').forEach((a) => a.addEventListener('click', () => setNav(false)));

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
      a.style.display = show ? '' : 'none';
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
    ? hits.map(({ h }) => `<a href="${h.u}" role="option"><span class="r-num">${esc(h.n)}</span><span class="r-main">${esc(h.t)}<span class="r-sub">${esc(h.s)}</span></span></a>`).join('')
    : `<div class="r-empty">No topics match “${esc(searchInput.value)}”.</div>`;
  searchBox.classList.add('open');
  searchInput.setAttribute('aria-expanded', 'true');
}
function closeSearch() {
  searchBox?.classList.remove('open');
  searchInput?.setAttribute('aria-expanded', 'false');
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
    links.forEach((a, i) => a.classList.toggle('sel', i === sel));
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
    const y = window.scrollY + 120;
    let current = tocTargets[0].id;
    for (const el of tocTargets) if (el.getBoundingClientRect().top + window.scrollY <= y) current = el.id;
    document.querySelectorAll<HTMLElement>('[data-toc-link]').forEach((a) => a.classList.toggle('active', a.dataset.tocLink === current));
  };
  window.addEventListener('scroll', setActive, { passive: true });
  setActive();
}

/* ---------- Copy buttons on code blocks ---------- */
document.querySelectorAll<HTMLPreElement>('pre.astro-code').forEach((pre) => {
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
