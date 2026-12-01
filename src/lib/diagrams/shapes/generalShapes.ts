import { CARDINAL_PORTS, type ShapeDefinition, type VectorPrimitive } from "./types";

function regularPolygon(
    w: number,
    h: number,
    sides: number,
    startAngleDeg = -90
): [number, number][] {
    const cx = w / 2;
    const cy = h / 2;
    const rx = w / 2;
    const ry = h / 2;
    const pts: [number, number][] = [];
    for (let i = 0; i < sides; i++) {
        const rad = ((startAngleDeg + (360 / sides) * i) * Math.PI) / 180;
        pts.push([+(cx + rx * Math.cos(rad)).toFixed(2), +(cy + ry * Math.sin(rad)).toFixed(2)]);
    }
    return pts;
}

function starPolygon(
    w: number,
    h: number,
    points = 5,
    innerRatio = 0.42
): [number, number][] {
    const cx = w / 2;
    const cy = h / 2;
    const rx = w / 2;
    const ry = h / 2;
    const pts: [number, number][] = [];
    for (let i = 0; i < points * 2; i++) {
        const rScale = i % 2 === 0 ? 1 : innerRatio;
        const rad = ((-90 + (180 / points) * i) * Math.PI) / 180;
        pts.push([
            +(cx + rx * rScale * Math.cos(rad)).toFixed(2),
            +(cy + ry * rScale * Math.sin(rad)).toFixed(2),
        ]);
    }
    return pts;
}

