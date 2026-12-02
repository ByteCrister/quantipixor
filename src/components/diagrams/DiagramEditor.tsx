"use client";

import { useRef, useEffect, useCallback, useState, useMemo } from "react";
import { cn } from "@/lib/utils";
import {
    Code2,
    RotateCcw,
    ChevronLeft,
    ChevronRight,
    Keyboard,
    Copy,
    Eraser,
    Check,
} from "lucide-react";
import { ENGINE_META, type DiagramEngine } from "@/types/diagram.types";
import { toast } from "@/store/toastStore";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";

interface DiagramEditorProps {
    value: string;
    onChange: (v: string) => void;
    engine: DiagramEngine;
    defaultCode?: string;
    className?: string;
    collapsed?: boolean;
    onCollapsedChange?: (v: boolean) => void;
}

const EDITOR_SHORTCUTS = [
    { keys: "Tab", desc: "Indent 4 spaces" },
    { keys: "Shift+Tab", desc: "Outdent 4 spaces" },
    { keys: "Ctrl+/", desc: "Toggle comment" },
    { keys: "Alt+↑/↓", desc: "Move line up/down" },
    { keys: "Ctrl+D", desc: "Duplicate line" },
    { keys: "Ctrl+Backspace", desc: "Delete line" },
    { keys: "Ctrl+G", desc: "Go to line" },
];

