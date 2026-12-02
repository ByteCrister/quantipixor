export interface VirtualWindowRange {
  virtualized: boolean;
  startIdx: number;
  endIdx: number;
  offsetY: number;
  totalHeight: number;
}

export interface ComputeVirtualWindowParams {
  totalCount: number;
  itemHeight: number;
  scrollChunk: number;
  chunkRows: number;
  viewportHeight: number;
  overscanRows?: number;
  virtualizeThreshold?: number;
}

/**
 * Converts a raw pixel scroll offset into a quantized chunk index.
 */
export function calcScrollChunk(
  scrollTopPx: number,
  itemHeight: number,
  chunkRows: number,
): number {
  const step = itemHeight * chunkRows;
  if (step <= 0) return 0;
  return Math.floor(Math.max(0, scrollTopPx) / step);
}

/**
 * Computes a chunk-quantized, overscan-buffered virtualized slice.
 * Small/medium datasets render all rows directly in flow without windowing
 * to eliminate unmount/remount flicker during rapid trackpad scrolling.
 */
export function computeVirtualWindow({
  totalCount,
  itemHeight,
  scrollChunk,
  chunkRows,
  viewportHeight,
  overscanRows = 28,
  virtualizeThreshold = 300,
}: ComputeVirtualWindowParams): VirtualWindowRange {
  const totalHeight = totalCount * itemHeight;
  if (totalCount <= virtualizeThreshold) {
    return {
      virtualized: false,
      startIdx: 0,
      endIdx: totalCount,
      offsetY: 0,
      totalHeight,
    };
  }

  const firstVisible = Math.max(0, scrollChunk * chunkRows);
  const rawStart = Math.max(0, firstVisible - overscanRows);
  const startIdx =
    firstVisible <= overscanRows
      ? 0
      : Math.floor(rawStart / chunkRows) * chunkRows;

  const visibleCount = Math.ceil(Math.max(200, viewportHeight) / itemHeight);
  const rawEnd = firstVisible + visibleCount + overscanRows;
  const endIdx = Math.min(
    totalCount,
    Math.ceil(rawEnd / chunkRows) * chunkRows,
  );

  return {
    virtualized: true,
    startIdx,
    endIdx,
    offsetY: startIdx * itemHeight,
    totalHeight,
  };
}
