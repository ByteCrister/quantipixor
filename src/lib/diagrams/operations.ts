import { createDiagramId } from "./id";
import { getNodeAABB } from "./geometry/math";
import type {
    DiagramConnector,
    DiagramImageAsset,
    DiagramNode,
    VisualDiagramDocument,
} from "./visualTypes";

export interface ClipboardSlice {
    nodes: DiagramNode[];
    connectors: DiagramConnector[];
    assets: Record<string, DiagramImageAsset>;
}

export type AlignMode = "left" | "center" | "right" | "top" | "middle" | "bottom";
export type DistributeAxis = "horizontal" | "vertical";
export type LayerOrderAction = "front" | "forward" | "backward" | "back";

export function deleteSelectionFromDocument(
    doc: VisualDiagramDocument,
    nodeIds: string[],
    connectorIds: string[]
): VisualDiagramDocument {
    if (nodeIds.length === 0 && connectorIds.length === 0) return doc;

    const removeNodes = new Set(
        nodeIds.filter((id) => doc.nodes[id] && !doc.nodes[id].locked)
    );
    const removeConns = new Set(
        connectorIds.filter((id) => doc.connectors[id] && !doc.connectors[id].locked)
    );

    const nextNodes = { ...doc.nodes };
    for (const id of removeNodes) {
        delete nextNodes[id];
    }

    const nextConnectors: Record<string, DiagramConnector> = {};
    for (const id of doc.connectorOrder) {
        if (removeConns.has(id)) continue;
        const conn = doc.connectors[id];
        if (!conn) continue;
        // Remove connectors attached to deleted nodes
        if (
            (conn.source.nodeId && removeNodes.has(conn.source.nodeId)) ||
            (conn.target.nodeId && removeNodes.has(conn.target.nodeId))
        ) {
            continue;
        }
        nextConnectors[id] = conn;
    }

    const nextGroups = { ...doc.groups };
    for (const gid of Object.keys(nextGroups)) {
        const g = nextGroups[gid];
        const remaining = g.memberIds.filter((mid) => !!nextNodes[mid]);
        if (remaining.length <= 1) {
            delete nextGroups[gid];
            for (const mid of remaining) {
                if (nextNodes[mid]) {
                    nextNodes[mid] = { ...nextNodes[mid], groupId: undefined };
                }
            }
        } else {
            nextGroups[gid] = { ...g, memberIds: remaining };
        }
    }

    return {
        ...doc,
        nodes: nextNodes,
        nodeOrder: doc.nodeOrder.filter((id) => !!nextNodes[id]),
        connectors: nextConnectors,
        connectorOrder: doc.connectorOrder.filter((id) => !!nextConnectors[id]),
        groups: nextGroups,
    };
}

export function duplicateNodesInDocument(
    doc: VisualDiagramDocument,
    nodeIds: string[],
    offset = 28
): { doc: VisualDiagramDocument; newNodeIds: string[]; newConnectorIds: string[] } {
    if (nodeIds.length === 0) return { doc, newNodeIds: [], newConnectorIds: [] };
    const idSet = new Set(nodeIds.filter((id) => !!doc.nodes[id]));
    const idMap = new Map<string, string>();
    const groupMap = new Map<string, string>();
    const nextNodes = { ...doc.nodes };
    const nextNodeOrder = [...doc.nodeOrder];
    const nextGroups = { ...doc.groups };
    const newNodeIds: string[] = [];

    for (const oldId of doc.nodeOrder) {
        if (!idSet.has(oldId)) continue;
        const src = doc.nodes[oldId];
        const newId = createDiagramId("node");
        idMap.set(oldId, newId);
        let newGroupId: string | undefined;
        if (src.groupId) {
            newGroupId = groupMap.get(src.groupId);
            if (!newGroupId) {
                newGroupId = createDiagramId("grp");
                groupMap.set(src.groupId, newGroupId);
                nextGroups[newGroupId] = {
                    id: newGroupId,
                    name: doc.groups[src.groupId]?.name ?? "Group",
                    memberIds: [],
                };
            }
            nextGroups[newGroupId].memberIds.push(newId);
        }
        nextNodes[newId] = {
            ...src,
            id: newId,
            x: src.x + offset,
            y: src.y + offset,
            locked: false,
            groupId: newGroupId,
            style: { ...src.style },
            text: src.text ? { ...src.text } : undefined,
            ...(src.kind === "image" && src.crop ? { crop: { ...src.crop } } : {}),
        } as DiagramNode;
        nextNodeOrder.push(newId);
        newNodeIds.push(newId);
    }

    const nextConnectors = { ...doc.connectors };
    const nextConnOrder = [...doc.connectorOrder];
    const newConnectorIds: string[] = [];

    for (const cid of doc.connectorOrder) {
        const c = doc.connectors[cid];
        if (!c) continue;
        if (
            c.source.nodeId &&
            c.target.nodeId &&
            idMap.has(c.source.nodeId) &&
            idMap.has(c.target.nodeId)
        ) {
            const newCid = createDiagramId("conn");
            nextConnectors[newCid] = {
                ...c,
                id: newCid,
                source: { ...c.source, nodeId: idMap.get(c.source.nodeId) },
                target: { ...c.target, nodeId: idMap.get(c.target.nodeId) },
                waypoints: c.waypoints.map((p) => ({ x: p.x + offset, y: p.y + offset })),
                style: { ...c.style },
                label: c.label ? { ...c.label } : undefined,
            };
            nextConnOrder.push(newCid);
            newConnectorIds.push(newCid);
        }
    }

    return {
        doc: {
            ...doc,
            nodes: nextNodes,
            nodeOrder: nextNodeOrder,
            connectors: nextConnectors,
            connectorOrder: nextConnOrder,
            groups: nextGroups,
        },
        newNodeIds,
        newConnectorIds,
    };
}

