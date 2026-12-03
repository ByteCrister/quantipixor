import type JSZip from "jszip";
import { DOCUMENT_FORMAT_SPECS } from "@/const/documentCompressor.const";
import type {
  DocumentCompressionEngine,
  DocumentEngineInput,
  DocumentEngineResult,
  DocumentFormatId,
} from "@/types/document-compressor.types";
import { DocumentCompressionError } from "./errors";
import {
  optimizeEmbeddedJpeg,
  optimizeEmbeddedPng,
  optimizeEmbeddedSvg,
} from "./mediaOptimizer";

const OOXML_REQUIRED_MARKERS: Record<"docx" | "pptx" | "xlsx", string> = {
  docx: "word/document.xml",
  pptx: "ppt/presentation.xml",
  xlsx: "xl/workbook.xml",
};

const OOXML_MEDIA_PREFIX: Record<"docx" | "pptx" | "xlsx", string> = {
  docx: "word/media/",
  pptx: "ppt/media/",
  xlsx: "xl/media/",
};

const PRECOMPRESSED_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "avif",
  "gif",
  "mp4",
  "m4v",
  "mov",
  "mp3",
  "m4a",
  "aac",
  "ogg",
  "woff2",
  "zip",
]);

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException("Compression cancelled", "AbortError");
  }
}

