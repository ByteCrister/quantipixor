/**
 * Formats a byte count into a human-readable string using binary (1024-based) units.
 *
 * @param bytes - File size or byte count.
 * @param decimals - Decimal places for values below 10 in KB/MB/GB (default 1).
 * @returns Formatted string such as `"0 B"`, `"1.5 KB"`, `"10 MB"`, or `"—"`.
 */
export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes === 0) return "0 B";

  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"] as const;
  const i = Math.min(
    sizes.length - 1,
    Math.floor(Math.log(bytes) / Math.log(k)),
  );
  const n = bytes / Math.pow(k, i);
  const fixed = n >= 10 || i === 0 ? n.toFixed(0) : n.toFixed(decimals);
  return `${fixed} ${sizes[i]}`;
}
