export type AiProviderId = "gemini" | "openai" | "claude" | "openrouter";

export function buildProviderFallbackOrder(
  primary: AiProviderId,
  keys: Partial<Record<AiProviderId, string | null>>
): AiProviderId[] {
  const all: AiProviderId[] = ["gemini", "openai", "claude", "openrouter"];
  const ordered = [primary, ...all.filter((id) => id !== primary)];
  return ordered.filter((id) => {
    const val = keys[id];
    return typeof val === "string" && val.trim().length > 0;
  });
}
