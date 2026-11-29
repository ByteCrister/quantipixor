/**
 * Reads a `Blob` or `File` into a Base64 Data URL with optional `AbortSignal` support.
 */
export function blobToDataUrl(
  blob: Blob,
  signal?: AbortSignal,
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const abortErr = new Error("Aborted");
      abortErr.name = "AbortError";
      reject(abortErr);
      return;
    }

    const reader = new FileReader();

    const cleanup = () => {
      signal?.removeEventListener("abort", onAbort);
    };

    const onAbort = () => {
      try {
        reader.abort();
      } catch {
        // ignore
      }
      cleanup();
      const abortErr = new Error("Aborted");
      abortErr.name = "AbortError";
      reject(abortErr);
    };

    reader.onloadend = () => {
      cleanup();
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Failed to read file as data URL"));
      }
    };

    reader.onerror = () => {
      cleanup();
      reject(reader.error ?? new Error("FileReader failed"));
    };

    signal?.addEventListener("abort", onAbort, { once: true });
    reader.readAsDataURL(blob);
  });
}
