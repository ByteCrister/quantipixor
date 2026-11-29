/**
 * Lightweight, zero-dependency lossless SVG optimizer that preserves vector geometry,
 * scripts, styles, CDATA blocks, and text whitespace while stripping redundant metadata,
 * comments, editor attributes, and inter-tag whitespace.
 */
export function optimizeSvgBytes(inputBytes: Uint8Array): Uint8Array | null {
  const originalText = new TextDecoder("utf-8", { fatal: false }).decode(
    inputBytes,
  );
  if (!/<svg[\s>]/i.test(originalText)) return null;

  // Protect sensitive blocks (CDATA, <style>, <script>, <text>, <tspan>) from whitespace/comment edits.
  const placeholders: string[] = [];
  const stash = (match: string): string => {
    const token = `__QX_SVG_KEEP_${placeholders.length}__`;
    placeholders.push(match);
    return token;
  };

  let svg = originalText
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, stash)
    .replace(/<(script|style|text|tspan)\b[^>]*>[\s\S]*?<\/\1>/gi, stash);

  // Strip XML declaration, DOCTYPE, comments, and editor metadata tags.
  svg = svg
    .replace(/<\?xml[\s\S]*?\?>/gi, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<metadata\b[^>]*>[\s\S]*?<\/metadata>/gi, "")
    .replace(/<sodipodi:namedview\b[^>]*?(?:\/>|>[\s\S]*?<\/sodipodi:namedview>)/gi, "")
    .replace(/<defs\s*\/>/gi, "")
    .replace(/<defs\s*>\s*<\/defs>/gi, "");

  // Strip Inkscape / Sodipodi / Illustrator / Sketch namespaces & attributes.
  svg = svg
    .replace(/\s+xmlns:(?:inkscape|sodipodi|sketch|i|serif)="[^"]*"/gi, "")
    .replace(/\s+(?:inkscape|sodipodi|sketch|i):[a-zA-Z0-9_-]+="[^"]*"/gi, "");

  // Collapse redundant whitespace inside opening/closing tags and between tags.
  svg = svg
    .replace(/>\s+</g, "><")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+>/g, ">")
    .replace(/\s+\/>/g, "/>")
    .trim();

  // Restore protected blocks verbatim.
  svg = svg.replace(/__QX_SVG_KEEP_(\d+)__/g, (_full, idx: string) => {
    return placeholders[Number(idx)] ?? "";
  });

  if (!/<svg[\s>]/i.test(svg)) return null;

  const optimizedBytes = new TextEncoder().encode(svg);
  if (optimizedBytes.byteLength >= inputBytes.byteLength) return null;
  return optimizedBytes;
}
