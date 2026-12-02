const dimension = (value) => Number.isInteger(value) && value >= 1 && value <= 5 ? value : 3;

/** @param {any} [raw] @returns {{mode: "grid"|"list", columns: number, rows: number}} */
export function normalizeLayout(raw) {
  return {
    mode: raw?.mode === "list" ? "list" : "grid",
    columns: dimension(raw?.columns),
    rows: raw?.mode === "list" && Number.isInteger(raw?.rows) && raw.rows >= 1 && raw.rows <= 50 ? raw.rows : dimension(raw?.rows),
  };
}

/** One-based pagination. List capacity uses rows only; grids use columns times rows.
 * @template T
 * @param {ReadonlyArray<T>} items
 * @param {number} [page]
 * @param {unknown} [layout]
 * @returns {{items: T[], page: number, pages: number, capacity: number}}
 */
export function paginateItems(items, page = 1, layout) {
  const normalized = normalizeLayout(layout);
  const capacity = normalized.mode === "list" ? normalized.rows : normalized.columns * normalized.rows;
  const pages = Math.max(1, Math.ceil(items.length / capacity));
  const requested = typeof page === "number" && Number.isFinite(page) ? Math.floor(page) : 1;
  const current = Math.max(1, Math.min(pages, requested));
  return { items: items.slice((current - 1) * capacity, current * capacity), page: current, pages, capacity };
}
