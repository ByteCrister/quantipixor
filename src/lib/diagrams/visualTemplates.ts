import {
    createConnector,
    createEmptyVisualDocument,
    createShapeNode,
    createTextNode,
} from "./documentFactory";
import type { DiagramTemplate } from "@/types/diagram.types";
import type { VisualDiagramDocument } from "./visualTypes";

function buildMicroservicesTemplate(): VisualDiagramDocument {
    const doc = createEmptyVisualDocument();
    doc.viewport = { x: 40, y: 36, zoom: 0.86 };

    const zone = createShapeNode({
        id: "zone-cluster",
        shapeType: "container",
        x: 340,
        y: 30,
        width: 590,
        height: 450,
        label: "Cloud Application Cluster (Kubernetes)",
        style: { fill: "#F1F5F9", fillOpacity: 0.55, stroke: "#94A3B8", shadow: false },
        text: { align: "left", verticalAlign: "top", color: "#334155", fontSize: 12 },
    });

    const browser = createShapeNode({
        id: "n-browser",
        shapeType: "tech-browser",
        x: 40,
        y: 120,
        width: 146,
        height: 102,
        label: "Web Browser",
        style: { accentColor: "#EC4899" },
    });

    const mobile = createShapeNode({
        id: "n-mobile",
        shapeType: "tech-mobile-app",
        x: 56,
        y: 265,
        width: 112,
        height: 124,
        label: "Mobile App",
        style: { accentColor: "#EC4899" },
    });

    const lb = createShapeNode({
        id: "n-lb",
        shapeType: "tech-load-balancer",
        x: 218,
        y: 192,
        width: 136,
        height: 98,
        label: "Load Balancer",
        style: { accentColor: "#7C3AED" },
    });

    const gw = createShapeNode({
        id: "n-gw",
        shapeType: "tech-gateway",
        x: 376,
        y: 192,
        width: 140,
        height: 98,
        label: "API Gateway",
        style: { accentColor: "#F59E0B" },
    });

    const auth = createShapeNode({
        id: "n-auth",
        shapeType: "tech-auth-service",
        x: 568,
        y: 78,
        width: 140,
        height: 98,
        label: "Auth Service",
        style: { accentColor: "#7C3AED" },
    });

    const orders = createShapeNode({
        id: "n-orders",
        shapeType: "tech-microservice",
        x: 568,
        y: 204,
        width: 140,
        height: 98,
        label: "Orders Service",
        style: { accentColor: "#1856FF" },
    });

    const queue = createShapeNode({
        id: "n-queue",
        shapeType: "tech-message-queue",
        x: 556,
        y: 344,
        width: 164,
        height: 92,
        label: "Event Queue",
        style: { accentColor: "#F59E0B" },
    });

    const cache = createShapeNode({
        id: "n-cache",
        shapeType: "tech-cache",
        x: 766,
        y: 78,
        width: 136,
        height: 98,
        label: "Redis Cache",
        style: { accentColor: "#EF4444" },
    });

    const sqlDb = createShapeNode({
        id: "n-db",
        shapeType: "tech-sql-db",
        x: 768,
        y: 202,
        width: 132,
        height: 108,
        label: "PostgreSQL",
        style: { accentColor: "#0EA5E9" },
    });

    const monitoring = createShapeNode({
        id: "n-mon",
        shapeType: "tech-monitoring",
        x: 766,
        y: 342,
        width: 136,
        height: 98,
        label: "Monitoring",
        style: { accentColor: "#07CA6B" },
    });

    const nodes = [zone, browser, mobile, lb, gw, auth, orders, queue, cache, sqlDb, monitoring];
    for (const n of nodes) {
        doc.nodes[n.id] = n;
        doc.nodeOrder.push(n.id);
    }

    const conns = [
        createConnector({
            id: "c1",
            routeType: "orthogonal",
            source: { nodeId: "n-browser", portId: "right", x: 0, y: 0 },
            target: { nodeId: "n-lb", portId: "left", x: 0, y: 0 },
            label: "HTTPS",
        }),
        createConnector({
            id: "c2",
            routeType: "orthogonal",
            source: { nodeId: "n-mobile", portId: "right", x: 0, y: 0 },
            target: { nodeId: "n-lb", portId: "left", x: 0, y: 0 },
        }),
        createConnector({
            id: "c3",
            routeType: "straight",
            source: { nodeId: "n-lb", portId: "right", x: 0, y: 0 },
            target: { nodeId: "n-gw", portId: "left", x: 0, y: 0 },
        }),
        createConnector({
            id: "c4",
            routeType: "orthogonal",
            source: { nodeId: "n-gw", portId: "top", x: 0, y: 0 },
            target: { nodeId: "n-auth", portId: "left", x: 0, y: 0 },
            label: "JWT",
        }),
        createConnector({
            id: "c5",
            routeType: "straight",
            source: { nodeId: "n-gw", portId: "right", x: 0, y: 0 },
            target: { nodeId: "n-orders", portId: "left", x: 0, y: 0 },
            label: "REST",
        }),
        createConnector({
            id: "c6",
            routeType: "straight",
            source: { nodeId: "n-auth", portId: "right", x: 0, y: 0 },
            target: { nodeId: "n-cache", portId: "left", x: 0, y: 0 },
            strokeStyle: "dashed",
        }),
        createConnector({
            id: "c7",
            routeType: "straight",
            source: { nodeId: "n-orders", portId: "right", x: 0, y: 0 },
            target: { nodeId: "n-db", portId: "left", x: 0, y: 0 },
            label: "SQL",
        }),
        createConnector({
            id: "c8",
            routeType: "straight",
            source: { nodeId: "n-orders", portId: "bottom", x: 0, y: 0 },
            target: { nodeId: "n-queue", portId: "top", x: 0, y: 0 },
            label: "Publish",
        }),
        createConnector({
            id: "c9",
            routeType: "straight",
            source: { nodeId: "n-queue", portId: "right", x: 0, y: 0 },
            target: { nodeId: "n-mon", portId: "left", x: 0, y: 0 },
            strokeStyle: "dotted",
        }),
    ];
    for (const c of conns) {
        doc.connectors[c.id] = c;
        doc.connectorOrder.push(c.id);
    }

    return doc;
}

