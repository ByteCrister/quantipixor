// ─── src/store/diagramStore.ts ────────────────────────────────────────────────
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type {
    DiagramRecord,
    DiagramType,
    DiagramEngine,
    VisualDiagramDocument,
} from "@/types/diagram.types";
import {
    DIAGRAM_TEMPLATES,
    DEFAULT_CODE_BY_TYPE,
    DEFAULT_CODE_BY_ENGINE,
    engineForTemplate,
    engineForType,
} from "@/types/diagram.types";
import { createDiagramId } from "@/lib/diagrams/id";
import {
    cloneVisualDocumentForHistory,
    createEmptyVisualDocument,
} from "@/lib/diagrams/documentFactory";
import { diagramStorage } from "@/lib/diagrams/storage";
import { validateVisualDocument } from "@/lib/diagrams/serialization";

interface DiagramState {
    diagrams: DiagramRecord[];
    activeDiagramId: string | null;
    hasHydrated: boolean;

    setHasHydrated: (ready: boolean) => void;
    createDiagram: (type: DiagramType, title?: string) => string;
    createFromTemplate: (templateId: string, overrideTemplates?: { id: string; type: DiagramType; engine?: DiagramEngine; label: string; code: string; visual?: VisualDiagramDocument }[]) => string;
    importDiagram: (input: Omit<DiagramRecord, "id" | "createdAt" | "updatedAt">) => string;
    updateDiagram: (id: string, patch: Partial<Omit<DiagramRecord, "id" | "createdAt">>) => void;
    updateVisualDocument: (id: string, visual: VisualDiagramDocument) => void;
    setDiagramEngine: (id: string, engine: DiagramEngine, options?: { resetCode?: boolean }) => void;
    deleteDiagram: (id: string) => void;
    duplicateDiagram: (id: string) => string;

    setActiveDiagram: (id: string | null) => void;
    getActiveDiagram: () => DiagramRecord | null;
}

type PersistedDiagram = Omit<DiagramRecord, "engine"> & { engine?: DiagramEngine };

function normalizePersistedDiagram(diagram: PersistedDiagram): DiagramRecord {
    const engine = diagram.engine ?? engineForType(diagram.type);
    let visual = diagram.visual;
    if (engine === "visual") {
        const validated = visual ? validateVisualDocument(visual).doc : null;
        visual = validated ?? createEmptyVisualDocument();
    }
    return {
        ...diagram,
        code: typeof diagram.code === "string" ? diagram.code : "",
        engine,
        visual,
    };
}

