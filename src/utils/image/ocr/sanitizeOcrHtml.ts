const ALLOWED_TAGS = new Set([
  "div",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "p",
  "br",
  "span",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "ul",
  "ol",
  "li",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "blockquote",
  "pre",
  "code",
  "hr",
]);

const SAFE_STYLE_PROPS = new Set([
  "margin",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "padding",
  "text-align",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "line-height",
  "border",
  "border-collapse",
  "border-top",
  "white-space",
  "display",
  "width",
  "min-width",
]);

function sanitizeStyleAttribute(styleValue: string): string {
  const safeRules: string[] = [];
  for (const decl of styleValue.split(";")) {
    const colonIdx = decl.indexOf(":");
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    if (!SAFE_STYLE_PROPS.has(prop)) continue;
    if (/url\s*\(|expression\s*\(|javascript:/i.test(val)) continue;
    safeRules.push(`${prop}: ${val}`);
  }
  return safeRules.join("; ");
}

function sanitizeNode(node: Node, targetDoc: Document): Node | null {
  if (node.nodeType === Node.TEXT_NODE) {
    return targetDoc.createTextNode(node.textContent ?? "");
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (tag === "script" || tag === "style" || tag === "iframe" || tag === "object" || tag === "embed") {
    return null;
  }

  if (!ALLOWED_TAGS.has(tag)) {
    const frag = targetDoc.createDocumentFragment();
    for (const child of Array.from(el.childNodes)) {
      const cleanChild = sanitizeNode(child, targetDoc);
      if (cleanChild) frag.appendChild(cleanChild);
    }
    return frag;
  }

  const cleanEl = targetDoc.createElement(tag);
  const style = el.getAttribute("style");
  if (style) {
    const cleanStyle = sanitizeStyleAttribute(style);
    if (cleanStyle) cleanEl.setAttribute("style", cleanStyle);
  }

  const classAttr = el.getAttribute("class");
  if (classAttr) {
    const safeClass = classAttr.replace(/[^a-zA-Z0-9 _:-]/g, "").trim();
    if (safeClass) cleanEl.setAttribute("class", safeClass);
  }

  for (const child of Array.from(el.childNodes)) {
    const cleanChild = sanitizeNode(child, targetDoc);
    if (cleanChild) cleanEl.appendChild(cleanChild);
  }

  return cleanEl;
}

/**
 * Sanitizes OCR-produced HTML against XSS while preserving semantic document tags
 * (headings, paragraphs, lists, tables, preformatted text, and basic layout styles).
 */
export function sanitizeOcrHtml(dirtyHtml: string): string {
  if (!dirtyHtml.trim()) return "";

  if (typeof DOMParser !== "undefined" && typeof document !== "undefined") {
    const parser = new DOMParser();
    const parsed = parser.parseFromString(dirtyHtml, "text/html");
    const container = document.createElement("div");
    for (const child of Array.from(parsed.body.childNodes)) {
      const clean = sanitizeNode(child, document);
      if (clean) container.appendChild(clean);
    }
    return container.innerHTML;
  }

  // Fallback for non-DOM environments (strips tags/handlers defensively)
  return dirtyHtml
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, "")
    .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "");
}
