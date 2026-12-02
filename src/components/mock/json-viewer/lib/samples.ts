import type { SamplePreset } from "./types";

export const SAMPLE_PRESETS: readonly SamplePreset[] = [
  {
    id: "api-response",
    label: "API User Payload",
    description: "Paginated REST response with nested profiles, permissions & metadata",
    json: JSON.stringify(
      {
        status: "success",
        requestId: "req_8f91c2b4-4d3e-4e92-a114-5820ac1f9301",
        timestamp: "2026-12-01T13:45:00Z",
        meta: {
          page: 1,
          perPage: 3,
          total: 128,
          hasMore: true,
          latencyMs: 14.8,
        },
        users: [
          {
            id: 101,
            name: "Ayesha Rahman",
            email: "ayesha.rahman@quantipixor.dev",
            role: "admin",
            active: true,
            themeColor: "#1856FF",
            avatarUrl: "https://quantipixor.vercel.app/favicon-32x32.png",
            tags: ["core-eng", "architecture", "security"],
            preferences: {
              notifications: { email: true, push: false, digest: "weekly" },
              locale: "en-US",
              timezone: "Asia/Dhaka",
            },
            lastNote: "Line 1: Deploy check passed.\nLine 2: Quoted \"config\" verified.",
          },
          {
            id: 102,
            name: "Kenji Takahashi (高橋 健二)",
            email: "kenji@example.jp",
            role: "editor",
            active: true,
            themeColor: "#07CA6B",
            avatarUrl: null,
            tags: ["design-systems", "accessibility"],
            preferences: {
              notifications: { email: true, push: true, digest: "daily" },
              locale: "ja-JP",
              timezone: "Asia/Tokyo",
            },
            lastNote: "日本語テスト & emoji 🚀 check",
          },
          {
            id: 103,
            name: "Sofia Alvarez",
            email: "sofia.alvarez@example.org",
            role: "viewer",
            active: false,
            themeColor: "#E89558",
            avatarUrl: null,
            tags: [],
            preferences: {
              notifications: { email: false, push: false, digest: null },
              locale: "es-ES",
              timezone: "Europe/Madrid",
            },
            lastNote: "",
          },
        ],
        emptyConfig: {},
      },
      null,
      2,
    ),
  },
  {
    id: "ecommerce-order",
    label: "E-Commerce Order",
    description: "Line items, pricing breakdown, shipping address & fulfillment events",
    json: JSON.stringify(
      {
        orderId: "ORD-2026-90412",
        currency: "USD",
        paid: true,
        totals: {
          subtotal: 249.5,
          discount: 25.0,
          tax: 18.75,
          grandTotal: 243.25,
        },
        customer: {
          id: "cus_019283",
          fullName: "Liam O'Connor",
          tier: "pro",
          billingAddress: {
            line1: "742 Evergreen Terrace",
            city: "Portland",
            state: "OR",
            postalCode: "97205",
            country: "US",
          },
        },
        items: [
          { sku: "QPX-KEY-01", title: "Mechanical Keyboard", qty: 1, unitPrice: 179.5 },
          { sku: "QPX-MAT-04", title: "Desk Mat — Slate", qty: 2, unitPrice: 35.0 },
        ],
        timeline: [
          { event: "created", at: "2026-12-01T10:12:00Z" },
          { event: "payment_captured", at: "2026-12-01T10:12:04Z" },
          { event: "packed", at: "2026-12-01T11:40:00Z" },
        ],
      },
      null,
      2,
    ),
  },
  {
    id: "deep-nested",
    label: "Deep Nested Config",
    description: "Multi-level infrastructure policy tree with empty containers & edge types",
    json: JSON.stringify(
      {
        service: "gateway-edge",
        version: "4.2.0",
        routing: {
          clusters: {
            primary: {
              region: "us-east-1",
              tls: {
                enabled: true,
                minVersion: "1.3",
                ciphers: ["TLS_AES_256_GCM_SHA384", "TLS_CHACHA20_POLY1305_SHA256"],
                ocsp: { stapling: true, timeoutMs: 1200, fallback: null },
              },
              limits: {
                maxConnections: 10000,
                burst: 250,
                retryPolicy: { attempts: 3, backoffMs: [100, 300, 900] },
              },
            },
            failover: {
              region: "eu-central-1",
              weights: [0.85, 0.15],
              overrides: {},
            },
          },
        },
        featureFlags: {
          streamingParse: true,
          strictSchema: false,
          deprecatedHeaders: [],
        },
      },
      null,
      2,
    ),
  },
];

export const COMPARE_SAMPLE_LEFT = JSON.stringify(
  {
    service: "billing-api",
    version: "1.4.0",
    retries: 3,
    timeoutMs: 2500,
    features: {
      webhooks: true,
      legacyAuth: true,
      cacheMode: "memory",
    },
    endpoints: ["/v1/invoices", "/v1/customers", "/v1/tokens"],
  },
  null,
  2,
);

export const COMPARE_SAMPLE_RIGHT = JSON.stringify(
  {
    service: "billing-api",
    version: "1.5.0",
    retries: "5",
    timeoutMs: 2500,
    rateLimitPerMin: 1200,
    features: {
      webhooks: true,
      cacheMode: "redis",
      idempotency: true,
    },
    endpoints: ["/v1/invoices", "/v1/customers", "/v2/checkout"],
  },
  null,
  2,
);
