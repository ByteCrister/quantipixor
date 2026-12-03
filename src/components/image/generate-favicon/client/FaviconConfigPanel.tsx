"use client";

import type React from "react";
import { useId, useState } from "react";
import { Plus, Settings2, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  normalizeHexColor,
  normalizePathPrefix,
  resolveFaviconPackagePlan,
  type FaviconPackageConfig,
  type FaviconPresetProfile,
  type WebManifestDisplay,
} from "@/utils/image/favicons/faviconPipeline";

interface FaviconConfigPanelProps {
  config: FaviconPackageConfig;
  hasSvgSource: boolean;
  disabled?: boolean;
  onChange: React.Dispatch<React.SetStateAction<FaviconPackageConfig>>;
}

const PRESET_OPTIONS: ReadonlyArray<{
  id: FaviconPresetProfile;
  label: string;
  badge: string;
  summary: string;
}> = [
  {
    id: "complete",
    label: "Complete Bundle",
    badge: "Default",
    summary: "ICO, PNG 16–128, Apple 180, Android 192/512, Windows Tile, Manifest & HTML",
  },
  {
    id: "modern",
    label: "Modern Minimal",
    badge: "Lean",
    summary: "ICO, PNG 32, SVG (if SVG), Apple 180, Android 192/512 & Manifest",
  },
  {
    id: "custom",
    label: "Custom Pack",
    badge: "Flexible",
    summary: "Pick individual sizes, Windows tile, ICO frames, and custom PNGs",
  },
];

const STANDARD_PNG_CHOICES = [16, 32, 48, 64, 128] as const;
const QUICK_CUSTOM_SIZES = [96, 144, 256, 384] as const;

