"use client";

export interface DocumentProgressBarProps {
  /** Number 0..100 for determinate progress, or `null` for honest indeterminate state. */
  value: number | null;
  tone?: "primary" | "warning" | "success";
  label: string;
  id?: string;
}

export function DocumentProgressBar({
  value,
  tone = "primary",
  label,
  id,
}: DocumentProgressBarProps) {
  const isDeterminate = value !== null && Number.isFinite(value);
  const clamped = isDeterminate
    ? Math.max(0, Math.min(100, Math.round(value)))
    : undefined;

  return (
    <progress
      id={id}
      className="qx-progress block w-full"
      data-tone={tone}
      aria-label={label}
      max={100}
      {...(clamped !== undefined ? { value: clamped } : {})}
    />
  );
}
