/**
 * Escape hatch for translation keys built at runtime (e.g. `system.${code}`), where the key cannot
 * be checked statically. Missing keys are still caught by the dictionary tests.
 */
export type LooseTranslator = (key: string, values?: Record<string, string | number | Date>) => string;

export function loose(t: unknown): LooseTranslator {
  return t as LooseTranslator;
}
