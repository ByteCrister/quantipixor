import Link from "next/link";
import type React from "react";
import { ChevronDown, FileCheck2, SlidersHorizontal } from "lucide-react";
import {
  FadeInUp,
  HoverLift,
  StaggerContainer,
  StaggerItem,
} from "@/components/global/MotionUiWrappers";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ToolFaqItem } from "@/utils/image/shared/seoJsonLd";

export interface WorkflowStepItem {
  readonly step: string;
  readonly title: string;
  readonly description: string;
}

export interface CapabilityCardItem {
  readonly title: string;
  readonly badge: string;
  readonly summary: string;
}

export interface GuaranteeCardItem {
  readonly icon: React.ComponentType<{ className?: string }>;
  readonly title: string;
  readonly description: string;
}

export interface RelatedToolLink {
  readonly label: string;
  readonly href: string;
}

export interface ToolSeoSectionProps {
  idPrefix: string;
  workflowBadge?: string;
  workflowHeading: string;
  workflowDescription: string;
  workflowSteps: readonly WorkflowStepItem[];
  capabilitiesBadge?: string;
  capabilitiesHeading: string;
  capabilitiesDescription: string;
  capabilities: readonly CapabilityCardItem[];
  capabilitiesActionLink?: RelatedToolLink;
  acceptedFormatsLabel?: string;
  acceptedFormatsText?: string;
  guaranteesBadge?: string;
  guaranteesHeading: string;
  guarantees: readonly GuaranteeCardItem[];
  calloutPrompt?: string;
  relatedLinks?: readonly RelatedToolLink[];
  faqs: readonly ToolFaqItem[];
}

/**
 * Server Component rendering crawlable SEO workflows, technical capabilities,
 * supported format notes, related tool links, and accessible `<details>` FAQs.
 * Animations use `MotionUiWrappers` so raw SSR HTML never hides text with `opacity: 0`.
 */
