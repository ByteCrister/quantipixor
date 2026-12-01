import type {
  CapabilityCardItem,
  WorkflowStepItem,
} from "@/components/image/shared/ToolSeoSection";
import type { ToolFaqItem } from "@/utils/image/shared/seoJsonLd";

export const DIAGRAM_FEATURE_LIST = [
  "Interactive Visual Canvas with 61+ general flowchart and software architecture vector shapes",
  "Dedicated technical symbols for Frontend, Backend/API, Databases, Networking, Docker, Kubernetes, and CI/CD",
  "Smart orthogonal, straight, curved Bezier, and polyline connectors with automatic port attachment",
  "Independent multiline text objects, image uploads, PNG transparency preservation, and non-destructive image cropping",
  "Alignment, distribution, grouping, z-order layering, snap-to-grid, alignment guides, and 80-step undo/redo",
  "True vector SVG and PDF 1.4 export, 1x–4x high-DPI PNG/JPG/WebP export, and versioned .qpx.json save/reopen",
  "Live Mermaid and PlantUML diagram-as-code authoring modes with side-by-side preview",
] as const;

export const DIAGRAM_WORKFLOW_STEPS: readonly WorkflowStepItem[] = [
  {
    step: "01",
    title: "Start visual or code",
    description:
      "Launch an interactive Visual Canvas from blank or starter templates (Cloud Microservices, Full-Stack Web, CI/CD & Kubernetes, Flowchart), or switch to Mermaid or PlantUML code mode.",
  },
  {
    step: "02",
    title: "Add shapes & media",
    description:
      "Search 61+ general shapes and technical architecture symbols, drag them onto the canvas, insert independent text boxes, or drop transparent PNG/SVG/JPG images with built-in cropping.",
  },
  {
    step: "03",
    title: "Connect & align",
    description:
      "Drag between connection ports to create straight, orthogonal, curved, or waypoint-editable connectors that stay attached during moves, resizes, and rotations with smart alignment guides.",
  },
  {
    step: "04",
    title: "Export & reopen anytime",
    description:
      "Download crisp scalable SVG, pure vector PDF 1.4 (Fit, A4, Letter), 1x–4x high-resolution PNG/JPG/WebP, or save a versioned .qpx.json file to reopen and edit later.",
  },
] as const;

export const DIAGRAM_CAPABILITIES: readonly CapabilityCardItem[] = [
  {
    title: "General & Flowchart Shapes",
    badge: "23 Shapes",
    summary:
      "Rectangles, rounded cards, squares, circles, ellipses, pills, triangles, decision diamonds, parallelograms, trapezoids, polygons, cylinders, documents, clouds, stars, callouts, notes, and system boundary containers.",
  },
  {
    title: "Cloud & Architecture Library",
    badge: "38 Tech Symbols",
    summary:
      "Original license-safe vector symbols across Frontend (Web, Browser, Mobile, User), Backend (API, REST, Auth, Load Balancer, Microservice), Databases (SQL, NoSQL, MongoDB-style, Cache, Cloud Storage), Infra (Router, Firewall, Queue, Server), and DevOps (Git, CI/CD, Docker, Kubernetes).",
  },
  {
    title: "Adaptive Connector Engine",
    badge: "4 Route Modes",
    summary:
      "Straight, auto-routed orthogonal elbow, smooth cubic Bezier curves, and polyline paths with customizable start/end arrowheads, dashed/dotted strokes, midpoint waypoint editing, and inline labels.",
  },
  {
    title: "Text & Image Composition",
    badge: "Media + Crop",
    summary:
      "Double-click inline text editing with font family, weight, alignment, and background controls, plus local image upload/paste with aspect lock, transparent PNG support, and interactive visual cropping.",
  },
  {
    title: "Vector PDF & Multi-Format Export",
    badge: "PDF · SVG · PNG",
    summary:
      "Exports standalone SVG, true vector PDF 1.4 (preserving shapes, text, opacity, and alpha-masked images), 1x–4x PNG/JPG/WebP rasters, and editable .qpx.json documents without watermarks.",
  },
  {
    title: "Mermaid & PlantUML Studio",
    badge: "Code Mode",
    summary:
      "Author ERDs, sequence diagrams, class diagrams, activity flows, and use-case diagrams with a line-numbered code editor, keyboard shortcuts, and live zoomable preview.",
  },
] as const;

export const DIAGRAM_FAQS: readonly ToolFaqItem[] = [
  {
    q: "What types of diagrams can I create in Quantipixor Diagram Studio?",
    a: "You can create software architecture diagrams, cloud infrastructure topologies, system flowcharts, process flows, network diagrams, entity-relationship diagrams (ERD), UML sequence diagrams, class diagrams, activity diagrams, and use-case diagrams using either the interactive Visual Canvas or Mermaid/PlantUML syntax.",
  },
  {
    q: "Are my visual diagrams, uploaded images, and files stored privately?",
    a: "Yes. The Visual Canvas, shape rendering, image cropping, SVG/PNG/JPG/WebP/PDF exporters, and Mermaid rendering execute locally in your browser. Diagrams and embedded assets are persisted locally in IndexedDB with zero account required. Only PlantUML mode sends encoded diagram text to the public PlantUML SVG renderer when selected.",
  },
  {
    q: "Do connectors stay attached when I move, resize, or rotate shapes?",
    a: "Yes. Connectors bind to normalized node anchor ports and recalculate dynamically in real time as you drag, resize, or rotate connected shapes across straight, orthogonal elbow, curved Bezier, and polyline routing modes.",
  },
  {
    q: "What export formats are supported and does PDF keep vector sharpness?",
    a: "Visual diagrams export to standalone SVG, true vector PDF 1.4 (with Fit, A4, and Letter page options), high-resolution 1x–4x PNG (supporting transparent backgrounds), JPG, WebP, and editable .qpx.json files. Vector shapes, text, and connectors remain resolution-independent in both SVG and PDF.",
  },
  {
    q: "How can I save a diagram and continue editing it later?",
    a: "Your workspace saves automatically in your browser's local storage/IndexedDB. For permanent backups or sharing with teammates, export the diagram as a .qpx.json file and re-import it anytime using the Import button to restore all shapes, connectors, layers, and embedded images.",
  },
  {
    q: "Can I upload transparent PNGs or crop images inside a diagram?",
    a: "Yes. Drag and drop images onto the canvas, paste from clipboard, or click Insert Image. Transparent PNG, SVG, WebP, and JPEG files are supported with aspect-ratio locking, corner radius, fit modes, and a built-in non-destructive visual crop editor.",
  },
] as const;
