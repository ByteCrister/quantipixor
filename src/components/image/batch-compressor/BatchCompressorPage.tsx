import Link from "next/link";
import {
  CheckCircle2,
  ChevronDown,
  Cpu,
  FileCheck2,
  Layers,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";

import {
  AnimateOnMount,
  FadeInUp,
  HoverLift,
  StaggerContainer,
  StaggerItem,
} from "@/components/global/MotionUiWrappers";
import {
  MAX_IMAGES_PER_UPLOAD,
  MAX_TOTAL_IMAGES,
} from "@/const/imageCompressorLimits.const";
import { SUPPORTED_EXTENSIONS } from "@/const/image-extensions.const";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import BatchCompressorWorkspace from "./client/BatchCompressorWorkspace";
import { QueueHeaderBadges } from "./client/QueueHeaderBadges";

export const BATCH_COMPRESSOR_FAQS = [
  {
    q: "Are my images uploaded to a server during batch compression?",
    a: "No. All decoding, optimization, cropping, and ZIP packaging execute locally in your browser using Web Workers, OffscreenCanvas, and WebAssembly codecs. Your image bytes never leave your device.",
  },
  {
    q: "How does format-specific compression preserve visual quality?",
    a: "Instead of forcing every file through one generic JPEG encoder, Quantipixor applies a tailored strategy per format: MozJPEG progressive trellis quantization for JPEG, lossless OxiPNG with adaptive palette quantization (guarded by sampled SSIM) for PNG, libwebp Sharp YUV for WebP, native or on-demand AVIF encoding for AVIF, and lossless XML optimization for SVG.",
  },
  {
    q: "What happens if an image is already highly compressed?",
    a: "Every output passes a strict non-inflation check. If re-encoding produces a file equal to or larger than the original, Quantipixor retains your exact original bytes untouched so file size never grows.",
  },
  {
    q: "Are transparent PNGs, animated GIFs/WebPs, and EXIF orientation preserved?",
    a: "Yes. Full-frame alpha scanning preserves transparency for PNG, WebP, and AVIF. Multi-frame animated GIF, APNG, WebP, and AVIF files are detected via binary header inspection and preserved intact without flattening to frame zero. EXIF orientation tags are applied automatically when decoding pixels.",
  },
  {
    q: "How many images can I compress at once and how are ZIP folders organized?",
    a: `You can add up to ${MAX_IMAGES_PER_UPLOAD} images per upload and hold up to ${MAX_TOTAL_IMAGES} images in the queue. For 2–9 images you can download individually or as a ZIP; larger batches package into sequential batch-1/, batch-2/ sub-folders using your configured base name and folder size.`,
  },
] as const;

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Add & deduplicate",
    description:
      "Drop folders or pick up to 1,000 images per batch (2,000 queue capacity). Instant SHA-256 hashing skips exact duplicates automatically.",
  },
  {
    step: "02",
    title: "Tune quality & batching",
    description:
      "Set a compression quality target from 20% to 80% (70% default), customize output base filenames, and configure images per ZIP folder.",
  },
  {
    step: "03",
    title: "Compress in Web Workers",
    description:
      "Controlled multi-worker execution keeps the interface smooth and responsive while applying format-specific codecs off the main thread.",
  },
  {
    step: "04",
    title: "Inspect, crop & export",
    description:
      "Compare originals side-by-side with compressed results, crop before re-running, and save files individually or as an organized ZIP archive.",
  },
] as const;

