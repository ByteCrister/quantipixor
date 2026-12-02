"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { useShallow } from "zustand/react/shallow";
import {
    Plus,
    Trash2,
    Copy,
    ChevronDown,
    PanelLeftClose,
    PanelLeftOpen,
    Pencil,
    Check,
    X,
    Upload,
    Maximize,
    Minimize,
    Workflow,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { DiagramEditor } from "./DiagramEditor";
import { DiagramRenderer, type RenderStatus } from "./DiagramRenderer";
import { ALL_TEMPLATES, TemplatesMenu } from "./TemplatesMenu";
import { ExportMenu } from "./ExportMenu";
import { EngineSelector } from "./EngineSelector";
import { DropdownPortal } from "./DropdownPortal";
import { ResizeHandle } from "./ResizeHandle";
import DiagramStudioLoading from "./DiagramStudioLoading";
import { VisualToolbar } from "./canvas/VisualToolbar";
import { ShapeLibrarySidebar } from "./canvas/ShapeLibrarySidebar";
import { VisualCanvas } from "./canvas/VisualCanvas";
import { PropertiesPanel } from "./canvas/PropertiesPanel";
import { CanvasContextMenu } from "./canvas/CanvasContextMenu";
import { ImageCropDialog } from "./canvas/ImageCropDialog";
import { useDiagramStore } from "@/store/diagramStore";
import { useVisualEditorStore } from "@/store/visualEditorStore";
import {
    DIAGRAM_TYPE_META,
    DEFAULT_CODE_BY_ENGINE,
    DEFAULT_CODE_BY_TYPE,
    engineForTemplate,
    engineForType,
    type DiagramEngine,
    type DiagramTemplate,
    type DiagramType,
    type ImageNode,
    type VisualDiagramDocument,
} from "@/types/diagram.types";
import {
    cloneVisualDocumentForHistory,
    createEmptyVisualDocument,
} from "@/lib/diagrams/documentFactory";
import { parseImportedDiagramJson } from "@/lib/diagrams/serialization";
import { VISUAL_TEMPLATES } from "@/lib/diagrams/visualTemplates";
import { toast } from "@/store/toastStore";

const DIAGRAM_TYPES: DiagramType[] = [
    "architecture",
    "flowchart",
    "erd",
    "usecase",
    "activity",
    "workflow",
    "sequence",
    "class",
];

const MIN_EDITOR_PX = 280;
const MAX_EDITOR_PERCENT = 65;

function TypeBadge({ type }: { type: DiagramType }) {
    const meta = DIAGRAM_TYPE_META[type] ?? DIAGRAM_TYPE_META.architecture;
    return (
        <span
            className="hidden items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold sm:inline-flex"
            style={{
                background: `${meta.color}18`,
                color: meta.color,
                border: `1px solid ${meta.color}30`,
            }}
        >
            <span className="size-1.5 rounded-full" style={{ background: meta.color }} />
            {meta.label}
        </span>
    );
}

function InlineTitleEditor({ title, onSave }: { title: string; onSave: (v: string) => void }) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(title);

    const start = () => {
        setDraft(title);
        setEditing(true);
    };
    const save = () => {
        onSave(draft.trim() || title);
        setEditing(false);
    };

    if (editing) {
        return (
            <div className="flex items-center gap-1">
                <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onFocus={(e) => e.currentTarget.select()}
                    onKeyDown={(e) => {
                        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                        if (e.key === "Enter") save();
                        if (e.key === "Escape") setEditing(false);
                    }}
                    autoFocus
                    aria-label="Diagram title"
                    className="min-w-0 border-b border-[#1856FF] bg-transparent text-sm font-semibold text-[#141414] outline-none dark:text-white"
                    style={{ width: `${Math.max(draft.length, 6)}ch` }}
                />
                <button
                    type="button"
                    onClick={save}
                    className="rounded p-0.5 text-[#07CA6B]"
                    aria-label="Save title"
                >
                    <Check className="size-3.5" />
                </button>
                <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="rounded p-0.5 text-[#141414]/40 dark:text-white/40"
                    aria-label="Cancel"
                >
                    <X className="size-3.5" />
                </button>
            </div>
        );
    }

    return (
        <button
            type="button"
            onClick={start}
            className="group flex max-w-28 items-center gap-1.5 truncate text-sm font-semibold text-[#141414] sm:max-w-44 dark:text-white"
            title="Rename diagram"
        >
            <span className="truncate">{title}</span>
            <Pencil className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-60" />
        </button>
    );
}

