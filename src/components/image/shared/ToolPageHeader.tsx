import type React from "react";
import { CheckCircle2 } from "lucide-react";
import { AnimateOnMount } from "@/components/global/MotionUiWrappers";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface HeaderStatusBadge {
  label: string;
  variant?: "default" | "secondary" | "success" | "warning" | "outline";
  showCheckIcon?: boolean;
  mono?: boolean;
}

export interface ToolPageHeaderProps {
  categoryLabel: string;
  titleLeading: string;
  titleAccent: string;
  description: string;
  badges?: readonly HeaderStatusBadge[];
  formatChips?: readonly string[];
  className?: string;
}

/**
 * Server-rendered page header for image tool routes.
 * Renders semantic `<h1>`, description, badges, and format chips directly in SSR
 * HTML with zero `opacity: 0` inline styles, enhanced progressively via `AnimateOnMount`.
 */
export function ToolPageHeader({
  categoryLabel,
  titleLeading,
  titleAccent,
  description,
  badges = [],
  formatChips = [],
  className,
}: ToolPageHeaderProps) {
  return (
    <div className={cn("mb-8", className)}>
      <AnimateOnMount
        as="header"
        index={0}
        duration={0.45}
        yOffset={10}
        className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
      >
        <div>
          <Badge
            variant="secondary"
            className="font-mono text-[10px] tracking-[0.16em]"
          >
            {categoryLabel}
          </Badge>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#141414] dark:text-white md:text-4xl">
            {titleLeading}{" "}
            <span className="bg-linear-to-r from-[#1856FF] to-[#3A344E] bg-clip-text text-transparent dark:from-[#a5c4ff] dark:to-white/90">
              {titleAccent}
            </span>
          </h1>
          <p className="mt-2 max-w-2xl text-[#141414]/70 dark:text-white/65">
            {description}
          </p>
        </div>

        {badges.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {badges.map((badge) => (
              <Badge
                key={badge.label}
                variant={badge.variant ?? "outline"}
                className={cn(
                  badge.showCheckIcon && "gap-1.5",
                  badge.mono && "font-mono text-[10px]",
                )}
              >
                {badge.showCheckIcon && (
                  <CheckCircle2 className="size-3" aria-hidden="true" />
                )}
                {badge.label}
              </Badge>
            ))}
          </div>
        )}
      </AnimateOnMount>

      {formatChips.length > 0 && (
        <AnimateOnMount
          as="ul"
          index={1}
          duration={0.45}
          yOffset={8}
          className="mt-6 flex list-none flex-wrap gap-2"
          aria-label="Supported formats and capabilities"
        >
          {formatChips.map((chip) => (
            <li key={chip}>
              <Badge variant="secondary" className="font-normal">
                {chip}
              </Badge>
            </li>
          ))}
        </AnimateOnMount>
      )}
    </div>
  );
}
