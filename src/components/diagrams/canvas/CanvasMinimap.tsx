"use client";

import React, { useMemo, useRef } from "react";
import type { VisualDiagramDocument } from "@/lib/diagrams/visualTypes";
import { clamp, getNodeAABB } from "@/lib/diagrams/geometry/math";
import { isConnectorHidden, routeConnector } from "@/lib/diagrams/geometry/connectors";
import { cn } from "@/lib/utils";

interface CanvasMinimapProps {
    doc: VisualDiagramDocument;
    viewportWidth: number;
    viewportHeight: number;
    onPanTo: (x: number, y: number, immediate?: boolean) => void;
}

const MINI_W = 160;
const MINI_H = 104;

export const CanvasMinimap = React.memo(function CanvasMinimap({
    doc,
    viewportWidth,
    viewportHeight,
    onPanTo,
}: CanvasMinimapProps) {
    const draggingRef = useRef(false);

    const sceneBounds = useMemo(() => {
        const boxes = doc.nodeOrder
            .map((id) => doc.nodes[id])
            .filter((n) => !!n && !n.hidden)
            .map((n) => ({
                id: n.id,
                box: getNodeAABB(n),
                color: n.style.accentColor ?? (n.kind === "text" ? "#64748b" : "#1856ff"),
            }));

        const connPaths = doc.connectorOrder
            .map((cid) => doc.connectors[cid])
            .filter((c) => !!c && !isConnectorHidden(c, doc.nodes))
            .map((c) => ({
                id: c.id,
                d: routeConnector(c, doc.nodes).pathData,
                stroke: c.style.stroke,
            }));

        return { boxes, connPaths };
    }, [doc.connectorOrder, doc.connectors, doc.nodeOrder, doc.nodes]);

    const layout = useMemo(() => {
        const viewW = Math.max(1, viewportWidth / doc.viewport.zoom);
        const viewH = Math.max(1, viewportHeight / doc.viewport.zoom);
        const viewX = -doc.viewport.x / doc.viewport.zoom;
        const viewY = -doc.viewport.y / doc.viewport.zoom;

        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;

        for (const item of sceneBounds.boxes) {
            minX = Math.min(minX, item.box.x);
            minY = Math.min(minY, item.box.y);
            maxX = Math.max(maxX, item.box.x + item.box.width);
            maxY = Math.max(maxY, item.box.y + item.box.height);
        }

        if (!Number.isFinite(minX)) {
            minX = viewX;
            minY = viewY;
            maxX = viewX + viewW;
            maxY = viewY + viewH;
        } else {
            minX = Math.min(minX, Math.max(viewX, minX - viewW * 0.5));
            minY = Math.min(minY, Math.max(viewY, minY - viewH * 0.5));
            maxX = Math.max(maxX, Math.min(viewX + viewW, maxX + viewW * 0.5));
            maxY = Math.max(maxY, Math.min(viewY + viewH, maxY + viewH * 0.5));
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

        const rawRectX = offsetX + (viewX - minX) * scale;
        const rawRectY = offsetY + (viewY - minY) * scale;
        const rectW = Math.min(MINI_W - 4, Math.max(10, viewW * scale));
        const rectH = Math.min(MINI_H - 4, Math.max(10, viewH * scale));

        return {
            minX,
            minY,
            scale,
            offsetX,
            offsetY,
            viewRect: {
                x: clamp(rawRectX, 2, MINI_W - rectW - 2),
                y: clamp(rawRectY, 2, MINI_H - rectH - 2),
                width: rectW,
                height: rectH,
            },
        };
    }, [sceneBounds.boxes, doc.viewport, viewportWidth, viewportHeight]);

    const panFromClient = (clientX: number, clientY: number, el: SVGSVGElement, immediate: boolean) => {
        const rect = el.getBoundingClientRect();
        const px = clientX - rect.left;
        const py = clientY - rect.top;
        const worldX = layout.minX + (px - layout.offsetX) / layout.scale;
        const worldY = layout.minY + (py - layout.offsetY) / layout.scale;
        onPanTo(
            viewportWidth / 2 - worldX * doc.viewport.zoom,
            viewportHeight / 2 - worldY * doc.viewport.zoom,
            immediate
        );
    };

    return (
        <div
            role="region"
            aria-label="Diagram minimap"
            onWheel={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className={cn(
                "absolute bottom-3 right-3 z-20 hidden overflow-hidden rounded-xl border shadow-lg select-none sm:block",
                "border-black/10 bg-[var(--surface)]",
                "dark:border-white/12"
            )}
            style={{ width: MINI_W, height: MINI_H + 22 }}
        >
            <div className="flex items-center justify-between border-b border-black/6 px-2 py-1 text-[10px] font-semibold uppercase tracking-widest text-[#141414]/60 dark:border-white/8 dark:text-white/60">
                <span>Map</span>
                <span className="font-mono">{Math.round(doc.viewport.zoom * 100)}%</span>
            </div>
            <svg
                width={MINI_W}
                height={MINI_H}
                tabIndex={0}
                role="application"
                aria-label="Minimap pan control. Click or drag to pan viewport, or use arrow keys."
                className="block touch-none cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1856FF]"
                onKeyDown={(e) => {
                    const step = e.shiftKey ? 160 : 64;
                    if (e.key === "ArrowLeft") {
                        e.preventDefault();
                        onPanTo(doc.viewport.x + step, doc.viewport.y, true);
                    } else if (e.key === "ArrowRight") {
                        e.preventDefault();
                        onPanTo(doc.viewport.x - step, doc.viewport.y, true);
                    } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        onPanTo(doc.viewport.x, doc.viewport.y + step, true);
                    } else if (e.key === "ArrowDown") {
                        e.preventDefault();
                        onPanTo(doc.viewport.x, doc.viewport.y - step, true);
                    }
                }}
                onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    draggingRef.current = true;
                    panFromClient(e.clientX, e.clientY, e.currentTarget, false);
                }}
                onPointerMove={(e) => {
                    if (!draggingRef.current) return;
                    panFromClient(e.clientX, e.clientY, e.currentTarget, false);
                }}
                onPointerUp={(e) => {
                    if (!draggingRef.current) return;
                    draggingRef.current = false;
                    panFromClient(e.clientX, e.clientY, e.currentTarget, true);
                }}
                onPointerCancel={() => {
                    draggingRef.current = false;
                }}
            >
                <g transform={`translate(${layout.offsetX}, ${layout.offsetY}) scale(${layout.scale}) translate(${-layout.minX}, ${-layout.minY})`}>
                    {sceneBounds.connPaths.map((c) => (
                        <path
                            key={c.id}
                            d={c.d}
                            fill="none"
                            stroke={c.stroke}
                            strokeOpacity={0.45}
                            strokeWidth={Math.max(1 / layout.scale, 1.5)}
                        />
                    ))}
                </g>
                {sceneBounds.boxes.map((item) => (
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
                    fillOpacity={0.1}
                    stroke="#1856ff"
                    strokeWidth={1.25}
                    rx={2}
                />
            </svg>
        </div>
    );
});
