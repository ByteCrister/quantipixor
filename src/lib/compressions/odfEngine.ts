import type JSZip from "jszip";
import { DOCUMENT_FORMAT_SPECS } from "@/const/documentCompressor.const";
import type {
  DocumentCompressionEngine,
  DocumentEngineInput,
  DocumentEngineResult,
} from "@/types/document-compressor.types";
import { DocumentCompressionError } from "./errors";
import {
  optimizeEmbeddedJpeg,
  optimizeEmbeddedPng,
  optimizeEmbeddedSvg,
} from "./mediaOptimizer";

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

function sanitizeOdfMetaXml(xml: string): string {
  const tags = [
    "dc:title",
    "dc:description",
    "dc:subject",
    "dc:creator",
    "meta:initial-creator",
    "meta:keyword",
  ];
  let out = xml;
  for (const tag of tags) {
    const escaped = tag.replace(":", "\\:");
    const pattern = new RegExp(
      `<${escaped}(\\b[^>]*)>[\\s\\S]*?<\\/${escaped}>`,
      "g",
    );
    out = out.replace(pattern, `<${tag}$1></${tag}>`);
  }
  return out;
}

function removeThumbnailFromManifestXml(manifestXml: string): string {
  return manifestXml.replace(
    /\s*<manifest:file-entry\b[^>]*manifest:full-path="Thumbnails\/thumbnail\.png"[^>]*\/>/g,
    "",
  );
}

export const odfCompressionEngine: DocumentCompressionEngine = {
  id: "odf",
  supportedFormats: ["odt", "ods", "odp"],

  async compress(
    bytes: Uint8Array,
    input: DocumentEngineInput,
  ): Promise<DocumentEngineResult> {
    throwIfAborted(input.signal);
    const format = input.format as "odt" | "ods" | "odp";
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
        `Could not read ${spec.label} OpenDocument container.`,
        { cause: err },
      );
    }

    throwIfAborted(input.signal);

    const contentFile = sourceZip.file("content.xml");
    const mimetypeEntry = sourceZip.file("mimetype");
    if (!contentFile || !mimetypeEntry) {
      throw new DocumentCompressionError(
        "CORRUPTED",
        `Invalid ${spec.label} OpenDocument structure (missing mimetype or content.xml).`,
      );
    }

    const manifestFile = sourceZip.file("META-INF/manifest.xml");
    if (manifestFile) {
      const manifestXml = await manifestFile.async("string");
      if (/encryption-data/i.test(manifestXml)) {
        throw new DocumentCompressionError(
          "PASSWORD_REQUIRED",
          `This ${spec.label} file is password-encrypted. Remove the password in LibreOffice before compressing.`,
        );
      }
    }

    const outZip = new JSZip();

    // ODF 1.2/1.3 OCF requirement: `mimetype` MUST be the very first entry and uncompressed (STORE).
    const mimetypeBytes = await mimetypeEntry.async("uint8array");
    outZip.file("mimetype", mimetypeBytes, {
      date: mimetypeEntry.date,
      compression: "STORE",
    });

    const entries = Object.values(sourceZip.files).filter(
      (e) => !e.dir && e.name !== "mimetype",
    );

    let imagesInspected = 0;
    let imagesOptimized = 0;
    let imagesDownsampled = 0;
    let streamsRecompressed = 0;
    let metadataStripped = false;
    let strippedThumbnail = false;

    for (let idx = 0; idx < entries.length; idx++) {
      throwIfAborted(input.signal);
      const entry = entries[idx]!;
      const ext = getEntryExtension(entry.name);

      if (idx % 4 === 0) {
        const pct = Math.min(82, Math.round(10 + (idx / Math.max(1, entries.length)) * 72));
        onProgress?.({
          percent: pct,
          stage: `Optimizing ${spec.label} resources (${idx + 1}/${entries.length})…`,
        });
      }

      if (
        options.stripMetadata &&
        entry.name === "Thumbnails/thumbnail.png"
      ) {
        strippedThumbnail = true;
        metadataStripped = true;
        continue;
      }

      let payload = await entry.async("uint8array");

      if (entry.name.startsWith("Pictures/")) {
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
      } else if (options.stripMetadata && entry.name === "meta.xml") {
        const xml = new TextDecoder("utf-8", { fatal: false }).decode(payload);
        const cleaned = sanitizeOdfMetaXml(xml);
        if (cleaned !== xml) {
          payload = new TextEncoder().encode(cleaned);
          metadataStripped = true;
        }
      } else if (
        options.stripMetadata &&
        entry.name === "META-INF/manifest.xml"
      ) {
        const xml = new TextDecoder("utf-8", { fatal: false }).decode(payload);
        const cleaned = removeThumbnailFromManifestXml(xml);
        if (cleaned !== xml) {
          payload = new TextEncoder().encode(cleaned);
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

    if (strippedThumbnail) {
      notes.push("Removed embedded LibreOffice preview thumbnail.");
    }

    throwIfAborted(input.signal);
    onProgress?.({ percent: 88, stage: `Repackaging ${spec.label} archive…` });

    const outBytes = await outZip.generateAsync({
      type: "uint8array",
      mimeType: spec.mimeTypes[0],
    });

    const verifyZip = await JSZip.loadAsync(outBytes);
    if (!verifyZip.file("mimetype") || !verifyZip.file("content.xml")) {
      throw new DocumentCompressionError(
        "CORRUPTED",
        `Repackaged ${spec.label} failed structural verification.`,
      );
    }

    if (outBytes.byteLength >= input.file.size) {
      notes.push(
        `Original ${spec.label} is already more compact — kept original bytes unchanged.`,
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
          engineId: "odf",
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
        engineId: "odf",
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
