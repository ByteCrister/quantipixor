import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Eraser,
  FileText,
  ImageIcon,
  Layers,
  Maximize2,
  Repeat,
} from "lucide-react";
import {
  AnimateOnMount,
  HoverLift,
} from "@/components/global/MotionUiWrappers";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Image Tools",
  description:
    "Explore Quantipixor's privacy-first image tools: batch compressor, format converter, favicon generator, OCR document formatter, AI background remover, and batch resizer.",
  alternates: { canonical: "/image" },
};

const IMAGE_TOOLS = [
  {
    title: "Batch Image Compressor",
    href: "/image/batch-compressor",
    description:
      "Compress JPG, PNG, WebP, AVIF, and SVG images in parallel Web Workers with zero server uploads.",
    icon: Layers,
  },
  {
    title: "Image Converter",
    href: "/image/converter",
    description:
      "Convert between JPEG, PNG, WebP, AVIF, and 24-bit BMP with quality control, crop, and Base64 output.",
    icon: Repeat,
  },
  {
    title: "Favicon Generator",
    href: "/image/generate-favicon",
    description:
      "Crop and build multi-resolution .ico, PNG, Apple Touch Icon, webmanifest, and browserconfig packs locally.",
    icon: ImageIcon,
  },
  {
    title: "OCR Document Formatter",
    href: "/image/ocr-doc-formatter",
    description:
      "Extract structured text, headings, lists, and tables from images and export formatted DOCX or HTML.",
    icon: FileText,
  },
  {
    title: "AI Background Remover",
    href: "/image/remove-bg",
    description:
      "Remove image backgrounds cleanly using on-device WebGPU/WASM AI or cloud BRIA RMBG 2.0.",
    icon: Eraser,
  },
  {
    title: "Image Resizer",
    href: "/image/resizer",
    description:
      "Resize up to 1,500 images at once off the main thread with presets, aspect lock, and ZIP export.",
    icon: Maximize2,
  },
] as const;

export default function ImageSectionPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-10 md:px-6 md:py-14">
      <AnimateOnMount as="header" index={0} duration={0.45} yOffset={10} className="mb-10">
        <Badge
          variant="secondary"
          className="font-mono text-[10px] tracking-[0.16em]"
        >
          Image Suite
        </Badge>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#141414] dark:text-white md:text-4xl">
          Quantipixor{" "}
          <span className="bg-linear-to-r from-[#1856FF] to-[#3A344E] bg-clip-text text-transparent dark:from-[#a5c4ff] dark:to-white/90">
            image tools
          </span>
        </h1>
        <p className="mt-2 max-w-2xl text-foreground/70">
          Browser-local, privacy-first image processing tools engineered for
          speed, visual fidelity, and clean output.
        </p>
      </AnimateOnMount>

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {IMAGE_TOOLS.map((tool, idx) => {
          const Icon = tool.icon;
          return (
            <li key={tool.href} className="list-none">
              <AnimateOnMount
                index={idx + 1}
                staggerStep={0.05}
                duration={0.45}
                yOffset={14}
                className="h-full"
              >
                <HoverLift y={-3} className="h-full">
                  <Link
                    href={tool.href}
                    className="group block h-full rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]"
                  >
                    <Card className="h-full border-black/6 transition-[border-color,box-shadow] duration-200 group-hover:border-[#1856FF]/35 group-hover:shadow-[0_10px_28px_-10px_rgba(24,86,255,0.22)] dark:border-white/10 dark:group-hover:border-[#1856FF]/40">
                      <CardHeader className="pb-2">
                        <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-[#1856FF]/10 text-[#1856FF]">
                          <Icon className="size-5" aria-hidden="true" />
                        </div>
                        <CardTitle className="flex items-center justify-between text-base group-hover:text-[#1856FF]">
                          <span>{tool.title}</span>
                          <ArrowRight
                            className="size-4 opacity-60 transition-transform group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-sm leading-relaxed text-[#141414]/70 dark:text-white/65">
                          {tool.description}
                        </p>
                      </CardContent>
                    </Card>
                  </Link>
                </HoverLift>
              </AnimateOnMount>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
