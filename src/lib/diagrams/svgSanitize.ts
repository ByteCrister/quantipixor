/**
 * Sanitizes external SVG markup (e.g. from PlantUML server) before DOM injection
 * and allows prefixing internal element IDs so minimap/preview never collide.
 */
export function sanitizeSvgMarkup(svg: string): string {
    if (!svg) return "";
    if (typeof DOMParser === "undefined") {
        return svg
            .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
            .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
            .replace(/javascript:/gi, "");
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(svg, "image/svg+xml");
    const parseError = doc.querySelector("parsererror");
    if (parseError) {
        return svg
            .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
            .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
            .replace(/javascript:/gi, "");
    }

    const blockedTags = ["script", "iframe", "object", "embed"];
    for (const tag of blockedTags) {
        const nodes = doc.querySelectorAll(tag);
        nodes.forEach((node) => node.remove());
    }

    const allElements = doc.querySelectorAll("*");
    allElements.forEach((el) => {
        for (const attr of Array.from(el.attributes)) {
            const name = attr.name.toLowerCase();
            const val = attr.value.trim().toLowerCase();
            if (name.startsWith("on")) {
                el.removeAttribute(attr.name);
            } else if (
                (name === "href" || name === "xlink:href" || name === "src") &&
                (val.startsWith("javascript:") || val.startsWith("data:text/html"))
            ) {
                el.removeAttribute(attr.name);
            }
        }
    });

    const svgRoot = doc.querySelector("svg");
    return svgRoot ? svgRoot.outerHTML : "";
}

/**
 * Extracts normalized viewBox dimensions from an SVG string.
 */
export function parseSvgDimensions(svg: string): {
    minX: number;
    minY: number;
    width: number;
    height: number;
} {
    const viewBoxMatch = svg.match(/viewBox\s*=\s*["']([^"']+)["']/i);
    if (viewBoxMatch) {
        const parts = viewBoxMatch[1]
            .trim()
            .split(/[\s,]+/)
            .map(Number);
        if (parts.length === 4 && parts.every((n) => Number.isFinite(n))) {
            const [minX, minY, width, height] = parts;
            if (width > 0 && height > 0) {
                return { minX, minY, width, height };
            }
        }
    }

    const widthMatch = svg.match(/\bwidth\s*=\s*["']([\d.]+)(?:px)?["']/i);
    const heightMatch = svg.match(/\bheight\s*=\s*["']([\d.]+)(?:px)?["']/i);
    const width = widthMatch ? parseFloat(widthMatch[1]) : 1200;
    const height = heightMatch ? parseFloat(heightMatch[1]) : 800;

    return {
        minX: 0,
        minY: 0,
        width: Number.isFinite(width) && width > 0 ? width : 1200,
        height: Number.isFinite(height) && height > 0 ? height : 800,
    };
}
