"use client";

import { LANGUAGES, type LanguageCode } from "@/const/languages.const";
import { Check, Languages } from "lucide-react";
import { cn } from "@/lib/utils";

interface LanguageSelectorProps {
  selectedLangs: LanguageCode[];
  onChange: (langs: LanguageCode[]) => void;
  disabled?: boolean;
}

const LANGUAGE_ENTRIES = Object.entries(LANGUAGES) as [string, LanguageCode][];

export default function LanguageSelector({
  selectedLangs,
  onChange,
  disabled = false,
}: LanguageSelectorProps) {
  const toggleLanguage = (code: LanguageCode) => {
    if (disabled) return;
    const isSelected = selectedLangs.includes(code);
    if (isSelected) {
      // Never allow zero selected languages
      if (selectedLangs.length <= 1) return;
      onChange(selectedLangs.filter((c) => c !== code));
    } else {
      onChange([...selectedLangs, code]);
    }
  };

  return (
    <fieldset disabled={disabled} className="space-y-2.5">
      <legend className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#141414]/65 dark:text-white/65">
        <Languages className="size-3.5 text-[#1856FF]" aria-hidden="true" />
        Document languages (min 1)
      </legend>

      <div className="flex flex-wrap gap-2">
        {LANGUAGE_ENTRIES.map(([label, code]) => {
          const active = selectedLangs.includes(code);
          const isOnlyActive = active && selectedLangs.length === 1;
          return (
            <button
              key={code}
              type="button"
              onClick={() => toggleLanguage(code)}
              disabled={disabled}
              aria-pressed={active}
              title={
                isOnlyActive
                  ? `${label} (at least one language is required)`
                  : `Toggle ${label} (${code})`
              }
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all",
                active
                  ? "border-[#1856FF] bg-[#1856FF] text-white shadow-sm"
                  : "border-[#3A344E]/15 bg-white/80 text-[#141414]/80 hover:border-[#1856FF]/40 dark:border-white/15 dark:bg-white/5 dark:text-white/80 dark:hover:border-white/30",
                disabled && "cursor-not-allowed opacity-60",
              )}
            >
              {active && <Check className="size-3" aria-hidden="true" />}
              <span>{label}</span>
              <span className="font-mono text-[10px] opacity-75">
                {code.toUpperCase()}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
