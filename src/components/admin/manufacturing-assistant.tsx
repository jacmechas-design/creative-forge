import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { LoaderCircle, Sparkles, Check, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { recommendManufacturing } from "@/lib/manufacturing-recommendation.functions";
import { recommendationRequestSchema, type ManufacturingRecommendation } from "@/lib/manufacturing-recommendation";

const processLabels = { "3d": "Impresión 3D", uv: "Impresión UV", laser: "Corte láser" };
export function ManufacturingAssistant({ quantity, onApply }: { quantity: number; onApply: (recommendation: ManufacturingRecommendation, quantity: number) => void }) {
  const recommend = useServerFn(recommendManufacturing);
  const [description, setDescription] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ recommendation: ManufacturingRecommendation; quantity: number } | null>(null);
  const [applied, setApplied] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const input = recommendationRequestSchema.safeParse({ description, quantity });
    if (!input.success) { setError("Describe el producto con al menos 15 caracteres y utiliza una cantidad entera entre 1 y 10.000."); return; }
    setPending(true); setError(null); setResult(null); setApplied(false);
    try {
      const response = await recommend({ data: input.data });
      if (response.recommendation) setResult({ recommendation: response.recommendation, quantity: input.data.quantity });
      else setError(response.error);
    } catch { setError("No se pudo obtener la recomendación. Comprueba tu sesión y tus permisos de administrador."); }
    finally { setPending(false); }
  };
  const suggestion = result?.recommendation;
  const parameters = suggestion?.parameters;
  return <section className="mb-6 border-y border-border py-6" aria-label="Asistente de fabricación con IA">
    <h2 className="flex items-center gap-2 text-lg font-bold"><Sparkles className="size-5 text-primary" />Asistente de fabricación</h2>
    <form onSubmit={submit} className="mt-4 space-y-3">
      <label htmlFor="product-description" className="block text-sm text-muted-foreground">Descripción del producto</label>
      <Textarea id="product-description" value={description} onChange={event => { setDescription(event.target.value); setResult(null); setApplied(false); }} placeholder="Ej.: 10 soportes de teléfono de 12 × 8 × 6 cm, en PLA, para uso interior, con acabado mate." minLength={15} maxLength={4000} required disabled={pending} className="min-h-28 rounded-md" />
      <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-xs text-muted-foreground">Lote: {Number.isFinite(quantity) ? quantity : "—"} unidades · Estimaciones, no mediciones</span><Button type="submit" disabled={pending}><span>{pending ? <LoaderCircle className="size-4 animate-spin" /> : <Sparkles className="size-4" />}</span>{pending ? "Analizando producto…" : "Recomendar fabricación"}</Button></div>
    </form>
    {error && <p role="alert" className="mt-4 flex items-start gap-2 text-sm text-destructive"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{error}</p>}
    {suggestion && parameters && result && <div className="mt-6 space-y-4" aria-live="polite">
      <div><p className="text-xs font-semibold uppercase text-primary">{processLabels[suggestion.process]} · {suggestion.material}</p><h3 className="mt-1 text-base font-bold">{suggestion.productName}</h3><p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{suggestion.rationale}</p></div>
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {[ ["Tiempo de máquina del lote", `${parameters.hours} h ${parameters.minutes} min`], ["Potencia eléctrica promedio", `${parameters.watts} W`], ["Equipos auxiliares", `${parameters.auxiliaryWatts} W`], ["Trabajo activo del lote", `${parameters.laborMinutes} min`], ["Merma adicional", `${parameters.wastePercent} %`], ["Consumibles adicionales", `${parameters.consumables} CAD`], ...(suggestion.process === "3d" ? [["Filamento total", `${parameters.filamentGrams} g`], ["Diámetro", `${parameters.diameter} mm`], ["Densidad", `${parameters.density} g/cm³`]] : suggestion.process === "uv" ? [["Tinta total", `${parameters.inkMl} ml`]] : [["Área rectangular del lote", `${parameters.usedWidth} × ${parameters.usedHeight} cm`]]) ].map(([label, value]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="mt-1 font-semibold">{value}</dd></div>)}
      </dl>
      <div className="grid gap-4 sm:grid-cols-2"><div><h4 className="text-sm font-bold">Supuestos</h4><ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-muted-foreground">{suggestion.assumptions.map((item, index) => <li key={index}>{item}</li>)}</ul></div><div><h4 className="text-sm font-bold">Comprobaciones pendientes</h4><ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-muted-foreground">{suggestion.warnings.map((item, index) => <li key={index}>{item}</li>)}</ul></div></div>
      <p className="text-xs text-muted-foreground">Tus tarifas de materiales, electricidad y mano de obra, costos del equipo, margen e impuestos se conservan. La recomendación cubre {result.quantity} unidades.</p>
      <Button type="button" variant="outline" disabled={applied || pending} onClick={() => { try { onApply(suggestion, result.quantity); setApplied(true); setError(null); } catch (failure) { setError(failure instanceof Error ? failure.message : "Revisa los parámetros antes de aplicarlos."); } }}><Check />{applied ? "Parámetros aplicados" : "Aplicar a la calculadora"}</Button>
    </div>}
  </section>;
}