import {
    CARDINAL_PORTS,
    type PrimitiveColorRole,
    type ShapeDefinition,
    type VectorPrimitive,
} from "./types";

function iconTextBounds(w: number, h: number) {
    return {
        x: 6,
        y: Math.max(h * 0.62, h - 38),
        width: Math.max(20, w - 12),
        height: Math.min(34, h * 0.34),
    };
}

/** Helper to map a 24x24 normalized icon primitive builder into `(ox, oy, size)` */
function placeIcon24(
    w: number,
    h: number,
    primitives: (
        x: (nx: number) => number,
        y: (ny: number) => number,
        s: (ns: number) => number
    ) => VectorPrimitive[],
    opts?: { yCenterRatio?: number; sizeRatio?: number }
): VectorPrimitive[] {
    const size = Math.max(22, Math.min(w * (opts?.sizeRatio ?? 0.42), h * 0.46));
    const ox = (w - size) / 2;
    const oy = h * (opts?.yCenterRatio ?? 0.35) - size / 2;
    const sx = (nx: number) => +(ox + (nx / 24) * size).toFixed(2);
    const sy = (ny: number) => +(oy + (ny / 24) * size).toFixed(2);
    const ss = (ns: number) => +((ns / 24) * size).toFixed(2);
    return primitives(sx, sy, ss);
}

function techCardBase(
    w: number,
    h: number,
    r = 12,
    badgeShape: "circle" | "rounded" | "hex" = "rounded"
): VectorPrimitive[] {
    const corner = Math.min(r, w / 4, h / 4);
    const iconSize = Math.min(w * 0.44, h * 0.48);
    const barH = Math.min(5, Math.max(2.5, h * 0.05));
    const insetX = Math.max(corner * 0.45, 4);
    const barW = Math.max(8, w - insetX * 2);
    const bx = (w - iconSize) / 2;
    const by = h * 0.35 - iconSize / 2;
    const base: VectorPrimitive[] = [
        {
            kind: "rect",
            x: 0,
            y: 0,
            width: w,
            height: h,
            rx: corner,
            ry: corner,
            fill: "fill",
            stroke: "stroke",
        },
        {
            kind: "rect",
            x: +insetX.toFixed(2),
            y: 1.5,
            width: +barW.toFixed(2),
            height: +barH.toFixed(2),
            rx: +(barH / 2).toFixed(2),
            fill: "accent",
            stroke: "none",
        },
    ];
    if (badgeShape === "circle") {
        base.push({
            kind: "circle",
            cx: w / 2,
            cy: h * 0.35,
            r: iconSize * 0.54,
            fill: "accent-soft",
            stroke: "none",
        });
    } else if (badgeShape === "hex") {
        const cx = w / 2;
        const cy = h * 0.35;
        const hr = iconSize * 0.56;
        base.push({
            kind: "polygon",
            points: [
                [+(cx - hr * 0.5).toFixed(2), +(cy - hr * 0.86).toFixed(2)],
                [+(cx + hr * 0.5).toFixed(2), +(cy - hr * 0.86).toFixed(2)],
                [+(cx + hr).toFixed(2), +cy.toFixed(2)],
                [+(cx + hr * 0.5).toFixed(2), +(cy + hr * 0.86).toFixed(2)],
                [+(cx - hr * 0.5).toFixed(2), +(cy + hr * 0.86).toFixed(2)],
                [+(cx - hr).toFixed(2), +cy.toFixed(2)],
            ],
            fill: "accent-soft",
            stroke: "accent",
            strokeWidthScale: 0.7,
        });
    } else {
        base.push({
            kind: "rect",
            x: +bx.toFixed(2),
            y: +by.toFixed(2),
            width: +iconSize.toFixed(2),
            height: +iconSize.toFixed(2),
            rx: Math.min(10, iconSize * 0.26),
            fill: "accent-soft",
            stroke: "none",
        });
    }
    return base;
}

function cloudSilhouette(
    x: number,
    y: number,
    w: number,
    h: number,
    fill: PrimitiveColorRole = "fill",
    stroke: PrimitiveColorRole = "stroke"
): VectorPrimitive {
    const d = [
        `M ${(x + w * 0.24).toFixed(1)} ${(y + h * 0.88).toFixed(1)}`,
        `C ${(x + w * 0.08).toFixed(1)} ${(y + h * 0.88).toFixed(1)}, ${x.toFixed(1)} ${(y + h * 0.74).toFixed(1)}, ${x.toFixed(1)} ${(y + h * 0.58).toFixed(1)}`,
        `C ${x.toFixed(1)} ${(y + h * 0.43).toFixed(1)}, ${(x + w * 0.1).toFixed(1)} ${(y + h * 0.32).toFixed(1)}, ${(x + w * 0.22).toFixed(1)} ${(y + h * 0.31).toFixed(1)}`,
        `C ${(x + w * 0.26).toFixed(1)} ${(y + h * 0.11).toFixed(1)}, ${(x + w * 0.43).toFixed(1)} ${y.toFixed(1)}, ${(x + w * 0.58).toFixed(1)} ${(y + h * 0.04).toFixed(1)}`,
        `C ${(x + w * 0.72).toFixed(1)} ${(y + h * 0.08).toFixed(1)}, ${(x + w * 0.81).toFixed(1)} ${(y + h * 0.2).toFixed(1)}, ${(x + w * 0.83).toFixed(1)} ${(y + h * 0.34).toFixed(1)}`,
        `C ${(x + w * 0.94).toFixed(1)} ${(y + h * 0.38).toFixed(1)}, ${(x + w).toFixed(1)} ${(y + h * 0.5).toFixed(1)}, ${(x + w).toFixed(1)} ${(y + h * 0.63).toFixed(1)}`,
        `C ${(x + w).toFixed(1)} ${(y + h * 0.77).toFixed(1)}, ${(x + w * 0.9).toFixed(1)} ${(y + h * 0.88).toFixed(1)}, ${(x + w * 0.76).toFixed(1)} ${(y + h * 0.88).toFixed(1)}`,
        "Z",
    ].join(" ");
    return { kind: "path", d, fill, stroke };
}

function cylinderBody(
    x: number,
    y: number,
    w: number,
    h: number,
    rings = 2
): VectorPrimitive[] {
    const ry = Math.max(6, Math.min(13, h * 0.16));
    const rx = w / 2;
    const out: VectorPrimitive[] = [
        {
            kind: "path",
            d: `M ${x} ${y + ry} A ${rx} ${ry} 0 0 1 ${x + w} ${y + ry} L ${x + w} ${y + h - ry} A ${rx} ${ry} 0 0 1 ${x} ${y + h - ry} Z`,
            fill: "fill",
            stroke: "stroke",
        },
        {
            kind: "ellipse",
            cx: x + rx,
            cy: y + ry,
            rx,
            ry,
            fill: "accent-soft",
            stroke: "stroke",
        },
    ];
    for (let i = 1; i <= rings; i++) {
        const ly = y + ry + ((h - ry * 2) * i) / (rings + 1);
        out.push({
            kind: "path",
            d: `M ${x} ${ly.toFixed(1)} A ${rx} ${(ry * 0.8).toFixed(1)} 0 0 0 ${x + w} ${ly.toFixed(1)}`,
            fill: "none",
            stroke: "stroke",
            strokeWidthScale: 0.7,
        });
    }
    return out;
}