export function DiagramStudio() {
    const {
        diagrams,
        activeDiagramId,
        hasHydrated,
        createDiagram,
        createFromTemplate,
        importDiagram,
        updateDiagram,
        updateVisualDocument,
        setDiagramEngine,
        deleteDiagram,
        duplicateDiagram,
        setActiveDiagram,
    } = useDiagramStore(
        useShallow((s) => ({
            diagrams: s.diagrams,
            activeDiagramId: s.activeDiagramId,
            hasHydrated: s.hasHydrated,
            createDiagram: s.createDiagram,
            createFromTemplate: s.createFromTemplate,
            importDiagram: s.importDiagram,
            updateDiagram: s.updateDiagram,
            updateVisualDocument: s.updateVisualDocument,
            setDiagramEngine: s.setDiagramEngine,
            deleteDiagram: s.deleteDiagram,
            duplicateDiagram: s.duplicateDiagram,
            setActiveDiagram: s.setActiveDiagram,
        }))
    );

    const shapeLibraryOpen = useVisualEditorStore((s) => s.shapeLibraryOpen);
    const setShapeLibraryOpen = useVisualEditorStore((s) => s.setShapeLibraryOpen);
    const clearSelection = useVisualEditorStore((s) => s.clearSelection);
    const clearHistoryForDiagram = useVisualEditorStore((s) => s.clearHistoryForDiagram);
    const pushHistorySnapshot = useVisualEditorStore((s) => s.pushHistorySnapshot);
    const cropNodeId = useVisualEditorStore((s) => s.cropNodeId);
    const setCropNodeId = useVisualEditorStore((s) => s.setCropNodeId);

    const activeDiagram = diagrams.find((d) => d.id === activeDiagramId) ?? null;

    const [svgContent, setSvgContent] = useState("");
    const [renderStatus, setRenderStatus] = useState<RenderStatus>("idle");
    const [renderError, setRenderError] = useState<string | null>(null);
    const [listOpen, setListOpen] = useState(() =>
        typeof window !== "undefined" ? window.innerWidth >= 1200 : true
    );
    const [editorCollapsed, setEditorCollapsed] = useState(false);
    const [editorWidthPx, setEditorWidthPx] = useState<number | null>(null);
    const [typeMenuOpen, setTypeMenuOpen] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);

    const workspaceRef = useRef<HTMLDivElement>(null);
    const typeMenuRef = useRef<HTMLDivElement>(null);
    const typeTriggerRef = useRef<HTMLButtonElement>(null);
    const typeMenuListRef = useRef<HTMLDivElement>(null);
    const importInputRef = useRef<HTMLInputElement>(null);
    const fitToScreenRef = useRef<(() => void) | null>(null);

    useEffect(() => {
        if (!typeMenuOpen) return;
        const onDoc = (e: MouseEvent) => {
            const target = e.target as Node;
            if (typeMenuRef.current?.contains(target)) return;
            for (const portal of document.querySelectorAll("[data-diagram-dropdown-portal]")) {
                if (portal.contains(target)) return;
            }
            setTypeMenuOpen(false);
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                setTypeMenuOpen(false);
                window.requestAnimationFrame(() => typeTriggerRef.current?.focus());
            }
        };
        const raf = window.requestAnimationFrame(() => {
            const firstItem = typeMenuListRef.current?.querySelector<HTMLButtonElement>(
                '[role="menuitem"]'
            );
            firstItem?.focus();
        });
        document.addEventListener("mousedown", onDoc);
        window.addEventListener("keydown", onKey);
        return () => {
            window.cancelAnimationFrame(raf);
            document.removeEventListener("mousedown", onDoc);
            window.removeEventListener("keydown", onKey);
        };
    }, [typeMenuOpen]);

    useEffect(() => {
        document.documentElement.dataset.scrollLocked = isFullscreen ? "true" : "false";
        window.dispatchEvent(
            new CustomEvent("qx:scroll-lock", { detail: { locked: isFullscreen } })
        );
        return () => {
            document.documentElement.dataset.scrollLocked = "false";
            window.dispatchEvent(
                new CustomEvent("qx:scroll-lock", { detail: { locked: false } })
            );
        };
    }, [isFullscreen]);

    useEffect(() => {
        if (!isFullscreen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== "Escape") return;
            const editorState = useVisualEditorStore.getState();
            if (
                typeMenuOpen ||
                contextMenuPos ||
                cropNodeId ||
                editorState.editingNodeId ||
                editorState.editingConnectorId ||
                document.querySelector("[data-diagram-dropdown-portal]") ||
                document.querySelector('[role="dialog"], [role="alertdialog"]')
            ) {
                return;
            }
            setIsFullscreen(false);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [isFullscreen, typeMenuOpen, contextMenuPos, cropNodeId]);

    // Ensure a diagram is selected when list is non-empty
    useEffect(() => {
        if (!hasHydrated || diagrams.length === 0) return;
        if (!activeDiagramId || !diagrams.some((d) => d.id === activeDiagramId)) {
            setActiveDiagram(diagrams[0].id);
        }
    }, [hasHydrated, diagrams, activeDiagramId, setActiveDiagram]);

    const handleSelectDiagram = useCallback(
        (id: string) => {
            if (id === activeDiagramId) return;
            clearSelection();
            setContextMenuPos(null);
            setActiveDiagram(id);
        },
        [activeDiagramId, clearSelection, setActiveDiagram]
    );

    const handleCodeChange = useCallback(
        (code: string) => {
            if (!activeDiagramId) return;
            updateDiagram(activeDiagramId, { code });
        },
        [activeDiagramId, updateDiagram]
    );

    const handleVisualCommit = useCallback(
        (nextDoc: VisualDiagramDocument, pushHistory = false) => {
            const state = useDiagramStore.getState();
            const id = state.activeDiagramId;
            const current = id ? state.diagrams.find((d) => d.id === id) : null;
            if (!id || !current) return;
            if (pushHistory && current.visual) {
                pushHistorySnapshot(id, current.visual);
            }
            updateVisualDocument(id, nextDoc);
        },
        [pushHistorySnapshot, updateVisualDocument]
    );

    const handleViewportChange = useCallback(
        (viewport: VisualDiagramDocument["viewport"]) => {
            const state = useDiagramStore.getState();
            const id = state.activeDiagramId;
            const current = id ? state.diagrams.find((d) => d.id === id) : null;
            if (!id || !current?.visual) return;
            updateVisualDocument(id, {
                ...current.visual,
                viewport,
            });
        },
        [updateVisualDocument]
    );

    const handleTitleSave = useCallback(
        (title: string) => {
            if (!activeDiagramId) return;
            updateDiagram(activeDiagramId, { title });
        },
        [activeDiagramId, updateDiagram]
    );

    const handleTemplateSelect = useCallback(
        (template: DiagramTemplate) => {
            const engine = engineForTemplate(template);
            if (activeDiagramId) {
                if (engine === "visual" && activeDiagram?.visual) {
                    pushHistorySnapshot(activeDiagramId, activeDiagram.visual);
                }
                updateDiagram(activeDiagramId, {
                    code: template.code,
                    type: template.type,
                    engine,
                    title: template.label,
                    visual: template.visual
                        ? cloneVisualDocumentForHistory(template.visual)
                        : activeDiagram?.visual,
                });
                clearSelection();
                toast({ variant: "success", message: `Applied "${template.label}" template.` });
            } else {
                createFromTemplate(template.id, ALL_TEMPLATES);
                toast({ variant: "success", message: `Created from "${template.label}".` });
            }
        },
        [
            activeDiagram,
            activeDiagramId,
            clearSelection,
            createFromTemplate,
            pushHistorySnapshot,
            updateDiagram,
        ]
    );

    const handleEngineChange = useCallback(
        (engine: DiagramEngine, resetCode: boolean) => {
            if (!activeDiagramId) return;
            clearSelection();
            setContextMenuPos(null);
            setCropNodeId(null);
            setDiagramEngine(activeDiagramId, engine, { resetCode });
            toast({
                variant: "success",
                message:
                    engine === "visual"
                        ? "Switched to Visual Canvas."
                        : resetCode
                          ? `Loaded ${engine === "mermaid" ? "Mermaid" : "PlantUML"} starter template.`
                          : `Switched to ${engine === "mermaid" ? "Mermaid" : "PlantUML"}.`,
            });
        },
        [activeDiagramId, clearSelection, setCropNodeId, setDiagramEngine]
    );

    const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        try {
            const text = await file.text();
            const parsed = parseImportedDiagramJson(text);
            if (!parsed.record) {
                toast({
                    variant: "error",
                    title: "Invalid diagram file",
                    message: parsed.error ?? "Could not parse diagram JSON.",
                });
                return;
            }
            importDiagram(parsed.record);
            clearSelection();
            toast({
                variant: "success",
                title: "Imported!",
                message: `Loaded "${parsed.record.title}".`,
            });
        } catch (err) {
            toast({
                variant: "error",
                message: err instanceof Error ? err.message : "Failed to read file.",
            });
        }
    };

    const handleSvgReady = useCallback((svg: string) => {
        setSvgContent(svg);
    }, []);

    const handleRenderStatusChange = useCallback((status: RenderStatus, error: string | null) => {
        setRenderStatus(status);
        setRenderError(error);
    }, []);

    const handleResize = useCallback(
        (deltaPx: number) => {
            const workspace = workspaceRef.current;
            if (!workspace) return;
            const total = workspace.clientWidth;
            const current = editorWidthPx ?? total * 0.42;
            const next = Math.min(
                total * (MAX_EDITOR_PERCENT / 100),
                Math.max(MIN_EDITOR_PX, current + deltaPx)
            );
            setEditorWidthPx(next);
        },
        [editorWidthPx]
    );

    const handleNewDiagram = (type: DiagramType) => {
        clearSelection();
        createDiagram(type);
        setTypeMenuOpen(false);
    };

    if (!hasHydrated) {
        return <DiagramStudioLoading />;
    }

    if (diagrams.length === 0) {
        return (
            <div className="flex min-h-[calc(100vh-5rem)] flex-col bg-[var(--background)]">
                <input
                    ref={importInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleImportFile}
                    tabIndex={-1}
                    aria-label="Import native diagram JSON file"
                    className="sr-only"
                />
                <div className="flex flex-1 items-center justify-center px-6 py-10">
                    <div className="flex w-full max-w-2xl flex-col items-center gap-6 text-center">
                        <div className="flex size-16 items-center justify-center rounded-2xl bg-[#1856FF]/10 shadow-lg shadow-[#1856FF]/10">
                            <Workflow className="size-8 text-[#1856FF] dark:text-[#7ab0ff]" />
                        </div>
                        <div>
                            <h2 className="mb-2 text-2xl font-bold text-[#141414] dark:text-white">
                                Quantipixor Diagram Studio
                            </h2>
                            <p className="text-sm text-[#141414]/60 dark:text-white/55">
                                Build visual architecture &amp; flowchart diagrams on an interactive
                                canvas, or author live Mermaid &amp; PlantUML diagrams.
                            </p>
                        </div>

                        <div className="w-full space-y-2 text-left">
                            <p className="text-xs font-bold uppercase tracking-wider text-[#141414]/50 dark:text-white/45">
                                Starter Visual Templates
                            </p>
                            <div className="grid gap-2.5 sm:grid-cols-2">
                                {VISUAL_TEMPLATES.map((tpl) => (
                                    <button
                                        key={tpl.id}
                                        type="button"
                                        onClick={() => createFromTemplate(tpl.id, ALL_TEMPLATES)}
                                        className={cn(
                                            "flex flex-col items-start gap-1 rounded-xl border p-3.5 text-left transition-all",
                                            "border-[#1856FF]/20 bg-[color-mix(in_srgb,var(--surface)_92%,transparent)]",
                                            "hover:border-[#1856FF]/50 hover:bg-[#1856FF]/6"
                                        )}
                                    >
                                        <span className="text-sm font-semibold text-[#141414] dark:text-white">
                                            {tpl.label}
                                        </span>
                                        <span className="text-xs text-[#141414]/55 dark:text-white/50">
                                            {tpl.description}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="w-full space-y-2 text-left">
                            <p className="text-xs font-bold uppercase tracking-wider text-[#141414]/50 dark:text-white/45">
                                Blank Diagrams
                            </p>
                            <div className="grid gap-2 sm:grid-cols-2">
                                {DIAGRAM_TYPES.map((type) => {
                                    const meta = DIAGRAM_TYPE_META[type];
                                    return (
                                        <button
                                            key={type}
                                            type="button"
                                            onClick={() => createDiagram(type)}
                                            className={cn(
                                                "flex items-center gap-3 rounded-xl border px-4 py-2.5 text-left transition-colors",
                                                "border-black/6 bg-[color-mix(in_srgb,var(--surface)_88%,transparent)]",
                                                "hover:border-[#1856FF]/25 hover:bg-[#1856FF]/6",
                                                "dark:border-white/8 dark:hover:bg-[#1856FF]/10"
                                            )}
                                        >
                                            <span
                                                className="size-2 shrink-0 rounded-full"
                                                style={{ background: meta.color }}
                                            />
                                            <span className="text-sm font-medium text-[#141414] dark:text-white">
                                                {meta.label}
                                            </span>
                                            <span className="ml-auto text-xs capitalize text-[#141414]/45 dark:text-white/40">
                                                {meta.engine === "visual" ? "Canvas" : meta.engine}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => importInputRef.current?.click()}
                            className="inline-flex items-center gap-2 rounded-full border border-black/10 px-4 py-2 text-xs font-semibold text-[#141414]/75 hover:border-[#1856FF]/35 hover:text-[#1856FF] dark:border-white/15 dark:text-white/75"
                        >
                            <Upload className="size-3.5" />
                            Import .qpx.json diagram file
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    const defaultCode = activeDiagram
        ? activeDiagram.engine === engineForType(activeDiagram.type)
            ? DEFAULT_CODE_BY_TYPE[activeDiagram.type]
            : DEFAULT_CODE_BY_ENGINE[activeDiagram.engine]
        : undefined;

    const visualDoc = activeDiagram?.visual ?? createEmptyVisualDocument();
    const cropNode =
        cropNodeId && visualDoc.nodes[cropNodeId]?.kind === "image"
            ? (visualDoc.nodes[cropNodeId] as ImageNode)
            : null;
    const cropAsset = cropNode ? visualDoc.assets[cropNode.assetId] ?? null : null;

    return (
        <div
            data-diagram-studio-root
            className={cn(
                "flex flex-col overflow-hidden bg-[var(--background)]",
                isFullscreen
                    ? "fixed inset-0 z-50 h-screen"
                    : "h-[calc(100vh-4.85rem)] min-h-[480px]"
            )}
        >
            <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportFile}
                tabIndex={-1}
                className="sr-only"
                aria-label="Import native diagram JSON file"
            />

            <div className="relative flex min-h-0 flex-1 overflow-hidden">
                {listOpen && (
                    <button
                        type="button"
                        aria-label="Close diagram list"
                        onClick={() => setListOpen(false)}
                        className="fixed inset-0 z-30 bg-black/35 lg:hidden"
                    />
                )}

                {/* Diagram list */}
                <aside
                    data-lenis-prevent
                    aria-label="Saved diagrams"
                    aria-hidden={!listOpen}
                    className={cn(
                        "flex shrink-0 flex-col overflow-hidden border-black/6 transition-[width] duration-200 dark:border-white/8",
                        "bg-[var(--surface)]",
                        listOpen ? "border-r" : "border-r-0",
                        "max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:z-40 max-lg:shadow-2xl"
                    )}
                    style={{ width: listOpen ? 216 : 0 }}
                >
                    <div className="flex shrink-0 items-center justify-between border-b border-black/6 px-3 py-2.5 dark:border-white/8">
                        <span className="text-xs font-semibold uppercase tracking-widest text-[#141414]/55 dark:text-white/55">
                            Diagrams
                        </span>
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={() => importInputRef.current?.click()}
                                title="Import .qpx.json"
                                aria-label="Import diagram file"
                                className="rounded-lg p-1 text-[#141414]/55 transition-colors hover:bg-[#1856FF]/10 hover:text-[#1856FF] dark:text-white/55 dark:hover:text-[#7ab0ff]"
                            >
                                <Upload className="size-3.5" />
                            </button>
                            <div ref={typeMenuRef} className="relative">
                                <button
                                    ref={typeTriggerRef}
                                    type="button"
                                    onClick={() => setTypeMenuOpen((v) => !v)}
                                    className="flex items-center gap-0.5 rounded-lg p-1 text-[#141414]/55 transition-colors hover:bg-[#1856FF]/10 hover:text-[#1856FF] dark:text-white/55 dark:hover:text-[#7ab0ff]"
                                    aria-label="New diagram"
                                    aria-haspopup="menu"
                                    aria-expanded={typeMenuOpen}
                                >
                                    <Plus className="size-3.5" />
                                    <ChevronDown className="size-3" />
                                </button>
                                <DropdownPortal
                                    open={typeMenuOpen}
                                    anchorRef={typeTriggerRef}
                                    width={208}
                                    align="start"
                                >
                                    <div
                                        ref={typeMenuListRef}
                                        role="menu"
                                        aria-label="Create new diagram"
                                        onKeyDown={(e) => {
                                            const items = Array.from(
                                                e.currentTarget.querySelectorAll<HTMLButtonElement>(
                                                    '[role="menuitem"]'
                                                )
                                            );
                                            if (items.length === 0) return;
                                            const idx = items.indexOf(
                                                document.activeElement as HTMLButtonElement
                                            );
                                            if (e.key === "ArrowDown") {
                                                e.preventDefault();
                                                items[(idx + 1) % items.length].focus();
                                            } else if (e.key === "ArrowUp") {
                                                e.preventDefault();
                                                items[(idx - 1 + items.length) % items.length].focus();
                                            } else if (e.key === "Home") {
                                                e.preventDefault();
                                                items[0].focus();
                                            } else if (e.key === "End") {
                                                e.preventDefault();
                                                items[items.length - 1].focus();
                                            }
                                        }}
                                        className={cn(
                                            "overflow-hidden rounded-xl border shadow-xl",
                                            "border-black/10 bg-[var(--surface)]",
                                            "dark:border-white/12"
                                        )}
                                    >
                                        {DIAGRAM_TYPES.map((type) => {
                                            const meta = DIAGRAM_TYPE_META[type];
                                            return (
                                                <button
                                                    key={type}
                                                    type="button"
                                                    role="menuitem"
                                                    onClick={() => handleNewDiagram(type)}
                                                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-[#141414] transition-colors hover:bg-[#1856FF]/8 focus-visible:bg-[#1856FF]/10 focus-visible:outline-none dark:text-white dark:hover:bg-[#1856FF]/12"
                                                >
                                                    <span
                                                        className="size-2 shrink-0 rounded-full"
                                                        style={{ background: meta.color }}
                                                    />
                                                    <span className="font-medium">{meta.label}</span>
                                                    <span className="ml-auto text-[10px] capitalize text-[#141414]/50 dark:text-white/45">
                                                        {meta.engine === "visual"
                                                            ? "Canvas"
                                                            : meta.engine}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </DropdownPortal>
                            </div>
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto py-1">
                        {diagrams.map((d) => {
                            const isActive = d.id === activeDiagramId;
                            const meta = DIAGRAM_TYPE_META[d.type] ?? DIAGRAM_TYPE_META.architecture;
                            return (
                                <div key={d.id} className="group relative mx-1 my-0.5">
                                    <button
                                        type="button"
                                        onClick={() => handleSelectDiagram(d.id)}
                                        className={cn(
                                            "flex w-full items-center gap-2 rounded-lg py-2 pl-2.5 pr-12 text-left transition-colors",
                                            isActive
                                                ? "bg-[#1856FF]/10"
                                                : "hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                                        )}
                                        style={{
                                            borderLeft: isActive
                                                ? "2px solid #1856FF"
                                                : "2px solid transparent",
                                        }}
                                    >
                                        <span
                                            className="size-1.5 shrink-0 rounded-full"
                                            style={{ background: meta.color }}
                                        />
                                        <span
                                            className={cn(
                                                "min-w-0 flex-1 truncate text-xs font-medium",
                                                isActive
                                                    ? "text-[#1856FF] dark:text-[#7ab0ff]"
                                                    : "text-[#141414] dark:text-white"
                                            )}
                                        >
                                            {d.title}
                                        </span>
                                    </button>
                                    <div
                                        className={cn(
                                            "absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-0.5 transition-opacity",
                                            isActive
                                                ? "opacity-100"
                                                : "opacity-70 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100"
                                        )}
                                    >
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                duplicateDiagram(d.id);
                                            }}
                                            className="rounded-md bg-[var(--surface)] p-1 text-[#141414]/55 hover:text-[#1856FF] dark:text-white/55"
                                            title="Duplicate"
                                            aria-label={`Duplicate ${d.title}`}
                                        >
                                            <Copy className="size-3" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                if (d.id === activeDiagramId) {
                                                    clearSelection();
                                                    setContextMenuPos(null);
                                                    setCropNodeId(null);
                                                }
                                                clearHistoryForDiagram(d.id);
                                                deleteDiagram(d.id);
                                            }}
                                            className="rounded-md bg-[var(--surface)] p-1 text-[#141414]/55 hover:text-[#EA2143] dark:text-white/55"
                                            title="Delete"
                                            aria-label={`Delete ${d.title}`}
                                        >
                                            <Trash2 className="size-3" />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </aside>

                {/* Main workspace */}
                <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                    <header
                        className={cn(
                            "relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2 sm:flex-nowrap sm:gap-3 sm:px-4",
                            "border-black/6 bg-[var(--surface)]",
                            "dark:border-white/8"
                        )}
                    >
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setListOpen((v) => !v)}
                                className="shrink-0 rounded-lg p-1.5 text-[#141414]/50 transition-colors hover:bg-[#1856FF]/10 hover:text-[#1856FF] dark:text-white/50 dark:hover:text-[#7ab0ff]"
                                title={listOpen ? "Hide diagrams" : "Show diagrams"}
                                aria-label={listOpen ? "Hide diagram list" : "Show diagram list"}
                            >
                                {listOpen ? (
                                    <PanelLeftClose className="size-4" />
                                ) : (
                                    <PanelLeftOpen className="size-4" />
                                )}
                            </button>

                            {activeDiagram ? (
                                <>
                                    <InlineTitleEditor
                                        title={activeDiagram.title}
                                        onSave={handleTitleSave}
                                    />
                                    <TypeBadge type={activeDiagram.type} />
                                    <EngineSelector
                                        value={activeDiagram.engine}
                                        onChange={handleEngineChange}
                                        hasCustomCode={
                                            !!activeDiagram.code.trim() &&
                                            activeDiagram.code !== defaultCode
                                        }
                                    />
                                </>
                            ) : (
                                <span className="truncate text-sm text-[#141414]/40 dark:text-white/40">
                                    No diagram selected
                                </span>
                            )}
                        </div>

                        {activeDiagram && (
                            <div className="flex shrink-0 items-center gap-1.5">
                                {activeDiagram.engine !== "visual" &&
                                    renderStatus === "error" &&
                                    renderError && (
                                        <span
                                            className="hidden max-w-24 truncate text-[10px] text-[#EA2143] lg:inline"
                                            title={renderError}
                                        >
                                            Error
                                        </span>
                                    )}
                                <TemplatesMenu
                                    engine={activeDiagram.engine}
                                    onSelect={handleTemplateSelect}
                                />
                                <ExportMenu diagram={activeDiagram} svgContent={svgContent} />
                                <button
                                    type="button"
                                    onClick={() => setIsFullscreen((v) => !v)}
                                    aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen studio"}
                                    title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
                                    className="rounded-lg p-1.5 text-[#141414]/55 hover:bg-black/5 hover:text-[#1856FF] dark:text-white/55"
                                >
                                    {isFullscreen ? (
                                        <Minimize className="size-4" />
                                    ) : (
                                        <Maximize className="size-4" />
                                    )}
                                </button>
                            </div>
                        )}
                    </header>

                    <div ref={workspaceRef} className="flex min-h-0 flex-1 flex-col overflow-hidden">
                        {activeDiagram ? (
                            activeDiagram.engine === "visual" ? (
                                <>
                                    <VisualToolbar
                                        diagramId={activeDiagram.id}
                                        doc={visualDoc}
                                        onCommitDocument={handleVisualCommit}
                                        onViewportChange={handleViewportChange}
                                        onFitToScreen={() => fitToScreenRef.current?.()}
                                    />
                                    <div className="relative flex min-h-0 flex-1 overflow-hidden">
                                        <ShapeLibrarySidebar
                                            diagramId={activeDiagram.id}
                                            doc={visualDoc}
                                            onCommitDocument={handleVisualCommit}
                                            collapsed={!shapeLibraryOpen}
                                            onCollapsedChange={(c) => setShapeLibraryOpen(!c)}
                                        />
                                        <VisualCanvas
                                            diagramId={activeDiagram.id}
                                            doc={visualDoc}
                                            onCommitDocument={handleVisualCommit}
                                            onViewportChange={handleViewportChange}
                                            onOpenContextMenu={setContextMenuPos}
                                            onFitToScreenRef={fitToScreenRef}
                                        />
                                        <PropertiesPanel
                                            diagramId={activeDiagram.id}
                                            doc={visualDoc}
                                            onCommitDocument={handleVisualCommit}
                                        />
                                    </div>
                                    <CanvasContextMenu
                                        diagramId={activeDiagram.id}
                                        doc={visualDoc}
                                        position={contextMenuPos}
                                        onClose={() => setContextMenuPos(null)}
                                        onCommitDocument={handleVisualCommit}
                                    />
                                    <ImageCropDialog
                                        open={!!cropNode && !!cropAsset}
                                        node={cropNode}
                                        asset={cropAsset}
                                        onClose={() => setCropNodeId(null)}
                                        onApplyCrop={(crop) => {
                                            if (!cropNode) return;
                                            const nextW = cropNode.width;
                                            let nextH = cropNode.height;
                                            if (cropNode.lockAspectRatio && cropAsset) {
                                                const cw = crop ? Math.max(0.05, crop.width) : 1;
                                                const ch = crop ? Math.max(0.05, crop.height) : 1;
                                                const targetRatio =
                                                    (cropAsset.naturalWidth * cw) /
                                                    Math.max(1, cropAsset.naturalHeight * ch);
                                                nextH = Math.max(24, Math.round(nextW / targetRatio));
                                            }
                                            handleVisualCommit(
                                                {
                                                    ...visualDoc,
                                                    nodes: {
                                                        ...visualDoc.nodes,
                                                        [cropNode.id]: {
                                                            ...cropNode,
                                                            width: nextW,
                                                            height: nextH,
                                                            crop,
                                                        },
                                                    },
                                                },
                                                true
                                            );
                                        }}
                                    />
                                </>
                            ) : (
                                <div className="flex min-h-0 flex-1 flex-col overflow-hidden sm:flex-row">
                                    <div
                                        className={cn(
                                            "shrink-0 transition-[width,height] duration-150",
                                            editorCollapsed
                                                ? "h-9 w-full sm:h-full sm:w-9"
                                                : "h-48 w-full sm:h-full sm:w-[var(--editor-w)]"
                                        )}
                                        style={
                                            !editorCollapsed
                                                ? ({
                                                      "--editor-w": editorWidthPx
                                                          ? `${editorWidthPx}px`
                                                          : "42%",
                                                  } as React.CSSProperties)
                                                : undefined
                                        }
                                    >
                                        <DiagramEditor
                                            value={activeDiagram.code}
                                            onChange={handleCodeChange}
                                            engine={activeDiagram.engine}
                                            defaultCode={defaultCode}
                                            collapsed={editorCollapsed}
                                            onCollapsedChange={setEditorCollapsed}
                                            className="h-full"
                                        />
                                    </div>

                                    {!editorCollapsed && (
                                        <ResizeHandle
                                            onResize={handleResize}
                                            valueNow={editorWidthPx ?? 420}
                                            valueMin={MIN_EDITOR_PX}
                                            valueMax={800}
                                            label="Resize code editor panel"
                                            className="hidden sm:flex"
                                        />
                                    )}

                                    <div className="min-h-0 min-w-0 flex-1 overflow-hidden">
                                        <DiagramRenderer
                                            key={activeDiagram.id}
                                            code={activeDiagram.code}
                                            type={activeDiagram.type}
                                            engine={activeDiagram.engine}
                                            onSvgReady={handleSvgReady}
                                            onRenderStatusChange={handleRenderStatusChange}
                                            className="h-full"
                                        />
                                    </div>
                                </div>
                            )
                        ) : (
                            <div className="flex flex-1 items-center justify-center">
                                <p className="text-sm text-[#141414]/40 dark:text-white/35">
                                    Select a diagram from the list
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