export function alignNodesInDocument(
    doc: VisualDiagramDocument,
    nodeIds: string[],
    mode: AlignMode
): VisualDiagramDocument {
    const targets = nodeIds
        .map((id) => doc.nodes[id])
        .filter((n): n is DiagramNode => !!n && !n.locked);
    if (targets.length < 2) return doc;

    const boundsList = targets.map((n) => ({ node: n, box: getNodeAABB(n) }));
    const minX = Math.min(...boundsList.map((b) => b.box.x));
    const maxX = Math.max(...boundsList.map((b) => b.box.x + b.box.width));
    const minY = Math.min(...boundsList.map((b) => b.box.y));
    const maxY = Math.max(...boundsList.map((b) => b.box.y + b.box.height));
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;

    const nextNodes = { ...doc.nodes };
    for (const { node, box } of boundsList) {
        let dx = 0;
        let dy = 0;
        if (mode === "left") dx = minX - box.x;
        else if (mode === "right") dx = maxX - (box.x + box.width);
        else if (mode === "center") dx = midX - (box.x + box.width / 2);
        else if (mode === "top") dy = minY - box.y;
        else if (mode === "bottom") dy = maxY - (box.y + box.height);
        else if (mode === "middle") dy = midY - (box.y + box.height / 2);

        if (dx !== 0 || dy !== 0) {
            nextNodes[node.id] = {
                ...node,
                x: Math.round(node.x + dx),
                y: Math.round(node.y + dy),
            };
        }
    }

    return { ...doc, nodes: nextNodes };
}

export function distributeNodesInDocument(
    doc: VisualDiagramDocument,
    nodeIds: string[],
    axis: DistributeAxis
): VisualDiagramDocument {
    const targets = nodeIds
        .map((id) => doc.nodes[id])
        .filter((n): n is DiagramNode => !!n && !n.locked);
    if (targets.length < 3) return doc;

    const items = targets.map((n) => ({ node: n, box: getNodeAABB(n) }));
    if (axis === "horizontal") {
        items.sort((a, b) => a.box.x - b.box.x);
        const first = items[0];
        const last = items[items.length - 1];
        const totalSpan = last.box.x + last.box.width - first.box.x;
        const totalWidths = items.reduce((sum, item) => sum + item.box.width, 0);
        const gap = (totalSpan - totalWidths) / (items.length - 1);

        let cursorX = first.box.x + first.box.width + gap;
        const nextNodes = { ...doc.nodes };
        for (let i = 1; i < items.length - 1; i++) {
            const { node, box } = items[i];
            const dx = cursorX - box.x;
            nextNodes[node.id] = { ...node, x: Math.round(node.x + dx) };
            cursorX += box.width + gap;
        }
        return { ...doc, nodes: nextNodes };
    } else {
        items.sort((a, b) => a.box.y - b.box.y);
        const first = items[0];
        const last = items[items.length - 1];
        const totalSpan = last.box.y + last.box.height - first.box.y;
        const totalHeights = items.reduce((sum, item) => sum + item.box.height, 0);
        const gap = (totalSpan - totalHeights) / (items.length - 1);

        let cursorY = first.box.y + first.box.height + gap;
        const nextNodes = { ...doc.nodes };
        for (let i = 1; i < items.length - 1; i++) {
            const { node, box } = items[i];
            const dy = cursorY - box.y;
            nextNodes[node.id] = { ...node, y: Math.round(node.y + dy) };
            cursorY += box.height + gap;
        }
        return { ...doc, nodes: nextNodes };
    }
}