function getEntryExtension(path: string): string {
  const name = path.split("/").pop() ?? path;
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

function sanitizeOoxmlCoreXml(xml: string): string {
  const tagsToClear = [
    "dc:title",
    "dc:subject",
    "dc:creator",
    "cp:keywords",
    "dc:description",
    "cp:lastModifiedBy",
  ];
  let out = xml;
  for (const tag of tagsToClear) {
    const escaped = tag.replace(":", "\\:");
    const pattern = new RegExp(
      `<${escaped}(\\b[^>]*)>[\\s\\S]*?<\\/${escaped}>`,
      "g",
    );
    out = out.replace(pattern, `<${tag}$1></${tag}>`);
  }
  return out;
}

function sanitizeOoxmlAppXml(xml: string): string {
  const tagsToClear = ["Company", "Manager", "HyperlinkBase"];
  let out = xml;
  for (const tag of tagsToClear) {
    const pattern = new RegExp(
      `<${tag}(\\b[^>]*)>[\\s\\S]*?<\\/${tag}>`,
      "g",
    );
    out = out.replace(pattern, `<${tag}$1></${tag}>`);
  }
  return out;
}

export const ooxmlCompressionEngine: DocumentCompressionEngine = {
  id: "ooxml",
  supportedFormats: ["docx", "pptx", "xlsx"],

  async compress(
    bytes: Uint8Array,
    input: DocumentEngineInput,
  ): Promise<DocumentEngineResult> {
    throwIfAborted(input.signal);
    const format = input.format as "docx" | "pptx" | "xlsx";
    const spec = DOCUMENT_FORMAT_SPECS[format];
    const { options, onProgress } = input;
    const notes: string[] = [];

    onProgress?.({ percent: null, stage: `Opening ${spec.label} package…` });

    const { default: JSZip } = await import("jszip");
    let sourceZip: JSZip;
    try {
      sourceZip = await JSZip.loadAsync(bytes);
    } catch (err) {
      throw new DocumentCompressionError(
        "CORRUPTED",
        `Could not read ${spec.label} ZIP container. The file may be corrupted or encrypted.`,
        { cause: err },
      );
    }

    throwIfAborted(input.signal);

    const requiredPart = OOXML_REQUIRED_MARKERS[format];
    if (
      !sourceZip.file("[Content_Types].xml") ||
      !sourceZip.file(requiredPart)
    ) {
      throw new DocumentCompressionError(
        "CORRUPTED",
        `Invalid ${spec.label} archive structure (missing ${requiredPart} or [Content_Types].xml).`,
      );
    }

    const entries = Object.values(sourceZip.files).filter((e) => !e.dir);
    const mediaPrefix = OOXML_MEDIA_PREFIX[format];
    const outZip = new JSZip();

    let imagesInspected = 0;
    let imagesOptimized = 0;
    let imagesDownsampled = 0;
    let streamsRecompressed = 0;
    let metadataStripped = false;

    for (let idx = 0; idx < entries.length; idx++) {
      throwIfAborted(input.signal);
      const entry = entries[idx]!;
      const ext = getEntryExtension(entry.name);

      if (idx % 4 === 0) {
        const pct = Math.min(82, Math.round(10 + (idx / Math.max(1, entries.length)) * 72));
        onProgress?.({
          percent: pct,
          stage: `Optimizing ${spec.label} parts (${idx + 1}/${entries.length})…`,
        });
      }

      let payload = await entry.async("uint8array");

      if (entry.name.startsWith(mediaPrefix)) {
        if (ext === "jpg" || ext === "jpeg") {
          imagesInspected++;
          const opt = await optimizeEmbeddedJpeg(payload, options);
          if (opt) {
            payload = opt.bytes;
            imagesOptimized++;
            if (opt.downsampled) imagesDownsampled++;
          }
        } else if (ext === "png") {
          imagesInspected++;
          const opt = await optimizeEmbeddedPng(payload, options);
          if (opt) {
            payload = opt.bytes;
            imagesOptimized++;
            if (opt.downsampled) imagesDownsampled++;
          }
        } else if (ext === "svg") {
          imagesInspected++;
          const opt = optimizeEmbeddedSvg(payload);
          if (opt) {
            payload = opt;
            imagesOptimized++;
          }
        }
      } else if (options.stripMetadata && entry.name === "docProps/core.xml") {
        const text = new TextDecoder("utf-8", { fatal: false }).decode(payload);
        const cleaned = sanitizeOoxmlCoreXml(text);
        if (cleaned !== text) {
          payload = new TextEncoder().encode(cleaned);
          metadataStripped = true;
        }
      } else if (options.stripMetadata && entry.name === "docProps/app.xml") {
        const text = new TextDecoder("utf-8", { fatal: false }).decode(payload);
        const cleaned = sanitizeOoxmlAppXml(text);
        if (cleaned !== text) {
          payload = new TextEncoder().encode(cleaned);
          metadataStripped = true;
        }
      }

      const useStore = PRECOMPRESSED_EXTENSIONS.has(ext);
      if (!useStore) {
        streamsRecompressed++;
      }

      outZip.file(entry.name, payload, {
        date: entry.date,
        compression: useStore ? "STORE" : "DEFLATE",
        compressionOptions: useStore ? undefined : { level: 9 },
      });
    }

    throwIfAborted(input.signal);
    onProgress?.({ percent: 88, stage: `Repackaging ${spec.label} archive…` });

    const outBytes = await outZip.generateAsync({
      type: "uint8array",
      mimeType: spec.mimeTypes[0],
    });

    throwIfAborted(input.signal);

    // Integrity sanity check: re-open packaged ZIP and confirm required part exists.
    const verifyZip = await JSZip.loadAsync(outBytes);
    if (!verifyZip.file(requiredPart)) {
      throw new DocumentCompressionError(
        "CORRUPTED",
        `Repackaged ${spec.label} failed structural verification.`,
      );
    }

    if (outBytes.byteLength >= input.file.size) {
      notes.push(
        imagesInspected === 0 && format === "xlsx"
          ? "Workbook has no embedded raster media and its XML streams are already tightly compressed — kept original file."
          : `Original ${spec.label} is already more compact — kept original bytes unchanged.`,
      );
      return {
        buffer: bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength,
        ) as ArrayBuffer,
        mimeType: spec.mimeTypes[0],
        originalBytes: input.file.size,
        compressedBytes: input.file.size,
        keptOriginal: true,
        report: {
          engineId: "ooxml",
          modeApplied: options.mode,
          outcome: "already-optimal",
          imagesInspected,
          imagesOptimized: 0,
          imagesDownsampled: 0,
          streamsRecompressed: 0,
          metadataStripped: false,
          notes,
        },
      };
    }

    onProgress?.({ percent: 100, stage: "Completed" });

    return {
      buffer: outBytes.buffer.slice(
        outBytes.byteOffset,
        outBytes.byteOffset + outBytes.byteLength,
      ) as ArrayBuffer,
      mimeType: spec.mimeTypes[0],
      originalBytes: input.file.size,
      compressedBytes: outBytes.byteLength,
      keptOriginal: false,
      report: {
        engineId: "ooxml",
        modeApplied: options.mode,
        outcome: "compressed",
        imagesInspected,
        imagesOptimized,
        imagesDownsampled,
        streamsRecompressed,
        metadataStripped,
        notes,
      },
    };
  },
};

export function isOoxmlFormat(format: DocumentFormatId): boolean {
  return format === "docx" || format === "pptx" || format === "xlsx";
}