export function FaviconConfigPanel({
  config,
  hasSvgSource,
  disabled = false,
  onChange,
}: FaviconConfigPanelProps) {
  const appNameId = useId();
  const shortNameId = useId();
  const themeColorId = useId();
  const manifestBgId = useId();
  const displayModeId = useId();
  const pathPrefixId = useId();
  const customSizeId = useId();
  const customSizeErrId = useId();

  const [customSizeDraft, setCustomSizeDraft] = useState("");
  const [customSizeError, setCustomSizeError] = useState<string | null>(null);

  const plan = resolveFaviconPackagePlan(config, hasSvgSource);

  const updateConfig = (
    updater: (prev: FaviconPackageConfig) => FaviconPackageConfig,
  ) => {
    onChange((prev) => updater(prev));
  };

  const toggleStandardPng = (size: number) => {
    updateConfig((prev) => {
      const exists = prev.pngSizes.includes(size);
      const next = exists
        ? prev.pngSizes.filter((s) => s !== size)
        : [...prev.pngSizes, size].sort((a, b) => a - b);
      return { ...prev, pngSizes: next };
    });
  };

  const addCustomSize = (rawValue?: number) => {
    const parsed =
      typeof rawValue === "number"
        ? rawValue
        : Number.parseInt(customSizeDraft.trim(), 10);

    if (!Number.isFinite(parsed) || parsed < 8 || parsed > 1024) {
      setCustomSizeError("Enter a square dimension between 8 and 1024 px.");
      return;
    }

    setCustomSizeError(null);
    setCustomSizeDraft("");
    updateConfig((prev) => {
      if (prev.customSizes.includes(parsed)) return prev;
      return {
        ...prev,
        customSizes: [...prev.customSizes, parsed].sort((a, b) => a - b),
      };
    });
  };

  const removeCustomSize = (size: number) => {
    updateConfig((prev) => ({
      ...prev,
      customSizes: prev.customSizes.filter((s) => s !== size),
    }));
  };

  const estimatedTotalFiles =
    (plan.icoSizes.length > 0 ? 1 : 0) +
    plan.standardPngSizes.length +
    plan.customPngSizes.length +
    (plan.includeAppleTouch ? 1 : 0) +
    (plan.includeAndroid192 ? 1 : 0) +
    (plan.includeAndroid512 ? 1 : 0) +
    (plan.includeMaskable512 ? 1 : 0) +
    (plan.includeMsTile ? 2 : 0) + // mstile + browserconfig.xml
    (plan.includeSvg ? 1 : 0) +
    2; // site.webmanifest + favicon-html-snippet.html

  return (
    <Card className="border-black/8 dark:border-white/12">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-semibold">
          <Settings2 className="size-4 text-[#1856FF]" aria-hidden="true" />
          Package &amp; manifest configuration
        </CardTitle>
        <Badge variant="outline" className="font-mono text-[10px]">
          {estimatedTotalFiles} files in bundle
        </Badge>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Package Preset Profile */}
        <fieldset disabled={disabled} className="space-y-2">
          <legend className="text-xs font-semibold text-[#141414] dark:text-white">
            Output profile
          </legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {PRESET_OPTIONS.map((opt) => {
              const active = config.preset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    updateConfig((prev) => ({ ...prev, preset: opt.id }))
                  }
                  aria-pressed={active}
                  className={cn(
                    "flex flex-col justify-between rounded-xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
                    active
                      ? "border-[#1856FF] bg-[#1856FF]/8 dark:bg-[#1856FF]/18"
                      : "border-black/10 hover:border-[#1856FF]/35 dark:border-white/12 dark:hover:border-white/25",
                  )}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-[#141414] dark:text-white">
                      {opt.label}
                    </span>
                    <span className="font-mono text-[10px] uppercase text-[#1856FF] dark:text-[#a5c4ff]">
                      {opt.badge}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[#141414]/65 dark:text-white/60">
                    {opt.summary}
                  </p>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Custom mode size toggles */}
        {config.preset === "custom" && (
          <div className="space-y-3 rounded-2xl border border-black/8 bg-black/[0.02] p-3.5 dark:border-white/10 dark:bg-white/[0.03]">
            <fieldset disabled={disabled} className="space-y-2">
              <legend className="text-xs font-semibold text-[#141414] dark:text-white">
                Standard PNG sizes
              </legend>
              <div className="flex flex-wrap gap-1.5">
                {STANDARD_PNG_CHOICES.map((size) => {
                  const active = config.pngSizes.includes(size);
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => toggleStandardPng(size)}
                      aria-pressed={active}
                      className={cn(
                        "min-h-8 rounded-full border px-3 py-1 font-mono text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]",
                        active
                          ? "border-[#1856FF] bg-[#1856FF] text-white"
                          : "border-black/12 text-[#141414]/75 hover:border-[#1856FF]/45 dark:border-white/15 dark:text-white/75",
                      )}
                    >
                      {size}×{size}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="grid gap-2 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#141414]/85 dark:text-white/85">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={config.includeIco}
                  onChange={(e) =>
                    updateConfig((prev) => ({
                      ...prev,
                      includeIco: e.target.checked,
                    }))
                  }
                  className="size-4 rounded accent-[#1856FF]"
                />
                <span>Multi-res favicon.ico</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#141414]/85 dark:text-white/85">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={config.includeAppleTouchIcon}
                  onChange={(e) =>
                    updateConfig((prev) => ({
                      ...prev,
                      includeAppleTouchIcon: e.target.checked,
                    }))
                  }
                  className="size-4 rounded accent-[#1856FF]"
                />
                <span>Apple Touch (180×180)</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#141414]/85 dark:text-white/85">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={config.includeAndroidChromeIcons}
                  onChange={(e) =>
                    updateConfig((prev) => ({
                      ...prev,
                      includeAndroidChromeIcons: e.target.checked,
                    }))
                  }
                  className="size-4 rounded accent-[#1856FF]"
                />
                <span>Android Chrome (192 &amp; 512)</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#141414]/85 dark:text-white/85">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={config.includeMsTile}
                  onChange={(e) =>
                    updateConfig((prev) => ({
                      ...prev,
                      includeMsTile: e.target.checked,
                    }))
                  }
                  className="size-4 rounded accent-[#1856FF]"
                />
                <span>Windows tile &amp; browserconfig</span>
              </label>

              {hasSvgSource && (
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[#141414]/85 dark:text-white/85">
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={config.includeSvg}
                    onChange={(e) =>
                      updateConfig((prev) => ({
                        ...prev,
                        includeSvg: e.target.checked,
                      }))
                    }
                    className="size-4 rounded accent-[#1856FF]"
                  />
                  <span>Vector favicon.svg</span>
                </label>
              )}
            </div>
          </div>
        )}

        {/* Shared Platform Options & Custom PNG Sizes */}
        <div className="space-y-3 border-t border-black/6 pt-4 dark:border-white/10">
          <div className="grid gap-2.5 sm:grid-cols-2">
            {config.includeIco && config.preset !== "modern" && (
              <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-black/8 bg-black/[0.02] p-2.5 text-xs dark:border-white/10 dark:bg-white/[0.03]">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={config.icoExtendedSizes}
                  onChange={(e) =>
                    updateConfig((prev) => ({
                      ...prev,
                      icoExtendedSizes: e.target.checked,
                    }))
                  }
                  className="mt-0.5 size-4 rounded accent-[#1856FF]"
                />
                <span>
                  <strong className="block font-semibold text-[#141414] dark:text-white">
                    Extended .ico frames (64–256px)
                  </strong>
                  <span className="text-[11px] text-[#141414]/65 dark:text-white/60">
                    Uncheck for compact 16/32/48px web-only .ico
                  </span>
                </span>
              </label>
            )}

            <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-black/8 bg-black/[0.02] p-2.5 text-xs dark:border-white/10 dark:bg-white/[0.03]">
              <input
                type="checkbox"
                disabled={disabled}
                checked={config.includeMaskableIcon}
                onChange={(e) =>
                  updateConfig((prev) => ({
                    ...prev,
                    includeMaskableIcon: e.target.checked,
                  }))
                }
                className="mt-0.5 size-4 rounded accent-[#1856FF]"
              />
              <span>
                <strong className="block font-semibold text-[#141414] dark:text-white">
                  Maskable PWA icon (512×512)
                </strong>
                <span className="text-[11px] text-[#141414]/65 dark:text-white/60">
                  Adds safe-zone padded icon for Android adaptive shapes
                </span>
              </span>
            </label>
          </div>

          {/* Custom PNG Dimensions */}
          <div className="space-y-2">
            <label
              htmlFor={customSizeId}
              className="block text-xs font-semibold text-[#141414] dark:text-white"
            >
              Add custom PNG icon size (8–1024 px)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id={customSizeId}
                type="text"
                inputMode="numeric"
                disabled={disabled}
                value={customSizeDraft}
                placeholder="e.g. 96"
                aria-invalid={Boolean(customSizeError)}
                aria-describedby={customSizeError ? customSizeErrId : undefined}
                onChange={(e) => {
                  setCustomSizeDraft(e.target.value.replace(/[^0-9]/g, ""));
                  if (customSizeError) setCustomSizeError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustomSize();
                  }
                }}
                className="min-h-9 w-28 rounded-xl border border-black/12 bg-white px-3 py-1.5 font-mono text-base sm:text-xs text-[#141414] outline-none focus:border-[#1856FF] focus:ring-2 focus:ring-[#1856FF]/25 dark:border-white/15 dark:bg-white/5 dark:text-white"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled || !customSizeDraft}
                onClick={() => addCustomSize()}
                className="min-h-9"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Add size
              </Button>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_CUSTOM_SIZES.filter(
                  (s) => !config.customSizes.includes(s),
                ).map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={disabled}
                    onClick={() => addCustomSize(s)}
                    className="min-h-7 rounded-full border border-black/10 px-2.5 py-0.5 font-mono text-[11px] text-[#141414]/70 transition hover:border-[#1856FF]/40 hover:text-[#1856FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF] dark:border-white/15 dark:text-white/70"
                  >
                    +{s}×{s}
                  </button>
                ))}
              </div>
            </div>

            {customSizeError && (
              <p id={customSizeErrId} role="alert" className="text-xs text-[#EA2143]">
                {customSizeError}
              </p>
            )}

            {config.customSizes.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {config.customSizes.map((s) => (
                  <span
                    key={s}
                    className="inline-flex items-center gap-1 rounded-full border border-[#1856FF]/30 bg-[#1856FF]/10 px-2.5 py-0.5 font-mono text-xs text-[#1856FF] dark:text-[#a5c4ff]"
                  >
                    {s}×{s}
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => removeCustomSize(s)}
                      aria-label={`Remove ${s}x${s} custom size`}
                      className="rounded-full p-0.5 hover:bg-[#1856FF]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]"
                    >
                      <X className="size-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Manifest & Deployment Fields */}
        <div className="grid gap-4 border-t border-black/6 pt-4 dark:border-white/10 sm:grid-cols-2">
          <div>
            <label
              htmlFor={appNameId}
              className="mb-1.5 block text-xs font-semibold text-[#141414] dark:text-white"
            >
              App name (site.webmanifest)
            </label>
            <input
              id={appNameId}
              type="text"
              disabled={disabled}
              value={config.appName}
              maxLength={60}
              onChange={(e) =>
                updateConfig((prev) => ({ ...prev, appName: e.target.value }))
              }
              placeholder="My App"
              className={cn(
                "w-full rounded-xl border border-black/10 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] px-3 py-2 text-base sm:text-sm text-[#141414] outline-none",
                "focus:border-[#1856FF]/50 focus:ring-2 focus:ring-[#1856FF]/25",
                "dark:border-white/12 dark:bg-white/5 dark:text-white",
              )}
            />
          </div>

          <div>
            <label
              htmlFor={shortNameId}
              className="mb-1.5 block text-xs font-semibold text-[#141414] dark:text-white"
            >
              Short name (Home Screen)
            </label>
            <input
              id={shortNameId}
              type="text"
              disabled={disabled}
              value={config.shortName}
              maxLength={24}
              onChange={(e) =>
                updateConfig((prev) => ({ ...prev, shortName: e.target.value }))
              }
              placeholder={config.appName || "My App"}
              className={cn(
                "w-full rounded-xl border border-black/10 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] px-3 py-2 text-base sm:text-sm text-[#141414] outline-none",
                "focus:border-[#1856FF]/50 focus:ring-2 focus:ring-[#1856FF]/25",
                "dark:border-white/12 dark:bg-white/5 dark:text-white",
              )}
            />
          </div>

          <div>
            <label
              htmlFor={themeColorId}
              className="mb-1.5 block text-xs font-semibold text-[#141414] dark:text-white"
            >
              Theme / tile color
            </label>
            <div className="flex items-center gap-2">
              <input
                id={themeColorId}
                type="color"
                disabled={disabled}
                value={normalizeHexColor(config.themeColor, "#1856FF")}
                onChange={(e) =>
                  updateConfig((prev) => ({
                    ...prev,
                    themeColor: e.target.value,
                  }))
                }
                className="h-9 w-11 cursor-pointer rounded-lg border border-black/15 bg-transparent p-0.5 dark:border-white/20"
              />
              <span className="font-mono text-xs text-[#141414]/80 dark:text-white/75">
                {normalizeHexColor(config.themeColor, "#1856FF")}
              </span>
            </div>
          </div>

          <div>
            <label
              htmlFor={manifestBgId}
              className="mb-1.5 block text-xs font-semibold text-[#141414] dark:text-white"
            >
              PWA splash background
            </label>
            <div className="flex items-center gap-2">
              <input
                id={manifestBgId}
                type="color"
                disabled={disabled}
                value={normalizeHexColor(config.manifestBackgroundColor, "#ffffff")}
                onChange={(e) =>
                  updateConfig((prev) => ({
                    ...prev,
                    manifestBackgroundColor: e.target.value,
                  }))
                }
                className="h-9 w-11 cursor-pointer rounded-lg border border-black/15 bg-transparent p-0.5 dark:border-white/20"
              />
              <span className="font-mono text-xs text-[#141414]/80 dark:text-white/75">
                {normalizeHexColor(config.manifestBackgroundColor, "#ffffff")}
              </span>
            </div>
          </div>

          <div>
            <label
              htmlFor={displayModeId}
              className="mb-1.5 block text-xs font-semibold text-[#141414] dark:text-white"
            >
              Manifest display mode
            </label>
            <select
              id={displayModeId}
              disabled={disabled}
              value={config.manifestDisplay}
              onChange={(e) =>
                updateConfig((prev) => ({
                  ...prev,
                  manifestDisplay: e.target.value as WebManifestDisplay,
                }))
              }
              className={cn(
                "w-full rounded-xl border border-black/10 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] px-3 py-2 text-base sm:text-sm text-[#141414] outline-none",
                "focus:border-[#1856FF]/50 focus:ring-2 focus:ring-[#1856FF]/25",
                "dark:border-white/12 dark:bg-[#15131f] dark:text-white",
              )}
            >
              <option value="standalone">standalone (App-like)</option>
              <option value="minimal-ui">minimal-ui</option>
              <option value="browser">browser</option>
            </select>
          </div>

          <div>
            <label
              htmlFor={pathPrefixId}
              className="mb-1.5 block text-xs font-semibold text-[#141414] dark:text-white"
            >
              Deploy path prefix
            </label>
            <input
              id={pathPrefixId}
              type="text"
              disabled={disabled}
              value={config.pathPrefix}
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
              onChange={(e) =>
                updateConfig((prev) => ({
                  ...prev,
                  pathPrefix: e.target.value,
                }))
              }
              onBlur={() =>
                updateConfig((prev) => ({
                  ...prev,
                  pathPrefix: normalizePathPrefix(prev.pathPrefix),
                }))
              }
              placeholder="/"
              className={cn(
                "w-full rounded-xl border border-black/10 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] px-3 py-2 font-mono text-base sm:text-xs text-[#141414] outline-none",
                "focus:border-[#1856FF]/50 focus:ring-2 focus:ring-[#1856FF]/25",
                "dark:border-white/12 dark:bg-white/5 dark:text-white",
              )}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