const FORMAT_STRATEGIES = [
  {
    format: "JPEG / JPG / JFIF",
    badge: "MozJPEG WASM",
    summary:
      "Progressive Huffman coding, trellis quantization, and overshoot deringing deliver crisp edges and ~15–30% smaller files than standard browser Canvas encoding at equivalent PSNR.",
  },
  {
    format: "PNG / Static GIF",
    badge: "OxiPNG + Palette",
    summary:
      "Lossless structural & zlib optimization at high quality, plus alpha-preserving palette quantization guarded by fast sampled SSIM so UI graphics shrink up to 75% without banding.",
  },
  {
    format: "WebP",
    badge: "libwebp Sharp YUV",
    summary:
      "Encodes with Sharp YUV subsampling and full alpha-channel compression to preserve sharp typography and gradients, automatically choosing lossless mode for compact graphics.",
  },
  {
    format: "AVIF",
    badge: "AV1 Compression",
    summary:
      "Preserves native AVIF output using browser encoding where available or on-demand single-threaded AVIF WASM encoding without adding overhead for non-AVIF users.",
  },
  {
    format: "Animated GIF / APNG / WebP",
    badge: "Frame-Safe",
    summary:
      "Binary chunk and block inspection identifies multi-frame animations before decoding and preserves every frame untouched rather than flattening to a still frame.",
  },
  {
    format: "SVG & Legacy Raster (BMP / ICO)",
    badge: "Vector + Smart Raster",
    summary:
      "SVGs are minified losslessly as clean vector XML without pixelation, while uncompressed BMP and ICO bitmaps convert into the smallest alpha-appropriate modern format.",
  },
] as const;

const GUARANTEES = [
  {
    icon: Lock,
    title: "100% browser-local privacy",
    description:
      "Zero server uploads or external storage. Every pixel stays inside your local device memory and is cleaned up when removed.",
  },
  {
    icon: ShieldCheck,
    title: "Never larger than original",
    description:
      "Already-optimized assets are detected automatically; if compressed output does not beat the source byte count, the original file is kept.",
  },
  {
    icon: Sparkles,
    title: "EXIF orientation & full alpha",
    description:
      "Applies image orientation tags accurately during decode and scans every pixel for transparency rather than checking only a corner slice.",
  },
  {
    icon: Cpu,
    title: "Responsive Web Worker pool",
    description:
      "Runs compression off the UI thread with memory-aware concurrency limits for large multi-megabyte photos and supports instant cancellation.",
  },
] as const;

