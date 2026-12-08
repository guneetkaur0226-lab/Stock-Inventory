import { norm, squish } from './text.js';

/**
 * Multi-word search. Every word typed must appear in the item's name, part no., brand or
 * model (any order). "carbon brush kirloskar" works. Part numbers also match without
 * dashes/spaces ("rb66" finds "RB-66"), and a word like "O/M" must match as "O/M"
 * (it no longer matches "N/M").
 */
export function makeHaystack(...fields) {
  const text = fields.filter(Boolean).join(' ');
  return { n: norm(text), s: squish(text) };
}

export function matchesQuery(hay, query) {
  const tokens = String(query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  const padded = ` ${hay.n} `;
  return tokens.every((t) => {
    const p = norm(t);
    if (!p) return true;
    // "o/m" or "rb-66": the parts must sit next to each other, so "O/M" no longer matches "N/M"
    if (p.includes(' ')) return padded.includes(` ${p}`);
    // very short words ("4", "4r", "o") only at the START of a word, not anywhere inside one
    if (p.length <= 2) return padded.includes(` ${p}`);
    // longer words anywhere; "rb66" also finds "RB-66"
    return hay.n.includes(p) || hay.s.includes(squish(t));
  });
}

/** Filters + ranks items (name-starts-with first). */
export function searchItems(items, query) {
  const q = norm(query);
  if (!q) return items;
  const out = [];
  for (const it of items) {
    if (!it._hay) it._hay = makeHaystack(it.name, it.partNo, it.brand, it.model);
    if (matchesQuery(it._hay, query)) {
      const nm = norm(it.name);
      const rank = nm.startsWith(q) || squish(it.partNo) === squish(q) ? 0 : nm.includes(q) ? 1 : 2; // closest names first
      out.push([rank, it]);
    }
  }
  out.sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name));
  return out.map((x) => x[1]);
}