export function DiagramEditor({
    value,
    onChange,
    engine,
    defaultCode,
    className,
    collapsed = false,
    onCollapsedChange,
}: DiagramEditorProps) {
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const lineNumRef = useRef<HTMLDivElement>(null);
    const copyTimerRef = useRef<number | null>(null);
    const [showShortcuts, setShowShortcuts] = useState(false);
    const [goToLine, setGoToLine] = useState("");
    const [showGoTo, setShowGoTo] = useState(false);
    const [copied, setCopied] = useState(false);

    const lineCount = useMemo(() => {
        let count = 1;
        for (let i = 0; i < value.length; i++) {
            if (value.charCodeAt(i) === 10) count++;
        }
        return count;
    }, [value]);

    const lineNumbersText = useMemo(() => {
        const nums = new Array<string>(lineCount);
        for (let i = 0; i < lineCount; i++) {
            nums[i] = String(i + 1);
        }
        return nums.join("\n");
    }, [lineCount]);

    const engineMeta = ENGINE_META[engine];
    const commentPrefix = engine === "mermaid" ? "%% " : "' ";

    const syncScroll = useCallback(() => {
        if (!textareaRef.current || !lineNumRef.current) return;
        lineNumRef.current.scrollTop = textareaRef.current.scrollTop;
    }, []);

    useEffect(() => {
        const ta = textareaRef.current;
        if (!ta) return;
        ta.addEventListener("scroll", syncScroll, { passive: true });
        return () => ta.removeEventListener("scroll", syncScroll);
    }, [syncScroll]);

    useEffect(() => {
        return () => {
            if (copyTimerRef.current !== null) {
                window.clearTimeout(copyTimerRef.current);
            }
        };
    }, []);

    const copyCode = async () => {
        try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            toast({ variant: "success", message: "Diagram code copied." });
            if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
            copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
        } catch {
            toast({ variant: "error", message: "Could not copy to clipboard." });
        }
    };

    const clearCode = () => {
        onChange("");
        textareaRef.current?.focus();
    };

    const restoreCaret = (ta: HTMLTextAreaElement, nextStart: number, nextEnd = nextStart) => {
        requestAnimationFrame(() => {
            ta.selectionStart = Math.max(0, nextStart);
            ta.selectionEnd = Math.max(0, nextEnd);
        });
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
        const ta = e.currentTarget;
        const start = ta.selectionStart;
        const end = ta.selectionEnd;

        if (e.key === "Tab" && !e.shiftKey) {
            e.preventDefault();
            const newVal = value.substring(0, start) + "    " + value.substring(end);
            onChange(newVal);
            restoreCaret(ta, start + 4);
            return;
        }

        if (e.key === "Tab" && e.shiftKey) {
            e.preventDefault();
            const lineStart = value.lastIndexOf("\n", start - 1) + 1;
            const lineEnd = value.indexOf("\n", start);
            const line = value.substring(lineStart, lineEnd === -1 ? undefined : lineEnd);
            const stripped = line.replace(/^    /, "");
            const removed = line.length - stripped.length;
            if (removed > 0) {
                const newVal =
                    value.substring(0, lineStart) +
                    stripped +
                    value.substring(lineStart + line.length);
                onChange(newVal);
                restoreCaret(ta, Math.max(start - removed, lineStart));
            }
            return;
        }

        if ((e.ctrlKey || e.metaKey) && e.key === "/") {
            e.preventDefault();
            const lineStart = value.lastIndexOf("\n", start - 1) + 1;
            const lineEnd = value.indexOf("\n", start);
            const line = value.substring(lineStart, lineEnd === -1 ? undefined : lineEnd);
            const isCommented = line.startsWith(commentPrefix);
            const newLine = isCommented ? line.slice(commentPrefix.length) : commentPrefix + line;
            const newVal =
                value.substring(0, lineStart) +
                newLine +
                value.substring(lineStart + line.length);
            onChange(newVal);
            const delta = isCommented ? -commentPrefix.length : commentPrefix.length;
            restoreCaret(ta, Math.max(lineStart, start + delta));
            return;
        }

        if ((e.ctrlKey || e.metaKey) && e.key === "d") {
            e.preventDefault();
            const lineStart = value.lastIndexOf("\n", start - 1) + 1;
            const lineEnd = value.indexOf("\n", start);
            const line = value.substring(lineStart, lineEnd === -1 ? undefined : lineEnd);
            const insertAt = lineEnd === -1 ? value.length : lineEnd;
            const newVal = value.substring(0, insertAt) + "\n" + line + value.substring(insertAt);
            onChange(newVal);
            restoreCaret(ta, start + line.length + 1);
            return;
        }

        if ((e.ctrlKey || e.metaKey) && e.key === "Backspace") {
            e.preventDefault();
            const lineStart = value.lastIndexOf("\n", start - 1) + 1;
            const lineEnd = value.indexOf("\n", start);
            if (lineEnd === -1) {
                onChange(value.substring(0, Math.max(0, lineStart - 1)));
                restoreCaret(ta, Math.max(0, lineStart - 1));
            } else {
                onChange(value.substring(0, lineStart) + value.substring(lineEnd + 1));
                restoreCaret(ta, lineStart);
            }
            return;
        }

        if (e.altKey && e.key === "ArrowUp") {
            e.preventDefault();
            const lineArr = value.split("\n");
            const curLineIdx = value.substring(0, start).split("\n").length - 1;
            if (curLineIdx === 0) return;
            const prevLen = lineArr[curLineIdx - 1].length + 1;
            const swapped = [...lineArr];
            [swapped[curLineIdx - 1], swapped[curLineIdx]] = [
                swapped[curLineIdx],
                swapped[curLineIdx - 1],
            ];
            onChange(swapped.join("\n"));
            restoreCaret(ta, Math.max(0, start - prevLen));
            return;
        }

        if (e.altKey && e.key === "ArrowDown") {
            e.preventDefault();
            const lineArr = value.split("\n");
            const curLineIdx = value.substring(0, start).split("\n").length - 1;
            if (curLineIdx >= lineArr.length - 1) return;
            const nextLen = lineArr[curLineIdx + 1].length + 1;
            const swapped = [...lineArr];
            [swapped[curLineIdx], swapped[curLineIdx + 1]] = [
                swapped[curLineIdx + 1],
                swapped[curLineIdx],
            ];
            onChange(swapped.join("\n"));
            restoreCaret(ta, start + nextLen);
            return;
        }

        if ((e.ctrlKey || e.metaKey) && e.key === "g") {
            e.preventDefault();
            setShowGoTo(true);
        }
    };

    const jumpToLine = () => {
        const n = parseInt(goToLine, 10);
        if (isNaN(n) || !textareaRef.current) return;
        const lineArr = value.split("\n");
        const idx = Math.max(0, Math.min(n - 1, lineArr.length - 1));
        const pos = lineArr.slice(0, idx).join("\n").length + (idx > 0 ? 1 : 0);
        textareaRef.current.focus();
        textareaRef.current.selectionStart = textareaRef.current.selectionEnd = pos;
        textareaRef.current.scrollTop = Math.max(0, idx * 20 - 80);
        setShowGoTo(false);
        setGoToLine("");
    };

    if (collapsed) {
        return (
            <div
                className={cn(
                    "flex h-full w-full shrink-0 items-center justify-center border-b border-black/6 bg-[#0f172a] sm:w-9 sm:border-b-0 sm:border-r dark:border-white/8",
                    className
                )}
            >
                <button
                    type="button"
                    onClick={() => onCollapsedChange?.(false)}
                    title="Show editor"
                    aria-label="Show editor"
                    className="flex items-center gap-1.5 px-3 py-2 text-slate-300 transition-colors hover:text-[#60a5fa] sm:flex-col sm:px-0 sm:py-3"
                >
                    <Code2 className="size-4" />
                    <ChevronRight className="size-3 max-sm:rotate-90" />
                </button>
            </div>
        );
    }

    return (
        <TooltipProvider delayDuration={300}>
            <div
                data-lenis-prevent
                className={cn(
                    "flex h-full min-w-0 flex-col overflow-hidden border-b border-black/6 sm:border-b-0 sm:border-r dark:border-white/8",
                    className
                )}
            >
                <div className="flex shrink-0 items-center justify-between border-b border-white/8 bg-[#0f172a] px-3 py-2">
                    <div className="flex items-center gap-2">
                        <Code2 className="size-3.5 text-[#60a5fa]" aria-hidden />
                        <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-300">
                            Editor
                        </span>
                        <span
                            className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                            style={{
                                background: `${engineMeta.color}22`,
                                color: engineMeta.color,
                                border: `1px solid ${engineMeta.color}33`,
                            }}
                        >
                            {engineMeta.label}
                        </span>
                    </div>

                    <div className="flex items-center gap-0.5">
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <button
                                    type="button"
                                    onClick={copyCode}
                                    aria-label="Copy diagram code"
                                    className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-white/6 hover:text-white"
                                >
                                    {copied ? (
                                        <Check className="size-3.5 text-emerald-400" />
                                    ) : (
                                        <Copy className="size-3.5" />
                                    )}
                                </button>
                            </TooltipTrigger>
                            <TooltipContent>Copy code</TooltipContent>
                        </Tooltip>

                        <Tooltip>
                            <TooltipTrigger asChild>
                                <button
                                    type="button"
                                    onClick={clearCode}
                                    aria-label="Clear editor"
                                    className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-white/6 hover:text-white"
                                >
                                    <Eraser className="size-3.5" />
                                </button>
                            </TooltipTrigger>
                            <TooltipContent>Clear editor</TooltipContent>
                        </Tooltip>

                        <Tooltip>
                            <TooltipTrigger asChild>
                                <button
                                    type="button"
                                    onClick={() => setShowShortcuts((v) => !v)}
                                    aria-label="Keyboard shortcuts"
                                    aria-pressed={showShortcuts}
                                    className={cn(
                                        "rounded-lg p-1.5 transition-colors",
                                        showShortcuts
                                            ? "text-[#60a5fa]"
                                            : "text-slate-300 hover:bg-white/6 hover:text-white"
                                    )}
                                >
                                    <Keyboard className="size-3.5" />
                                </button>
                            </TooltipTrigger>
                            <TooltipContent>Shortcuts</TooltipContent>
                        </Tooltip>

                        {defaultCode && value !== defaultCode && (
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <button
                                        type="button"
                                        onClick={() => onChange(defaultCode)}
                                        aria-label="Reset to default"
                                        className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-white/6 hover:text-white"
                                    >
                                        <RotateCcw className="size-3.5" />
                                    </button>
                                </TooltipTrigger>
                                <TooltipContent>Reset template</TooltipContent>
                            </Tooltip>
                        )}

                        <Tooltip>
                            <TooltipTrigger asChild>
                                <button
                                    type="button"
                                    onClick={() => onCollapsedChange?.(true)}
                                    aria-label="Collapse editor"
                                    className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-white/6 hover:text-white"
                                >
                                    <ChevronLeft className="size-3.5 max-sm:rotate-90" />
                                </button>
                            </TooltipTrigger>
                            <TooltipContent>Collapse editor</TooltipContent>
                        </Tooltip>
                    </div>
                </div>

                {showShortcuts && (
                    <div className="grid shrink-0 grid-cols-2 gap-x-4 gap-y-1.5 border-b border-white/6 bg-[#0c1222] p-3">
                        {EDITOR_SHORTCUTS.map(({ keys, desc }) => (
                            <div key={keys} className="flex items-center gap-2">
                                <kbd className="shrink-0 rounded border border-white/15 bg-white/10 px-1 py-0.5 font-mono text-[9px] text-[#93c5fd]">
                                    {keys}
                                </kbd>
                                <span className="truncate text-[10px] text-slate-300">{desc}</span>
                            </div>
                        ))}
                    </div>
                )}

                {showGoTo && (
                    <div className="flex shrink-0 items-center gap-2 border-b border-white/6 bg-[#0c1222] px-3 py-2">
                        <label htmlFor="diagram-goto-line" className="text-xs text-slate-300">
                            Go to line:
                        </label>
                        <input
                            id="diagram-goto-line"
                            autoFocus
                            type="number"
                            value={goToLine}
                            onChange={(e) => setGoToLine(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                                if (e.key === "Enter") jumpToLine();
                                if (e.key === "Escape") {
                                    setShowGoTo(false);
                                    setGoToLine("");
                                    textareaRef.current?.focus();
                                }
                            }}
                            className="w-16 rounded border border-[#1856FF]/40 bg-white/10 px-2 py-0.5 font-mono text-xs text-slate-100 outline-none"
                            min={1}
                            max={lineCount}
                            placeholder={`1–${lineCount}`}
                        />
                        <button
                            type="button"
                            onClick={jumpToLine}
                            className="rounded bg-[#1856FF] px-2 py-0.5 text-xs font-medium text-white"
                        >
                            Jump
                        </button>
                    </div>
                )}

                <div className="relative flex flex-1 overflow-hidden bg-[#0f172a] font-mono text-sm">
                    <div
                        ref={lineNumRef}
                        className="shrink-0 select-none overflow-hidden whitespace-pre border-r border-white/8 bg-black/25 pb-8 pl-3 pr-3 pt-4 text-right text-[0.7rem] leading-5 text-slate-400"
                        style={{ minWidth: "3rem" }}
                        aria-hidden
                    >
                        {lineNumbersText}
                    </div>
                    <textarea
                        ref={textareaRef}
                        value={value}
                        wrap="off"
                        onChange={(e) => onChange(e.target.value)}
                        onKeyDown={handleKeyDown}
                        spellCheck={false}
                        autoCapitalize="off"
                        autoCorrect="off"
                        aria-label="Diagram source code"
                        className="flex-1 resize-none overflow-auto whitespace-pre bg-transparent p-4 pl-3 text-[0.7rem] leading-5 text-slate-100 outline-none caret-[#60a5fa]"
                        style={{
                            fontFamily:
                                "var(--font-jetbrains-mono), 'JetBrains Mono', 'Fira Code', monospace",
                        }}
                    />
                </div>

                <div className="flex shrink-0 items-center justify-between border-t border-white/8 bg-[#0f172a] px-3 py-1.5">
                    <span className="font-mono text-[10px] text-slate-400">
                        {lineCount} lines · {value.length} chars
                    </span>
                    <button
                        type="button"
                        onClick={() => setShowGoTo((v) => !v)}
                        className="text-[10px] text-slate-400 transition-colors hover:text-[#93c5fd]"
                    >
                        Ctrl+G · Go to line
                    </button>
                </div>
            </div>
        </TooltipProvider>
    );
}