export const useDiagramStore = create<DiagramState>()(
    persist(
        (set, get) => ({
            diagrams: [],
            activeDiagramId: null,
            hasHydrated: false,

            setHasHydrated: (ready) => set({ hasHydrated: ready }),

            createDiagram: (type, title) => {
                const id = createDiagramId("d");
                const now = Date.now();
                const engine = engineForType(type);
                const record: DiagramRecord = {
                    id,
                    title: title ?? `Untitled ${DIAGRAM_TYPE_LABEL(type)}`,
                    type,
                    engine,
                    code: DEFAULT_CODE_BY_TYPE[type],
                    visual: engine === "visual" ? createEmptyVisualDocument() : undefined,
                    createdAt: now,
                    updatedAt: now,
                };
                set((s) => ({ diagrams: [...s.diagrams, record], activeDiagramId: id }));
                return id;
            },

            createFromTemplate: (templateId, overrideTemplates) => {
                const sourceList = overrideTemplates ?? DIAGRAM_TEMPLATES;
                const tpl = sourceList.find((t) => t.id === templateId);
                if (!tpl) throw new Error(`Template ${templateId} not found`);
                const id = createDiagramId("d");
                const now = Date.now();
                const engine = engineForTemplate(tpl as Parameters<typeof engineForTemplate>[0]);
                const record: DiagramRecord = {
                    id,
                    title: tpl.label,
                    type: tpl.type,
                    engine,
                    code: tpl.code,
                    visual:
                        engine === "visual"
                            ? tpl.visual
                                ? cloneVisualDocumentForHistory(tpl.visual)
                                : createEmptyVisualDocument()
                            : undefined,
                    createdAt: now,
                    updatedAt: now,
                };
                set((s) => ({ diagrams: [...s.diagrams, record], activeDiagramId: id }));
                return id;
            },

            importDiagram: (input) => {
                const id = createDiagramId("d");
                const now = Date.now();
                const record: DiagramRecord = {
                    ...input,
                    id,
                    visual: input.visual ? cloneVisualDocumentForHistory(input.visual) : undefined,
                    createdAt: now,
                    updatedAt: now,
                };
                set((s) => ({ diagrams: [...s.diagrams, record], activeDiagramId: id }));
                return id;
            },

            updateDiagram: (id, patch) => {
                set((s) => ({
                    diagrams: s.diagrams.map((d) =>
                        d.id === id ? { ...d, ...patch, updatedAt: Date.now() } : d
                    ),
                }));
            },

            updateVisualDocument: (id, visual) => {
                set((s) => ({
                    diagrams: s.diagrams.map((d) =>
                        d.id === id ? { ...d, visual, updatedAt: Date.now() } : d
                    ),
                }));
            },

            setDiagramEngine: (id, engine, options) => {
                const diagram = get().diagrams.find((d) => d.id === id);
                if (!diagram || diagram.engine === engine) return;

                const resetCode = options?.resetCode ?? false;
                const patch: Partial<DiagramRecord> = { engine };
                if (engine === "visual") {
                    patch.visual = diagram.visual ?? createEmptyVisualDocument();
                    if (diagram.type !== "architecture" && diagram.type !== "flowchart") {
                        patch.type = "architecture";
                    }
                } else if (resetCode) {
                    patch.code = DEFAULT_CODE_BY_ENGINE[engine];
                }

                set((s) => ({
                    diagrams: s.diagrams.map((d) =>
                        d.id === id ? { ...d, ...patch, updatedAt: Date.now() } : d
                    ),
                }));
            },

            deleteDiagram: (id) => {
                set((s) => ({
                    diagrams: s.diagrams.filter((d) => d.id !== id),
                    activeDiagramId: s.activeDiagramId === id ? null : s.activeDiagramId,
                }));
            },

            duplicateDiagram: (id) => {
                const src = get().diagrams.find((d) => d.id === id);
                if (!src) return id;
                const newId = createDiagramId("d");
                const now = Date.now();
                const copy: DiagramRecord = {
                    ...src,
                    id: newId,
                    title: `${src.title} (copy)`,
                    visual: src.visual ? cloneVisualDocumentForHistory(src.visual) : undefined,
                    createdAt: now,
                    updatedAt: now,
                };
                set((s) => ({ diagrams: [...s.diagrams, copy], activeDiagramId: newId }));
                return newId;
            },

            setActiveDiagram: (id) => set({ activeDiagramId: id }),

            getActiveDiagram: () => {
                const { diagrams, activeDiagramId } = get();
                return diagrams.find((d) => d.id === activeDiagramId) ?? null;
            },
        }),
        {
            name: "diagram-store",
            version: 2,
            storage: createJSONStorage(() => diagramStorage),
            partialize: (state) => ({
                diagrams: state.diagrams,
                activeDiagramId: state.activeDiagramId,
            }),
            onRehydrateStorage: () => (state) => {
                state?.setHasHydrated(true);
            },
            migrate: (persisted) => {
                if (typeof persisted !== "object" || persisted === null) return persisted;
                const raw = persisted as { diagrams?: PersistedDiagram[]; activeDiagramId?: string | null };
                if (!Array.isArray(raw.diagrams)) return persisted;
                return {
                    ...raw,
                    diagrams: raw.diagrams.map((d) => normalizePersistedDiagram(d)),
                };
            },
        }
    )
);

function DIAGRAM_TYPE_LABEL(type: DiagramType): string {
    const labels: Record<DiagramType, string> = {
        architecture: "Architecture",
        flowchart: "Visual Flow",
        erd: "ERD",
        usecase: "Use Case",
        activity: "Activity",
        workflow: "Workflow",
        sequence: "Sequence",
        class: "Class",
    };
    return labels[type] ?? "Diagram";
}
