import { describe, expect, it } from "vitest";
import { applyRecommendation, recommendationSchema, recommendationRequestSchema, requireAdminRole } from "./manufacturing-recommendation";
import { DEFAULT_COST_INPUTS } from "./manufacturing-cost";

const suggestion = {
  productName: "Soporte", process: "3d", material: "PLA", rationale: "Volumen tridimensional",
  assumptions: ["Lote de dos piezas"], warnings: ["Comprobar en laminador"],
  parameters: { hours: 4, minutes: 30, watts: 180, auxiliaryWatts: 0, laborMinutes: 25, filamentGrams: 200, diameter: 1.75, density: 1.24, inkMl: 0, usedWidth: 0, usedHeight: 0, wastePercent: 10, consumables: 0 },
};
describe("Admin manufacturing AI rules", () => {
  it("rejects users without the admin role", () => expect(() => requireAdminRole(false)).toThrow());
  it("permits administrators", () => expect(() => requireAdminRole(true)).not.toThrow());
  it("supports exactly 3D, UV and laser processes", () => {
    for (const process of ["3d", "uv", "laser"]) expect(recommendationSchema.safeParse({ ...suggestion, process }).success).toBe(true);
    expect(recommendationSchema.safeParse({ ...suggestion, process: "cnc" }).success).toBe(false);
  });
  it("applies lot consumption only after explicit application and preserves CAD tariffs", () => {
    const current = { ...DEFAULT_COST_INPUTS, electricityRate: 0.23, laborRate: 32, margin: 40, taxPercent: 13 };
    const applied = applyRecommendation(current, recommendationSchema.parse(suggestion), 2);
    expect(current.filamentGrams).toBe(100);
    expect(applied.filamentGrams).toBe(200);
    expect(applied.quantity).toBe(2);
    expect(applied.electricityRate).toBe(0.23);
    expect(applied.laborRate).toBe(32);
    expect(applied.margin).toBe(40);
    expect(applied.taxPercent).toBe(13);
  });
  it("rejects negative estimated costs", () => expect(recommendationSchema.safeParse({ ...suggestion, parameters: { ...suggestion.parameters, consumables: -1 } }).success).toBe(false));
  it("rejects laser estimates that exceed the current stock sheet", () => expect(() => applyRecommendation(DEFAULT_COST_INPUTS, recommendationSchema.parse({ ...suggestion, process: "laser", parameters: { ...suggestion.parameters, usedWidth: 100, usedHeight: 20 } }), 1)).toThrow());
  it("rejects invalid lot quantities", () => expect(recommendationRequestSchema.safeParse({ description: "Un soporte de escritorio en PLA", quantity: 0 }).success).toBe(false));
});