export const GENERAL_SHAPES: ShapeDefinition[] = [
    {
        id: "rectangle",
        name: "Rectangle",
        category: "general",
        keywords: ["box", "rect", "card", "block", "process"],
        description: "Sharp-cornered rectangular block",
        defaultSize: { width: 150, height: 80 },
        defaultLabel: "Rectangle",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h, opts) => [
            {
                kind: "rect",
                x: 0,
                y: 0,
                width: w,
                height: h,
                rx: opts?.cornerRadius ?? 2,
                ry: opts?.cornerRadius ?? 2,
                fill: "fill",
                stroke: "stroke",
            },
        ],
    },
    {
        id: "rounded-rectangle",
        name: "Rounded Rectangle",
        category: "general",
        keywords: ["rounded", "pill", "card", "step", "node"],
        description: "Rectangle with smooth rounded corners",
        defaultSize: { width: 160, height: 84 },
        defaultLabel: "Step",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h, opts) => {
            const r = Math.min(opts?.cornerRadius ?? 14, Math.min(w, h) / 2);
            return [
                {
                    kind: "rect",
                    x: 0,
                    y: 0,
                    width: w,
                    height: h,
                    rx: r,
                    ry: r,
                    fill: "fill",
                    stroke: "stroke",
                },
            ];
        },
    },
    {
        id: "square",
        name: "Square",
        category: "general",
        keywords: ["box", "tile", "square", "1:1"],
        description: "Equal-sided square shape",
        defaultSize: { width: 104, height: 104 },
        defaultLabel: "Square",
        aspectRatioLocked: true,
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h, opts) => [
            {
                kind: "rect",
                x: 0,
                y: 0,
                width: w,
                height: h,
                rx: opts?.cornerRadius ?? 8,
                ry: opts?.cornerRadius ?? 8,
                fill: "fill",
                stroke: "stroke",
            },
        ],
    },
    {
        id: "circle",
        name: "Circle",
        category: "general",
        keywords: ["round", "dot", "start", "end", "node"],
        description: "Perfect circular node",
        defaultSize: { width: 104, height: 104 },
        defaultLabel: "Circle",
        aspectRatioLocked: true,
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            {
                kind: "ellipse",
                cx: w / 2,
                cy: h / 2,
                rx: w / 2,
                ry: h / 2,
                fill: "fill",
                stroke: "stroke",
            },
        ],
        getTextBounds: (w, h) => ({
            x: w * 0.12,
            y: h * 0.14,
            width: w * 0.76,
            height: h * 0.72,
        }),
    },
    {
        id: "ellipse",
        name: "Ellipse",
        category: "general",
        keywords: ["oval", "usecase", "terminator"],
        description: "Smooth horizontal or vertical ellipse",
        defaultSize: { width: 156, height: 84 },
        defaultLabel: "Ellipse",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            {
                kind: "ellipse",
                cx: w / 2,
                cy: h / 2,
                rx: w / 2,
                ry: h / 2,
                fill: "fill",
                stroke: "stroke",
            },
        ],
        getTextBounds: (w, h) => ({
            x: w * 0.15,
            y: h * 0.15,
            width: w * 0.7,
            height: h * 0.7,
        }),
    },
    {
        id: "oval",
        name: "Oval / Pill",
        category: "flowchart",
        keywords: ["stadium", "terminator", "start", "end", "pill"],
        description: "Stadium/pill terminator for start and end steps",
        defaultSize: { width: 156, height: 64 },
        defaultLabel: "Start / End",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => {
            const r = Math.min(w, h) / 2;
            return [
                {
                    kind: "rect",
                    x: 0,
                    y: 0,
                    width: w,
                    height: h,
                    rx: r,
                    ry: r,
                    fill: "fill",
                    stroke: "stroke",
                },
            ];
        },
    },
    {
        id: "triangle",
        name: "Triangle",
        category: "general",
        keywords: ["pyramid", "delta", "warning", "merge"],
        description: "Equilateral triangle",
        defaultSize: { width: 136, height: 108 },
        defaultLabel: "Triangle",
        ports: [
            { id: "top", nx: 0.5, ny: 0, dir: "top" },
            { id: "right", nx: 0.75, ny: 0.5, dir: "right" },
            { id: "bottom", nx: 0.5, ny: 1, dir: "bottom" },
            { id: "left", nx: 0.25, ny: 0.5, dir: "left" },
        ],
        buildGeometry: (w, h) => [
            {
                kind: "polygon",
                points: [
                    [w / 2, 0],
                    [w, h],
                    [0, h],
                ],
                fill: "fill",
                stroke: "stroke",
            },
        ],
        getTextBounds: (w, h) => ({
            x: w * 0.16,
            y: h * 0.44,
            width: w * 0.68,
            height: h * 0.5,
        }),
    },
    {
        id: "right-triangle",
        name: "Right Triangle",
        category: "general",
        keywords: ["corner", "wedge", "slope"],
        description: "90-degree right triangle",
        defaultSize: { width: 128, height: 108 },
        defaultLabel: "",
        ports: [
            { id: "top", nx: 0.5, ny: 0.5, dir: "top" },
            { id: "bottom", nx: 0.5, ny: 1, dir: "bottom" },
            { id: "left", nx: 0, ny: 0.5, dir: "left" },
        ],
        buildGeometry: (w, h) => [
            {
                kind: "polygon",
                points: [
                    [0, 0],
                    [w, h],
                    [0, h],
                ],
                fill: "fill",
                stroke: "stroke",
            },
        ],
        getTextBounds: (w, h) => ({
            x: w * 0.06,
            y: h * 0.52,
            width: w * 0.56,
            height: h * 0.42,
        }),
    },
    {
        id: "diamond",
        name: "Diamond",
        category: "flowchart",
        keywords: ["decision", "condition", "branch", "if", "rhombus"],
        description: "Flowchart conditional decision diamond",
        defaultSize: { width: 146, height: 108 },
        defaultLabel: "Decision?",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            {
                kind: "polygon",
                points: [
                    [w / 2, 0],
                    [w, h / 2],
                    [w / 2, h],
                    [0, h / 2],
                ],
                fill: "fill",
                stroke: "stroke",
            },
        ],
        getTextBounds: (w, h) => ({
            x: w * 0.18,
            y: h * 0.24,
            width: w * 0.64,
            height: h * 0.52,
        }),
    },
    {
        id: "parallelogram",
        name: "Parallelogram",
        category: "flowchart",
        keywords: ["input", "output", "io", "data", "skew"],
        description: "Flowchart input/output block",
        defaultSize: { width: 160, height: 78 },
        defaultLabel: "Input / Output",
        ports: [
            { id: "top", nx: 0.55, ny: 0, dir: "top" },
            { id: "right", nx: 0.91, ny: 0.5, dir: "right" },
            { id: "bottom", nx: 0.45, ny: 1, dir: "bottom" },
            { id: "left", nx: 0.09, ny: 0.5, dir: "left" },
        ],
        buildGeometry: (w, h) => {
            const skew = Math.min(26, w * 0.18);
            return [
                {
                    kind: "polygon",
                    points: [
                        [skew, 0],
                        [w, 0],
                        [w - skew, h],
                        [0, h],
                    ],
                    fill: "fill",
                    stroke: "stroke",
                },
            ];
        },
        getTextBounds: (w, h) => ({
            x: w * 0.16,
            y: 6,
            width: w * 0.68,
            height: h - 12,
        }),
    },
    {
        id: "trapezoid",
        name: "Trapezoid",
        category: "flowchart",
        keywords: ["manual", "operation", "funnel", "trapezium"],
        description: "Manual operation or stage funnel shape",
        defaultSize: { width: 156, height: 82 },
        defaultLabel: "Manual Op",
        ports: [
            { id: "top", nx: 0.5, ny: 0, dir: "top" },
            { id: "right", nx: 0.92, ny: 0.5, dir: "right" },
            { id: "bottom", nx: 0.5, ny: 1, dir: "bottom" },
            { id: "left", nx: 0.08, ny: 0.5, dir: "left" },
        ],
        buildGeometry: (w, h) => {
            const inset = Math.min(26, w * 0.18);
            return [
                {
                    kind: "polygon",
                    points: [
                        [inset, 0],
                        [w - inset, 0],
                        [w, h],
                        [0, h],
                    ],
                    fill: "fill",
                    stroke: "stroke",
                },
            ];
        },
        getTextBounds: (w, h) => ({
            x: w * 0.16,
            y: 8,
            width: w * 0.68,
            height: h - 14,
        }),
    },
    {
        id: "pentagon",
        name: "Pentagon",
        category: "general",
        keywords: ["5-sided", "polygon", "badge"],
        description: "Five-sided polygon",
        defaultSize: { width: 116, height: 112 },
        defaultLabel: "Pentagon",
        ports: [
            { id: "top", nx: 0.5, ny: 0, dir: "top" },
            { id: "right", nx: 0.97, ny: 0.35, dir: "right" },
            { id: "bottom", nx: 0.5, ny: 0.9, dir: "bottom" },
            { id: "left", nx: 0.03, ny: 0.35, dir: "left" },
        ],
        buildGeometry: (w, h) => [
            {
                kind: "polygon",
                points: regularPolygon(w, h, 5),
                fill: "fill",
                stroke: "stroke",
            },
        ],
        getTextBounds: (w, h) => ({
            x: w * 0.18,
            y: h * 0.26,
            width: w * 0.64,
            height: h * 0.54,
        }),
    },
    {
        id: "hexagon",
        name: "Hexagon",
        category: "flowchart",
        keywords: ["prepare", "6-sided", "polygon", "service"],
        description: "Hexagon preparation or microservice shape",
        defaultSize: { width: 148, height: 96 },
        defaultLabel: "Prepare",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => {
            const inset = Math.min(26, w * 0.2);
            return [
                {
                    kind: "polygon",
                    points: [
                        [inset, 0],
                        [w - inset, 0],
                        [w, h / 2],
                        [w - inset, h],
                        [inset, h],
                        [0, h / 2],
                    ],
                    fill: "fill",
                    stroke: "stroke",
                },
            ];
        },
        getTextBounds: (w, h) => ({
            x: w * 0.16,
            y: 8,
            width: w * 0.68,
            height: h - 16,
        }),
    },
    {
        id: "octagon",
        name: "Octagon",
        category: "general",
        keywords: ["stop", "8-sided", "polygon"],
        description: "Eight-sided stop or milestone octagon",
        defaultSize: { width: 112, height: 112 },
        defaultLabel: "Stop",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            {
                kind: "polygon",
                points: regularPolygon(w, h, 8, -67.5),
                fill: "fill",
                stroke: "stroke",
            },
        ],
        getTextBounds: (w, h) => ({
            x: w * 0.16,
            y: h * 0.16,
            width: w * 0.68,
            height: h * 0.68,
        }),
    },
    {
        id: "cylinder",
        name: "Cylinder",
        category: "general",
        keywords: ["drum", "barrel", "storage", "tank"],
        description: "Classic 3D cylinder shape",
        defaultSize: { width: 116, height: 112 },
        defaultLabel: "Cylinder",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h): VectorPrimitive[] => {
            const ry = Math.max(8, Math.min(18, h * 0.15));
            const rx = w / 2;
            const d = `M 0 ${ry} A ${rx} ${ry} 0 0 1 ${w} ${ry} L ${w} ${h - ry} A ${rx} ${ry} 0 0 1 0 ${h - ry} Z`;
            return [
                { kind: "path", d, fill: "fill", stroke: "stroke" },
                {
                    kind: "path",
                    d: `M 0 ${ry} A ${rx} ${ry} 0 0 0 ${w} ${ry}`,
                    fill: "none",
                    stroke: "stroke",
                },
            ];
        },
        getTextBounds: (w, h) => ({
            x: 8,
            y: h * 0.28,
            width: w - 16,
            height: h * 0.6,
        }),
    },
    {
        id: "database",
        name: "Database Cylinder",
        category: "flowchart",
        keywords: ["db", "datastore", "disk", "persistence"],
        description: "Stacked database storage cylinder",
        defaultSize: { width: 120, height: 116 },
        defaultLabel: "Database",
        defaultAccent: "#07CA6B",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h): VectorPrimitive[] => {
            const ry = Math.max(8, Math.min(17, h * 0.14));
            const rx = w / 2;
            const body = `M 0 ${ry} A ${rx} ${ry} 0 0 1 ${w} ${ry} L ${w} ${h - ry} A ${rx} ${ry} 0 0 1 0 ${h - ry} Z`;
            const arc1 = `M 0 ${ry} A ${rx} ${ry} 0 0 0 ${w} ${ry}`;
            const arc2 = `M 0 ${ry * 2.25} A ${rx} ${ry * 0.85} 0 0 0 ${w} ${ry * 2.25}`;
            return [
                { kind: "path", d: body, fill: "fill", stroke: "stroke" },
                { kind: "ellipse", cx: rx, cy: ry, rx, ry, fill: "accent-soft", stroke: "stroke" },
                { kind: "path", d: arc1, fill: "none", stroke: "stroke" },
                { kind: "path", d: arc2, fill: "none", stroke: "stroke", strokeWidthScale: 0.75 },
            ];
        },
        getTextBounds: (w, h) => ({
            x: 8,
            y: h * 0.36,
            width: w - 16,
            height: h * 0.54,
        }),
    },
    {
        id: "document",
        name: "Document",
        category: "flowchart",
        keywords: ["file", "report", "page", "doc", "wave"],
        description: "Flowchart document with curved bottom edge",
        defaultSize: { width: 148, height: 96 },
        defaultLabel: "Document",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => {
            const wave = Math.min(18, h * 0.2);
            const d = `M 0 0 L ${w} 0 L ${w} ${h - wave} Q ${w * 0.75} ${h - wave * 2.1}, ${w * 0.5} ${h - wave * 0.9} Q ${w * 0.25} ${h + wave * 0.25}, 0 ${h - wave * 0.5} Z`;
            return [{ kind: "path", d, fill: "fill", stroke: "stroke" }];
        },
        getTextBounds: (w, h) => ({
            x: 10,
            y: 8,
            width: w - 20,
            height: h * 0.74,
        }),
    },
    {
        id: "multi-document",
        name: "Multi-Document",
        category: "flowchart",
        keywords: ["docs", "files", "batch", "reports"],
        description: "Stacked document sheets",
        defaultSize: { width: 156, height: 104 },
        defaultLabel: "Documents",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => {
            const off = 8;
            const fw = w - off * 2;
            const fh = h - off * 2;
            const wave = Math.min(14, fh * 0.18);
            const makeDoc = (ox: number, oy: number) =>
                `M ${ox} ${oy} L ${ox + fw} ${oy} L ${ox + fw} ${oy + fh - wave} Q ${ox + fw * 0.75} ${oy + fh - wave * 2}, ${ox + fw * 0.5} ${oy + fh - wave * 0.85} Q ${ox + fw * 0.25} ${oy + fh + wave * 0.3}, ${ox} ${oy + fh - wave * 0.5} Z`;
            return [
                { kind: "path", d: makeDoc(off * 2, 0), fill: "fill", stroke: "stroke" },
                { kind: "path", d: makeDoc(off, off), fill: "fill", stroke: "stroke" },
                { kind: "path", d: makeDoc(0, off * 2), fill: "fill", stroke: "stroke" },
            ];
        },
        getTextBounds: (w, h) => ({
            x: 10,
            y: 22,
            width: w - 34,
            height: h * 0.62,
        }),
    },
    {
        id: "cloud",
        name: "Cloud",
        category: "general",
        keywords: ["internet", "saas", "aws", "gcp", "azure", "network"],
        description: "Cloud infrastructure boundary",
        defaultSize: { width: 176, height: 108 },
        defaultLabel: "Cloud",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => {
            const d = [
                `M ${(w * 0.24).toFixed(1)} ${(h * 0.86).toFixed(1)}`,
                `C ${(w * 0.08).toFixed(1)} ${(h * 0.86).toFixed(1)}, 0 ${(h * 0.72).toFixed(1)}, 0 ${(h * 0.57).toFixed(1)}`,
                `C 0 ${(h * 0.42).toFixed(1)}, ${(w * 0.1).toFixed(1)} ${(h * 0.31).toFixed(1)}, ${(w * 0.22).toFixed(1)} ${(h * 0.3).toFixed(1)}`,
                `C ${(w * 0.26).toFixed(1)} ${(h * 0.11).toFixed(1)}, ${(w * 0.42).toFixed(1)} 0, ${(w * 0.58).toFixed(1)} ${(h * 0.04).toFixed(1)}`,
                `C ${(w * 0.72).toFixed(1)} ${(h * 0.07).toFixed(1)}, ${(w * 0.81).toFixed(1)} ${(h * 0.19).toFixed(1)}, ${(w * 0.83).toFixed(1)} ${(h * 0.33).toFixed(1)}`,
                `C ${(w * 0.94).toFixed(1)} ${(h * 0.37).toFixed(1)}, ${w.toFixed(1)} ${(h * 0.49).toFixed(1)}, ${w.toFixed(1)} ${(h * 0.62).toFixed(1)}`,
                `C ${w.toFixed(1)} ${(h * 0.76).toFixed(1)}, ${(w * 0.9).toFixed(1)} ${(h * 0.86).toFixed(1)}, ${(w * 0.76).toFixed(1)} ${(h * 0.86).toFixed(1)}`,
                "Z",
            ].join(" ");
            return [{ kind: "path", d, fill: "fill", stroke: "stroke" }];
        },
        getTextBounds: (w, h) => ({
            x: w * 0.16,
            y: h * 0.28,
            width: w * 0.68,
            height: h * 0.5,
        }),
    },
    {
        id: "star",
        name: "Star",
        category: "general",
        keywords: ["highlight", "favorite", "badge", "rating"],
        description: "Five-pointed star badge",
        defaultSize: { width: 118, height: 118 },
        defaultLabel: "Star",
        aspectRatioLocked: true,
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => [
            {
                kind: "polygon",
                points: starPolygon(w, h, 5, 0.44),
                fill: "fill",
                stroke: "stroke",
            },
        ],
        getTextBounds: (w, h) => ({
            x: w * 0.22,
            y: h * 0.3,
            width: w * 0.56,
            height: h * 0.42,
        }),
    },
    {
        id: "callout",
        name: "Callout",
        category: "general",
        keywords: ["speech", "bubble", "comment", "tooltip", "annotation"],
        description: "Speech bubble annotation callout",
        defaultSize: { width: 168, height: 100 },
        defaultLabel: "Note / Callout",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => {
            const bodyH = h * 0.78;
            const r = Math.min(12, w * 0.12, bodyH * 0.25);
            const tx1 = w * 0.24;
            const tx2 = w * 0.4;
            const tipX = w * 0.2;
            const d = [
                `M ${r} 0`,
                `L ${w - r} 0`,
                `Q ${w} 0, ${w} ${r}`,
                `L ${w} ${bodyH - r}`,
                `Q ${w} ${bodyH}, ${w - r} ${bodyH}`,
                `L ${tx2} ${bodyH}`,
                `L ${tipX} ${h}`,
                `L ${tx1} ${bodyH}`,
                `L ${r} ${bodyH}`,
                `Q 0 ${bodyH}, 0 ${bodyH - r}`,
                `L 0 ${r}`,
                `Q 0 0, ${r} 0 Z`,
            ].join(" ");
            return [{ kind: "path", d, fill: "fill", stroke: "stroke" }];
        },
        getTextBounds: (w, h) => ({
            x: 10,
            y: 6,
            width: w - 20,
            height: h * 0.66,
        }),
    },
    {
        id: "note",
        name: "Sticky Note",
        category: "general",
        keywords: ["sticky", "memo", "comment", "folded"],
        description: "Folded-corner annotation note",
        defaultSize: { width: 156, height: 112 },
        defaultLabel: "Annotation",
        defaultFill: "#FEF3C7",
        defaultStroke: "#F59E0B",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h) => {
            const fold = Math.min(22, w * 0.18, h * 0.22);
            const outer = `M 0 0 L ${w - fold} 0 L ${w} ${fold} L ${w} ${h} L 0 ${h} Z`;
            const corner = `M ${w - fold} 0 L ${w - fold} ${fold} L ${w} ${fold} Z`;
            return [
                { kind: "path", d: outer, fill: "fill", stroke: "stroke" },
                { kind: "path", d: corner, fill: "accent-soft", stroke: "stroke" },
            ];
        },
        getTextBounds: (w, h) => ({
            x: 10,
            y: 12,
            width: w - 24,
            height: h - 20,
        }),
    },
    {
        id: "container",
        name: "Container / Zone",
        category: "general",
        keywords: ["group", "boundary", "vpc", "subgraph", "frame", "swimlane"],
        description: "Architectural boundary or grouping zone",
        defaultSize: { width: 320, height: 220 },
        defaultLabel: "System Boundary",
        defaultFill: "#F8FAFC",
        defaultStroke: "#94A3B8",
        ports: CARDINAL_PORTS,
        buildGeometry: (w, h, opts) => {
            const r = Math.min(opts?.cornerRadius ?? 12, 24);
            const headerH = Math.min(34, h * 0.28);
            return [
                {
                    kind: "rect",
                    x: 0,
                    y: 0,
                    width: w,
                    height: h,
                    rx: r,
                    ry: r,
                    fill: "fill",
                    stroke: "stroke",
                    strokeDasharray: "6 4",
                },
                {
                    kind: "line",
                    x1: 0,
                    y1: headerH,
                    x2: w,
                    y2: headerH,
                    stroke: "stroke",
                    strokeWidthScale: 0.75,
                },
            ];
        },
        getTextBounds: (w, h) => ({
            x: 12,
            y: 4,
            width: w - 24,
            height: Math.min(28, h * 0.24),
        }),
    },
];
