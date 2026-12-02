import React from "react";
import type { NodeStyle } from "@/lib/diagrams/visualTypes";
import type { VectorPrimitive } from "@/lib/diagrams/shapes/types";
import {
    getStrokeDasharray,
    resolveColorRole,
    resolvePrimitiveStroke,
} from "@/lib/diagrams/shapes/styleUtils";

export { getStrokeDasharray, resolveColorRole };

interface PrimitiveRendererProps {
    primitives: VectorPrimitive[];
    style: NodeStyle;
}

export const PrimitiveRenderer = React.memo(function PrimitiveRenderer({
    primitives,
    style,
}: PrimitiveRendererProps) {
    return (
        <>
            {primitives.map((p, idx) => {
                const fillRes = resolveColorRole(p.fill ?? "none", style, "none");
                const strokeRes = resolvePrimitiveStroke(p, style);

                const fillOpacity =
                    p.fillOpacity !== undefined
                        ? p.fillOpacity
                        : fillRes.opacity !== undefined
                          ? fillRes.opacity
                          : undefined;

                const common = {
                    fill: fillRes.color,
                    fillOpacity,
                    stroke: strokeRes.color,
                    strokeWidth: strokeRes.strokeWidth,
                    strokeDasharray: strokeRes.dash,
                    strokeOpacity: strokeRes.opacity,
                };

                switch (p.kind) {
                    case "rect":
                        return (
                            <rect
                                key={idx}
                                x={p.x}
                                y={p.y}
                                width={p.width}
                                height={p.height}
                                rx={p.rx}
                                ry={p.ry}
                                {...common}
                            />
                        );
                    case "circle":
                        return <circle key={idx} cx={p.cx} cy={p.cy} r={p.r} {...common} />;
                    case "ellipse":
                        return (
                            <ellipse
                                key={idx}
                                cx={p.cx}
                                cy={p.cy}
                                rx={p.rx}
                                ry={p.ry}
                                {...common}
                            />
                        );
                    case "polygon":
                        return (
                            <polygon
                                key={idx}
                                points={p.points.map(([px, py]) => `${px},${py}`).join(" ")}
                                strokeLinejoin="round"
                                {...common}
                            />
                        );
                    case "polyline":
                        return (
                            <polyline
                                key={idx}
                                points={p.points.map(([px, py]) => `${px},${py}`).join(" ")}
                                strokeLinecap={p.strokeLinecap ?? "round"}
                                strokeLinejoin={p.strokeLinejoin ?? "round"}
                                {...common}
                            />
                        );
                    case "line":
                        return (
                            <line
                                key={idx}
                                x1={p.x1}
                                y1={p.y1}
                                x2={p.x2}
                                y2={p.y2}
                                stroke={strokeRes.color}
                                strokeWidth={strokeRes.strokeWidth}
                                strokeDasharray={strokeRes.dash}
                                strokeLinecap={p.strokeLinecap ?? "round"}
                                strokeOpacity={strokeRes.opacity}
                            />
                        );
                    case "path":
                        return (
                            <path
                                key={idx}
                                d={p.d}
                                strokeLinecap={p.strokeLinecap ?? "round"}
                                strokeLinejoin={p.strokeLinejoin ?? "round"}
                                {...common}
                            />
                        );
                }
            })}
        </>
    );
});
