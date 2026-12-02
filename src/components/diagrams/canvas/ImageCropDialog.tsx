"use client";

import React, { useState, useRef } from "react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { DiagramImageAsset, ImageCropRect, ImageNode } from "@/types/diagram.types";
import { clamp } from "@/lib/diagrams/geometry/math";

interface ImageCropDialogProps {
    open: boolean;
    node: ImageNode | null;
    asset: DiagramImageAsset | null;
    onClose: () => void;
    onApplyCrop: (crop: ImageCropRect | undefined) => void;
}

export function ImageCropDialog({
    open,
    node,
    asset,
    onClose,
    onApplyCrop,
}: ImageCropDialogProps) {
    return (
        <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-lg">
                {node && asset ? (
                    <ImageCropDialogBody
                        key={node.id}
                        node={node}
                        asset={asset}
                        onClose={onClose}
                        onApplyCrop={onApplyCrop}
                    />
                ) : null}
            </DialogContent>
        </Dialog>
    );
}

function ImageCropDialogBody({
    node,
    asset,
    onClose,
    onApplyCrop,
}: {
    node: ImageNode;
    asset: DiagramImageAsset;
    onClose: () => void;
    onApplyCrop: (crop: ImageCropRect | undefined) => void;
}) {
    const stageRef = useRef<HTMLDivElement>(null);
    const [crop, setCrop] = useState<ImageCropRect>(
        () => node.crop ?? { x: 0.05, y: 0.05, width: 0.9, height: 0.9 }
    );

    const dragRef = useRef<{
        mode: "move" | "nw" | "ne" | "sw" | "se";
        startX: number;
        startY: number;
        startCrop: ImageCropRect;
    } | null>(null);

    const handlePointerDown = (
        e: React.PointerEvent,
        mode: "move" | "nw" | "ne" | "sw" | "se"
    ) => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = {
            mode,
            startX: e.clientX,
            startY: e.clientY,
            startCrop: { ...crop },
        };
    };

    const handlePointerMove = (e: React.PointerEvent) => {
        const d = dragRef.current;
        const stage = stageRef.current;
        if (!d || !stage) return;
        const rect = stage.getBoundingClientRect();
        const dx = (e.clientX - d.startX) / Math.max(1, rect.width);
        const dy = (e.clientY - d.startY) / Math.max(1, rect.height);
        const s = d.startCrop;

        if (d.mode === "move") {
            setCrop({
                x: clamp(s.x + dx, 0, 1 - s.width),
                y: clamp(s.y + dy, 0, 1 - s.height),
                width: s.width,
                height: s.height,
            });
            return;
        }

        let left = s.x;
        let top = s.y;
        let right = s.x + s.width;
        let bottom = s.y + s.height;

        if (d.mode.includes("w")) left = clamp(s.x + dx, 0, right - 0.05);
        if (d.mode.includes("e")) right = clamp(s.x + s.width + dx, left + 0.05, 1);
        if (d.mode.includes("n")) top = clamp(s.y + dy, 0, bottom - 0.05);
        if (d.mode.includes("s")) bottom = clamp(s.y + s.height + dy, top + 0.05, 1);

        setCrop({
            x: left,
            y: top,
            width: right - left,
            height: bottom - top,
        });
    };

    const handlePointerUp = () => {
        dragRef.current = null;
    };

    const nudgeHandle = (corner: "nw" | "ne" | "sw" | "se", e: React.KeyboardEvent) => {
        const step = e.shiftKey ? 0.05 : 0.015;
        let dx = 0;
        let dy = 0;
        if (e.key === "ArrowLeft") dx = -step;
        else if (e.key === "ArrowRight") dx = step;
        else if (e.key === "ArrowUp") dy = -step;
        else if (e.key === "ArrowDown") dy = step;
        else return;
        e.preventDefault();
        setCrop((prev) => {
            let left = prev.x;
            let top = prev.y;
            let right = prev.x + prev.width;
            let bottom = prev.y + prev.height;
            if (corner.includes("w")) left = clamp(left + dx, 0, right - 0.05);
            if (corner.includes("e")) right = clamp(right + dx, left + 0.05, 1);
            if (corner.includes("n")) top = clamp(top + dy, 0, bottom - 0.05);
            if (corner.includes("s")) bottom = clamp(bottom + dy, top + 0.05, 1);
            return { x: left, y: top, width: right - left, height: bottom - top };
        });
    };

    return (
        <>
            <DialogHeader>
                <DialogTitle>Crop Image</DialogTitle>
                <DialogDescription>
                    Drag the crop frame or corners to adjust the visible area.
                </DialogDescription>
            </DialogHeader>

            <div className="flex min-w-0 justify-center p-2">
                <div
                    ref={stageRef}
                    className="relative inline-block max-h-72 max-w-full touch-none rounded-xl border border-black/10 bg-black/5 select-none dark:border-white/10"
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                >
                    <div className="overflow-hidden rounded-[11px] bg-black/5">
                        {/* eslint-disable-next-line @next/next/no-img-element -- local asset data URL */}
                        <img
                            src={asset.dataUrl}
                            alt={node.alt}
                            draggable={false}
                            className="block max-h-72 max-w-full w-auto object-contain"
                        />
                    </div>
                    <div
                        className="absolute border-2 border-[#1856FF] bg-[#1856FF]/10 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] cursor-move"
                        style={{
                            left: `${crop.x * 100}%`,
                            top: `${crop.y * 100}%`,
                            width: `${crop.width * 100}%`,
                            height: `${crop.height * 100}%`,
                        }}
                        onPointerDown={(e) => handlePointerDown(e, "move")}
                    >
                        {(["nw", "ne", "sw", "se"] as const).map((corner) => (
                            <button
                                key={corner}
                                type="button"
                                aria-label={`Resize crop ${corner.toUpperCase()} corner`}
                                onPointerDown={(e) => handlePointerDown(e, corner)}
                                onKeyDown={(e) => nudgeHandle(corner, e)}
                                className="absolute size-3.5 rounded-sm border border-[#1856FF] bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1856FF]"
                                style={{
                                    top: corner.includes("n") ? -7 : undefined,
                                    bottom: corner.includes("s") ? -7 : undefined,
                                    left: corner.includes("w") ? -7 : undefined,
                                    right: corner.includes("e") ? -7 : undefined,
                                    cursor: `${corner}-resize`,
                                }}
                            />
                        ))}
                    </div>
                </div>
            </div>

            <DialogFooter className="gap-2 sm:justify-between">
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                        onApplyCrop(undefined);
                        onClose();
                    }}
                >
                    Reset Crop
                </Button>
                <div className="flex gap-2">
                    <Button type="button" variant="secondary" size="sm" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                            onApplyCrop(crop);
                            onClose();
                        }}
                    >
                        Apply Crop
                    </Button>
                </div>
            </DialogFooter>
        </>
    );
}
