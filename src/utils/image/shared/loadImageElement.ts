/**
 * Loads an image URL (object URL, data URL, or remote URL) into an HTMLImageElement.
 * Browser-only helper.
 */
export function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") {
      reject(new Error("loadImageElement can only run in a browser environment"));
      return;
    }
    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load image"));
    img.src = url;
  });
}
