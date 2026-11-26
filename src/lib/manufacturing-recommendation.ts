import { z } from "zod";
import { calculateCosts, type CostInputs } from "./manufacturing-cost";

export const recommendationRequestSchema = z.object({
  description: z.string().trim().min(15).max(4000),
  quantity: z.number().int().min(1).max(10000),
});

const estimate = z.number().finite().min(0).max(1000000);
export const recommendationSchema = z.object({
  productName: z.string().min(1).max(120),
  process: z.enum(["3d", "uv", "laser"]),
  material: z.string().min(1).max(200),
  rationale: z.string().min(1).max(1600),
  assumptions: z.array(z.string().max(500)).min(1).max(8),
  warnings: z.array(z.string().max(500)).min(1).max(8),
  parameters: z.object({
    hours: estimate, minutes: estimate.max(59), watts: estimate, auxiliaryWatts: estimate,
    laborMinutes: estimate, filamentGrams: estimate, diameter: estimate.positive(),
    density: estimate.positive(), inkMl: estimate, usedWidth: estimate, usedHeight: estimate,
    wastePercent: estimate.max(100), consumables: estimate,
  }).strict(),
}).strict();
export type ManufacturingRecommendation = z.infer<typeof recommendationSchema>;

export function requireAdminRole(isAdmin: boolean) {
  if (!isAdmin) throw new Error("Solo los administradores pueden solicitar recomendaciones con IA.");
}

export function applyRecommendation(current: CostInputs, recommendation: ManufacturingRecommendation, quantity: number) {
  // AI can suggest consumption, not overwrite business rates, margins, taxes or machine purchase costs.
  const values: CostInputs = { ...current, ...recommendation.parameters, quantity };
  const calculation = calculateCosts(recommendation.process, values, "grams");
  if (!calculation.result) throw new Error(calculation.errors.join(" "));
  return values;
}

export const recommendationJsonSchema = {
  type: "object", additionalProperties: false,
  required: ["productName", "process", "material", "rationale", "assumptions", "warnings", "parameters"],
  properties: {
    productName: { type: "string" }, process: { type: "string", enum: ["3d", "uv", "laser"] },
    material: { type: "string" }, rationale: { type: "string" },
    assumptions: { type: "array", items: { type: "string" } }, warnings: { type: "array", items: { type: "string" } },
    parameters: {
      type: "object", additionalProperties: false,
      required: ["hours", "minutes", "watts", "auxiliaryWatts", "laborMinutes", "filamentGrams", "diameter", "density", "inkMl", "usedWidth", "usedHeight", "wastePercent", "consumables"],
      properties: {
        hours: { type: "number" }, minutes: { type: "number" }, watts: { type: "number" }, auxiliaryWatts: { type: "number" },
        laborMinutes: { type: "number" }, filamentGrams: { type: "number" }, diameter: { type: "number" }, density: { type: "number" },
        inkMl: { type: "number" }, usedWidth: { type: "number" }, usedHeight: { type: "number" }, wastePercent: { type: "number" }, consumables: { type: "number" },
      },
    },
  },
};