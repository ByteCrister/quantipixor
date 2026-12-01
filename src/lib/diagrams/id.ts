/**
 * Generates collision-resistant short IDs using Web Crypto when available,
 * avoiding reliance on undeclared transitive dependencies.
 */
export function createDiagramId(prefix = ""): string {
    let raw: string;
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        raw = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
    } else {
        const rand = Math.random().toString(36).slice(2, 10);
        const time = Date.now().toString(36).slice(-4);
        raw = `${time}${rand}`;
    }
    return prefix ? `${prefix}_${raw}` : raw;
}