export default function BatchCompressorPage() {
  return (
    <main className="relative w-full overflow-x-clip">
      <div
        className="pointer-events-none absolute left-0 top-0 h-72 w-72 -translate-x-1/3 rounded-full bg-[#1856FF]/10 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute right-0 top-32 h-56 w-56 translate-x-1/4 rounded-full bg-[#3A344E]/15 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-6xl px-4 py-8 md:px-6 md:py-12">
        {/* ── Server-rendered Header ───────────────────────────────────────── */}
        <AnimateOnMount
          as="header"
          index={0}
          duration={0.45}
          yOffset={10}
          className="relative mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
        >
          <div>
            <Badge
              variant="secondary"
              className="font-mono text-[10px] tracking-[0.16em]"
            >
              Batch tools
            </Badge>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#141414] dark:text-white md:text-4xl">
              Multi-image{" "}
              <span className="bg-linear-to-r from-[#1856FF] to-[#3A344E] bg-clip-text text-transparent dark:from-[#a5c4ff] dark:to-white/90">
                compressor
              </span>
            </h1>
            <p className="mt-2 max-w-xl text-[#141414]/70 dark:text-white/65">
              Compress hundreds of JPG, PNG, WebP, AVIF, and SVG images in
              parallel Web Workers — zero server uploads, format-specific
              codecs, instant before-and-after preview, and organized ZIP
              downloads.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant="success" className="gap-1.5">
              <CheckCircle2 className="size-3" aria-hidden="true" />
              Private
            </Badge>
            <QueueHeaderBadges />
            <Badge variant="outline" className="font-mono text-[10px]">
              {MAX_IMAGES_PER_UPLOAD}/add
            </Badge>
          </div>
        </AnimateOnMount>

        {/* ── Interactive Client Workspace ─────────────────────────────────── */}
        <BatchCompressorWorkspace />

        {/* ── Server-Rendered SEO & Technical Overview ─────────────────────── */}
        <div className="mt-16 space-y-14 border-t border-black/8 pt-12 dark:border-white/10">
          {/* Workflow */}
          <section aria-labelledby="compressor-workflow-heading">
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
                Workflow
              </Badge>
              <h2
                id="compressor-workflow-heading"
                className="mt-3 text-2xl font-bold tracking-tight text-[#141414] dark:text-white md:text-3xl"
              >
                How batch image compression works
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#141414]/70 dark:text-white/65">
                Process single photos or bulk production asset folders directly
                on your machine in four steps.
              </p>
            </FadeInUp>

            <StaggerContainer
              as="ol"
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
              staggerDelay={0.06}
              viewport={{ once: true, margin: "-40px" }}
            >
              {WORKFLOW_STEPS.map((item) => (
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

          {/* Format-specific strategies */}
          <section aria-labelledby="compressor-formats-heading">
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
                  Format-specific engine
                </Badge>
                <h2
                  id="compressor-formats-heading"
                  className="mt-3 text-2xl font-bold tracking-tight text-[#141414] dark:text-white md:text-3xl"
                >
                  Tailored compression for every image format
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#141414]/70 dark:text-white/65">
                  Each image type routes through a dedicated encoder tuned for
                  maximum size reduction without destroying sharp details,
                  transparency, or animation.
                </p>
              </div>
              <Link
                href="/image/converter"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1856FF] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]/50"
              >
                Need format conversion? Open Image Converter
              </Link>
            </FadeInUp>

            <StaggerContainer
              as="ul"
              className="grid gap-4 md:grid-cols-2 lg:grid-cols-3"
              staggerDelay={0.05}
              viewport={{ once: true, margin: "-40px" }}
            >
              {FORMAT_STRATEGIES.map((item) => (
                <StaggerItem as="li" key={item.format} className="list-none">
                  <HoverLift y={-3} className="h-full">
                    <Card className="h-full border-black/6 transition-[border-color,box-shadow] duration-200 hover:border-[#1856FF]/35 hover:shadow-[0_10px_28px_-10px_rgba(24,86,255,0.22)] dark:border-white/10 dark:hover:border-[#1856FF]/40">
                      <CardHeader className="pb-2">
                        <div className="flex items-center justify-between gap-2">
                          <CardTitle className="text-base">
                            {item.format}
                          </CardTitle>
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

            <FadeInUp
              yOffset={10}
              duration={0.4}
              className="mt-6 rounded-2xl border border-black/8 bg-[color-mix(in_srgb,var(--surface)_88%,transparent)] p-4 dark:border-white/10"
            >
              <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#3A344E]/80 dark:text-white/60">
                <FileCheck2 className="size-4 text-[#1856FF]" aria-hidden="true" />
                Accepted extensions ({SUPPORTED_EXTENSIONS.length} formats)
              </p>
              <p className="font-mono text-xs leading-relaxed text-[#141414]/75 dark:text-white/70">
                {SUPPORTED_EXTENSIONS.map((ext) => `.${ext}`).join(" · ")}
              </p>
            </FadeInUp>
          </section>

          {/* Guarantees */}
          <section aria-labelledby="compressor-guarantees-heading">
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
                Architecture & quality
              </Badge>
              <h2
                id="compressor-guarantees-heading"
                className="mt-3 text-2xl font-bold tracking-tight text-[#141414] dark:text-white md:text-3xl"
              >
                Built for visual fidelity, speed, and privacy
              </h2>
            </FadeInUp>

            <StaggerContainer
              as="ul"
              className="grid gap-4 sm:grid-cols-2"
              staggerDelay={0.05}
              viewport={{ once: true, margin: "-40px" }}
            >
              {GUARANTEES.map((item) => {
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
                <span>
                  Also need exact pixel dimensions or aspect-ratio cropping?
                </span>
              </p>
              <div className="flex flex-wrap gap-4 font-semibold">
                <Link
                  href="/image/resizer"
                  className="inline-flex items-center gap-1.5 text-[#1856FF] hover:underline"
                >
                  <Layers className="size-4" aria-hidden="true" />
                  Batch Image Resizer
                </Link>
                <Link
                  href="/help#compressor"
                  className="text-[#3A344E] hover:underline dark:text-white/80"
                >
                  Read Compressor Guide
                </Link>
              </div>
            </FadeInUp>
          </section>

          {/* FAQ */}
          <section aria-labelledby="compressor-faq-heading">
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
                id="compressor-faq-heading"
                className="mt-3 text-2xl font-bold tracking-tight text-[#141414] dark:text-white md:text-3xl"
              >
                Frequently asked questions
              </h2>
            </FadeInUp>

            <div className="space-y-3">
              {BATCH_COMPRESSOR_FAQS.map((faq) => (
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
      </div>
    </main>
  );
}