export function reorderNodesInDocument(
    doc: VisualDiagramDocument,
    nodeIds: string[],
    action: LayerOrderAction
): VisualDiagramDocument {
    if (nodeIds.length === 0) return doc;
    const selected = new Set(nodeIds);
    const order = [...doc.nodeOrder];

    if (action === "front") {
        const rest = order.filter((id) => !selected.has(id));
        const moved = order.filter((id) => selected.has(id));
        return { ...doc, nodeOrder: [...rest, ...moved] };
    }
    if (action === "back") {
        const moved = order.filter((id) => selected.has(id));
        const rest = order.filter((id) => !selected.has(id));
        return { ...doc, nodeOrder: [...moved, ...rest] };
    }
    if (action === "forward") {
        for (let i = order.length - 2; i >= 0; i--) {
            if (selected.has(order[i]) && !selected.has(order[i + 1])) {
                [order[i], order[i + 1]] = [order[i + 1], order[i]];
            }
        }
        return { ...doc, nodeOrder: order };
    }
    for (let i = 1; i < order.length; i++) {
        if (selected.has(order[i]) && !selected.has(order[i - 1])) {
            [order[i], order[i - 1]] = [order[i - 1], order[i]];
        }
    }
    return { ...doc, nodeOrder: order };
}

export function groupNodesInDocument(
    doc: VisualDiagramDocument,
    nodeIds: string[]
): VisualDiagramDocument {
    const validIds = nodeIds.filter((id) => !!doc.nodes[id]);
    if (validIds.length < 2) return doc;
    const groupId = createDiagramId("grp");
    const nextNodes = { ...doc.nodes };
    for (const id of validIds) {
        nextNodes[id] = { ...nextNodes[id], groupId };
    }
    return {
        ...doc,
        nodes: nextNodes,
        groups: {
            ...doc.groups,
            [groupId]: { id: groupId, name: "Group", memberIds: validIds },
        },
    };
}

export function ungroupNodesInDocument(
    doc: VisualDiagramDocument,
    nodeIds: string[]
): VisualDiagramDocument {
    const groupIds = new Set<string>();
    for (const id of nodeIds) {
        const g = doc.nodes[id]?.groupId;
        if (g) groupIds.add(g);
    }
    if (groupIds.size === 0) return doc;
    const nextNodes = { ...doc.nodes };
    const nextGroups = { ...doc.groups };
    for (const gid of groupIds) {
        const members = nextGroups[gid]?.memberIds ?? [];
        for (const mid of members) {
            if (nextNodes[mid]) {
                nextNodes[mid] = { ...nextNodes[mid], groupId: undefined };
            }
        }
        delete nextGroups[gid];
    }
    for (const id of nodeIds) {
        if (nextNodes[id]?.groupId && groupIds.has(nextNodes[id].groupId!)) {
            nextNodes[id] = { ...nextNodes[id], groupId: undefined };
        }
    }
    return { ...doc, nodes: nextNodes, groups: nextGroups };
}

export function toggleLockOnSelection(
    doc: VisualDiagramDocument,
    nodeIds: string[],
    connectorIds: string[]
): VisualDiagramDocument {
    const allLocked =
        nodeIds.every((id) => doc.nodes[id]?.locked) &&
        connectorIds.every((id) => doc.connectors[id]?.locked);
    const targetLock = !allLocked;
    const nextNodes = { ...doc.nodes };
    for (const id of nodeIds) {
        if (nextNodes[id]) nextNodes[id] = { ...nextNodes[id], locked: targetLock };
    }
    const nextConnectors = { ...doc.connectors };
    for (const id of connectorIds) {
        if (nextConnectors[id]) nextConnectors[id] = { ...nextConnectors[id], locked: targetLock };
    }
    return { ...doc, nodes: nextNodes, connectors: nextConnectors };
}

