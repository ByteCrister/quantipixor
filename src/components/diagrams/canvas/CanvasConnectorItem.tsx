"use client";

import React, { useMemo } from "react";
import type { DiagramConnector, DiagramNode } from "@/lib/diagrams/visualTypes";
import { routeConnector } from "@/lib/diagrams/geometry/connectors";
import { buildArrowheadShape, type ArrowheadShape } from "@/lib/diagrams/geometry/arrowheads";
import { getStrokeDasharray } from "./PrimitiveRenderer";

interface CanvasConnectorItemProps {
    connector: DiagramConnector;
    nodes: Record<string, DiagramNode>;
    selected: boolean;
    isEditingLabel: boolean;
    onConnectorPointerDown: (e: React.PointerEvent, connectorId: string) => void;
    onConnectorDoubleClick: (e: React.MouseEvent, connectorId: string) => void;
    onConnectorContextMenu: (e: React.MouseEvent, connectorId: string) => void;
}

function renderMarker(
    shape: ArrowheadShape | null,
    stroke: string,
    strokeWidth: number,
    key: string
) {
    if (!shape) return null;
    if (shape.kind === "polygon" && shape.points) {
        return (
            <polygon
                key={key}
                points={shape.points.map((p) => `${p.x},${p.y}`).join(" ")}
                fill={shape.filled ? stroke : "#ffffff"}
                stroke={stroke}
                strokeWidth={Math.max(1.2, strokeWidth * 0.8)}
                strokeLinejoin="round"
            />
        );
    }
    if (shape.kind === "polyline" && shape.points) {
        return (
            <polyline
                key={key}
                points={shape.points.map((p) => `${p.x},${p.y}`).join(" ")}
                fill="none"
                stroke={stroke}
                strokeWidth={Math.max(1.5, strokeWidth)}
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        );
    }
    if (shape.kind === "circle" && shape.center && shape.radius) {
        return (
            <circle
                key={key}
                cx={shape.center.x}
                cy={shape.center.y}
                r={shape.radius}
                fill={stroke}
            />
        );
    }
    if (shape.kind === "line" && shape.points && shape.points.length >= 2) {
        return (
            <line
                key={key}
                x1={shape.points[0].x}
                y1={shape.points[0].y}
                x2={shape.points[1].x}
                y2={shape.points[1].y}
                stroke={stroke}
                strokeWidth={Math.max(1.5, strokeWidth)}
                strokeLinecap="round"
            />
        );
    }
    return null;
}

export const CanvasConnectorItem = React.memo(function CanvasConnectorItem({
    connector,
    nodes,
    selected,
    isEditingLabel,
    onConnectorPointerDown,
    onConnectorDoubleClick,
    onConnectorContextMenu,
}: CanvasConnectorItemProps) {
    const routed = useMemo(() => routeConnector(connector, nodes), [connector, nodes]);
    const stroke = connector.style.stroke;
    const sw = connector.style.strokeWidth;
    const dash = getStrokeDasharray(connector.style.strokeStyle, sw);

    const startMarkerShape = useMemo(
        () =>
            buildArrowheadShape(
                routed.start.point,
                routed.startAngleDeg + 180,
                connector.startMarker,
                sw
            ),
        [routed.start.point, routed.startAngleDeg, connector.startMarker, sw]
    );
    const endMarkerShape = useMemo(
        () =>
            buildArrowheadShape(routed.end.point, routed.endAngleDeg, connector.endMarker, sw),
        [routed.end.point, routed.endAngleDeg, connector.endMarker, sw]
    );

    const label = connector.label;
    const labelW = label ? Math.max(32, label.content.length * label.fontSize * 0.62 + 16) : 0;
    const labelH = label ? label.fontSize + 10 : 0;

    return (
        <g
            data-connector-id={connector.id}
            opacity={connector.style.opacity}
            className="cursor-pointer"
            onPointerDown={(e) => onConnectorPointerDown(e, connector.id)}
            onDoubleClick={(e) => onConnectorDoubleClick(e, connector.id)}
            onContextMenu={(e) => onConnectorContextMenu(e, connector.id)}
        >
            {selected && (
                <path
                    d={routed.pathData}
                    fill="none"
                    stroke="#1856ff"
                    strokeOpacity={0.28}
                    strokeWidth={sw + 6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
            )}
            {/* Wide invisible hit target for easy clicking */}
            <path
                d={routed.pathData}
                fill="none"
                stroke="transparent"
                strokeWidth={Math.max(14, sw + 10)}
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <path
                d={routed.pathData}
                fill="none"
                stroke={selected ? "#1856ff" : stroke}
                strokeWidth={sw}
                strokeDasharray={dash}
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            {renderMarker(startMarkerShape, selected ? "#1856ff" : stroke, sw, "start")}
            {renderMarker(endMarkerShape, selected ? "#1856ff" : stroke, sw, "end")}

            {label && !isEditingLabel && label.content.trim() && (
                <g transform={`translate(${routed.labelPoint.x}, ${routed.labelPoint.y})`}>
                    <rect
                        x={-labelW / 2}
                        y={-labelH / 2}
                        width={labelW}
                        height={labelH}
                        rx={5}
                        fill={label.backgroundColor || "#ffffff"}
                        stroke={selected ? "#1856ff" : "#cbd5e1"}
                        strokeWidth={1}
                    />
                    <text
                        x={0}
                        y={label.fontSize * 0.35}
                        textAnchor="middle"
                        fontFamily={label.fontFamily}
                        fontSize={label.fontSize}
                        fontWeight={label.fontWeight}
                        fill={label.color}
                    >
                        {label.content}
                    </text>
                </g>
            )}
        </g>
    );
});
