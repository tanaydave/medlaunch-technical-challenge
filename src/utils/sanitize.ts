const stripDangerousCharacters = (value: string): string =>
  value.replace(/[<>]/g, "").replace(/\s+/g, " ").trim();

export const sanitizeValue = (value: unknown): unknown => {
  if (typeof value === "string") {
    return stripDangerousCharacters(value);
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item));
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, nestedValue]) => [key, sanitizeValue(nestedValue)])
    );
  }

  return value;
};
