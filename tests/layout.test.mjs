import test from "node:test";
import assert from "node:assert/strict";
import { normalizeLayout, paginateItems } from "../src/layout.mjs";

test("layout defaults safely normalize modes and each bounded integer dimension", () => {
  assert.deepEqual(normalizeLayout(), { mode: "grid", columns: 3, rows: 3 });
  assert.deepEqual(normalizeLayout({ mode: "list", columns: 5, rows: 1 }), { mode: "list", columns: 5, rows: 1 });
  for (const invalid of [0, 6, -1, 2.5, NaN, Infinity, "4", null]) {
    assert.deepEqual(normalizeLayout({ mode: "bad", columns: invalid, rows: 2 }), { mode: "grid", columns: 3, rows: 2 });
    assert.deepEqual(normalizeLayout({ mode: "list", columns: 2, rows: invalid }), { mode: "list", columns: 2, rows: invalid === 6 ? 6 : 3 });
  }
});

test("all records remain accessible across every rectangle and either presentation mode", () => {
  const records = Array.from({ length: 73 }, (_, id) => ({ id }));
  for (const mode of ["grid", "list"]) for (let columns = 1; columns <= 5; columns++) for (let rows = 1; rows <= 5; rows++) {
    const layout = { mode, columns, rows };
    const first = paginateItems(records, 1, layout);
    assert.equal(first.capacity, mode === "list" ? rows : columns * rows);
    assert.equal(first.pages, Math.ceil(records.length / first.capacity));
    const collected = Array.from({ length: first.pages }, (_, index) => paginateItems(records, index + 1, layout).items).flat();
    assert.deepEqual(collected, records);
    assert.equal(new Set(collected).size, records.length);
  }
});

test("pagination clamps invalid and stale pages without mutating records", () => {
  const records = Object.freeze(Array.from({ length: 12 }, (_, id) => id));
  assert.deepEqual(paginateItems(records, 500, { columns: 3, rows: 3 }), { items: [9, 10, 11], page: 2, pages: 2, capacity: 9 });
  for (const page of [0, -1, NaN, Infinity, undefined, "2"]) assert.equal(paginateItems(records, page).page, 1);
  assert.equal(paginateItems(records, 1.8).page, 1);
  assert.deepEqual(paginateItems([], 8, { mode: "list", columns: 5, rows: 5 }), { items: [], page: 1, pages: 1, capacity: 5 });
  assert.equal(paginateItems(records, 1, { columns: 900, rows: 900 }).capacity, 9);
});

test('list pagination ignores grid columns and persists larger row counts',()=>{const records=Array.from({length:60},(_,id)=>id);const layout=normalizeLayout({mode:'list',columns:5,rows:20});assert.equal(layout.rows,20);assert.equal(paginateItems(records,2,layout).capacity,20);assert.deepEqual(paginateItems(records,2,layout).items,records.slice(20,40));assert.equal(normalizeLayout({mode:'grid',rows:20}).rows,3);});
