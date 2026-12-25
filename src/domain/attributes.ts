/** Validation of category-specific product attributes against admin-defined definitions. */
export type AttributeDefinition = {
  key: string;
  type: "text" | "number" | "boolean" | "select";
  isRequired: boolean;
  options: { value: string }[];
};

export type AttributeValues = Record<string, string | number | boolean>;
export type AttributeErrors = Record<string, "required" | "invalid" | "too_long">;

const MAX_TEXT = 120;

/**
 * Converts raw form values (strings) into typed attribute values. Unknown keys are dropped,
 * so a client can never inject arbitrary attributes.
 */
export function validateAttributes(
  defs: readonly AttributeDefinition[],
  raw: Record<string, string | undefined>,
): { values: AttributeValues; errors: AttributeErrors } {
  const values: AttributeValues = {};
  const errors: AttributeErrors = {};
  for (const def of defs) {
    const input = (raw[def.key] ?? "").trim();
    if (def.type === "boolean") {
      if (input === "true" || input === "on") values[def.key] = true;
      else if (input === "false") values[def.key] = false;
      else if (def.isRequired) errors[def.key] = "required";
      continue;
    }
    if (input === "") {
      if (def.isRequired) errors[def.key] = "required";
      continue;
    }
    switch (def.type) {
      case "text":
        if (input.length > MAX_TEXT) errors[def.key] = "too_long";
        else values[def.key] = input;
        break;
      case "number": {
        const n = Number(input.replace(",", "."));
        if (!Number.isFinite(n) || Math.abs(n) > 1e9) errors[def.key] = "invalid";
        else values[def.key] = Math.round(n * 1000) / 1000;
        break;
      }
      case "select":
        if (!def.options.some((o) => o.value === input)) errors[def.key] = "invalid";
        else values[def.key] = input;
        break;
    }
  }
  return { values, errors };
}
