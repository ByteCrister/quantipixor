/**
 * Generates compact pagination button items with `"..."` gaps.
 */
export function buildPaginationPages(
  current: number,
  total: number,
  delta = 2,
): (number | "...")[] {
  if (total <= 1) return total === 1 ? [1] : [];
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);

  const range: number[] = [];
  for (
    let i = Math.max(2, current - delta);
    i <= Math.min(total - 1, current + delta);
    i++
  ) {
    range.push(i);
  }

  const pages: (number | "...")[] = [1];
  if (range[0] !== undefined && range[0] > 2) pages.push("...");
  pages.push(...range);
  if (
    range[range.length - 1] !== undefined &&
    range[range.length - 1]! < total - 1
  ) {
    pages.push("...");
  }
  pages.push(total);
  return pages;
}
