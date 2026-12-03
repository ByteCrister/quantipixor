const ICONDIR_SIZE = 6;
const ICONDIRENTRY_SIZE = 16;
const BITMAPINFOHEADER_SIZE = 40;

export interface ClientIcoFrameInput {
  width: number;
  height: number;
  imageData: ImageData;
  pngBytes?: Uint8Array;
}

function buildXorAndMasks(imageData: ImageData): {
  dib: Uint8Array;
  andMask: Uint8Array;
} {
  const { width, height, data } = imageData;
  const rowBytes = width * 4;
  const dib = new Uint8Array(width * height * 4);
  const andStride = ((width + 31) >>> 5) * 4;
  const andMask = new Uint8Array(andStride * height);

  for (let y = 0; y < height; y++) {
    const srcRow = y * rowBytes;
    const dstY = height - 1 - y;
    const dstRow = dstY * rowBytes;
    const andRowOffset = dstY * andStride;

    for (let x = 0; x < width; x++) {
      const s = srcRow + x * 4;
      const d = dstRow + x * 4;
      const alpha = data[s + 3]!;

      if (alpha === 0) {
        // Zero RGB on fully transparent pixels for clean legacy masking
        dib[d] = 0;
        dib[d + 1] = 0;
        dib[d + 2] = 0;
        dib[d + 3] = 0;
        andMask[andRowOffset + (x >>> 3)]! |= 0x80 >>> (x & 7);
      } else {
        dib[d] = data[s + 2]!; // B
        dib[d + 1] = data[s + 1]!; // G
        dib[d + 2] = data[s]!; // R
        dib[d + 3] = alpha; // A
      }
    }
  }

  return { dib, andMask };
}

function buildBmpPayload(frame: ClientIcoFrameInput): Uint8Array {
  const { width, height, imageData } = frame;
  const { dib, andMask } = buildXorAndMasks(imageData);
  const imageByteLength = dib.byteLength + andMask.byteLength;
  const totalLen = BITMAPINFOHEADER_SIZE + imageByteLength;
  const buf = new ArrayBuffer(totalLen);
  const view = new DataView(buf);

  view.setUint32(0, BITMAPINFOHEADER_SIZE, true);
  view.setInt32(4, width, true);
  view.setInt32(8, height * 2, true); // XOR + AND mask height per ICO spec
  view.setUint16(12, 1, true);
  view.setUint16(14, 32, true);
  view.setUint32(16, 0, true); // BI_RGB
  view.setUint32(20, imageByteLength, true);

  const out = new Uint8Array(buf);
  out.set(dib, BITMAPINFOHEADER_SIZE);
  out.set(andMask, BITMAPINFOHEADER_SIZE + dib.byteLength);
  return out;
}

/**
 * Encodes multi-resolution frames into raw `.ico` bytes purely in JS.
 * Frames `< 128px` use universal 32-bit BGRA DIB + 1-bpp AND mask payloads,
 * while `128px+` frames use PNG-in-ICO when `pngBytes` is provided (supported by
 * all modern browsers and Windows Vista+).
 */
export function createClientIcoBytes(frames: ClientIcoFrameInput[]): Uint8Array {
  if (frames.length === 0) {
    throw new Error("At least one frame is required to build favicon.ico");
  }

  const sortedFrames = frames.toSorted((a, b) => a.width - b.width);

  const payloads = sortedFrames.map((frame) => {
    if (frame.width < 1 || frame.height < 1 || frame.width > 256 || frame.height > 256) {
      throw new Error(
        `ICO frame dimensions must be between 1x1 and 256x256 (got ${frame.width}x${frame.height})`,
      );
    }
    if (frame.width >= 128 && frame.pngBytes && frame.pngBytes.byteLength > 0) {
      return frame.pngBytes;
    }
    return buildBmpPayload(frame);
  });

  const dirSize = ICONDIR_SIZE + ICONDIRENTRY_SIZE * sortedFrames.length;
  const totalSize =
    dirSize + payloads.reduce((sum, payload) => sum + payload.byteLength, 0);

  const outBuf = new ArrayBuffer(totalSize);
  const outView = new DataView(outBuf);
  const outBytes = new Uint8Array(outBuf);

  // ICONDIR header
  outView.setUint16(0, 0, true);
  outView.setUint16(2, 1, true); // 1 = ICO
  outView.setUint16(4, sortedFrames.length, true);

  let dataOffset = dirSize;
  for (let i = 0; i < sortedFrames.length; i++) {
    const frame = sortedFrames[i]!;
    const payload = payloads[i]!;
    const entryOffset = ICONDIR_SIZE + i * ICONDIRENTRY_SIZE;

    outBytes[entryOffset] = frame.width >= 256 ? 0 : frame.width;
    outBytes[entryOffset + 1] = frame.height >= 256 ? 0 : frame.height;
    outBytes[entryOffset + 2] = 0;
    outBytes[entryOffset + 3] = 0;
    outView.setUint16(entryOffset + 4, 1, true);
    outView.setUint16(entryOffset + 6, 32, true);
    outView.setUint32(entryOffset + 8, payload.byteLength, true);
    outView.setUint32(entryOffset + 12, dataOffset, true);

    outBytes.set(payload, dataOffset);
    dataOffset += payload.byteLength;
  }

  return outBytes;
}

/**
 * Encodes multi-resolution frames into a valid Windows `.ico` `Blob` purely in the browser.
 */
export function createClientIcoBlob(frames: ClientIcoFrameInput[]): Blob {
  const bytes = createClientIcoBytes(frames);
  return new Blob(
    [
      bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      ) as ArrayBuffer,
    ],
    { type: "image/x-icon" },
  );
}
