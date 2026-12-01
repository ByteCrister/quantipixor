import type { StateStorage } from "zustand/middleware";

const DB_NAME = "quantipixor-diagrams";
const STORE_NAME = "kv";
const LEGACY_LOCAL_KEY = "diagram-store";

function openDiagramDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        if (typeof indexedDB === "undefined") {
            reject(new Error("IndexedDB unavailable"));
            return;
        }
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME);
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB"));
    });
}

async function idbGet(key: string): Promise<string | null> {
    const db = await openDiagramDb();
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, "readonly");
            const store = tx.objectStore(STORE_NAME);
            const req = store.get(key);
            req.onsuccess = () => resolve(typeof req.result === "string" ? req.result : null);
            req.onerror = () => reject(req.error);
        });
    } finally {
        db.close();
    }
}

async function idbSet(key: string, value: string): Promise<void> {
    const db = await openDiagramDb();
    try {
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, "readwrite");
            const store = tx.objectStore(STORE_NAME);
            const req = store.put(value, key);
            req.onsuccess = () => resolve();
            req.onerror = () => reject(req.error);
        });
    } finally {
        db.close();
    }
}

async function idbDelete(key: string): Promise<void> {
    const db = await openDiagramDb();
    try {
        await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, "readwrite");
            const store = tx.objectStore(STORE_NAME);
            const req = store.delete(key);
            req.onsuccess = () => resolve();
            req.onerror = () => reject(req.error);
        });
    } finally {
        db.close();
    }
}

/**
 * High-capacity diagram storage backed by IndexedDB so embedded PNG/JPEG assets
 * do not hit the ~5MB localStorage quota, with automatic legacy migration and
 * localStorage fallback if IndexedDB is blocked (e.g. restricted private contexts).
 */
export const diagramStorage: StateStorage = {
    getItem: async (name) => {
        if (typeof window === "undefined") return null;
        try {
            const fromIdb = await idbGet(name);
            if (fromIdb !== null) return fromIdb;
        } catch {
            // Fall through to localStorage
        }

        try {
            const legacy = window.localStorage.getItem(name) ?? window.localStorage.getItem(LEGACY_LOCAL_KEY);
            if (legacy !== null) {
                void idbSet(name, legacy).catch(() => undefined);
            }
            return legacy;
        } catch {
            return null;
        }
    },

    setItem: async (name, value) => {
        if (typeof window === "undefined") return;
        try {
            await idbSet(name, value);
            return;
        } catch {
            // Fallback to localStorage only when IndexedDB is unavailable
        }
        try {
            window.localStorage.setItem(name, value);
        } catch {
            // Swallow quota errors gracefully; callers surface toast warnings on huge imports
        }
    },

    removeItem: async (name) => {
        if (typeof window === "undefined") return;
        try {
            await idbDelete(name);
        } catch {
            // Ignore
        }
        try {
            window.localStorage.removeItem(name);
        } catch {
            // Ignore
        }
    },
};