export const TECH_SHAPES: ShapeDefinition[] = [
    // ── Frontend & Application Layer ─────────────────────────────────────────
    {
        id: "tech-web-app",
        name: "Web Application",
        category: "frontend",
        keywords: ["webapp", "spa", "frontend", "website", "portal", "react", "nextjs"],
        description: "Web application window with header & UI grid",
        defaultSize: { width: 156, height: 108 },
        defaultLabel: "Web App",
        defaultAccent: "#1856FF",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h, opts) => {
            const r = Math.min(opts?.cornerRadius ?? 10, 16, w / 4, h / 4);
            const barH = Math.max(12, h * 0.2);
            const headerPath = `M 0 ${barH.toFixed(2)} L 0 ${r.toFixed(2)} Q 0 0 ${r.toFixed(2)} 0 L ${(w - r).toFixed(2)} 0 Q ${w} 0 ${w} ${r.toFixed(2)} L ${w} ${barH.toFixed(2)} Z`;
            return [
                { kind: "rect", x: 0, y: 0, width: w, height: h, rx: r, ry: r, fill: "fill", stroke: "stroke" },
                { kind: "path", d: headerPath, fill: "accent-soft", stroke: "none" },
                { kind: "line", x1: 0, y1: barH, x2: w, y2: barH, stroke: "stroke", strokeWidthScale: 0.75 },
                { kind: "circle", cx: 12, cy: barH / 2, r: 2.5, fill: "accent", stroke: "none" },
                { kind: "circle", cx: 21, cy: barH / 2, r: 2.5, fill: "stroke", stroke: "none", fillOpacity: 0.45 },
                { kind: "circle", cx: 30, cy: barH / 2, r: 2.5, fill: "stroke", stroke: "none", fillOpacity: 0.3 },
                { kind: "rect", x: 12, y: barH + 10, width: w * 0.25, height: h * 0.34, rx: 4, fill: "accent-soft", stroke: "accent", strokeWidthScale: 0.65 },
                { kind: "rect", x: 18 + w * 0.25, y: barH + 10, width: w - 30 - w * 0.25, height: h * 0.14, rx: 3, fill: "accent", fillOpacity: 0.25, stroke: "none" },
                { kind: "rect", x: 18 + w * 0.25, y: barH + 16 + h * 0.14, width: w - 30 - w * 0.25, height: h * 0.14, rx: 3, fill: "subtle", stroke: "none" },
            ];
        },
        getTextBounds: (w, h) => ({ x: 8, y: h * 0.68, width: w - 16, height: h * 0.28 }),
    },
    {
        id: "tech-browser",
        name: "Browser",
        category: "frontend",
        keywords: ["chrome", "safari", "firefox", "client", "web", "url"],
        description: "Web browser viewport with address bar",
        defaultSize: { width: 156, height: 108 },
        defaultLabel: "Browser",
        defaultAccent: "#EC4899",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h, opts) => {
            const r = Math.min(opts?.cornerRadius ?? 10, 16);
            const barH = Math.max(22, h * 0.24);
            return [
                { kind: "rect", x: 0, y: 0, width: w, height: h, rx: r, ry: r, fill: "fill", stroke: "stroke" },
                { kind: "line", x1: 0, y1: barH, x2: w, y2: barH, stroke: "stroke", strokeWidthScale: 0.75 },
                { kind: "circle", cx: 11, cy: barH / 2, r: 2.4, fill: "accent", stroke: "none" },
                { kind: "circle", cx: 19, cy: barH / 2, r: 2.4, fill: "stroke", fillOpacity: 0.4, stroke: "none" },
                { kind: "rect", x: 28, y: barH * 0.24, width: w - 38, height: barH * 0.52, rx: 4, fill: "accent-soft", stroke: "accent", strokeWidthScale: 0.55 },
                ...placeIcon24(
                    w,
                    h,
                    (x, y) => [
                        { kind: "circle", cx: x(12), cy: y(12), r: +(x(18) - x(12)).toFixed(2), fill: "none", stroke: "accent", strokeWidthScale: 0.9 },
                        { kind: "ellipse", cx: x(12), cy: y(12), rx: +(x(15) - x(12)).toFixed(2), ry: +(y(18) - y(12)).toFixed(2), fill: "none", stroke: "accent", strokeWidthScale: 0.75 },
                        { kind: "line", x1: x(6), y1: y(12), x2: x(18), y2: y(12), stroke: "accent", strokeWidthScale: 0.75 },
                    ],
                    { yCenterRatio: 0.46, sizeRatio: 0.34 }
                ),
            ];
        },
        getTextBounds: (w, h) => ({ x: 8, y: h * 0.68, width: w - 16, height: h * 0.28 }),
    },
    {
        id: "tech-mobile-app",
        name: "Mobile Application",
        category: "frontend",
        keywords: ["ios", "android", "phone", "smartphone", "app", "native"],
        description: "Mobile device & application frame",
        defaultSize: { width: 108, height: 132 },
        defaultLabel: "Mobile App",
        defaultAccent: "#EC4899",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => {
            const phoneW = Math.min(w * 0.72, h * 0.52);
            const phoneX = (w - phoneW) / 2;
            const phoneH = h * 0.66;
            const phoneY = 8;
            return [
                { kind: "rect", x: 0, y: 0, width: w, height: h, rx: 12, fill: "fill", stroke: "stroke" },
                { kind: "rect", x: phoneX, y: phoneY, width: phoneW, height: phoneH, rx: 9, fill: "accent-soft", stroke: "accent", strokeWidthScale: 0.9 },
                { kind: "rect", x: phoneX + phoneW * 0.14, y: phoneY + 8, width: phoneW * 0.72, height: phoneH - 18, rx: 4, fill: "fill", stroke: "none" },
                { kind: "line", x1: w / 2 - 7, y1: phoneY + 4, x2: w / 2 + 7, y2: phoneY + 4, stroke: "accent", strokeWidthScale: 0.8, strokeLinecap: "round" },
                { kind: "line", x1: w / 2 - 8, y1: phoneY + phoneH - 5, x2: w / 2 + 8, y2: phoneY + phoneH - 5, stroke: "accent", strokeWidthScale: 0.85, strokeLinecap: "round" },
            ];
        },
        getTextBounds: (w, h) => ({ x: 6, y: h * 0.72, width: w - 12, height: h * 0.24 }),
    },
    {
        id: "tech-user-client",
        name: "User / Client",
        category: "frontend",
        keywords: ["actor", "person", "customer", "end-user", "client"],
        description: "End user or client actor",
        defaultSize: { width: 128, height: 102 },
        defaultLabel: "User / Client",
        defaultAccent: "#EC4899",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h, 12, "circle"),
            ...placeIcon24(w, h, (x, y) => [
                { kind: "circle", cx: x(12), cy: y(8.5), r: +(x(15.5) - x(12)).toFixed(2), fill: "accent", stroke: "none" },
                {
                    kind: "path",
                    d: `M ${x(5)} ${y(19.5)} C ${x(5)} ${y(15.2)}, ${x(8)} ${y(13.5)}, ${x(12)} ${y(13.5)} C ${x(16)} ${y(13.5)}, ${x(19)} ${y(15.2)}, ${x(19)} ${y(19.5)} Z`,
                    fill: "accent",
                    stroke: "none",
                },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-frontend-service",
        name: "Frontend Service",
        category: "frontend",
        keywords: ["ui", "ssr", "edge", "cdn", "client-service", "code"],
        description: "Frontend rendering or BFF service",
        defaultSize: { width: 146, height: 102 },
        defaultLabel: "Frontend Service",
        defaultAccent: "#EC4899",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h),
            ...placeIcon24(w, h, (x, y) => [
                { kind: "polyline", points: [[x(9), y(8)], [x(4.5), y(12)], [x(9), y(16)]], fill: "none", stroke: "accent", strokeWidthScale: 1.15, strokeLinecap: "round", strokeLinejoin: "round" },
                { kind: "polyline", points: [[x(15), y(8)], [x(19.5), y(12)], [x(15), y(16)]], fill: "none", stroke: "accent", strokeWidthScale: 1.15, strokeLinecap: "round", strokeLinejoin: "round" },
                { kind: "line", x1: x(13.5), y1: y(7), x2: x(10.5), y2: y(17), stroke: "accent", strokeWidthScale: 1.05, strokeLinecap: "round" },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-ui-component",
        name: "UI Component",
        category: "frontend",
        keywords: ["widget", "module", "design-system", "component"],
        description: "Modular UI component block",
        defaultSize: { width: 144, height: 102 },
        defaultLabel: "UI Component",
        defaultAccent: "#EC4899",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h),
            ...placeIcon24(w, h, (x, y) => [
                { kind: "rect", x: x(4), y: y(4), width: +(x(11) - x(4)).toFixed(2), height: +(y(11) - y(4)).toFixed(2), rx: 2, fill: "accent", stroke: "none" },
                { kind: "rect", x: x(13), y: y(4), width: +(x(20) - x(13)).toFixed(2), height: +(y(11) - y(4)).toFixed(2), rx: 2, fill: "none", stroke: "accent", strokeWidthScale: 1 },
                { kind: "rect", x: x(4), y: y(13), width: +(x(11) - x(4)).toFixed(2), height: +(y(20) - y(13)).toFixed(2), rx: 2, fill: "none", stroke: "accent", strokeWidthScale: 1 },
                { kind: "rect", x: x(13), y: y(13), width: +(x(20) - x(13)).toFixed(2), height: +(y(20) - y(13)).toFixed(2), rx: 2, fill: "accent", fillOpacity: 0.45, stroke: "accent", strokeWidthScale: 0.8 },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },

    // ── Backend & API Layer ──────────────────────────────────────────────────
    {
        id: "tech-backend-service",
        name: "Backend Service",
        category: "backend",
        keywords: ["service", "worker", "logic", "node", "go", "java", "python"],
        description: "Core backend application service",
        defaultSize: { width: 148, height: 102 },
        defaultLabel: "Backend Service",
        defaultAccent: "#7C3AED",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h),
            ...placeIcon24(w, h, (x, y) => [
                { kind: "circle", cx: x(12), cy: y(12), r: +(x(15.5) - x(12)).toFixed(2), fill: "none", stroke: "accent", strokeWidthScale: 1.15 },
                { kind: "circle", cx: x(12), cy: y(12), r: +(x(13.5) - x(12)).toFixed(2), fill: "accent", stroke: "none" },
                { kind: "line", x1: x(12), y1: y(4.5), x2: x(12), y2: y(7.5), stroke: "accent", strokeWidthScale: 1.25, strokeLinecap: "round" },
                { kind: "line", x1: x(12), y1: y(16.5), x2: x(12), y2: y(19.5), stroke: "accent", strokeWidthScale: 1.25, strokeLinecap: "round" },
                { kind: "line", x1: x(4.5), y1: y(12), x2: x(7.5), y2: y(12), stroke: "accent", strokeWidthScale: 1.25, strokeLinecap: "round" },
                { kind: "line", x1: x(16.5), y1: y(12), x2: x(19.5), y2: y(12), stroke: "accent", strokeWidthScale: 1.25, strokeLinecap: "round" },
                { kind: "line", x1: x(6.8), y1: y(6.8), x2: x(8.8), y2: y(8.8), stroke: "accent", strokeWidthScale: 1.15, strokeLinecap: "round" },
                { kind: "line", x1: x(15.2), y1: y(15.2), x2: x(17.2), y2: y(17.2), stroke: "accent", strokeWidthScale: 1.15, strokeLinecap: "round" },
                { kind: "line", x1: x(17.2), y1: y(6.8), x2: x(15.2), y2: y(8.8), stroke: "accent", strokeWidthScale: 1.15, strokeLinecap: "round" },
                { kind: "line", x1: x(8.8), y1: y(15.2), x2: x(6.8), y2: y(17.2), stroke: "accent", strokeWidthScale: 1.15, strokeLinecap: "round" },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-api",
        name: "API",
        category: "backend",
        keywords: ["interface", "graphql", "grpc", "json", "contract"],
        description: "Application programming interface node",
        defaultSize: { width: 140, height: 102 },
        defaultLabel: "API",
        defaultAccent: "#7C3AED",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h, 12, "hex"),
            ...placeIcon24(w, h, (x, y) => [
                {
                    kind: "path",
                    d: `M ${x(9)} ${y(6)} C ${x(6.5)} ${y(6)}, ${x(6.5)} ${y(8)}, ${x(6.5)} ${y(10)} C ${x(6.5)} ${y(11.5)}, ${x(4.5)} ${y(12)}, ${x(4.5)} ${y(12)} C ${x(4.5)} ${y(12)}, ${x(6.5)} ${y(12.5)}, ${x(6.5)} ${y(14)} C ${x(6.5)} ${y(16)}, ${x(6.5)} ${y(18)}, ${x(9)} ${y(18)}`,
                    fill: "none",
                    stroke: "accent",
                    strokeWidthScale: 1.15,
                    strokeLinecap: "round",
                },
                {
                    kind: "path",
                    d: `M ${x(15)} ${y(6)} C ${x(17.5)} ${y(6)}, ${x(17.5)} ${y(8)}, ${x(17.5)} ${y(10)} C ${x(17.5)} ${y(11.5)}, ${x(19.5)} ${y(12)}, ${x(19.5)} ${y(12)} C ${x(19.5)} ${y(12)}, ${x(17.5)} ${y(12.5)}, ${x(17.5)} ${y(14)} C ${x(17.5)} ${y(16)}, ${x(17.5)} ${y(18)}, ${x(15)} ${y(18)}`,
                    fill: "none",
                    stroke: "accent",
                    strokeWidthScale: 1.15,
                    strokeLinecap: "round",
                },
                { kind: "circle", cx: x(12), cy: y(12), r: 2.2, fill: "accent", stroke: "none" },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-rest-endpoint",
        name: "REST Endpoint",
        category: "backend",
        keywords: ["http", "route", "controller", "webhook", "get", "post"],
        description: "HTTP REST API route endpoint",
        defaultSize: { width: 156, height: 96 },
        defaultLabel: "/api/v1/resource",
        defaultAccent: "#7C3AED",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => {
            const pillW = Math.min(48, w * 0.34);
            return [
                { kind: "rect", x: 0, y: 0, width: w, height: h, rx: 10, fill: "fill", stroke: "stroke" },
                { kind: "rect", x: 10, y: 12, width: pillW, height: 18, rx: 5, fill: "accent", stroke: "none" },
                { kind: "rect", x: 16 + pillW, y: 15, width: Math.max(20, w - pillW - 28), height: 12, rx: 4, fill: "accent-soft", stroke: "none" },
                { kind: "line", x1: 10, y1: 42, x2: w - 10, y2: 42, stroke: "subtle", strokeWidthScale: 0.7 },
                { kind: "circle", cx: 20, cy: 21, r: 2.2, fill: "contrast", stroke: "none" },
                { kind: "line", x1: 26, y1: 21, x2: 10 + pillW - 8, y2: 21, stroke: "contrast", strokeWidthScale: 0.9, strokeLinecap: "round" },
            ];
        },
        getTextBounds: (w, h) => ({ x: 8, y: 46, width: w - 16, height: h - 54 }),
    },
    {
        id: "tech-app-server",
        name: "Application Server",
        category: "backend",
        keywords: ["compute", "runtime", "host", "express", "spring", "uvicorn"],
        description: "Application runtime server node",
        defaultSize: { width: 148, height: 104 },
        defaultLabel: "App Server",
        defaultAccent: "#7C3AED",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h),
            ...placeIcon24(w, h, (x, y) => [
                { kind: "rect", x: x(4), y: y(4.5), width: +(x(20) - x(4)).toFixed(2), height: +(y(10.5) - y(4.5)).toFixed(2), rx: 2.5, fill: "none", stroke: "accent", strokeWidthScale: 1 },
                { kind: "rect", x: x(4), y: y(13.5), width: +(x(20) - x(4)).toFixed(2), height: +(y(19.5) - y(13.5)).toFixed(2), rx: 2.5, fill: "none", stroke: "accent", strokeWidthScale: 1 },
                { kind: "circle", cx: x(8), cy: y(7.5), r: 1.6, fill: "accent", stroke: "none" },
                { kind: "circle", cx: x(8), cy: y(16.5), r: 1.6, fill: "accent", stroke: "none" },
                { kind: "line", x1: x(12), y1: y(7.5), x2: x(17), y2: y(7.5), stroke: "accent", strokeWidthScale: 0.95, strokeLinecap: "round" },
                { kind: "line", x1: x(12), y1: y(16.5), x2: x(17), y2: y(16.5), stroke: "accent", strokeWidthScale: 0.95, strokeLinecap: "round" },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-microservice",
        name: "Microservice",
        category: "backend",
        keywords: ["domain", "bounded-context", "pod", "cube", "distributed"],
        description: "Independent microservice module",
        defaultSize: { width: 146, height: 104 },
        defaultLabel: "Microservice",
        defaultAccent: "#7C3AED",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h, 12, "hex"),
            ...placeIcon24(w, h, (x, y) => [
                { kind: "polygon", points: [[x(12), y(4)], [x(19), y(8)], [x(19), y(16)], [x(12), y(20)], [x(5), y(16)], [x(5), y(8)]], fill: "none", stroke: "accent", strokeWidthScale: 1 },
                { kind: "polyline", points: [[x(5), y(8)], [x(12), y(12)], [x(19), y(8)]], fill: "none", stroke: "accent", strokeWidthScale: 0.9 },
                { kind: "line", x1: x(12), y1: y(12), x2: x(12), y2: y(20), stroke: "accent", strokeWidthScale: 0.9 },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-auth-service",
        name: "Authentication Service",
        category: "backend",
        keywords: ["oauth", "jwt", "sso", "iam", "security", "login", "lock"],
        description: "Identity & authentication shield service",
        defaultSize: { width: 148, height: 104 },
        defaultLabel: "Auth Service",
        defaultAccent: "#7C3AED",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h),
            ...placeIcon24(w, h, (x, y, s) => [
                {
                    kind: "path",
                    d: `M ${x(12)} ${y(3.5)} L ${x(19)} ${y(6.5)} L ${x(19)} ${y(11.5)} C ${x(19)} ${y(16)}, ${x(15.8)} ${y(19.2)}, ${x(12)} ${y(20.5)} C ${x(8.2)} ${y(19.2)}, ${x(5)} ${y(16)}, ${x(5)} ${y(11.5)} L ${x(5)} ${y(6.5)} Z`,
                    fill: "none",
                    stroke: "accent",
                    strokeWidthScale: 1,
                },
                { kind: "rect", x: x(9), y: y(11), width: +(x(15) - x(9)).toFixed(2), height: +(y(15.8) - y(11)).toFixed(2), rx: 1.5, fill: "accent", stroke: "none" },
                {
                    kind: "path",
                    d: `M ${x(10.2)} ${y(11)} L ${x(10.2)} ${y(9.3)} A ${s(1.8)} ${s(1.8)} 0 0 1 ${x(13.8)} ${y(9.3)} L ${x(13.8)} ${y(11)}`,
                    fill: "none",
                    stroke: "accent",
                    strokeWidthScale: 0.9,
                },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-load-balancer",
        name: "Load Balancer",
        category: "backend",
        keywords: ["elb", "alb", "nginx", "traffic", "proxy", "reverse-proxy"],
        description: "Traffic distribution load balancer",
        defaultSize: { width: 148, height: 104 },
        defaultLabel: "Load Balancer",
        defaultAccent: "#7C3AED",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h, 12, "circle"),
            ...placeIcon24(w, h, (x, y) => [
                { kind: "line", x1: x(4), y1: y(12), x2: x(10), y2: y(12), stroke: "accent", strokeWidthScale: 1.1, strokeLinecap: "round" },
                { kind: "circle", cx: x(10), cy: y(12), r: 2.2, fill: "accent", stroke: "none" },
                { kind: "line", x1: x(11.5), y1: y(11), x2: x(17.5), y2: y(6.5), stroke: "accent", strokeWidthScale: 1, strokeLinecap: "round" },
                { kind: "line", x1: x(12), y1: y(12), x2: x(18), y2: y(12), stroke: "accent", strokeWidthScale: 1, strokeLinecap: "round" },
                { kind: "line", x1: x(11.5), y1: y(13), x2: x(17.5), y2: y(17.5), stroke: "accent", strokeWidthScale: 1, strokeLinecap: "round" },
                { kind: "circle", cx: x(18.5), cy: y(6), r: 2, fill: "accent", stroke: "none" },
                { kind: "circle", cx: x(19), cy: y(12), r: 2, fill: "accent", stroke: "none" },
                { kind: "circle", cx: x(18.5), cy: y(18), r: 2, fill: "accent", stroke: "none" },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },

    // ── Database & Storage ───────────────────────────────────────────────────
    {
        id: "tech-relational-db",
        name: "Relational Database",
        category: "database",
        keywords: ["rdbms", "postgres", "mysql", "tables", "schema"],
        description: "Relational database with table schema",
        defaultSize: { width: 138, height: 112 },
        defaultLabel: "Relational DB",
        defaultAccent: "#07CA6B",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...cylinderBody(0, 0, w, h, 1),
            ...placeIcon24(
                w,
                h,
                (x, y) => [
                    { kind: "rect", x: x(5), y: y(6), width: +(x(19) - x(5)).toFixed(2), height: +(y(18) - y(6)).toFixed(2), rx: 2, fill: "accent-soft", stroke: "accent", strokeWidthScale: 0.9 },
                    { kind: "line", x1: x(5), y1: y(10.5), x2: x(19), y2: y(10.5), stroke: "accent", strokeWidthScale: 0.85 },
                    { kind: "line", x1: x(11), y1: y(6), x2: x(11), y2: y(18), stroke: "accent", strokeWidthScale: 0.85 },
                ],
                { yCenterRatio: 0.48, sizeRatio: 0.34 }
            ),
        ],
        getTextBounds: (w, h) => ({ x: 8, y: h * 0.66, width: w - 16, height: h * 0.28 }),
    },
    {
        id: "tech-sql-db",
        name: "SQL Database",
        category: "database",
        keywords: ["postgresql", "mysql", "sqlite", "mssql", "oracle", "sql"],
        description: "Structured SQL database cylinder",
        defaultSize: { width: 132, height: 112 },
        defaultLabel: "SQL DB",
        defaultAccent: "#0EA5E9",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...cylinderBody(0, 0, w, h, 2),
            ...placeIcon24(
                w,
                h,
                (x, y) => [
                    { kind: "line", x1: x(6), y1: y(9), x2: x(18), y2: y(9), stroke: "accent", strokeWidthScale: 1, strokeLinecap: "round" },
                    { kind: "line", x1: x(6), y1: y(13.5), x2: x(15), y2: y(13.5), stroke: "accent", strokeWidthScale: 1, strokeLinecap: "round" },
                    { kind: "circle", cx: x(18), cy: y(13.5), r: 1.6, fill: "accent", stroke: "none" },
                ],
                { yCenterRatio: 0.48, sizeRatio: 0.34 }
            ),
        ],
        getTextBounds: (w, h) => ({ x: 8, y: h * 0.66, width: w - 16, height: h * 0.28 }),
    },
    {
        id: "tech-nosql-db",
        name: "NoSQL Database",
        category: "database",
        keywords: ["document", "key-value", "dynamodb", "cassandra", "json"],
        description: "Schema-flexible NoSQL document store",
        defaultSize: { width: 136, height: 112 },
        defaultLabel: "NoSQL DB",
        defaultAccent: "#07CA6B",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...cylinderBody(0, 0, w, h, 1),
            ...placeIcon24(
                w,
                h,
                (x, y) => [
                    {
                        kind: "path",
                        d: `M ${x(9)} ${y(6)} C ${x(6.5)} ${y(6)}, ${x(6.5)} ${y(8)}, ${x(6.5)} ${y(10)} C ${x(6.5)} ${y(11.5)}, ${x(4.5)} ${y(12)}, ${x(4.5)} ${y(12)} C ${x(4.5)} ${y(12)}, ${x(6.5)} ${y(12.5)}, ${x(6.5)} ${y(14)} C ${x(6.5)} ${y(16)}, ${x(6.5)} ${y(18)}, ${x(9)} ${y(18)}`,
                        fill: "none",
                        stroke: "accent",
                        strokeWidthScale: 1.1,
                        strokeLinecap: "round",
                    },
                    {
                        kind: "path",
                        d: `M ${x(15)} ${y(6)} C ${x(17.5)} ${y(6)}, ${x(17.5)} ${y(8)}, ${x(17.5)} ${y(10)} C ${x(17.5)} ${y(11.5)}, ${x(19.5)} ${y(12)}, ${x(19.5)} ${y(12)} C ${x(19.5)} ${y(12)}, ${x(17.5)} ${y(12.5)}, ${x(17.5)} ${y(14)} C ${x(17.5)} ${y(16)}, ${x(17.5)} ${y(18)}, ${x(15)} ${y(18)}`,
                        fill: "none",
                        stroke: "accent",
                        strokeWidthScale: 1.1,
                        strokeLinecap: "round",
                    },
                    { kind: "circle", cx: x(12), cy: y(12), r: 1.9, fill: "accent", stroke: "none" },
                ],
                { yCenterRatio: 0.48, sizeRatio: 0.34 }
            ),
        ],
        getTextBounds: (w, h) => ({ x: 8, y: h * 0.66, width: w - 16, height: h * 0.28 }),
    },
    {
        id: "tech-mongodb",
        name: "MongoDB-Style Database",
        category: "database",
        keywords: ["mongo", "documentdb", "collection", "bson", "atlas"],
        description: "Leaf-emblem document database",
        defaultSize: { width: 136, height: 112 },
        defaultLabel: "Document DB",
        defaultAccent: "#10B981",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...cylinderBody(0, 0, w, h, 1),
            ...placeIcon24(
                w,
                h,
                (x, y) => [
                    {
                        kind: "path",
                        d: `M ${x(12)} ${y(4)} C ${x(16.5)} ${y(7.5)}, ${x(17.5)} ${y(13)}, ${x(12)} ${y(18.5)} C ${x(6.5)} ${y(13)}, ${x(7.5)} ${y(7.5)}, ${x(12)} ${y(4)} Z`,
                        fill: "accent",
                        fillOpacity: 0.85,
                        stroke: "accent",
                        strokeWidthScale: 0.85,
                    },
                    { kind: "line", x1: x(12), y1: y(7.5), x2: x(12), y2: y(20.5), stroke: "contrast", strokeWidthScale: 0.85, strokeLinecap: "round" },
                ],
                { yCenterRatio: 0.48, sizeRatio: 0.36 }
            ),
        ],
        getTextBounds: (w, h) => ({ x: 8, y: h * 0.66, width: w - 16, height: h * 0.28 }),
    },
    {
        id: "tech-data-warehouse",
        name: "Data Warehouse",
        category: "database",
        keywords: ["analytics", "olap", "snowflake", "bigquery", "redshift", "bi"],
        description: "Analytical data warehouse architecture",
        defaultSize: { width: 156, height: 106 },
        defaultLabel: "Data Warehouse",
        defaultAccent: "#07CA6B",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => {
            const roofH = h * 0.26;
            return [
                {
                    kind: "polygon",
                    points: [
                        [w / 2, 0],
                        [w, roofH],
                        [w, h],
                        [0, h],
                        [0, roofH],
                    ],
                    fill: "fill",
                    stroke: "stroke",
                },
                {
                    kind: "polygon",
                    points: [
                        [w / 2, 2],
                        [w - 2, roofH],
                        [2, roofH],
                    ],
                    fill: "accent-soft",
                    stroke: "none",
                },
                { kind: "line", x1: 0, y1: roofH, x2: w, y2: roofH, stroke: "stroke", strokeWidthScale: 0.8 },
                { kind: "rect", x: 14, y: roofH + 8, width: w - 28, height: 10, rx: 3, fill: "accent", fillOpacity: 0.28, stroke: "accent", strokeWidthScale: 0.65 },
                { kind: "rect", x: 14, y: roofH + 22, width: w - 28, height: 10, rx: 3, fill: "accent", fillOpacity: 0.16, stroke: "accent", strokeWidthScale: 0.65 },
            ];
        },
        getTextBounds: (w, h) => ({ x: 8, y: h * 0.68, width: w - 16, height: h * 0.28 }),
    },
    {
        id: "tech-cache",
        name: "Cache",
        category: "database",
        keywords: ["redis", "memcached", "in-memory", "fast", "ttl"],
        description: "High-speed in-memory cache",
        defaultSize: { width: 138, height: 102 },
        defaultLabel: "Redis Cache",
        defaultAccent: "#EF4444",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h),
            ...placeIcon24(w, h, (x, y) => [
                {
                    kind: "polygon",
                    points: [
                        [x(13.5), y(3.5)],
                        [x(6), y(13.5)],
                        [x(11.5), y(13.5)],
                        [x(10.5), y(20.5)],
                        [x(18), y(10.5)],
                        [x(12.5), y(10.5)],
                    ],
                    fill: "accent",
                    stroke: "none",
                },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-file-storage",
        name: "File Storage",
        category: "database",
        keywords: ["efs", "nfs", "disk", "folder", "filesystem", "nas"],
        description: "Shared file system or folder storage",
        defaultSize: { width: 144, height: 102 },
        defaultLabel: "File Storage",
        defaultAccent: "#07CA6B",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h),
            ...placeIcon24(w, h, (x, y) => [
                {
                    kind: "path",
                    d: `M ${x(3.5)} ${y(7)} L ${x(9.5)} ${y(7)} L ${x(11.5)} ${y(9.5)} L ${x(20.5)} ${y(9.5)} L ${x(20.5)} ${y(18.5)} L ${x(3.5)} ${y(18.5)} Z`,
                    fill: "accent",
                    fillOpacity: 0.22,
                    stroke: "accent",
                    strokeWidthScale: 1,
                    strokeLinejoin: "round",
                },
                { kind: "line", x1: x(7), y1: y(13.5), x2: x(17), y2: y(13.5), stroke: "accent", strokeWidthScale: 0.9, strokeLinecap: "round" },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-cloud-storage",
        name: "Cloud Storage",
        category: "database",
        keywords: ["s3", "bucket", "blob", "gcs", "object-storage"],
        description: "Cloud object / bucket storage",
        defaultSize: { width: 164, height: 108 },
        defaultLabel: "Cloud Storage",
        defaultAccent: "#07CA6B",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            cloudSilhouette(0, 0, w, h),
            ...placeIcon24(
                w,
                h,
                (x, y) => [
                    {
                        kind: "polygon",
                        points: [
                            [x(6.5), y(8)],
                            [x(17.5), y(8)],
                            [x(15.8), y(18)],
                            [x(8.2), y(18)],
                        ],
                        fill: "accent-soft",
                        stroke: "accent",
                        strokeWidthScale: 0.95,
                    },
                    { kind: "ellipse", cx: x(12), cy: y(8), rx: +(x(17.5) - x(12)).toFixed(2), ry: +(y(9.8) - y(8)).toFixed(2), fill: "accent", stroke: "none" },
                ],
                { yCenterRatio: 0.42, sizeRatio: 0.34 }
            ),
        ],
        getTextBounds: (w, h) => ({ x: w * 0.16, y: h * 0.56, width: w * 0.68, height: h * 0.3 }),
    },

    // ── Infrastructure & Networking ──────────────────────────────────────────
    {
        id: "tech-server",
        name: "Server",
        category: "infrastructure",
        keywords: ["bare-metal", "host", "machine", "rack", "hardware"],
        description: "Physical or rack server unit",
        defaultSize: { width: 136, height: 112 },
        defaultLabel: "Server",
        defaultAccent: "#F59E0B",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => {
            const bayH = Math.min(18, h * 0.17);
            const gap = 5;
            return [
                { kind: "rect", x: 0, y: 0, width: w, height: h, rx: 10, fill: "fill", stroke: "stroke" },
                { kind: "rect", x: 12, y: 10, width: w - 24, height: bayH, rx: 4, fill: "accent-soft", stroke: "accent", strokeWidthScale: 0.7 },
                { kind: "circle", cx: 22, cy: 10 + bayH / 2, r: 2.3, fill: "accent", stroke: "none" },
                { kind: "line", x1: 32, y1: 10 + bayH / 2, x2: w - 22, y2: 10 + bayH / 2, stroke: "accent", strokeWidthScale: 0.75, strokeLinecap: "round" },
                { kind: "rect", x: 12, y: 10 + bayH + gap, width: w - 24, height: bayH, rx: 4, fill: "accent-soft", stroke: "accent", strokeWidthScale: 0.7 },
                { kind: "circle", cx: 22, cy: 10 + bayH * 1.5 + gap, r: 2.3, fill: "accent", stroke: "none" },
                { kind: "line", x1: 32, y1: 10 + bayH * 1.5 + gap, x2: w - 22, y2: 10 + bayH * 1.5 + gap, stroke: "accent", strokeWidthScale: 0.75, strokeLinecap: "round" },
                { kind: "rect", x: 12, y: 10 + (bayH + gap) * 2, width: w - 24, height: bayH, rx: 4, fill: "accent-soft", stroke: "accent", strokeWidthScale: 0.7 },
                { kind: "circle", cx: 22, cy: 10 + bayH * 2.5 + gap * 2, r: 2.3, fill: "accent", stroke: "none" },
            ];
        },
        getTextBounds: (w, h) => ({ x: 8, y: h * 0.68, width: w - 16, height: h * 0.28 }),
    },
    {
        id: "tech-cloud-server",
        name: "Cloud Server",
        category: "infrastructure",
        keywords: ["ec2", "compute-engine", "droplet", "vps", "iaas"],
        description: "Cloud-hosted compute server",
        defaultSize: { width: 164, height: 108 },
        defaultLabel: "Cloud Server",
        defaultAccent: "#F59E0B",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            cloudSilhouette(0, 0, w, h),
            ...placeIcon24(
                w,
                h,
                (x, y) => [
                    { kind: "rect", x: x(5), y: y(6), width: +(x(19) - x(5)).toFixed(2), height: +(y(11) - y(6)).toFixed(2), rx: 2, fill: "accent-soft", stroke: "accent", strokeWidthScale: 0.85 },
                    { kind: "rect", x: x(5), y: y(13), width: +(x(19) - x(5)).toFixed(2), height: +(y(18) - y(13)).toFixed(2), rx: 2, fill: "accent-soft", stroke: "accent", strokeWidthScale: 0.85 },
                    { kind: "circle", cx: x(8), cy: y(8.5), r: 1.4, fill: "accent", stroke: "none" },
                    { kind: "circle", cx: x(8), cy: y(15.5), r: 1.4, fill: "accent", stroke: "none" },
                ],
                { yCenterRatio: 0.4, sizeRatio: 0.34 }
            ),
        ],
        getTextBounds: (w, h) => ({ x: w * 0.16, y: h * 0.56, width: w * 0.68, height: h * 0.3 }),
    },
    {
        id: "tech-vm",
        name: "Virtual Machine",
        category: "infrastructure",
        keywords: ["hypervisor", "instance", "guest", "vcpu", "sandbox"],
        description: "Virtualized compute instance",
        defaultSize: { width: 146, height: 104 },
        defaultLabel: "Virtual Machine",
        defaultAccent: "#F59E0B",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h),
            ...placeIcon24(w, h, (x, y) => [
                { kind: "rect", x: x(4), y: y(5), width: +(x(16) - x(4)).toFixed(2), height: +(y(15) - y(5)).toFixed(2), rx: 2, fill: "none", stroke: "accent", strokeWidthScale: 0.95 },
                { kind: "rect", x: x(8), y: y(9), width: +(x(20) - x(8)).toFixed(2), height: +(y(19) - y(9)).toFixed(2), rx: 2, fill: "accent", fillOpacity: 0.25, stroke: "accent", strokeWidthScale: 0.95 },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-container",
        name: "Container",
        category: "infrastructure",
        keywords: ["oci", "runtime", "sandbox", "workload", "crate"],
        description: "Isolated application container",
        defaultSize: { width: 148, height: 102 },
        defaultLabel: "Container",
        defaultAccent: "#0EA5E9",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h),
            ...placeIcon24(w, h, (x, y) => [
                { kind: "rect", x: x(3.5), y: y(6), width: +(x(20.5) - x(3.5)).toFixed(2), height: +(y(18) - y(6)).toFixed(2), rx: 2, fill: "none", stroke: "accent", strokeWidthScale: 1.05 },
                { kind: "line", x1: x(8), y1: y(6), x2: x(8), y2: y(18), stroke: "accent", strokeWidthScale: 0.85 },
                { kind: "line", x1: x(12), y1: y(6), x2: x(12), y2: y(18), stroke: "accent", strokeWidthScale: 0.85 },
                { kind: "line", x1: x(16), y1: y(6), x2: x(16), y2: y(18), stroke: "accent", strokeWidthScale: 0.85 },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-network",
        name: "Network",
        category: "infrastructure",
        keywords: ["vpc", "subnet", "lan", "mesh", "topology", "nodes"],
        description: "Network mesh or subnet topology",
        defaultSize: { width: 146, height: 104 },
        defaultLabel: "Network",
        defaultAccent: "#F59E0B",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h, 12, "circle"),
            ...placeIcon24(w, h, (x, y) => [
                { kind: "line", x1: x(12), y1: y(5.5), x2: x(6), y2: y(16.5), stroke: "accent", strokeWidthScale: 0.9 },
                { kind: "line", x1: x(12), y1: y(5.5), x2: x(18), y2: y(16.5), stroke: "accent", strokeWidthScale: 0.9 },
                { kind: "line", x1: x(6), y1: y(16.5), x2: x(18), y2: y(16.5), stroke: "accent", strokeWidthScale: 0.9 },
                { kind: "circle", cx: x(12), cy: y(5.5), r: 2.5, fill: "accent", stroke: "none" },
                { kind: "circle", cx: x(6), cy: y(16.5), r: 2.5, fill: "accent", stroke: "none" },
                { kind: "circle", cx: x(18), cy: y(16.5), r: 2.5, fill: "accent", stroke: "none" },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-router",
        name: "Router",
        category: "infrastructure",
        keywords: ["switch", "routing", "packet", "nat", "bgp"],
        description: "Network packet router",
        defaultSize: { width: 132, height: 108 },
        defaultLabel: "Router",
        defaultAccent: "#F59E0B",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h, 12, "circle"),
            ...placeIcon24(w, h, (x, y) => [
                { kind: "circle", cx: x(12), cy: y(12), r: +(x(19.5) - x(12)).toFixed(2), fill: "none", stroke: "accent", strokeWidthScale: 1 },
                { kind: "line", x1: x(7), y1: y(12), x2: x(17), y2: y(12), stroke: "accent", strokeWidthScale: 1, strokeLinecap: "round" },
                { kind: "line", x1: x(12), y1: y(7), x2: x(12), y2: y(17), stroke: "accent", strokeWidthScale: 1, strokeLinecap: "round" },
                { kind: "polyline", points: [[x(15), y(10)], [x(17.5), y(12)], [x(15), y(14)]], fill: "none", stroke: "accent", strokeWidthScale: 0.95 },
                { kind: "polyline", points: [[x(9), y(10)], [x(6.5), y(12)], [x(9), y(14)]], fill: "none", stroke: "accent", strokeWidthScale: 0.95 },
                { kind: "polyline", points: [[x(10), y(9)], [x(12), y(6.5)], [x(14), y(9)]], fill: "none", stroke: "accent", strokeWidthScale: 0.95 },
                { kind: "polyline", points: [[x(10), y(15)], [x(12), y(17.5)], [x(14), y(15)]], fill: "none", stroke: "accent", strokeWidthScale: 0.95 },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-gateway",
        name: "Gateway",
        category: "infrastructure",
        keywords: ["api-gateway", "ingress", "edge", "nat-gateway", "vpn"],
        description: "Network or API ingress gateway",
        defaultSize: { width: 146, height: 104 },
        defaultLabel: "API Gateway",
        defaultAccent: "#F59E0B",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h),
            ...placeIcon24(w, h, (x, y, s) => [
                {
                    kind: "path",
                    d: `M ${x(5)} ${y(19)} L ${x(5)} ${y(10)} A ${s(7)} ${s(7)} 0 0 1 ${x(19)} ${y(10)} L ${x(19)} ${y(19)}`,
                    fill: "none",
                    stroke: "accent",
                    strokeWidthScale: 1.15,
                    strokeLinecap: "round",
                },
                { kind: "line", x1: x(9), y1: y(12), x2: x(15.5), y2: y(12), stroke: "accent", strokeWidthScale: 1, strokeLinecap: "round" },
                { kind: "polyline", points: [[x(13), y(9.5)], [x(16), y(12)], [x(13), y(14.5)]], fill: "none", stroke: "accent", strokeWidthScale: 1 },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-firewall",
        name: "Firewall",
        category: "infrastructure",
        keywords: ["waf", "security", "filter", "ids", "dmz"],
        description: "Network firewall & packet filter",
        defaultSize: { width: 144, height: 104 },
        defaultLabel: "Firewall",
        defaultAccent: "#EA2143",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h),
            ...placeIcon24(w, h, (x, y) => [
                { kind: "rect", x: x(4), y: y(6), width: +(x(20) - x(4)).toFixed(2), height: +(y(18) - y(6)).toFixed(2), rx: 2, fill: "none", stroke: "accent", strokeWidthScale: 1 },
                { kind: "line", x1: x(4), y1: y(10), x2: x(20), y2: y(10), stroke: "accent", strokeWidthScale: 0.85 },
                { kind: "line", x1: x(4), y1: y(14), x2: x(20), y2: y(14), stroke: "accent", strokeWidthScale: 0.85 },
                { kind: "line", x1: x(10), y1: y(6), x2: x(10), y2: y(10), stroke: "accent", strokeWidthScale: 0.85 },
                { kind: "line", x1: x(14.5), y1: y(10), x2: x(14.5), y2: y(14), stroke: "accent", strokeWidthScale: 0.85 },
                { kind: "line", x1: x(9.5), y1: y(14), x2: x(9.5), y2: y(18), stroke: "accent", strokeWidthScale: 0.85 },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-internet",
        name: "Internet",
        category: "infrastructure",
        keywords: ["globe", "public", "wan", "world", "web"],
        description: "Public internet / external network",
        defaultSize: { width: 132, height: 104 },
        defaultLabel: "Internet",
        defaultAccent: "#2D9CDB",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h, 12, "circle"),
            ...placeIcon24(w, h, (x, y) => [
                { kind: "circle", cx: x(12), cy: y(12), r: +(x(19.5) - x(12)).toFixed(2), fill: "none", stroke: "accent", strokeWidthScale: 1 },
                { kind: "ellipse", cx: x(12), cy: y(12), rx: +(x(15.5) - x(12)).toFixed(2), ry: +(y(19.5) - y(12)).toFixed(2), fill: "none", stroke: "accent", strokeWidthScale: 0.85 },
                { kind: "line", x1: x(4.5), y1: y(12), x2: x(19.5), y2: y(12), stroke: "accent", strokeWidthScale: 0.85 },
                { kind: "line", x1: x(6), y1: y(8), x2: x(18), y2: y(8), stroke: "accent", strokeWidthScale: 0.7 },
                { kind: "line", x1: x(6), y1: y(16), x2: x(18), y2: y(16), stroke: "accent", strokeWidthScale: 0.7 },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-message-queue",
        name: "Message Queue",
        category: "infrastructure",
        keywords: ["kafka", "rabbitmq", "sqs", "pubsub", "broker", "event-bus"],
        description: "Asynchronous message queue / broker",
        defaultSize: { width: 164, height: 96 },
        defaultLabel: "Message Queue",
        defaultAccent: "#F59E0B",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => {
            const pipeH = Math.min(34, h * 0.38);
            const pipeY = 14;
            const pipeX = 14;
            const pipeW = w - 28;
            return [
                { kind: "rect", x: 0, y: 0, width: w, height: h, rx: 12, fill: "fill", stroke: "stroke" },
                { kind: "rect", x: pipeX, y: pipeY, width: pipeW, height: pipeH, rx: pipeH / 2, fill: "accent-soft", stroke: "accent", strokeWidthScale: 0.9 },
                { kind: "rect", x: pipeX + 10, y: pipeY + 7, width: 16, height: pipeH - 14, rx: 3, fill: "accent", stroke: "none" },
                { kind: "rect", x: pipeX + 32, y: pipeY + 7, width: 16, height: pipeH - 14, rx: 3, fill: "accent", fillOpacity: 0.75, stroke: "none" },
                { kind: "rect", x: pipeX + 54, y: pipeY + 7, width: 16, height: pipeH - 14, rx: 3, fill: "accent", fillOpacity: 0.45, stroke: "none" },
                { kind: "polyline", points: [[pipeX + pipeW - 22, pipeY + pipeH * 0.32], [pipeX + pipeW - 12, pipeY + pipeH * 0.5], [pipeX + pipeW - 22, pipeY + pipeH * 0.68]], fill: "none", stroke: "accent", strokeWidthScale: 1, strokeLinecap: "round" },
            ];
        },
        getTextBounds: (w, h) => ({ x: 8, y: h * 0.58, width: w - 16, height: h * 0.34 }),
    },

    // ── Development & Deployment ─────────────────────────────────────────────
    {
        id: "tech-git-repo",
        name: "Git Repository",
        category: "devops",
        keywords: ["github", "gitlab", "bitbucket", "branch", "source-control", "vcs"],
        description: "Version-controlled Git repository",
        defaultSize: { width: 148, height: 104 },
        defaultLabel: "Git Repository",
        defaultAccent: "#F97316",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h),
            ...placeIcon24(w, h, (x, y) => [
                { kind: "line", x1: x(7.5), y1: y(6), x2: x(7.5), y2: y(18), stroke: "accent", strokeWidthScale: 1.05 },
                {
                    kind: "path",
                    d: `M ${x(16.5)} ${y(8.5)} C ${x(16.5)} ${y(13)}, ${x(7.5)} ${y(12)}, ${x(7.5)} ${y(16)}`,
                    fill: "none",
                    stroke: "accent",
                    strokeWidthScale: 1.05,
                },
                { kind: "circle", cx: x(7.5), cy: y(6), r: 2.3, fill: "accent", stroke: "none" },
                { kind: "circle", cx: x(16.5), cy: y(8), r: 2.3, fill: "accent", stroke: "none" },
                { kind: "circle", cx: x(7.5), cy: y(18), r: 2.3, fill: "accent", stroke: "none" },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-cicd-pipeline",
        name: "CI/CD Pipeline",
        category: "devops",
        keywords: ["actions", "jenkins", "build", "test", "automation", "pipeline"],
        description: "Continuous integration & delivery pipeline",
        defaultSize: { width: 152, height: 104 },
        defaultLabel: "CI/CD Pipeline",
        defaultAccent: "#2D9CDB",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h),
            ...placeIcon24(w, h, (x, y) => [
                { kind: "polyline", points: [[x(4), y(7)], [x(9), y(12)], [x(4), y(17)]], fill: "none", stroke: "accent", strokeWidthScale: 1.1, strokeLinecap: "round", strokeLinejoin: "round" },
                { kind: "polyline", points: [[x(10), y(7)], [x(15), y(12)], [x(10), y(17)]], fill: "none", stroke: "accent", strokeWidthScale: 1.1, strokeLinecap: "round", strokeLinejoin: "round" },
                { kind: "polyline", points: [[x(16), y(7)], [x(21), y(12)], [x(16), y(17)]], fill: "none", stroke: "accent", strokeWidthScale: 1.1, strokeLinecap: "round", strokeLinejoin: "round" },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-deployment",
        name: "Deployment",
        category: "devops",
        keywords: ["release", "rollout", "launch", "ship", "cd"],
        description: "Production release / deployment rollout",
        defaultSize: { width: 146, height: 104 },
        defaultLabel: "Deployment",
        defaultAccent: "#07CA6B",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h, 12, "circle"),
            ...placeIcon24(w, h, (x, y) => [
                { kind: "line", x1: x(12), y1: y(16), x2: x(12), y2: y(5), stroke: "accent", strokeWidthScale: 1.15, strokeLinecap: "round" },
                { kind: "polyline", points: [[x(7.5), y(9.5)], [x(12), y(5)], [x(16.5), y(9.5)]], fill: "none", stroke: "accent", strokeWidthScale: 1.15, strokeLinecap: "round", strokeLinejoin: "round" },
                { kind: "line", x1: x(5.5), y1: y(19), x2: x(18.5), y2: y(19), stroke: "accent", strokeWidthScale: 1.1, strokeLinecap: "round" },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-docker-container",
        name: "Docker Container",
        category: "devops",
        keywords: ["docker", "image", "registry", "containerize", "compose"],
        description: "Containerized image & stacked crates",
        defaultSize: { width: 152, height: 104 },
        defaultLabel: "Docker",
        defaultAccent: "#0EA5E9",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h),
            ...placeIcon24(w, h, (x, y) => [
                { kind: "rect", x: x(5.5), y: y(8.5), width: +(x(9) - x(5.5)).toFixed(2), height: +(y(11.5) - y(8.5)).toFixed(2), rx: 0.8, fill: "accent", stroke: "none" },
                { kind: "rect", x: x(10), y: y(8.5), width: +(x(13.5) - x(10)).toFixed(2), height: +(y(11.5) - y(8.5)).toFixed(2), rx: 0.8, fill: "accent", stroke: "none" },
                { kind: "rect", x: x(10), y: y(4.5), width: +(x(13.5) - x(10)).toFixed(2), height: +(y(7.5) - y(4.5)).toFixed(2), rx: 0.8, fill: "accent", stroke: "none" },
                { kind: "rect", x: x(14.5), y: y(8.5), width: +(x(18) - x(14.5)).toFixed(2), height: +(y(11.5) - y(8.5)).toFixed(2), rx: 0.8, fill: "accent", stroke: "none" },
                {
                    kind: "path",
                    d: `M ${x(3.5)} ${y(13)} L ${x(20.5)} ${y(13)} C ${x(20)} ${y(17.5)}, ${x(16.5)} ${y(19.5)}, ${x(11.5)} ${y(19.5)} C ${x(6.5)} ${y(19.5)}, ${x(4)} ${y(17)}, ${x(3.5)} ${y(13)} Z`,
                    fill: "accent",
                    fillOpacity: 0.8,
                    stroke: "accent",
                    strokeWidthScale: 0.7,
                },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-kubernetes",
        name: "Kubernetes",
        category: "devops",
        keywords: ["k8s", "cluster", "helm", "orchestration", "pods", "eks", "gke"],
        description: "Kubernetes orchestration cluster",
        defaultSize: { width: 148, height: 106 },
        defaultLabel: "Kubernetes",
        defaultAccent: "#1856FF",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h, 12, "hex"),
            ...placeIcon24(w, h, (x, y) => {
                const spokes: VectorPrimitive[] = [];
                for (let i = 0; i < 7; i++) {
                    const a = ((-90 + (360 / 7) * i) * Math.PI) / 180;
                    spokes.push({
                        kind: "line",
                        x1: x(12),
                        y1: y(12),
                        x2: x(12 + Math.cos(a) * 8.2),
                        y2: y(12 + Math.sin(a) * 8.2),
                        stroke: "accent",
                        strokeWidthScale: 0.9,
                        strokeLinecap: "round",
                    });
                }
                return [
                    { kind: "circle", cx: x(12), cy: y(12), r: +(x(18) - x(12)).toFixed(2), fill: "none", stroke: "accent", strokeWidthScale: 1 },
                    ...spokes,
                    { kind: "circle", cx: x(12), cy: y(12), r: 2.6, fill: "accent", stroke: "none" },
                ];
            }),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-monitoring",
        name: "Monitoring",
        category: "devops",
        keywords: ["metrics", "prometheus", "grafana", "telemetry", "observability", "alerts"],
        description: "Telemetry & health monitoring dashboard",
        defaultSize: { width: 148, height: 104 },
        defaultLabel: "Monitoring",
        defaultAccent: "#07CA6B",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h),
            ...placeIcon24(w, h, (x, y) => [
                { kind: "rect", x: x(3.5), y: y(5), width: +(x(20.5) - x(3.5)).toFixed(2), height: +(y(19) - y(5)).toFixed(2), rx: 2.5, fill: "none", stroke: "accent", strokeWidthScale: 0.95 },
                {
                    kind: "polyline",
                    points: [
                        [x(5.5), y(13)],
                        [x(8.5), y(13)],
                        [x(10.5), y(8)],
                        [x(13.5), y(16)],
                        [x(15.5), y(11)],
                        [x(18.5), y(11)],
                    ],
                    fill: "none",
                    stroke: "accent",
                    strokeWidthScale: 1.05,
                    strokeLinecap: "round",
                    strokeLinejoin: "round",
                },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
    {
        id: "tech-logging",
        name: "Logging",
        category: "devops",
        keywords: ["logs", "elk", "loki", "audit", "terminal", "stdout"],
        description: "Centralized logging & audit stream",
        defaultSize: { width: 146, height: 104 },
        defaultLabel: "Logging",
        defaultAccent: "#64748B",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            ...techCardBase(w, h),
            ...placeIcon24(w, h, (x, y) => [
                { kind: "rect", x: x(4), y: y(4.5), width: +(x(20) - x(4)).toFixed(2), height: +(y(19.5) - y(4.5)).toFixed(2), rx: 2, fill: "none", stroke: "accent", strokeWidthScale: 0.95 },
                { kind: "line", x1: x(7), y1: y(8.5), x2: x(17), y2: y(8.5), stroke: "accent", strokeWidthScale: 0.95, strokeLinecap: "round" },
                { kind: "line", x1: x(7), y1: y(12), x2: x(15), y2: y(12), stroke: "accent", strokeWidthScale: 0.95, strokeLinecap: "round" },
                { kind: "line", x1: x(7), y1: y(15.5), x2: x(13), y2: y(15.5), stroke: "accent", strokeWidthScale: 0.95, strokeLinecap: "round" },
            ]),
        ],
        getTextBounds: iconTextBounds,
    },
];