function buildFlowchartTemplate(): VisualDiagramDocument {
    const doc = createEmptyVisualDocument();
    doc.viewport = { x: 90, y: 40, zoom: 0.95 };

    const title = createTextNode({
        id: "t-title",
        x: 160,
        y: 24,
        width: 360,
        height: 40,
        content: "Order Processing Flowchart",
        text: { fontSize: 18, fontWeight: 700, align: "center", color: "#0f172a" },
    });

    const start = createShapeNode({
        id: "f-start",
        shapeType: "oval",
        x: 260,
        y: 80,
        width: 156,
        height: 58,
        label: "Start Checkout",
        style: { fill: "#EEF2FF", stroke: "#1856FF" },
    });

    const input = createShapeNode({
        id: "f-input",
        shapeType: "parallelogram",
        x: 256,
        y: 174,
        width: 164,
        height: 70,
        label: "Validate Cart Items",
    });

    const decision = createShapeNode({
        id: "f-dec",
        shapeType: "diamond",
        x: 268,
        y: 280,
        width: 140,
        height: 102,
        label: "In Stock?",
        style: { fill: "#FEF3C7", stroke: "#F59E0B" },
    });

    const reject = createShapeNode({
        id: "f-rej",
        shapeType: "rounded-rectangle",
        x: 492,
        y: 294,
        width: 156,
        height: 74,
        label: "Notify Out of Stock",
        style: { fill: "#FEE2E2", stroke: "#EA2143" },
    });

    const charge = createShapeNode({
        id: "f-charge",
        shapeType: "rounded-rectangle",
        x: 258,
        y: 422,
        width: 160,
        height: 74,
        label: "Process Payment",
    });

    const db = createShapeNode({
        id: "f-db",
        shapeType: "database",
        x: 56,
        y: 402,
        width: 120,
        height: 112,
        label: "Orders DB",
        style: { accentColor: "#07CA6B" },
    });

    const end = createShapeNode({
        id: "f-end",
        shapeType: "oval",
        x: 260,
        y: 534,
        width: 156,
        height: 58,
        label: "Order Confirmed",
        style: { fill: "#DCFCE7", stroke: "#07CA6B" },
    });

    for (const n of [title, start, input, decision, reject, charge, db, end]) {
        doc.nodes[n.id] = n;
        doc.nodeOrder.push(n.id);
    }

    const conns = [
        createConnector({
            id: "fc1",
            routeType: "straight",
            source: { nodeId: "f-start", portId: "bottom", x: 0, y: 0 },
            target: { nodeId: "f-input", portId: "top", x: 0, y: 0 },
        }),
        createConnector({
            id: "fc2",
            routeType: "straight",
            source: { nodeId: "f-input", portId: "bottom", x: 0, y: 0 },
            target: { nodeId: "f-dec", portId: "top", x: 0, y: 0 },
        }),
        createConnector({
            id: "fc3",
            routeType: "straight",
            source: { nodeId: "f-dec", portId: "right", x: 0, y: 0 },
            target: { nodeId: "f-rej", portId: "left", x: 0, y: 0 },
            label: "No",
            stroke: "#EA2143",
        }),
        createConnector({
            id: "fc4",
            routeType: "straight",
            source: { nodeId: "f-dec", portId: "bottom", x: 0, y: 0 },
            target: { nodeId: "f-charge", portId: "top", x: 0, y: 0 },
            label: "Yes",
            stroke: "#07CA6B",
        }),
        createConnector({
            id: "fc5",
            routeType: "straight",
            source: { nodeId: "f-charge", portId: "left", x: 0, y: 0 },
            target: { nodeId: "f-db", portId: "right", x: 0, y: 0 },
            label: "Save",
            strokeStyle: "dashed",
        }),
        createConnector({
            id: "fc6",
            routeType: "straight",
            source: { nodeId: "f-charge", portId: "bottom", x: 0, y: 0 },
            target: { nodeId: "f-end", portId: "top", x: 0, y: 0 },
        }),
    ];
    for (const c of conns) {
        doc.connectors[c.id] = c;
        doc.connectorOrder.push(c.id);
    }

    return doc;
}

