/**
 * Markdown tables render as a bare <table>. Two problems follow from that:
 *
 *  1. Making the table itself scrollable (display:block; overflow-x:auto) drops
 *     the table role from the accessibility tree in Chromium and WebKit, so rows
 *     and header cells stop being announced. The table needs a wrapper to scroll
 *     instead, leaving the table a table.
 *  2. Header cells carry no scope, so a screen reader cannot tie a data cell to
 *     its column heading.
 *
 * This plugin wraps every table in <div class="table-wrap" tabindex="0"> (a
 * keyboard-reachable scroll container, per WCAG 2.1.1) and marks header cells
 * with scope. No dependencies: it walks the hast tree directly.
 */
export default function rehypeAccessibleTables() {
  return (tree) => walk(tree);
}

function walk(node) {
  const children = node?.children;
  if (!Array.isArray(children)) return;

  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (child?.type === 'element' && child.tagName === 'table' && !isWrapped(node)) {
      addScopes(child);
      children[i] = {
        type: 'element',
        tagName: 'div',
        properties: { className: ['table-wrap'], tabIndex: 0 },
        children: [child],
      };
      walk(child);
      continue;
    }
    walk(child);
  }
}

function isWrapped(parent) {
  const cls = parent?.properties?.className;
  return Array.isArray(cls) && cls.includes('table-wrap');
}

/** scope="col" for header cells in thead, scope="row" for a leading th in a body row. */
function addScopes(table) {
  for (const section of table.children ?? []) {
    if (section?.type !== 'element') continue;
    const inHead = section.tagName === 'thead';
    for (const row of section.children ?? []) {
      if (row?.type !== 'element' || row.tagName !== 'tr') continue;
      let first = true;
      for (const cell of row.children ?? []) {
        if (cell?.type !== 'element') continue;
        if (cell.tagName === 'th') {
          cell.properties ??= {};
          cell.properties.scope ||= inHead ? 'col' : first ? 'row' : 'col';
        }
        first = false;
      }
    }
  }
}