export function expandSelectionWithGroups(
    doc: VisualDiagramDocument,
    nodeIds: string[]
): string[] {
    const expanded = new Set<string>(nodeIds);
    for (const id of nodeIds) {
        const gid = doc.nodes[id]?.groupId;
        if (gid && doc.groups[gid]) {
            for (const memberId of doc.groups[gid].memberIds) {
                if (doc.nodes[memberId]) expanded.add(memberId);
            }
        }
    }
    return Array.from(expanded);
}

export function createClipboardFromSelection(
    doc: VisualDiagramDocument,
    nodeIds: string[]
): ClipboardSlice | null {
    const nodes = nodeIds.map((id) => doc.nodes[id]).filter(Boolean);
    if (nodes.length === 0) return null;
    const idSet = new Set(nodes.map((n) => n.id));
    const connectors = doc.connectorOrder
        .map((cid) => doc.connectors[cid])
        .filter(
            (c) =>
                !!c &&
                !!c.source.nodeId &&
                !!c.target.nodeId &&
                idSet.has(c.source.nodeId) &&
                idSet.has(c.target.nodeId)
        );
    const assets: Record<string, DiagramImageAsset> = {};
    for (const n of nodes) {
        if (n.kind === "image" && doc.assets[n.assetId]) {
            assets[n.assetId] = doc.assets[n.assetId];
        }
    }
    return { nodes, connectors, assets };
}

export function pasteClipboardIntoDocument(
    doc: VisualDiagramDocument,
    clipboard: ClipboardSlice,
    offset = 28
): { doc: VisualDiagramDocument; newNodeIds: string[]; newConnectorIds: string[] } {
    if (clipboard.nodes.length === 0) {
        return { doc, newNodeIds: [], newConnectorIds: [] };
    }
    const nextNodes = { ...doc.nodes };
    const nextNodeOrder = [...doc.nodeOrder];
    const idMap = new Map<string, string>();
    const newNodeIds: string[] = [];

    for (const n of clipboard.nodes) {
        const newId = createDiagramId("node");
        idMap.set(n.id, newId);
        nextNodes[newId] = {
            ...n,
            id: newId,
            x: n.x + offset,
            y: n.y + offset,
            groupId: undefined,
            locked: false,
            style: { ...n.style },
            text: n.text ? { ...n.text } : undefined,
            ...(n.kind === "image" && n.crop ? { crop: { ...n.crop } } : {}),
        } as DiagramNode;
        nextNodeOrder.push(newId);
        newNodeIds.push(newId);
    }

    const nextConnectors = { ...doc.connectors };
    const nextConnOrder = [...doc.connectorOrder];
    const newConnectorIds: string[] = [];

    for (const c of clipboard.connectors) {
        const sId = c.source.nodeId ? idMap.get(c.source.nodeId) : undefined;
        const tId = c.target.nodeId ? idMap.get(c.target.nodeId) : undefined;
        if (!sId || !tId) continue;
        const cid = createDiagramId("conn");
        nextConnectors[cid] = {
            ...c,
            id: cid,
            source: { ...c.source, nodeId: sId },
            target: { ...c.target, nodeId: tId },
            waypoints: c.waypoints.map((p) => ({ x: p.x + offset, y: p.y + offset })),
            style: { ...c.style },
            label: c.label ? { ...c.label } : undefined,
        };
        nextConnOrder.push(cid);
        newConnectorIds.push(cid);
    }

    return {
        doc: {
            ...doc,
            assets: { ...doc.assets, ...clipboard.assets },
            nodes: nextNodes,
            nodeOrder: nextNodeOrder,
            connectors: nextConnectors,
            connectorOrder: nextConnOrder,
        },
        newNodeIds,
        newConnectorIds,
    };
}

export function hasMutableSelection(
    doc: VisualDiagramDocument,
    nodeIds: string[],
    connectorIds: string[]
): boolean {
    return (
        nodeIds.some((id) => doc.nodes[id] && !doc.nodes[id].locked) ||
        connectorIds.some((id) => doc.connectors[id] && !doc.connectors[id].locked)
    );
}
