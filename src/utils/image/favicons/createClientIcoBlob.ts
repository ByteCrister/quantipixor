const ICONDIR_SIZE = 6;
const ICONDIRENTRY_SIZE = 16;
const BITMAPINFOHEADER_SIZE = 40;

export interface ClientIcoFrameInput {
  width: number;
  height: number;
  imageData: ImageData;
  pngBytes?: Uint8Array;
}

function rgbaToBottomUpBgra(imageData: ImageData): Uint8Array {
  const { width, height, data } = imageData;
  const rowBytes = width * 4;
  const dib = new Uint8Array(width * height * 4);

  for (let y = 0; y < height; y++) {
    const srcRow = y * rowBytes;
    const dstRow = (height - 1 - y) * rowBytes;
    for (let x = 0; x < rowBytes; x += 4) {
      const s = srcRow + x;
      const d = dstRow + x;
      dib[d] = data[s + 2]!;     // B
      dib[d + 1] = data[s + 1]!; // G
      dib[d + 2] = data[s]!;     // R
      dib[d + 3] = data[s + 3]!; // A
    }
  }

  return dib;
}

function buildBmpPayload(frame: ClientIcoFrameInput): Uint8Array {
  const { width, height, imageData } = frame;
  const dibPixels = rgbaToBottomUpBgra(imageData);
  const totalLen = BITMAPINFOHEADER_SIZE + dibPixels.byteLength;
  const buf = new ArrayBuffer(totalLen);
  const view = new DataView(buf);

  view.setUint32(0, BITMAPINFOHEADER_SIZE, true);
  view.setInt32(4, width, true);
  view.setInt32(8, height * 2, true); // XOR + AND mask height per ICO spec
  view.setUint16(12, 1, true);
  view.setUint16(14, 32, true);
  view.setUint32(16, 0, true); // BI_RGB
  view.setUint32(20, dibPixels.byteLength, true);

  const out = new Uint8Array(buf);
  out.set(dibPixels, BITMAPINFOHEADER_SIZE);
  return out;
}

/**
 * Encodes multi-resolution frames into a valid Windows `.ico` `Blob` purely in the browser.
 * Frames `< 256px` use universal 32-bit BGRA DIB payloads, while `256x256` frames
 * use compact PNG-in-ICO encoding (supported by all modern browsers and Windows Vista+).
 */
export function createClientIcoBlob(frames: ClientIcoFrameInput[]): Blob {
  if (frames.length === 0) {
    throw new Error("At least one frame is required to build favicon.ico");
  }

  const payloads = frames.map((frame) => {
    if (frame.width > 256 || frame.height > 256) {
      throw new Error(
        `ICO frame dimensions must be <= 256px (got ${frame.width}x${frame.height})`,
      );
    }
    if (frame.width >= 256 && frame.pngBytes) {
      return frame.pngBytes;
    }
    return buildBmpPayload(frame);
  });

  const dirSize = ICONDIR_SIZE + ICONDIRENTRY_SIZE * frames.length;
  const totalSize =
    dirSize + payloads.reduce((sum, payload) => sum + payload.byteLength, 0);

  const outBuf = new ArrayBuffer(totalSize);
  const outView = new DataView(outBuf);
  const outBytes = new Uint8Array(outBuf);

  // ICONDIR header
  outView.setUint16(0, 0, true);
  outView.setUint16(2, 1, true); // 1 = ICO
  outView.setUint16(4, frames.length, true);

  let dataOffset = dirSize;
  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i]!;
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

  return new Blob([outBuf], { type: "image/x-icon" });
}
