const FULL_HASH_THRESHOLD_BYTES = 512 * 1024; // 512 KB
const SAMPLE_HEAD_BYTES = 256 * 1024;
const SAMPLE_SLICE_BYTES = 64 * 1024;

function fallbackDigestHex(bytes: Uint8Array): string {
  // Deterministic 128-bit FNV-1a style fallback when crypto.subtle is unavailable (e.g. non-secure HTTP LAN).
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5 ^ 0x9e3779b9;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]!;
    h1 ^= b;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= b ^ (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, "0") +
    (h2 >>> 0).toString(16).padStart(8, "0")
  );
}

/**
 * Computes a content-based hash for deduplicating uploaded files.
 *
 * - Files up to 512 KB are hashed in full via SHA-256.
 * - Larger files hash head (256 KB) + middle (64 KB) + tail (64 KB) + size + MIME
 *   so dropping hundreds of multi-megabyte photos does not allocate gigabytes in memory.
 */
export async function computeFileHash(file: File): Promise<string> {
  let payload: Uint8Array<ArrayBuffer>;

  if (file.size <= FULL_HASH_THRESHOLD_BYTES) {
    const buffer = await file.arrayBuffer();
    payload = new Uint8Array(buffer);
  } else {
    const headEnd = Math.min(SAMPLE_HEAD_BYTES, file.size);
    const midStart = Math.max(
      headEnd,
      Math.floor((file.size - SAMPLE_SLICE_BYTES) / 2),
    );
    const midEnd = Math.min(file.size, midStart + SAMPLE_SLICE_BYTES);
    const tailStart = Math.max(midEnd, file.size - SAMPLE_SLICE_BYTES);

    const [headBuf, midBuf, tailBuf] = await Promise.all([
      file.slice(0, headEnd).arrayBuffer(),
      midEnd > midStart ? file.slice(midStart, midEnd).arrayBuffer() : Promise.resolve(new ArrayBuffer(0)),
      file.size > tailStart ? file.slice(tailStart).arrayBuffer() : Promise.resolve(new ArrayBuffer(0)),
    ]);

    const meta = new TextEncoder().encode(`${file.size}::${file.type}`);
    const totalLen =
      headBuf.byteLength + midBuf.byteLength + tailBuf.byteLength + meta.length;
    payload = new Uint8Array(totalLen);

    let offset = 0;
    payload.set(new Uint8Array(headBuf), offset);
    offset += headBuf.byteLength;
    payload.set(new Uint8Array(midBuf), offset);
    offset += midBuf.byteLength;
    payload.set(new Uint8Array(tailBuf), offset);
    offset += tailBuf.byteLength;
    payload.set(meta, offset);
  }

  if (typeof globalThis.crypto?.subtle?.digest === "function") {
    const hashBuffer = await globalThis.crypto.subtle.digest("SHA-256", payload);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  return `${fallbackDigestHex(payload)}-${file.size}`;
}