function buildCicdTemplate(): VisualDiagramDocument {
    const doc = createEmptyVisualDocument();
    doc.viewport = { x: 40, y: 70, zoom: 0.9 };

    const git = createShapeNode({
        id: "d-git",
        shapeType: "tech-git-repo",
        x: 40,
        y: 120,
        width: 146,
        height: 102,
        label: "Git Repository",
    });
    const ci = createShapeNode({
        id: "d-ci",
        shapeType: "tech-cicd-pipeline",
        x: 240,
        y: 120,
        width: 148,
        height: 102,
        label: "CI/CD Pipeline",
    });
    const docker = createShapeNode({
        id: "d-docker",
        shapeType: "tech-docker-container",
        x: 444,
        y: 120,
        width: 148,
        height: 102,
        label: "Docker Image",
    });
    const k8s = createShapeNode({
        id: "d-k8s",
        shapeType: "tech-kubernetes",
        x: 648,
        y: 120,
        width: 148,
        height: 102,
        label: "Kubernetes",
    });
    const mon = createShapeNode({
        id: "d-mon",
        shapeType: "tech-monitoring",
        x: 546,
        y: 280,
        width: 146,
        height: 100,
        label: "Monitoring",
    });
    const logs = createShapeNode({
        id: "d-logs",
        shapeType: "tech-logging",
        x: 736,
        y: 280,
        width: 146,
        height: 100,
        label: "Central Logs",
    });

    for (const n of [git, ci, docker, k8s, mon, logs]) {
        doc.nodes[n.id] = n;
        doc.nodeOrder.push(n.id);
    }

    const conns = [
        createConnector({
            id: "dc1",
            routeType: "straight",
            source: { nodeId: "d-git", portId: "right", x: 0, y: 0 },
            target: { nodeId: "d-ci", portId: "left", x: 0, y: 0 },
            label: "Push",
        }),
        createConnector({
            id: "dc2",
            routeType: "straight",
            source: { nodeId: "d-ci", portId: "right", x: 0, y: 0 },
            target: { nodeId: "d-docker", portId: "left", x: 0, y: 0 },
            label: "Build",
        }),
        createConnector({
            id: "dc3",
            routeType: "straight",
            source: { nodeId: "d-docker", portId: "right", x: 0, y: 0 },
            target: { nodeId: "d-k8s", portId: "left", x: 0, y: 0 },
            label: "Deploy",
        }),
        createConnector({
            id: "dc4",
            routeType: "curved",
            source: { nodeId: "d-k8s", portId: "bottom", x: 0, y: 0 },
            target: { nodeId: "d-mon", portId: "top", x: 0, y: 0 },
            strokeStyle: "dashed",
        }),
        createConnector({
            id: "dc5",
            routeType: "curved",
            source: { nodeId: "d-k8s", portId: "bottom", x: 0, y: 0 },
            target: { nodeId: "d-logs", portId: "top", x: 0, y: 0 },
            strokeStyle: "dashed",
        }),
    ];
    for (const c of conns) {
        doc.connectors[c.id] = c;
        doc.connectorOrder.push(c.id);
    }

    return doc;
}

