"use client";

import { MAX_TOTAL_IMAGES } from "@/const/imageCompressorLimits.const";
import { useConfig, useImages } from "@/hooks/useImageCompressor";
import { Badge } from "@/components/ui/badge";

export function QueueHeaderBadges() {
  const images = useImages();
  const config = useConfig();
  const queueIsFull = images.length >= MAX_TOTAL_IMAGES;

  return (
    <>
      <Badge variant="outline" className="font-mono text-[10px]">
        Max {config.maxFileSizeMB} MB / file
      </Badge>
      <Badge
        variant={queueIsFull ? "warning" : "secondary"}
        className="font-mono text-[10px]"
      >
        Queue {images.length}/{MAX_TOTAL_IMAGES}
      </Badge>
    </>
  );
}
