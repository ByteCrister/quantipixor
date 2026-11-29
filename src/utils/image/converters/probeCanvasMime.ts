/**
 * Probes whether the browser's canvas encoder can successfully encode an image
 * in the given MIME format (checks `OffscreenCanvas` in workers or DOM `<canvas>`).
 */
export async function probeCanvasMime(
  mime: string,
  quality?: number,
): Promise<boolean> {
  if (typeof OffscreenCanvas !== "undefined") {
    try {
      const canvas = new OffscreenCanvas(2, 2);
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#7a8fb8";
        ctx.fillRect(0, 0, 2, 2);
        const blob = await canvas.convertToBlob({ type: mime, quality });
        canvas.width = 0;
        canvas.height = 0;
        return blob.size > 0 && blob.type === mime;
      }
    } catch {
      // Fall through to HTMLCanvasElement probe
    }
  }

  return new Promise((resolve) => {
    if (typeof document === "undefined") {
      resolve(false);
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = 2;
    canvas.height = 2;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      resolve(false);
      return;
    }

    ctx.fillStyle = "#7a8fb8";
    ctx.fillRect(0, 0, 2, 2);

    canvas.toBlob(
      (blob) => {
        canvas.width = 0;
        canvas.height = 0;
        resolve(blob !== null && blob.size > 0 && blob.type === mime);
      },
      mime,
      quality,
    );
  });
}