function buildFullStackWebTemplate(): VisualDiagramDocument {
    const doc = createEmptyVisualDocument();
    doc.viewport = { x: 40, y: 60, zoom: 0.9 };

    const user = createShapeNode({
        id: "w-user",
        shapeType: "tech-user-client",
        x: 40,
        y: 160,
        width: 128,
        height: 100,
        label: "User",
    });
    const web = createShapeNode({
        id: "w-app",
        shapeType: "tech-web-app",
        x: 224,
        y: 158,
        width: 152,
        height: 104,
        label: "Next.js Web App",
    });
    const api = createShapeNode({
        id: "w-api",
        shapeType: "tech-rest-endpoint",
        x: 438,
        y: 162,
        width: 156,
        height: 96,
        label: "REST API",
    });
    const mongo = createShapeNode({
        id: "w-mongo",
        shapeType: "tech-mongodb",
        x: 668,
        y: 84,
        width: 136,
        height: 108,
        label: "MongoDB",
    });
    const s3 = createShapeNode({
        id: "w-s3",
        shapeType: "tech-cloud-storage",
        x: 656,
        y: 236,
        width: 160,
        height: 104,
        label: "Object Storage",
    });

    for (const n of [user, web, api, mongo, s3]) {
        doc.nodes[n.id] = n;
        doc.nodeOrder.push(n.id);
    }

    const conns = [
        createConnector({
            id: "wc1",
            routeType: "straight",
            source: { nodeId: "w-user", portId: "right", x: 0, y: 0 },
            target: { nodeId: "w-app", portId: "left", x: 0, y: 0 },
        }),
        createConnector({
            id: "wc2",
            routeType: "straight",
            source: { nodeId: "w-app", portId: "right", x: 0, y: 0 },
            target: { nodeId: "w-api", portId: "left", x: 0, y: 0 },
            label: "JSON",
        }),
        createConnector({
            id: "wc3",
            routeType: "orthogonal",
            source: { nodeId: "w-api", portId: "right", x: 0, y: 0 },
            target: { nodeId: "w-mongo", portId: "left", x: 0, y: 0 },
            label: "Read / Write",
        }),
        createConnector({
            id: "wc4",
            routeType: "orthogonal",
            source: { nodeId: "w-api", portId: "right", x: 0, y: 0 },
            target: { nodeId: "w-s3", portId: "left", x: 0, y: 0 },
            label: "Assets",
        }),
    ];
    for (const c of conns) {
        doc.connectors[c.id] = c;
        doc.connectorOrder.push(c.id);
    }

    return doc;
}

export const VISUAL_TEMPLATES: DiagramTemplate[] = [
    {
        id: "visual-microservices",
        type: "architecture",
        engine: "visual",
        label: "Cloud Microservices",
        description: "Browser, Load Balancer, Gateway, Services, Cache & DB",
        icon: "layers",
        code: "",
        visual: buildMicroservicesTemplate(),
    },
    {
        id: "visual-fullstack-web",
        type: "architecture",
        engine: "visual",
        label: "Full-Stack Web App",
        description: "Client, Web App, REST API, MongoDB & Object Storage",
        icon: "database",
        code: "",
        visual: buildFullStackWebTemplate(),
    },
    {
        id: "visual-cicd-k8s",
        type: "architecture",
        engine: "visual",
        label: "CI/CD & Kubernetes",
        description: "Git repo, pipeline, Docker, Kubernetes & observability",
        icon: "git-branch",
        code: "",
        visual: buildCicdTemplate(),
    },
    {
        id: "visual-flowchart",
        type: "flowchart",
        engine: "visual",
        label: "Checkout Flowchart",
        description: "Start, I/O, decision diamond, database & end flow",
        icon: "activity",
        code: "",
        visual: buildFlowchartTemplate(),
    },
];
