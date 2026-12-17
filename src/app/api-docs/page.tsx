"use client";

/* PAGE: /api-docs — Swagger UI for every API route. Spec: GET /api/openapi (admin only) ← src/lib/openapi.ts */

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { Navbar } from "@/components/layout/Navbar";

// Pinned CDN build — no npm dependency. Bump both URLs together.
const SWAGGER_VERSION = "5.17.14";
const CDN = `https://cdn.jsdelivr.net/npm/swagger-ui-dist@${SWAGGER_VERSION}`;

type SwaggerBundle = ((opts: Record<string, unknown>) => unknown) & {
  presets: { apis: unknown };
};

declare global {
  interface Window {
    SwaggerUIBundle?: SwaggerBundle;
  }
}

type State =
  | { kind: "loading" }
  | { kind: "ready"; spec: Record<string, unknown> }
  | { kind: "denied"; status: number }
  | { kind: "error"; message: string };

export default function ApiDocsPage() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [scriptReady, setScriptReady] = useState(false);
  const mounted = useRef(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/openapi", { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401 || res.status === 403) return setState({ kind: "denied", status: res.status });
        if (!res.ok) return setState({ kind: "error", message: `Could not load the API spec (HTTP ${res.status}).` });
        setState({ kind: "ready", spec: await res.json() });
      })
      .catch(() => !cancelled && setState({ kind: "error", message: "Could not load the API spec." }));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (state.kind !== "ready" || !scriptReady || mounted.current || !window.SwaggerUIBundle) return;
    mounted.current = true;
    window.SwaggerUIBundle({
      spec: state.spec,
      dom_id: "#swagger-ui",
      presets: [window.SwaggerUIBundle.presets.apis],
      deepLinking: true,
      docExpansion: "list",
      persistAuthorization: false,
      withCredentials: true,
      tryItOutEnabled: false,
    });
  }, [state, scriptReady]);

  return (
    <div className="min-h-screen bg-[#FBF8F3] text-[#1C2A26]">
      <Navbar />
      <link rel="stylesheet" href={`${CDN}/swagger-ui.css`} precedence="default" />
      <Script src={`${CDN}/swagger-ui-bundle.js`} strategy="afterInteractive" onReady={() => setScriptReady(true)} />
      <main className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-12 py-8 space-y-6">
        <header>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#D97706]">Cabin staff</p>
          <h1 className="font-serif-display text-4xl font-semibold">API reference</h1>
          <p className="mt-2 max-w-2xl text-sm text-[#52635E]">
            Every <code>/api</code> route with its auth rule, request body and responses. Requests use your current
            session cookie, so &quot;Try it out&quot; acts as you.
          </p>
        </header>

        {state.kind === "loading" ? <p className="text-sm text-[#52635E]">Loading API spec…</p> : null}

        {state.kind === "denied" ? (
          <section className="rounded-2xl border border-[#E7E0D3] bg-white p-6 max-w-2xl">
            <h2 className="font-serif-display text-2xl font-bold">Admins only</h2>
            <p className="text-sm text-[#52635E] mt-2">
              {state.status === 401
                ? "Sign in with the admin account to view the API reference."
                : "The API reference is restricted to the admin account."}
            </p>
          </section>
        ) : null}

        {state.kind === "error" ? <p className="text-sm text-red-700">{state.message}</p> : null}

        {state.kind === "ready" && !scriptReady ? <p className="text-sm text-[#52635E]">Loading Swagger UI…</p> : null}

        <div id="swagger-ui" className="rounded-2xl border border-[#E7E0D3] bg-white" hidden={state.kind !== "ready"} />
      </main>
    </div>
  );
}
