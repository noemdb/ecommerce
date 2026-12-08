import { describe, it, expect } from "vitest";
import es from "../../messages/es.json";
import en from "../../messages/en.json";

function flattenKeys(
  obj: Record<string, unknown>,
  prefix = ""
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      Object.assign(
        result,
        flattenKeys(value as Record<string, unknown>, fullKey)
      );
    } else {
      result[fullKey] = String(value ?? "");
    }
  }
  return result;
}

function extractPlaceholders(value: string): string[] {
  return (value.match(/\{[a-zA-Z0-9_]+\}/g) ?? []).sort();
}

describe("i18n dictionary parity (es.json vs en.json)", () => {
  const esFlat = flattenKeys(es);
  const enFlat = flattenKeys(en);

  it("has the exact same set of translation keys", () => {
    const esKeys = Object.keys(esFlat).sort();
    const enKeys = Object.keys(enFlat).sort();
    expect(enKeys).toEqual(esKeys);
  });

  it("keeps identical interpolation placeholders across locales", () => {
    for (const key of Object.keys(esFlat)) {
      expect(extractPlaceholders(enFlat[key])).toEqual(
        extractPlaceholders(esFlat[key])
      );
    }
  });

  it("has no empty translation strings", () => {
    for (const [key, val] of Object.entries(esFlat)) {
      expect(val.trim().length, `es.${key} is empty`).toBeGreaterThan(0);
    }
    for (const [key, val] of Object.entries(enFlat)) {
      expect(val.trim().length, `en.${key} is empty`).toBeGreaterThan(0);
    }
  });
});