export function ToolSeoSection({
  idPrefix,
  workflowBadge = "Workflow",
  workflowHeading,
  workflowDescription,
  workflowSteps,
  capabilitiesBadge = "Technical architecture",
  capabilitiesHeading,
  capabilitiesDescription,
  capabilities,
  capabilitiesActionLink,
  acceptedFormatsLabel,
  acceptedFormatsText,
  guaranteesBadge = "Quality & privacy",
  guaranteesHeading,
  guarantees,
  calloutPrompt,
  relatedLinks = [],
  faqs,
}: ToolSeoSectionProps) {
  const workflowHeadingId = `${idPrefix}-workflow-heading`;
  const capabilitiesHeadingId = `${idPrefix}-capabilities-heading`;
  const guaranteesHeadingId = `${idPrefix}-guarantees-heading`;
  const faqHeadingId = `${idPrefix}-faq-heading`;

  return (
    <div className="mt-16 space-y-14 border-t border-black/8 pt-12 dark:border-white/10">
      {/* ── Workflow ──────────────────────────────────────────────────── */}
      <section aria-labelledby={workflowHeadingId}>
        <FadeInUp
          yOffset={16}
          duration={0.45}
          viewport={{ once: true, margin: "-40px" }}
          className="mb-6 max-w-2xl"
        >
          <Badge
            variant="default"
            className="font-mono text-[10px] tracking-[0.16em]"
          >
            {workflowBadge}
          </Badge>
          <h2
            id={workflowHeadingId}
            className="mt-3 text-2xl font-bold tracking-tight text-[#141414] dark:text-white md:text-3xl"
          >
            {workflowHeading}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#141414]/70 dark:text-white/65">
            {workflowDescription}
          </p>
        </FadeInUp>

        <StaggerContainer
          as="ol"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          staggerDelay={0.06}
          viewport={{ once: true, margin: "-40px" }}
        >
          {workflowSteps.map((item) => (
            <StaggerItem as="li" key={item.step} className="list-none">
              <HoverLift y={-3} className="h-full">
                <Card className="h-full border-black/6 transition-[border-color,box-shadow] duration-200 hover:border-[#1856FF]/35 hover:shadow-[0_10px_28px_-10px_rgba(24,86,255,0.22)] dark:border-white/10 dark:hover:border-[#1856FF]/40">
                  <CardHeader className="pb-2">
                    <span className="font-mono text-xs font-bold tracking-widest text-[#1856FF]">
                      STEP {item.step}
                    </span>
                    <CardTitle className="text-base">{item.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm leading-relaxed text-[#141414]/70 dark:text-white/65">
                      {item.description}
                    </p>
                  </CardContent>
                </Card>
              </HoverLift>
            </StaggerItem>
          ))}
        </StaggerContainer>
      </section>

      {/* ── Capabilities / Formats ────────────────────────────────────── */}
      <section aria-labelledby={capabilitiesHeadingId}>
        <FadeInUp
          yOffset={16}
          duration={0.45}
          viewport={{ once: true, margin: "-40px" }}
          className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
        >
          <div className="max-w-2xl">
            <Badge
              variant="secondary"
              className="font-mono text-[10px] tracking-[0.16em]"
            >
              {capabilitiesBadge}
            </Badge>
            <h2
              id={capabilitiesHeadingId}
              className="mt-3 text-2xl font-bold tracking-tight text-[#141414] dark:text-white md:text-3xl"
            >
              {capabilitiesHeading}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#141414]/70 dark:text-white/65">
              {capabilitiesDescription}
            </p>
          </div>
          {capabilitiesActionLink && (
            <Link
              href={capabilitiesActionLink.href}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1856FF] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50"
            >
              {capabilitiesActionLink.label}
            </Link>
          )}
        </FadeInUp>

        <StaggerContainer
          as="ul"
          className="grid gap-4 md:grid-cols-2 lg:grid-cols-3"
          staggerDelay={0.05}
          viewport={{ once: true, margin: "-40px" }}
        >
          {capabilities.map((item) => (
            <StaggerItem as="li" key={item.title} className="list-none">
              <HoverLift y={-3} className="h-full">
                <Card className="h-full border-black/6 transition-[border-color,box-shadow] duration-200 hover:border-[#1856FF]/35 hover:shadow-[0_10px_28px_-10px_rgba(24,86,255,0.22)] dark:border-white/10 dark:hover:border-[#1856FF]/40">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-base">{item.title}</CardTitle>
                      <Badge
                        variant="outline"
                        className="shrink-0 font-mono text-[10px]"
                      >
                        {item.badge}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm leading-relaxed text-[#141414]/70 dark:text-white/65">
                      {item.summary}
                    </p>
                  </CardContent>
                </Card>
              </HoverLift>
            </StaggerItem>
          ))}
        </StaggerContainer>

        {acceptedFormatsLabel && acceptedFormatsText && (
          <FadeInUp
            yOffset={10}
            duration={0.4}
            className="mt-6 rounded-2xl border border-black/8 bg-[color-mix(in_srgb,var(--surface)_88%,transparent)] p-4 dark:border-white/10"
          >
            <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#3A344E]/80 dark:text-white/60">
              <FileCheck2
                className="size-4 text-[#1856FF]"
                aria-hidden="true"
              />
              {acceptedFormatsLabel}
            </p>
            <p className="font-mono text-xs leading-relaxed text-[#141414]/75 dark:text-white/70">
              {acceptedFormatsText}
            </p>
          </FadeInUp>
        )}
      </section>

      {/* ── Guarantees & Related Tools ────────────────────────────────── */}
      <section aria-labelledby={guaranteesHeadingId}>
        <FadeInUp
          yOffset={16}
          duration={0.45}
          viewport={{ once: true, margin: "-40px" }}
          className="mb-6 max-w-2xl"
        >
          <Badge
            variant="success"
            className="font-mono text-[10px] tracking-[0.16em]"
          >
            {guaranteesBadge}
          </Badge>
          <h2
            id={guaranteesHeadingId}
            className="mt-3 text-2xl font-bold tracking-tight text-[#141414] dark:text-white md:text-3xl"
          >
            {guaranteesHeading}
          </h2>
        </FadeInUp>

        <StaggerContainer
          as="ul"
          className="grid gap-4 sm:grid-cols-2"
          staggerDelay={0.05}
          viewport={{ once: true, margin: "-40px" }}
        >
          {guarantees.map((item) => {
            const Icon = item.icon;
            return (
              <StaggerItem as="li" key={item.title} className="list-none">
                <Card className="h-full border-black/6 transition-[border-color,box-shadow] duration-200 hover:border-[#1856FF]/35 hover:shadow-[0_10px_28px_-10px_rgba(24,86,255,0.22)] dark:border-white/10 dark:hover:border-[#1856FF]/40">
                  <CardContent className="flex gap-4 p-5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#1856FF]/10 text-[#1856FF]">
                      <Icon className="size-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-[#141414] dark:text-white">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-sm leading-relaxed text-[#141414]/70 dark:text-white/65">
                        {item.description}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </StaggerItem>
            );
          })}
        </StaggerContainer>

        {calloutPrompt && relatedLinks.length > 0 && (
          <FadeInUp
            yOffset={10}
            duration={0.4}
            className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#1856FF]/20 bg-[#1856FF]/6 px-5 py-4 text-sm"
          >
            <p className="flex items-center gap-2 text-[#141414]/80 dark:text-white/80">
              <SlidersHorizontal
                className="size-4 shrink-0 text-[#1856FF]"
                aria-hidden="true"
              />
              <span>{calloutPrompt}</span>
            </p>
            <div className="flex flex-wrap gap-4 font-semibold">
              {relatedLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="text-[#1856FF] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50"
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </FadeInUp>
        )}
      </section>

      {/* ── FAQ ───────────────────────────────────────────────────────── */}
      <section aria-labelledby={faqHeadingId}>
        <FadeInUp
          yOffset={14}
          duration={0.45}
          viewport={{ once: true, margin: "-40px" }}
          className="mb-6 max-w-2xl"
        >
          <Badge
            variant="outline"
            className="font-mono text-[10px] tracking-[0.16em]"
          >
            FAQ
          </Badge>
          <h2
            id={faqHeadingId}
            className="mt-3 text-2xl font-bold tracking-tight text-[#141414] dark:text-white md:text-3xl"
          >
            Frequently asked questions
          </h2>
        </FadeInUp>

        <div className="space-y-3">
          {faqs.map((faq) => (
            <details
              key={faq.q}
              className="qx-faq-details group rounded-2xl border border-black/8 bg-[color-mix(in_srgb,var(--surface)_88%,transparent)] px-5 py-4 transition-colors open:border-[#1856FF]/30 dark:border-white/10"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-[#141414] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] dark:text-white [&::-webkit-details-marker]:hidden">
                <span>{faq.q}</span>
                <ChevronDown
                  className="size-4 shrink-0 text-[#3A344E]/70 transition-transform duration-200 group-open:rotate-180 dark:text-white/60"
                  aria-hidden="true"
                />
              </summary>
              <p className="mt-3 border-t border-black/6 pt-3 text-sm leading-relaxed text-[#141414]/75 dark:border-white/10 dark:text-white/70">
                {faq.a}
              </p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
