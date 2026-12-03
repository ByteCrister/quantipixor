import sharp from "sharp";

const ICONDIR_SIZE = 6;
const ICONDIRENTRY_SIZE = 16;
const BITMAPINFOHEADER_SIZE = 40;
const CHANNELS_RGBA = 4;

interface RawFrame {
  width: number;
  height: number;
  dib: Buffer;
  andMask: Buffer;
}

function createHeader(count: number): Buffer {
  const buf = Buffer.alloc(ICONDIR_SIZE);
  buf.writeUInt16LE(0, 0); // Reserved, must be 0
  buf.writeUInt16LE(1, 2); // Image type: 1 = ICO
  buf.writeUInt16LE(count, 4);
  return buf;
}

function createDirectoryEntry(frame: RawFrame, offset: number): Buffer {
  const buf = Buffer.alloc(ICONDIRENTRY_SIZE);
  const size = BITMAPINFOHEADER_SIZE + frame.dib.length + frame.andMask.length;

  buf.writeUInt8(frame.width >= 256 ? 0 : frame.width, 0);
  buf.writeUInt8(frame.height >= 256 ? 0 : frame.height, 1);
  buf.writeUInt8(0, 2); // Palette size (0 = no palette)
  buf.writeUInt8(0, 3); // Reserved
  buf.writeUInt16LE(1, 4); // Color planes
  buf.writeUInt16LE(CHANNELS_RGBA * 8, 6); // Bits per pixel (32)
  buf.writeUInt32LE(size, 8);
  buf.writeUInt32LE(offset, 12);
  return buf;
}

function createBitmapInfoHeader(width: number, height: number, dataLength: number): Buffer {
  const buf = Buffer.alloc(BITMAPINFOHEADER_SIZE);
  buf.writeUInt32LE(BITMAPINFOHEADER_SIZE, 0);
  buf.writeInt32LE(width, 4);
  buf.writeInt32LE(height * 2, 8); // Doubled in ICO spec for XOR + AND mask height
  buf.writeUInt16LE(1, 12); // Planes
  buf.writeUInt16LE(CHANNELS_RGBA * 8, 14); // BitCount (32)
  buf.writeUInt32LE(0, 16); // Compression: BI_RGB (0)
  buf.writeUInt32LE(dataLength, 20);
  return buf;
}

function rgbaToBottomUpBgraAndMask(
  rgba: Buffer,
  width: number,
  height: number,
): { dib: Buffer; andMask: Buffer } {
  const rowBytes = width * CHANNELS_RGBA;
  const dib = Buffer.allocUnsafe(rgba.length);
  const andStride = ((width + 31) >>> 5) * 4;
  const andMask = Buffer.alloc(andStride * height);

  for (let y = 0; y < height; y++) {
    const srcRow = y * rowBytes;
    const dstY = height - 1 - y;
    const dstRow = dstY * rowBytes;
    const andRowOffset = dstY * andStride;

    for (let x = 0; x < width; x++) {
      const s = srcRow + x * CHANNELS_RGBA;
      const d = dstRow + x * CHANNELS_RGBA;
      const alpha = rgba[s + 3]!;

      if (alpha === 0) {
        dib[d] = 0;
        dib[d + 1] = 0;
        dib[d + 2] = 0;
        dib[d + 3] = 0;
        andMask[andRowOffset + (x >>> 3)] |= 0x80 >>> (x & 7);
      } else {
        dib[d] = rgba[s + 2]!; // B
        dib[d + 1] = rgba[s + 1]!; // G
        dib[d + 2] = rgba[s]!; // R
        dib[d + 3] = alpha; // A
      }
    }
  }

  return { dib, andMask };
}

/**
 * Packs one or more PNG/image buffers into a multi-resolution `.ico` Buffer
 * using Sharp for decoding and uncompressed 32-bit BGRA DIB + 1-bpp AND mask encoding.
 */
export async function createIcoBuffer(imageBuffers: Buffer[]): Promise<Buffer> {
  if (imageBuffers.length === 0) {
    throw new Error("At least one image buffer is required to build an ICO file");
  }

  const frames: RawFrame[] = await Promise.all(
    imageBuffers.map(async (input) => {
      const { data, info } = await sharp(input)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

      if (info.width > 256 || info.height > 256) {
        throw new Error(`ICO frame dimensions must be <= 256px (got ${info.width}x${info.height})`);
      }

      const { dib, andMask } = rgbaToBottomUpBgraAndMask(data, info.width, info.height);
      return {
        width: info.width,
        height: info.height,
        dib,
        andMask,
      };
    }),
  );

  const header = createHeader(frames.length);
  const parts: Buffer[] = [header];
  let offset = ICONDIR_SIZE + ICONDIRENTRY_SIZE * frames.length;

  for (const frame of frames) {
    parts.push(createDirectoryEntry(frame, offset));
    offset += BITMAPINFOHEADER_SIZE + frame.dib.length + frame.andMask.length;
  }

  for (const frame of frames) {
    parts.push(
      createBitmapInfoHeader(
        frame.width,
        frame.height,
        frame.dib.length + frame.andMask.length,
      ),
    );
    parts.push(frame.dib);
    parts.push(frame.andMask);
  }

  return Buffer.concat(parts, offset);
}
