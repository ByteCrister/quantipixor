"use client";

import React, { useMemo } from "react";
import type { DiagramImageAsset, DiagramNode } from "@/lib/diagrams/visualTypes";
import { buildShapePrimitives, getShapeTextBounds } from "@/lib/diagrams/shapes/registry";
import { layoutWrappedText } from "@/lib/diagrams/geometry/textLayout";
import {
    computeImageRenderLayout,
    getStrokeDasharray,
} from "@/lib/diagrams/shapes/styleUtils";
import { PrimitiveRenderer } from "./PrimitiveRenderer";

interface CanvasNodeItemProps {
    node: DiagramNode;
    asset?: DiagramImageAsset;
    selected: boolean;
    isEditing: boolean;
    onNodePointerDown: (e: React.PointerEvent, nodeId: string) => void;
    onNodeDoubleClick: (e: React.MouseEvent, nodeId: string) => void;
    onNodeContextMenu: (e: React.MouseEvent, nodeId: string) => void;
}

export const CanvasNodeItem = React.memo(function CanvasNodeItem({
    node,
    asset,
    selected,
    isEditing,
    onNodePointerDown,
    onNodeDoubleClick,
    onNodeContextMenu,
}: CanvasNodeItemProps) {
    const shapeType = node.kind === "shape" ? node.shapeType : null;

    const primitives = useMemo(() => {
        if (!shapeType) return null;
        return buildShapePrimitives(shapeType, node.width, node.height, {
            cornerRadius: node.style.cornerRadius,
        });
    }, [shapeType, node.width, node.height, node.style.cornerRadius]);

    const textBounds = useMemo(() => {
        if (shapeType) {
            return getShapeTextBounds(shapeType, node.width, node.height);
        }
        return { x: 0, y: 0, width: node.width, height: node.height };
    }, [shapeType, node.width, node.height]);

    const effectivePad = useMemo(() => {
        const raw = node.text?.padding ?? 8;
        return Math.min(raw, Math.max(3, Math.floor(textBounds.width * 0.1)));
    }, [node.text?.padding, textBounds.width]);

    const textLayout = useMemo(() => {
        if (!node.text || !node.text.content) return null;
        return layoutWrappedText({
            content: node.text.content,
            maxWidth: Math.max(16, textBounds.width - effectivePad * 2),
            fontSize: node.text.fontSize,
            fontFamily: node.text.fontFamily,
            fontWeight: node.text.fontWeight,
            fontStyle: node.text.fontStyle,
            lineHeight: node.text.lineHeight,
        });
    }, [effectivePad, node.text, textBounds.width]);

    if (node.hidden) return null;

    const cx = node.width / 2;
    const cy = node.height / 2;
    const transform = node.rotation
        ? `translate(${node.x}, ${node.y}) rotate(${node.rotation}, ${cx}, ${cy})`
        : `translate(${node.x}, ${node.y})`;

    const clipId = `clip_${node.id}`;
    const imgRect =
        node.kind === "image" && asset ? computeImageRenderLayout(node, asset) : null;

    let textStartY = 0;
    let textAnchor: "start" | "middle" | "end" = "middle";
    let textX = textBounds.x + textBounds.width / 2;

    if (node.text && textLayout) {
        const pad = effectivePad;
        if (node.text.align === "left") {
            textAnchor = "start";
            textX = textBounds.x + pad;
        } else if (node.text.align === "right") {
            textAnchor = "end";
            textX = textBounds.x + textBounds.width - pad;
        } else {
            textAnchor = "middle";
            textX = textBounds.x + textBounds.width / 2;
        }

        if (node.text.verticalAlign === "top") {
            textStartY = textBounds.y + pad + node.text.fontSize * 0.88;
        } else if (node.text.verticalAlign === "bottom") {
            textStartY =
                textBounds.y +
                textBounds.height -
                pad -
                textLayout.totalHeight +
                node.text.fontSize * 0.88;
        } else {
            textStartY =
                textBounds.y +
                (textBounds.height - textLayout.totalHeight) / 2 +
                node.text.fontSize * 0.88;
        }
    }

    const filterAttr =
        node.kind === "shape" && node.style.shadow ? "url(#qpx-node-shadow)" : undefined;
    const textClipId = `tclip_${node.id}`;
    const nodeAriaLabel =
        node.text?.content?.trim() ||
        (node.kind === "image"
            ? asset?.name || node.alt || "Image"
            : node.kind === "shape"
              ? node.shapeType
              : "Text box");

    return (
        <g
            data-node-id={node.id}
            aria-label={nodeAriaLabel}
            transform={transform}
            opacity={node.opacity}
            className="cursor-move"
            onPointerDown={(e) => onNodePointerDown(e, node.id)}
            onDoubleClick={(e) => onNodeDoubleClick(e, node.id)}
            onContextMenu={(e) => onNodeContextMenu(e, node.id)}
        >
            {node.kind === "shape" && primitives && (
                <g filter={filterAttr}>
                    <PrimitiveRenderer primitives={primitives} style={node.style} />
                </g>
            )}

            {selected && node.kind !== "text" && (
                <rect
                    x={-1.5}
                    y={-1.5}
                    width={node.width + 3}
                    height={node.height + 3}
                    rx={
                        node.kind === "image"
                            ? node.borderRadius + 1.5
                            : (node.style.cornerRadius ?? 8) + 1.5
                    }
                    fill="none"
                    stroke={node.locked ? "#f59e0b" : "#1856ff"}
                    strokeOpacity={0.55}
                    strokeWidth={1.5}
                    pointerEvents="none"
                />
            )}

            {node.kind === "text" && (
                <rect
                    x={0}
                    y={0}
                    width={node.width}
                    height={node.height}
                    rx={node.style.cornerRadius ?? 6}
                    fill={
                        node.style.fillOpacity > 0 && node.style.fill !== "transparent"
                            ? node.style.fill
                            : "transparent"
                    }
                    fillOpacity={node.style.fillOpacity}
                    stroke={
                        node.style.strokeStyle !== "none" && node.style.strokeWidth > 0
                            ? node.style.stroke
                            : selected
                              ? "#1856ff55"
                              : "transparent"
                    }
                    strokeWidth={node.style.strokeWidth || (selected ? 1 : 0)}
                    strokeDasharray={
                        node.style.strokeWidth > 0
                            ? getStrokeDasharray(node.style.strokeStyle, node.style.strokeWidth)
                            : selected
                              ? "4 3"
                              : undefined
                    }
                />
            )}

            {node.kind === "image" && (
                <>
                    <defs>
                        <clipPath id={clipId}>
                            <rect
                                x={0}
                                y={0}
                                width={node.width}
                                height={node.height}
                                rx={node.borderRadius}
                                ry={node.borderRadius}
                            />
                        </clipPath>
                    </defs>
                    {asset && imgRect ? (
                        <image
                            href={asset.dataUrl}
                            x={imgRect.x}
                            y={imgRect.y}
                            width={imgRect.width}
                            height={imgRect.height}
                            preserveAspectRatio="none"
                            clipPath={`url(#${clipId})`}
                        />
                    ) : (
                        <g>
                            <rect
                                x={0}
                                y={0}
                                width={node.width}
                                height={node.height}
                                rx={node.borderRadius}
                                fill="#e2e8f0"
                                stroke="#94a3b8"
                                strokeDasharray="4 4"
                            />
                            <text
                                x={node.width / 2}
                                y={node.height / 2 + 4}
                                textAnchor="middle"
                                fontSize={11}
                                fontWeight={600}
                                fill="#475569"
                                pointerEvents="none"
                            >
                                Image missing
                            </text>
                        </g>
                    )}
                    {node.style.strokeStyle !== "none" && node.style.strokeWidth > 0 && (
                        <rect
                            x={0}
                            y={0}
                            width={node.width}
                            height={node.height}
                            rx={node.borderRadius}
                            ry={node.borderRadius}
                            fill="none"
                            stroke={node.style.stroke}
                            strokeWidth={node.style.strokeWidth}
                            strokeDasharray={getStrokeDasharray(
                                node.style.strokeStyle,
                                node.style.strokeWidth
                            )}
                        />
                    )}
                </>
            )}

            {node.text && textLayout && !isEditing && textLayout.lines.length > 0 && (() => {
                const rawBgX =
                    textAnchor === "middle"
                        ? textX - textLayout.maxLineWidth / 2 - 4
                        : textAnchor === "end"
                          ? textX - textLayout.maxLineWidth - 4
                          : textX - 4;
                const clampedBgX = Math.max(textBounds.x, rawBgX);
                const bgMaxW = Math.max(0, textBounds.x + textBounds.width - clampedBgX);
                const bgWidth = Math.min(textLayout.maxLineWidth + 8, bgMaxW);

                return (
                    <g pointerEvents="none">
                        <defs>
                            <clipPath id={textClipId}>
                                <rect
                                    x={textBounds.x}
                                    y={textBounds.y}
                                    width={Math.max(0, textBounds.width)}
                                    height={Math.max(0, textBounds.height)}
                                />
                            </clipPath>
                        </defs>
                        <g clipPath={`url(#${textClipId})`}>
                            {node.text.backgroundColor &&
                                node.text.backgroundColor !== "transparent" && (
                                    <rect
                                        x={clampedBgX}
                                        y={textStartY - node.text.fontSize * 0.88 - 2}
                                        width={bgWidth}
                                        height={textLayout.totalHeight + 4}
                                        rx={4}
                                        fill={node.text.backgroundColor}
                                    />
                                )}
                            <text
                                x={textX}
                                y={textStartY}
                                fill={node.text.color}
                                fontFamily={node.text.fontFamily}
                                fontSize={node.text.fontSize}
                                fontWeight={node.text.fontWeight}
                                fontStyle={node.text.fontStyle}
                                textAnchor={textAnchor}
                            >
                                {textLayout.lines.map((line, i) => (
                                    <tspan
                                        key={i}
                                        x={textX}
                                        dy={i === 0 ? 0 : textLayout.lineHeightPx}
                                    >
                                        {line || "\u00A0"}
                                    </tspan>
                                ))}
                            </text>
                        </g>
                    </g>
                );
            })()}
        </g>
    );
});
