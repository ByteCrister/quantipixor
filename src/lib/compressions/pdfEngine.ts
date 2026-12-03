import { deflate } from "pako";
import {
  EncryptedPDFError,
  PDFArray,
  PDFBool,
  PDFDict,
  PDFDocument,
  PDFInvalidObject,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  ParseSpeeds,
  decodePDFRawStream,
} from "@cantoo/pdf-lib";
import { DOCUMENT_FORMAT_SPECS } from "@/const/documentCompressor.const";
import type {
  DocumentCompressionEngine,
  DocumentEngineInput,
  DocumentEngineResult,
  DocumentOptimizationReport,
} from "@/types/document-compressor.types";
import { DocumentCompressionError } from "./errors";
import {
  downsampleGrayscaleBuffer,
  encodeImageDataForPdf,
  optimizeEmbeddedJpeg,
} from "./mediaOptimizer";

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException("Compression cancelled", "AbortError");
  }
}

function extractFilterNames(dict: PDFDict): string[] {
  const filter = dict.lookup(PDFName.of("Filter"));
  if (filter instanceof PDFName) {
    return [filter.asString().replace(/^\//, "")];
  }
  if (filter instanceof PDFArray) {
    const out: string[] = [];
    for (let i = 0; i < filter.size(); i++) {
      const item = filter.lookup(i);
      if (item instanceof PDFName) {
        out.push(item.asString().replace(/^\//, ""));
      }
    }
    return out;
  }
  return [];
}

function getDecodeParmsDict(dict: PDFDict): PDFDict | undefined {
  const parms = dict.lookup(PDFName.of("DecodeParms"));
  if (parms instanceof PDFDict) return parms;
  if (parms instanceof PDFArray && parms.size() > 0) {
    const first = parms.lookup(0);
    if (first instanceof PDFDict) return first;
  }
  return undefined;
}

function hasCustomDecodeArray(dict: PDFDict, channels: number): boolean {
  const decode = dict.lookup(PDFName.of("Decode"));
  if (!(decode instanceof PDFArray)) return false;
  if (decode.size() !== channels * 2) return true;
  for (let i = 0; i < channels; i++) {
    const minVal = decode.lookup(i * 2);
    const maxVal = decode.lookup(i * 2 + 1);
    if (
      !(minVal instanceof PDFNumber) ||
      !(maxVal instanceof PDFNumber) ||
      minVal.asNumber() !== 0 ||
      maxVal.asNumber() !== 1
    ) {
      return true;
    }
  }
  return false;
}

function resolveSafeColorChannels(
  dict: PDFDict,
  context: PDFDocument["context"],
): { channels: 1 | 3; isIcc: boolean } | null {
  const cs = dict.lookup(PDFName.of("ColorSpace"));
  if (cs === PDFName.of("DeviceRGB")) {
    return { channels: 3, isIcc: false };
  }
  if (cs === PDFName.of("DeviceGray")) {
    return { channels: 1, isIcc: false };
  }
  if (cs instanceof PDFArray && cs.size() >= 2) {
    const family = cs.lookup(0);
    if (family === PDFName.of("ICCBased")) {
      const profileStream = context.lookup(cs.get(1));
      if (profileStream instanceof PDFRawStream) {
        const n = profileStream.dict.lookup(PDFName.of("N"));
        if (n instanceof PDFNumber) {
          const num = n.asNumber();
          if (num === 3) return { channels: 3, isIcc: true };
          if (num === 1) return { channels: 1, isIcc: true };
        }
      }
    }
  }
  return null;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function unapplyPdfPredictor(
  inflated: Uint8Array,
  predictor: number,
  columns: number,
  colors: number,
  bitsPerComponent: number,
  height: number,
): Uint8Array | null {
  if (predictor <= 1) return inflated;
  if (bitsPerComponent !== 8) return null;

  const rowBytes = columns * colors;
  if (rowBytes <= 0 || height <= 0) return null;

  if (predictor === 2) {
    if (inflated.length < rowBytes * height) return null;
    const out = inflated.slice(0, rowBytes * height);
    for (let y = 0; y < height; y++) {
      const rowOffset = y * rowBytes;
      for (let x = colors; x < rowBytes; x++) {
        out[rowOffset + x] =
          (out[rowOffset + x]! + out[rowOffset + x - colors]!) & 0xff;
      }
    }
    return out;
  }

  if (predictor >= 10 && predictor <= 15) {
    const stride = rowBytes + 1;
    if (inflated.length < stride * height) return null;
    const bpp = Math.max(1, colors);
    const out = new Uint8Array(rowBytes * height);

    for (let y = 0; y < height; y++) {
      const srcOffset = y * stride;
      const dstOffset = y * rowBytes;
      const prevOffset = (y - 1) * rowBytes;
      const filterType = inflated[srcOffset]!;

      for (let x = 0; x < rowBytes; x++) {
        const raw = inflated[srcOffset + 1 + x]!;
        const left = x >= bpp ? out[dstOffset + x - bpp]! : 0;
        const up = y > 0 ? out[prevOffset + x]! : 0;
        const upLeft = y > 0 && x >= bpp ? out[prevOffset + x - bpp]! : 0;

        let val = raw;
        switch (filterType) {
          case 0:
            val = raw;
            break;
          case 1:
            val = (raw + left) & 0xff;
            break;
          case 2:
            val = (raw + up) & 0xff;
            break;
          case 3:
            val = (raw + ((left + up) >> 1)) & 0xff;
            break;
          case 4:
            val = (raw + paethPredictor(left, up, upLeft)) & 0xff;
            break;
          default:
            return null;
        }
        out[dstOffset + x] = val;
      }
    }
    return out;
  }

  return null;
}

function decodeFlateImagePixels(
  stream: PDFRawStream,
  width: number,
  height: number,
  channels: 1 | 3,
): Uint8Array | null {
  const filterNames = extractFilterNames(stream.dict);
  let rawBytes: Uint8Array;
  if (filterNames.length === 0) {
    rawBytes = stream.contents;
  } else if (filterNames.length === 1 && filterNames[0] === "FlateDecode") {
    rawBytes = decodePDFRawStream(stream).decode();
  } else {
    return null;
  }

  const parms = getDecodeParmsDict(stream.dict);
  if (parms) {
    const predictorNum = parms.lookup(PDFName.of("Predictor"));
    const predictor =
      predictorNum instanceof PDFNumber ? predictorNum.asNumber() : 1;
    if (predictor > 1) {
      const colsObj = parms.lookup(PDFName.of("Columns"));
      const colorsObj = parms.lookup(PDFName.of("Colors"));
      const bpcObj = parms.lookup(PDFName.of("BitsPerComponent"));
      const columns = colsObj instanceof PDFNumber ? colsObj.asNumber() : width;
      const colors =
        colorsObj instanceof PDFNumber ? colorsObj.asNumber() : channels;
      const bpc = bpcObj instanceof PDFNumber ? bpcObj.asNumber() : 8;
      if (columns !== width || colors !== channels || bpc !== 8) return null;
      const unpredicted = unapplyPdfPredictor(
        rawBytes,
        predictor,
        columns,
        colors,
        bpc,
        height,
      );
      if (!unpredicted) return null;
      rawBytes = unpredicted;
    }
  }

  const expectedLen = width * height * channels;
  if (rawBytes.length < expectedLen) return null;
  return rawBytes.subarray(0, expectedLen);
}

function pixelsToRgbaImageData(
  pixels: Uint8Array,
  width: number,
  height: number,
  channels: 1 | 3,
): ImageData {
  const rgba = new Uint8ClampedArray(width * height * 4);
  if (channels === 3) {
    for (let i = 0, p = 0; i < rgba.length; i += 4, p += 3) {
      rgba[i] = pixels[p]!;
      rgba[i + 1] = pixels[p + 1]!;
      rgba[i + 2] = pixels[p + 2]!;
      rgba[i + 3] = 255;
    }
  } else {
    for (let i = 0, p = 0; i < rgba.length; i += 4, p += 1) {
      const g = pixels[p]!;
      rgba[i] = g;
      rgba[i + 1] = g;
      rgba[i + 2] = g;
      rgba[i + 3] = 255;
    }
  }
  return new ImageData(rgba, width, height);
}

function detectDigitalSignature(pdfDoc: PDFDocument): boolean {
  for (const [, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    const dict =
      obj instanceof PDFDict
        ? obj
        : obj instanceof PDFRawStream
          ? obj.dict
          : null;
    if (!dict) continue;
    const typeVal = dict.lookup(PDFName.of("Type"));
    const ftVal = dict.lookup(PDFName.of("FT"));
    if (
      typeVal === PDFName.of("Sig") ||
      ftVal === PDFName.of("Sig") ||
      dict.has(PDFName.of("ByteRange"))
    ) {
      return true;
    }
  }
  return false;
}

function detectPdfA1(pdfDoc: PDFDocument): boolean {
  const metaRef = pdfDoc.catalog.get(PDFName.of("Metadata"));
  if (!metaRef) return false;
  const metaObj = pdfDoc.context.lookup(metaRef);
  if (!(metaObj instanceof PDFRawStream)) return false;
  try {
    const raw =
      extractFilterNames(metaObj.dict).length > 0
        ? decodePDFRawStream(metaObj).decode()
        : metaObj.contents;
    const xml = new TextDecoder("utf-8", { fatal: false }).decode(raw);
    return /pdfaid:part(?:>|=['"])\s*1\b/i.test(xml);
  } catch {
    return false;
  }
}

function collectSMaskRefs(pdfDoc: PDFDocument): Set<string> {
  const refs = new Set<string>();
  for (const [, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    if (obj.dict.lookup(PDFName.of("Subtype")) !== PDFName.of("Image")) continue;
    const smask = obj.dict.get(PDFName.of("SMask"));
    if (smask instanceof PDFRef) refs.add(smask.toString());
    const mask = obj.dict.get(PDFName.of("Mask"));
    if (mask instanceof PDFRef) refs.add(mask.toString());
  }
  return refs;
}

function tryDownsampleSMask(
  pdfDoc: PDFDocument,
  smaskRef: PDFRef,
  targetW: number,
  targetH: number,
): { stream: PDFRawStream; newBytes: Uint8Array; origBytes: number } | null {
  const smaskObj = pdfDoc.context.lookup(smaskRef);
  if (!(smaskObj instanceof PDFRawStream)) return null;

  const dict = smaskObj.dict;
  if (dict.lookup(PDFName.of("Subtype")) !== PDFName.of("Image")) return null;
  if (dict.lookup(PDFName.of("ColorSpace")) !== PDFName.of("DeviceGray")) {
    return null;
  }
  const bpc = dict.lookup(PDFName.of("BitsPerComponent"));
  if (!(bpc instanceof PDFNumber) || bpc.asNumber() !== 8) return null;

  const wObj = dict.lookup(PDFName.of("Width"));
  const hObj = dict.lookup(PDFName.of("Height"));
  if (!(wObj instanceof PDFNumber) || !(hObj instanceof PDFNumber)) return null;
  const srcW = wObj.asNumber();
  const srcH = hObj.asNumber();
  if (srcW <= 0 || srcH <= 0) return null;
  if (hasCustomDecodeArray(dict, 1)) return null;

  try {
    const gray = decodeFlateImagePixels(smaskObj, srcW, srcH, 1);
    if (!gray) return null;
    const resized = downsampleGrayscaleBuffer(gray, srcW, srcH, targetW, targetH);
    const deflated = deflate(resized, { level: 9 });
    return {
      stream: smaskObj,
      newBytes: deflated,
      origBytes: smaskObj.contents.byteLength,
    };
  } catch {
    return null;
  }
}

function applySMaskDownsample(
  prepared: NonNullable<ReturnType<typeof tryDownsampleSMask>>,
  targetW: number,
  targetH: number,
): void {
  prepared.stream.updateContents(prepared.newBytes);
  prepared.stream.dict.set(PDFName.of("Width"), PDFNumber.of(targetW));
  prepared.stream.dict.set(PDFName.of("Height"), PDFNumber.of(targetH));
  prepared.stream.dict.set(PDFName.of("BitsPerComponent"), PDFNumber.of(8));
  prepared.stream.dict.set(
    PDFName.of("ColorSpace"),
    PDFName.of("DeviceGray"),
  );
  prepared.stream.dict.set(PDFName.of("Filter"), PDFName.of("FlateDecode"));
  prepared.stream.dict.delete(PDFName.of("DecodeParms"));
  prepared.stream.dict.set(
    PDFName.of("Length"),
    PDFNumber.of(prepared.newBytes.byteLength),
  );
}

function recompressRawStreamFlate9(stream: PDFRawStream): boolean {
  const filterNames = extractFilterNames(stream.dict);
  if (filterNames.includes("Crypt")) return false;

  try {
    if (filterNames.length === 1 && filterNames[0] === "FlateDecode") {
      const decoded = decodePDFRawStream(stream).decode();
      const deflated = deflate(decoded, { level: 9 });
      if (deflated.byteLength > 0 && deflated.byteLength < stream.contents.byteLength) {
        stream.updateContents(deflated);
        stream.dict.set(PDFName.of("Length"), PDFNumber.of(deflated.byteLength));
        return true;
      }
      return false;
    }

    if (filterNames.length === 0 && stream.contents.byteLength > 128) {
      const deflated = deflate(stream.contents, { level: 9 });
      if (deflated.byteLength > 0 && deflated.byteLength < stream.contents.byteLength) {
        stream.updateContents(deflated);
        stream.dict.set(PDFName.of("Filter"), PDFName.of("FlateDecode"));
        stream.dict.set(PDFName.of("Length"), PDFNumber.of(deflated.byteLength));
        return true;
      }
    }
  } catch {
    // Keep stream untouched if non-standard zlib framing is encountered
  }

  return false;
}

function stripPdfMetadataAndBloat(pdfDoc: PDFDocument): boolean {
  let modified = false;

  const metaRef = pdfDoc.catalog.get(PDFName.of("Metadata"));
  if (metaRef) {
    pdfDoc.catalog.delete(PDFName.of("Metadata"));
    if (metaRef instanceof PDFRef) {
      pdfDoc.context.delete(metaRef);
    }
    modified = true;
  }

  const pieceRef = pdfDoc.catalog.get(PDFName.of("PieceInfo"));
  if (pieceRef) {
    pdfDoc.catalog.delete(PDFName.of("PieceInfo"));
    if (pieceRef instanceof PDFRef) {
      pdfDoc.context.delete(pieceRef);
    }
    modified = true;
  }

  if (pdfDoc.context.trailerInfo.Info) {
    const infoRef = pdfDoc.context.trailerInfo.Info;
    delete pdfDoc.context.trailerInfo.Info;
    if (infoRef instanceof PDFRef) {
      pdfDoc.context.delete(infoRef);
    }
    modified = true;
  }

  for (const page of pdfDoc.getPages()) {
    const thumb = page.node.get(PDFName.of("Thumb"));
    if (thumb) {
      page.node.delete(PDFName.of("Thumb"));
      if (thumb instanceof PDFRef) {
        pdfDoc.context.delete(thumb);
      }
      modified = true;
    }
    const pagePiece = page.node.get(PDFName.of("PieceInfo"));
    if (pagePiece) {
      page.node.delete(PDFName.of("PieceInfo"));
      if (pagePiece instanceof PDFRef) {
        pdfDoc.context.delete(pagePiece);
      }
      modified = true;
    }
  }

  return modified;
}

function validatePdfOutput(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 64) return false;
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 16));
  if (!head.includes("%PDF-")) return false;
  const tailStart = Math.max(0, bytes.byteLength - 256);
  const tail = new TextDecoder("latin1").decode(bytes.subarray(tailStart));
  return tail.includes("%%EOF");
}

export const pdfCompressionEngine: DocumentCompressionEngine = {
  id: "pdf",
  supportedFormats: ["pdf"],

  async compress(
    bytes: Uint8Array,
    input: DocumentEngineInput,
  ): Promise<DocumentEngineResult> {
    throwIfAborted(input.signal);
    const { options, onProgress } = input;
    const notes: string[] = [];

    onProgress?.({ percent: null, stage: "Parsing PDF structure…" });

    let pdfDoc: PDFDocument;
    let pageCount: number;
    try {
      pdfDoc = await PDFDocument.load(bytes, {
        updateMetadata: false,
        parseSpeed: ParseSpeeds.Fast,
        password: input.password,
      });
      if (!pdfDoc.catalog) {
        throw new Error("Missing PDF root catalog.");
      }
      pageCount = pdfDoc.getPageCount();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      const isEncryptedErr =
        err instanceof EncryptedPDFError ||
        (err instanceof Error && err.constructor?.name === "EncryptedPDFError") ||
        /Input document to `PDFDocument\.load` is encrypted/i.test(msg);
      if (isEncryptedErr) {
        throw new DocumentCompressionError(
          input.password !== undefined ? "INVALID_PASSWORD" : "PASSWORD_REQUIRED",
          input.password !== undefined
            ? "The PDF password is incorrect or uses an unsupported encryption method."
            : "This PDF is password-protected. Enter the password to unlock and compress it.",
          { cause: err },
        );
      }
      if (/NEEDS PASSWORD/i.test(msg)) {
        throw new DocumentCompressionError(
          "PASSWORD_REQUIRED",
          "This PDF is password-protected. Enter the password to unlock and compress it.",
          { cause: err },
        );
      }
      if (/Password incorrect/i.test(msg)) {
        throw new DocumentCompressionError(
          "INVALID_PASSWORD",
          "Incorrect password for this PDF.",
          { cause: err },
        );
      }
      throw new DocumentCompressionError(
        "CORRUPTED",
        "Could not parse PDF structure. The file may be corrupted or truncated.",
        { cause: err },
      );
    }

    throwIfAborted(input.signal);
    const wasDecrypted = pdfDoc.context.isDecrypted;

    // Protect cryptographic digital signatures from invalidation before mutating anything.
    if (detectDigitalSignature(pdfDoc)) {
      notes.push(
        "Digitally signed PDF detected — preserved original file untouched so its signature stays valid.",
      );
      return {
        buffer: bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength,
        ) as ArrayBuffer,
        mimeType: DOCUMENT_FORMAT_SPECS.pdf.mimeTypes[0],
        originalBytes: input.file.size,
        compressedBytes: input.file.size,
        keptOriginal: true,
        report: {
          engineId: "pdf",
          modeApplied: options.mode,
          outcome: "kept-original",
          imagesInspected: 0,
          imagesOptimized: 0,
          imagesDownsampled: 0,
          streamsRecompressed: 0,
          metadataStripped: false,
          pageCount,
          hasDigitalSignature: true,
          notes,
        },
      };
    }

    if (wasDecrypted) {
      notes.push("Unlocked with user password (compressed copy is saved unencrypted).");
    }

    // Clean up stale XRef stream invalid-objects and orphaned Encrypt dictionaries
    // left in context by pdf-lib when loading XRef-stream / decrypted PDFs.
    for (const [ref, obj] of [...pdfDoc.context.enumerateIndirectObjects()]) {
      if (obj instanceof PDFInvalidObject && obj.sizeInBytes() <= 512 * 1024) {
        const rawBytes = new Uint8Array(obj.sizeInBytes());
        obj.copyBytesInto(rawBytes, 0);
        const preview = new TextDecoder("latin1").decode(
          rawBytes.subarray(0, Math.min(256, rawBytes.length)),
        );
        if (/\/Type\s*\/XRef\b/.test(preview)) {
          pdfDoc.context.delete(ref);
        }
      } else if (
        wasDecrypted &&
        obj instanceof PDFDict &&
        obj.get(PDFName.of("Filter")) === PDFName.of("Standard") &&
        obj.has(PDFName.of("O")) &&
        obj.has(PDFName.of("U"))
      ) {
        pdfDoc.context.delete(ref);
      }
    }

    const isPdfA1 = detectPdfA1(pdfDoc);
    if (isPdfA1) {
      notes.push("PDF/A-1 document detected — skipped Object Streams to preserve archival compliance.");
    }

    const sMaskRefs = collectSMaskRefs(pdfDoc);
    const indirectObjects = pdfDoc.context.enumerateIndirectObjects();

    let imagesInspected = 0;
    let imagesOptimized = 0;
    let imagesDownsampled = 0;
    let streamsRecompressed = 0;

    // Count work items for honest progress reporting.
    const rawStreams: Array<[PDFRef, PDFRawStream]> = [];
    for (const [ref, obj] of indirectObjects) {
      if (obj instanceof PDFRawStream) {
        rawStreams.push([ref, obj]);
      }
    }

    for (let idx = 0; idx < rawStreams.length; idx++) {
      throwIfAborted(input.signal);
      const [ref, stream] = rawStreams[idx]!;
      const dict = stream.dict;

      if (rawStreams.length > 0 && idx % 6 === 0) {
        const pct = Math.min(88, Math.round(12 + (idx / rawStreams.length) * 76));
        onProgress?.({
          percent: pct,
          stage: `Optimizing PDF resources (${idx + 1}/${rawStreams.length})…`,
        });
      }

      const typeVal = dict.lookup(PDFName.of("Type"));
      const subtypeVal = dict.lookup(PDFName.of("Subtype"));
      if (typeVal === PDFName.of("ObjStm") || typeVal === PDFName.of("XRef")) {
        continue;
      }

      if (subtypeVal === PDFName.of("Image")) {
        imagesInspected++;
        if (sMaskRefs.has(ref.toString())) {
          // Soft/explicit masks stay lossless grayscale Flate.
          if (options.pdfRecompressStreams && recompressRawStreamFlate9(stream)) {
            streamsRecompressed++;
          }
          continue;
        }

        const isImageMask = dict.lookup(PDFName.of("ImageMask")) === PDFBool.True;
        const hasMaskEntry = dict.has(PDFName.of("Mask"));
        const filterNames = extractFilterNames(dict);
        const isSpecialCodec = filterNames.some(
          (f) =>
            f === "Crypt" ||
            f === "JPXDecode" ||
            f === "JBIG2Decode" ||
            f === "CCITTFaxDecode",
        );

        if (isImageMask || hasMaskEntry || isSpecialCodec) {
          continue;
        }

        let optimizedThisImage = false;
        const colorInfo = resolveSafeColorChannels(dict, pdfDoc.context);

        if (
          options.mode !== "lossless" &&
          colorInfo !== null &&
          !hasCustomDecodeArray(dict, colorInfo.channels)
        ) {
          const wObj = dict.lookup(PDFName.of("Width"));
          const hObj = dict.lookup(PDFName.of("Height"));
          const bpcObj = dict.lookup(PDFName.of("BitsPerComponent"));
          const width = wObj instanceof PDFNumber ? wObj.asNumber() : 0;
          const height = hObj instanceof PDFNumber ? hObj.asNumber() : 0;
          const bpc = bpcObj instanceof PDFNumber ? bpcObj.asNumber() : 8;
          const smaskRef = dict.get(PDFName.of("SMask"));

          // 1. Embedded JPEG (/DCTDecode)
          if (filterNames.length === 1 && filterNames[0] === "DCTDecode") {
            let result = await optimizeEmbeddedJpeg(stream.contents, options, {
              preserveRawOrientation: true,
            });

            if (result) {
              let smaskPrepared: ReturnType<typeof tryDownsampleSMask> = null;
              if (result.downsampled && smaskRef instanceof PDFRef) {
                smaskPrepared = tryDownsampleSMask(
                  pdfDoc,
                  smaskRef,
                  result.width,
                  result.height,
                );
                if (!smaskPrepared) {
                  // Cannot align SMask -> retry quality-only compression at original dimensions.
                  result = await optimizeEmbeddedJpeg(
                    stream.contents,
                    { ...options, maxImageDimension: 0 },
                    { preserveRawOrientation: true },
                  );
                }
              }

              if (result) {
                const totalOld =
                  stream.contents.byteLength +
                  (smaskPrepared ? smaskPrepared.origBytes : 0);
                const totalNew =
                  result.bytes.byteLength +
                  (smaskPrepared ? smaskPrepared.newBytes.byteLength : 0);

                if (totalNew < totalOld) {
                  stream.updateContents(result.bytes);
                  dict.set(PDFName.of("Width"), PDFNumber.of(result.width));
                  dict.set(PDFName.of("Height"), PDFNumber.of(result.height));
                  dict.set(PDFName.of("ColorSpace"), PDFName.of("DeviceRGB"));
                  dict.set(PDFName.of("BitsPerComponent"), PDFNumber.of(8));
                  dict.set(PDFName.of("Filter"), PDFName.of("DCTDecode"));
                  dict.delete(PDFName.of("DecodeParms"));
                  dict.delete(PDFName.of("ColorTransform"));
                  dict.set(
                    PDFName.of("Length"),
                    PDFNumber.of(result.bytes.byteLength),
                  );
                  if (smaskPrepared) {
                    applySMaskDownsample(
                      smaskPrepared,
                      result.width,
                      result.height,
                    );
                  }
                  imagesOptimized++;
                  if (result.downsampled) imagesDownsampled++;
                  optimizedThisImage = true;
                }
              }
            }
          } else if (
            bpc === 8 &&
            width > 0 &&
            height > 0 &&
            stream.contents.byteLength >= 16_384 &&
            width * height >= 64 * 64 &&
            (filterNames.length === 0 ||
              (filterNames.length === 1 && filterNames[0] === "FlateDecode"))
          ) {
            // 2. Large FlateDecode / raw RGB or Grayscale raster image -> MozJPEG vs Flate-9
            const pixels = decodeFlateImagePixels(
              stream,
              width,
              height,
              colorInfo.channels,
            );
            if (pixels) {
              const imageData = pixelsToRgbaImageData(
                pixels,
                width,
                height,
                colorInfo.channels,
              );
              let jpegResult = await encodeImageDataForPdf(imageData, options);

              if (jpegResult) {
                let smaskPrepared: ReturnType<typeof tryDownsampleSMask> = null;
                if (jpegResult.downsampled && smaskRef instanceof PDFRef) {
                  smaskPrepared = tryDownsampleSMask(
                    pdfDoc,
                    smaskRef,
                    jpegResult.width,
                    jpegResult.height,
                  );
                  if (!smaskPrepared) {
                    jpegResult = await encodeImageDataForPdf(imageData, {
                      ...options,
                      maxImageDimension: 0,
                    });
                  }
                }

                if (jpegResult) {
                  const totalOld =
                    stream.contents.byteLength +
                    (smaskPrepared ? smaskPrepared.origBytes : 0);
                  const totalNew =
                    jpegResult.bytes.byteLength +
                    (smaskPrepared ? smaskPrepared.newBytes.byteLength : 0);

                  if (totalNew < totalOld * 0.92) {
                    stream.updateContents(jpegResult.bytes);
                    dict.set(PDFName.of("Width"), PDFNumber.of(jpegResult.width));
                    dict.set(
                      PDFName.of("Height"),
                      PDFNumber.of(jpegResult.height),
                    );
                    dict.set(PDFName.of("ColorSpace"), PDFName.of("DeviceRGB"));
                    dict.set(PDFName.of("BitsPerComponent"), PDFNumber.of(8));
                    dict.set(PDFName.of("Filter"), PDFName.of("DCTDecode"));
                    dict.delete(PDFName.of("DecodeParms"));
                    dict.delete(PDFName.of("ColorTransform"));
                    dict.set(
                      PDFName.of("Length"),
                      PDFNumber.of(jpegResult.bytes.byteLength),
                    );
                    if (smaskPrepared) {
                      applySMaskDownsample(
                        smaskPrepared,
                        jpegResult.width,
                        jpegResult.height,
                      );
                    }
                    imagesOptimized++;
                    if (jpegResult.downsampled) imagesDownsampled++;
                    optimizedThisImage = true;
                  }
                }
              }
            }
          }
        }

        if (
          !optimizedThisImage &&
          options.pdfRecompressStreams &&
          recompressRawStreamFlate9(stream)
        ) {
          streamsRecompressed++;
          imagesOptimized++;
        }
        continue;
      }

      // Non-image stream (content stream, form XObject, font program, CMap, etc.)
      if (
        options.pdfRecompressStreams &&
        typeVal !== PDFName.of("Metadata") &&
        subtypeVal !== PDFName.of("XML")
      ) {
        if (recompressRawStreamFlate9(stream)) {
          streamsRecompressed++;
        }
      }
    }

    throwIfAborted(input.signal);

    let metadataStripped = false;
    if (options.stripMetadata && !isPdfA1) {
      metadataStripped = stripPdfMetadataAndBloat(pdfDoc);
    } else if (options.stripMetadata && isPdfA1) {
      notes.push("Preserved XMP metadata to maintain PDF/A-1 validity.");
    }

    onProgress?.({ percent: 92, stage: "Packing PDF object streams…" });

    const useObjectStreams = !isPdfA1 && options.pdfUseObjectStreams;
    const savedBytes = await pdfDoc.save({
      useObjectStreams,
      rewrite: true,
      addDefaultPage: false,
      updateFieldAppearances: false,
      objectsPerTick: 400,
    });

    throwIfAborted(input.signal);

    if (!validatePdfOutput(savedBytes)) {
      throw new DocumentCompressionError(
        "CORRUPTED",
        "Compressed PDF failed structural integrity verification.",
      );
    }

    // Never return a larger file (unless the user explicitly requested password removal)
    const isSmaller = savedBytes.byteLength < input.file.size;
    if (!isSmaller && !wasDecrypted) {
      notes.push(
        "Original PDF is already more compact — kept original bytes unchanged.",
      );
      const origCopy = bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      ) as ArrayBuffer;
      return {
        buffer: origCopy,
        mimeType: DOCUMENT_FORMAT_SPECS.pdf.mimeTypes[0],
        originalBytes: input.file.size,
        compressedBytes: input.file.size,
        keptOriginal: true,
        report: {
          engineId: "pdf",
          modeApplied: options.mode,
          outcome: "already-optimal",
          imagesInspected,
          imagesOptimized: 0,
          imagesDownsampled: 0,
          streamsRecompressed: 0,
          metadataStripped: false,
          pageCount,
          notes,
        },
      };
    }

    onProgress?.({ percent: 100, stage: "Completed" });

    const report: DocumentOptimizationReport = {
      engineId: "pdf",
      modeApplied: options.mode,
      outcome: isSmaller ? "compressed" : "kept-original",
      imagesInspected,
      imagesOptimized,
      imagesDownsampled,
      streamsRecompressed,
      metadataStripped,
      pageCount,
      ...(wasDecrypted ? { wasDecrypted: true } : {}),
      notes,
    };

    return {
      buffer: savedBytes.buffer.slice(
        savedBytes.byteOffset,
        savedBytes.byteOffset + savedBytes.byteLength,
      ) as ArrayBuffer,
      mimeType: DOCUMENT_FORMAT_SPECS.pdf.mimeTypes[0],
      originalBytes: input.file.size,
      compressedBytes: savedBytes.byteLength,
      keptOriginal: false,
      report,
    };
  },
};
