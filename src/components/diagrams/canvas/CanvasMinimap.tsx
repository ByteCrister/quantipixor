"use client";

import React, { useMemo } from "react";
import type { VisualDiagramDocument } from "@/lib/diagrams/visualTypes";
import { getNodeAABB } from "@/lib/diagrams/geometry/math";
import { cn } from "@/lib/utils";

interface CanvasMinimapProps {
    doc: VisualDiagramDocument;
    viewportWidth: number;
    viewportHeight: number;
    onPanTo: (x: number, y: number) => void;
}

const MINI_W = 160;
const MINI_H = 104;

export const CanvasMinimap = React.memo(function CanvasMinimap({
    doc,
    viewportWidth,
    viewportHeight,
    onPanTo,
}: CanvasMinimapProps) {
    const layout = useMemo(() => {
        const boxes = doc.nodeOrder
            .map((id) => doc.nodes[id])
            .filter((n) => !!n && !n.hidden)
            .map((n) => ({
                id: n.id,
                box: getNodeAABB(n),
                color: n.style.accentColor ?? (n.kind === "text" ? "#64748b" : "#1856ff"),
            }));

        const viewW = Math.max(1, viewportWidth / doc.viewport.zoom);
        const viewH = Math.max(1, viewportHeight / doc.viewport.zoom);
        const viewX = -doc.viewport.x / doc.viewport.zoom;
        const viewY = -doc.viewport.y / doc.viewport.zoom;

        let minX = viewX;
        let minY = viewY;
        let maxX = viewX + viewW;
        let maxY = viewY + viewH;

        for (const item of boxes) {
            minX = Math.min(minX, item.box.x);
            minY = Math.min(minY, item.box.y);
            maxX = Math.max(maxX, item.box.x + item.box.width);
            maxY = Math.max(maxY, item.box.y + item.box.height);
        }

        const pad = 60;
        minX -= pad;
        minY -= pad;
        maxX += pad;
        maxY += pad;

        const worldW = Math.max(1, maxX - minX);
        const worldH = Math.max(1, maxY - minY);
        const scale = Math.min((MINI_W - 12) / worldW, (MINI_H - 12) / worldH);
        const offsetX = (MINI_W - worldW * scale) / 2;
        const offsetY = (MINI_H - worldH * scale) / 2;

        return {
            boxes,
            minX,
            minY,
            scale,
            offsetX,
            offsetY,
            viewRect: {
                x: offsetX + (viewX - minX) * scale,
                y: offsetY + (viewY - minY) * scale,
                width: Math.max(8, viewW * scale),
                height: Math.max(8, viewH * scale),
            },
        };
    }, [doc.nodeOrder, doc.nodes, doc.viewport, viewportWidth, viewportHeight]);

    const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const worldX = layout.minX + (px - layout.offsetX) / layout.scale;
        const worldY = layout.minY + (py - layout.offsetY) / layout.scale;
        onPanTo(
            viewportWidth / 2 - worldX * doc.viewport.zoom,
            viewportHeight / 2 - worldY * doc.viewport.zoom
        );
    };

    return (
        <div
            className={cn(
                "absolute bottom-3 right-3 z-20 overflow-hidden rounded-xl border shadow-lg select-none",
                "border-black/10 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] backdrop-blur-md",
                "dark:border-white/10"
            )}
            style={{ width: MINI_W, height: MINI_H + 22 }}
        >
            <div className="flex items-center justify-between border-b border-black/6 px-2 py-1 text-[10px] font-semibold uppercase tracking-widest text-[#141414]/45 dark:border-white/8 dark:text-white/45">
                <span>Map</span>
                <span className="font-mono">{Math.round(doc.viewport.zoom * 100)}%</span>
            </div>
            <svg
                width={MINI_W}
                height={MINI_H}
                className="block cursor-pointer"
                onClick={handleClick}
                role="img"
                aria-label="Diagram minimap"
            >
                {layout.boxes.map((item) => (
                    <rect
                        key={item.id}
                        x={layout.offsetX + (item.box.x - layout.minX) * layout.scale}
                        y={layout.offsetY + (item.box.y - layout.minY) * layout.scale}
                        width={Math.max(2, item.box.width * layout.scale)}
                        height={Math.max(2, item.box.height * layout.scale)}
                        rx={1}
                        fill={item.color}
                        fillOpacity={0.55}
                    />
                ))}
                <rect
                    x={layout.viewRect.x}
                    y={layout.viewRect.y}
                    width={layout.viewRect.width}
                    height={layout.viewRect.height}
                    fill="#1856ff"
                    fillOpacity={0.08}
                    stroke="#1856ff"
                    strokeWidth={1.25}
                    rx={2}
                />
            </svg>
        </div>
    );
});
