// The pages of a document as the user arranges them: order, extra rotation
// and deleted pages, as a list of `PageSpec` (each one points to a page of the
// source document). Shared by the pages tool and the editor's "Pages" view.
import type { PageSpec } from "./ops";

/** Every page, in its order, without extra rotation. */
export const identityLayout = (count: number): PageSpec[] =>
  Array.from({ length: count }, (_, index) => ({ index, rotation: 0 }));

/** Moves the page at position `from` to position `to` (unchanged when `to` is out of range). */
export function movePage(layout: readonly PageSpec[], from: number, to: number): PageSpec[] {
  if (to < 0 || to >= layout.length || from === to) return [...layout];
  const next = [...layout];
  const [spec] = next.splice(from, 1);
  next.splice(to, 0, spec!);
  return next;
}

/** Turns the page at position `at` 90° clockwise. */
export const rotatePage = (layout: readonly PageSpec[], at: number): PageSpec[] =>
  layout.map((spec, i) => (i === at ? { ...spec, rotation: ((spec.rotation + 90) % 360) as PageSpec["rotation"] } : spec));

/** Removes the page at position `at`; the last page is never removed. */
export const removePage = (layout: readonly PageSpec[], at: number): PageSpec[] =>
  layout.length <= 1 ? [...layout] : layout.filter((_, i) => i !== at);

/** Whether the layout leaves the document as it is. */
export const isIdentityLayout = (layout: readonly PageSpec[], count: number) =>
  layout.length === count && layout.every((spec, i) => spec.index === i && spec.rotation === 0);

/** Where a source page ends up (0-based), or -1 when it was deleted. */
export const positionOf = (layout: readonly PageSpec[], index: number) => layout.findIndex((spec) => spec.index === index);

/**
 * Edits keep the source page they were made on (`page`), so reordering or
 * rotating never moves them: they are applied to the source document first and
 * the layout afterwards. Only the edits of deleted pages are left out.
 */
export function itemsInLayout<T extends { page: number }>(items: readonly T[], layout: readonly PageSpec[]): T[] {
  const kept = new Set(layout.map((spec) => spec.index));
  return items.filter((item) => kept.has(item.page));
}

/** Source pages with edits that the layout deletes. */
export function deletedEditedPages(items: readonly { page: number }[], layout: readonly PageSpec[]): number[] {
  const kept = new Set(layout.map((spec) => spec.index));
  return [...new Set(items.map((item) => item.page))].filter((page) => !kept.has(page)).sort((a, b) => a - b);
}
