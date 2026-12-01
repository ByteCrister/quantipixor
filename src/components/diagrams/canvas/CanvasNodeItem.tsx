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
    const primitives = useMemo(() => {
        if (node.kind !== "shape") return null;
        return buildShapePrimitives(node.shapeType, node.width, node.height, {
            cornerRadius: node.style.cornerRadius,
        });
    }, [node]);

    const textBounds = useMemo(() => {
        if (node.kind === "shape") {
            return getShapeTextBounds(node.shapeType, node.width, node.height);
        }
        return { x: 0, y: 0, width: node.width, height: node.height };
    }, [node]);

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

    return (
        <g
            data-node-id={node.id}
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

            {node.text && textLayout && !isEditing && textLayout.lines.length > 0 && (
                <g pointerEvents="none">
                    {node.text.backgroundColor && node.text.backgroundColor !== "transparent" && (
                        <rect
                            x={Math.max(
                                textBounds.x,
                                textAnchor === "middle"
                                    ? textX - textLayout.maxLineWidth / 2 - 4
                                    : textAnchor === "end"
                                      ? textX - textLayout.maxLineWidth - 4
                                      : textX - 4
                            )}
                            y={textStartY - node.text.fontSize * 0.88 - 2}
                            width={textLayout.maxLineWidth + 8}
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
            )}
        </g>
    );
});
