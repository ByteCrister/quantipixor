/**
 * Fast sampled structural similarity (SSIM) over 8x8 luminance+alpha blocks.
 * Samples up to ~400 blocks evenly across the image (< 2 ms even for 4K images)
 * to guard palette quantization against introducing visible gradient banding.
 */
export function computeSampledSsim(
  originalRgba: Uint8ClampedArray,
  compressedRgba: Uint8ClampedArray,
  width: number,
  height: number,
): number {
  if (width < 8 || height < 8) return 1;

  const blocksX = Math.floor(width / 8);
  const blocksY = Math.floor(height / 8);
  const totalBlocks = blocksX * blocksY;
  if (totalBlocks === 0) return 1;

  const targetSamples = 400;
  const stride = Math.max(1, Math.floor(Math.sqrt(totalBlocks / targetSamples)));

  const c1 = (0.01 * 255) ** 2;
  const c2 = (0.03 * 255) ** 2;
  const c1Alpha = (0.01 * 255) ** 2;
  const c2Alpha = (0.03 * 255) ** 2;

  let ssimSum = 0;
  let count = 0;

  for (let by = 0; by < blocksY; by += stride) {
    const py = by * 8;
    for (let bx = 0; bx < blocksX; bx += stride) {
      const px = bx * 8;

      let mx = 0;
      let my = 0;
      let ax = 0;
      let ay = 0;

      for (let dy = 0; dy < 8; dy++) {
        const rowBase = ((py + dy) * width + px) * 4;
        for (let dx = 0; dx < 8; dx++) {
          const idx = rowBase + dx * 4;
          const lumOrig =
            0.299 * originalRgba[idx]! +
            0.587 * originalRgba[idx + 1]! +
            0.114 * originalRgba[idx + 2]!;
          const lumComp =
            0.299 * compressedRgba[idx]! +
            0.587 * compressedRgba[idx + 1]! +
            0.114 * compressedRgba[idx + 2]!;
          mx += lumOrig;
          my += lumComp;
          ax += originalRgba[idx + 3]!;
          ay += compressedRgba[idx + 3]!;
        }
      }

      mx /= 64;
      my /= 64;
      ax /= 64;
      ay /= 64;

      let vx = 0;
      let vy = 0;
      let vxy = 0;
      let vax = 0;
      let vay = 0;
      let vaxy = 0;

      for (let dy = 0; dy < 8; dy++) {
        const rowBase = ((py + dy) * width + px) * 4;
        for (let dx = 0; dx < 8; dx++) {
          const idx = rowBase + dx * 4;
          const ox =
            0.299 * originalRgba[idx]! +
            0.587 * originalRgba[idx + 1]! +
            0.114 * originalRgba[idx + 2]! -
            mx;
          const oy =
            0.299 * compressedRgba[idx]! +
            0.587 * compressedRgba[idx + 1]! +
            0.114 * compressedRgba[idx + 2]! -
            my;
          vx += ox * ox;
          vy += oy * oy;
          vxy += ox * oy;

          const oax = originalRgba[idx + 3]! - ax;
          const oay = compressedRgba[idx + 3]! - ay;
          vax += oax * oax;
          vay += oay * oay;
          vaxy += oax * oay;
        }
      }

      vx /= 63;
      vy /= 63;
      vxy /= 63;
      vax /= 63;
      vay /= 63;
      vaxy /= 63;

      const lumSsim =
        ((2 * mx * my + c1) * (2 * vxy + c2)) /
        ((mx * mx + my * my + c1) * (vx + vy + c2));
      const alphaSsim =
        ((2 * ax * ay + c1Alpha) * (2 * vaxy + c2Alpha)) /
        ((ax * ax + ay * ay + c1Alpha) * (vax + vay + c2Alpha));

      ssimSum += lumSsim * 0.8 + alphaSsim * 0.2;
      count++;
    }
  }

  return count > 0 ? ssimSum / count : 1;
}
