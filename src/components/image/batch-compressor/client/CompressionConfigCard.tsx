"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Field, inputClass } from "../Field";

export function CompressionConfigCard({
  baseName,
  batchSize,
  quality,
  onBaseNameChange,
  onBatchSizeChange,
  onQualityChange,
}: {
  baseName: string;
  batchSize: number;
  quality: number;
  onBaseNameChange: (name: string) => void;
  onBatchSizeChange: (size: number) => void;
  onQualityChange: (quality: number) => void;
}) {
  return (
    <Card className="mb-6 border-black/6 dark:border-white/10">
      <CardContent className="grid gap-6 p-6 md:grid-cols-3">
        <Field
          label="Base name"
          hint="Prefix in ZIP (e.g. photo → photo-1.jpg)"
          htmlFor="compressor-base-name"
          hintId="compressor-base-name-hint"
        >
          <input
            id="compressor-base-name"
            type="text"
            value={baseName}
            aria-describedby="compressor-base-name-hint"
            onChange={(e) => onBaseNameChange(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field
          label="Images per folder"
          hint="batch-1, batch-2, … (max 1500)"
          htmlFor="compressor-batch-size"
          hintId="compressor-batch-size-hint"
        >
          <input
            id="compressor-batch-size"
            type="number"
            min={1}
            max={1500}
            value={batchSize}
            aria-describedby="compressor-batch-size-hint"
            onChange={(e) =>
              onBatchSizeChange(parseInt(e.target.value, 10) || 1)
            }
            className={inputClass}
          />
        </Field>
        <Field
          label={`Quality — ${Math.round(quality * 100)}%`}
          hint="20% smaller files ↔ 80% higher quality"
          htmlFor="compressor-quality"
          hintId="compressor-quality-hint"
        >
          <input
            id="compressor-quality"
            type="range"
            min={20}
            max={80}
            value={Math.round(quality * 100)}
            aria-describedby="compressor-quality-hint"
            onChange={(e) =>
              onQualityChange(parseInt(e.target.value, 10) / 100)
            }
            className="h-2 w-full cursor-pointer accent-[#1856FF]"
          />
        </Field>
      </CardContent>
    </Card>
  );
}
