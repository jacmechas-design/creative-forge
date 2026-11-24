import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Empty, Pill } from "@/components/admin/kit";

export const Route = createFileRoute("/_authenticated/admin/costs")({
  head: () => ({
    meta: [
      { title: "Costos del Taller | JTP" },
      {
        name: "description",
        content: "Inventario, costos por proyecto y cotizaciones del taller JTP.",
      },
    ],
  }),
  component: CostsAdmin,
});

/**
 * The full "Costos del Taller" tool lives in public/tools/costos-taller.html (the same
 * program as the local and claude.ai versions). This page loads it in an iframe and keeps
 * its data in the `app_content` row `cost_tracker`, which only staff can read or write.
 *
 * Messages (same origin only):
 *   tool → page  { type: "jtp-costos:ready" }            the tool wants its data
 *   page → tool  { type: "jtp-costos:init", ok, data }   data from the database (ok=false: unavailable)
 *   tool → page  { type: "jtp-costos:save", data }       every change, saved here with a short debounce
 */
const ROW_ID = "cost_tracker";
const TOOL_URL = "/tools/costos-taller.html";

type Row = { data: unknown } | null;
type ContentTable = {
  from: (t: string) => {
    select: (c: string) => {
      eq: (
        k: string,
        v: string,
      ) => { maybeSingle: () => PromiseLike<{ data: Row; error: { message: string } | null }> };
    };
    upsert: (row: {
      id: string;
      data: unknown;
      updated_at: string;
    }) => PromiseLike<{ error: { message: string } | null }>;
  };
};
const content = () => (supabase as unknown as ContentTable).from("app_content");

type Status =
  | { kind: "loading" }
  | { kind: "saved"; at: Date | null }
  | { kind: "saving" }
  | { kind: "error"; message: string }
  | { kind: "offline"; message: string };

function CostsAdmin() {
  const { isAdmin, loading: authLoading } = useAuth();
  const frame = useRef<HTMLIFrameElement>(null);
  const loaded = useRef<{ ok: boolean; data: unknown } | null>(null);
  const pending = useRef<unknown>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "loading" });

  // Load once from the database.
  useEffect(() => {
    if (!isAdmin) return;
    void content()
      .select("data")
      .eq("id", ROW_ID)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) {
          loaded.current = { ok: false, data: null };
          setStatus({
            kind: "offline",
            message: /app_content|schema cache|does not exist/i.test(error.message)
              ? "La base de datos aún no tiene la tabla de contenido: falta aplicar la migración desde Lovable. Por ahora los cambios se guardan solo en este navegador."
              : `No se pudieron cargar tus datos: ${error.message}. Por ahora los cambios se guardan solo en este navegador.`,
          });
        } else {
          loaded.current = { ok: true, data: data?.data ?? null };
          setStatus({ kind: "saved", at: null });
        }
        sendInit();
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  const sendInit = () => {
    const win = frame.current?.contentWindow;
    if (!win || !loaded.current) return;
    win.postMessage({ type: "jtp-costos:init", ...loaded.current }, window.location.origin);
  };

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const data = pending.current;
    if (data == null) return;
    pending.current = null;
    setStatus({ kind: "saving" });
    const { error } = await content().upsert({
      id: ROW_ID,
      data,
      updated_at: new Date().toISOString(),
    });
    setStatus(
      error ? { kind: "error", message: error.message } : { kind: "saved", at: new Date() },
    );
  }, []);

  // Messages from the tool.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      const msg = e.data as { type?: string; data?: unknown };
      if (msg?.type === "jtp-costos:ready") sendInit();
      if (msg?.type === "jtp-costos:save" && loaded.current?.ok) {
        pending.current = msg.data;
        setStatus({ kind: "saving" });
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => void flush(), 800);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flush]);

  // Don't lose the last edit when leaving the page.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (pending.current != null) {
        void flush();
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      void flush();
    };
  }, [flush]);

  if (authLoading) return <Empty>Cargando…</Empty>;
  if (!isAdmin) return <Empty>Solo los administradores pueden ver los costos.</Empty>;

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Para subir los datos que tienes en otra versión: en esa versión usa{" "}
          <b>Respaldo → Copiar texto</b> (o descarga el archivo) y aquí usa{" "}
          <b>Respaldo → Cargar datos</b>.
        </p>
        {status.kind === "loading" && <Pill>Cargando…</Pill>}
        {status.kind === "saving" && <Pill tone="info">Guardando…</Pill>}
        {status.kind === "saved" && (
          <Pill tone="ok">
            {status.at
              ? `Guardado en la nube · ${status.at.toLocaleTimeString("es-CA")}`
              : "Conectado a la base de datos"}
          </Pill>
        )}
        {status.kind === "error" && <Pill tone="warn">Error al guardar: {status.message}</Pill>}
      </div>
      {status.kind === "offline" && (
        <p className="rounded-2xl bg-amber-500/15 px-4 py-3 text-sm font-semibold text-amber-800 dark:text-amber-300">
          {status.message}
        </p>
      )}
      <iframe
        ref={frame}
        src={TOOL_URL}
        title="Costos del Taller"
        className="h-[calc(100vh-11rem)] min-h-[720px] w-full rounded-3xl border border-border bg-card"
      />
    </div>
  );
}
