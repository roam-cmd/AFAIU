import * as SecureStore from "expo-secure-store";
import {
  buildLessonPromptTemplate,
  extractJsonObject,
  normalizeFlexibleLessonJson,
  type AiConversionMode,
  type UserImportConcept,
} from "@/schemas/lesson";

import {
  buildProviderFallbackOrder,
  type AiProviderId,
} from "@/services/aiProviderOrder";

export { buildProviderFallbackOrder, type AiProviderId };

export interface AiProviderInfo {
  id: AiProviderId;
  label: string;
  shortLabel: string;
  placeholder: string;
}

export const AI_PROVIDERS: AiProviderInfo[] = [
  {
    id: "gemini",
    label: "Gemini (Google)",
    shortLabel: "Gemini",
    placeholder: "Paste your Gemini key (AIza...)...",
  },
  {
    id: "openai",
    label: "ChatGPT (OpenAI)",
    shortLabel: "ChatGPT",
    placeholder: "Paste your OpenAI key (sk-...)...",
  },
  {
    id: "claude",
    label: "Claude (Anthropic)",
    shortLabel: "Claude",
    placeholder: "Paste your Claude key (sk-ant-...)...",
  },
];

const PROVIDER_STORAGE_KEYS: Record<AiProviderId, string> = {
  gemini: "omega_byok_gemini_api_key",
  openai: "omega_byok_openai_api_key",
  claude: "omega_byok_claude_api_key",
};

const PRIMARY_PROVIDER_STORAGE = "omega_byok_primary_provider";

const PREFERRED_GEMINI_MODELS = [
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.0-flash",
  "gemini-3-flash",
  "gemini-flash-latest",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
];

const PREFERRED_OPENAI_MODELS = ["gpt-4o-mini", "gpt-4.1-mini", "gpt-4o"];

const PREFERRED_CLAUDE_MODELS = [
  "claude-3-5-haiku-latest",
  "claude-sonnet-4-20250514",
  "claude-3-5-sonnet-latest",
];

let cachedWorkingGeminiModel: string | null = null;

export interface AiConfigSummary {
  primary: AiProviderId;
  connected: Record<AiProviderId, boolean>;
  anyConnected: boolean;
}

export interface AiGeneratedLessonResult {
  concept: UserImportConcept;
  suggestedSection: string;
  isNewSection: boolean;
  reason: string;
  providerUsed: AiProviderId;
  providerLabel: string;
  usedFallback: boolean;
}

export interface AiFeynmanFeedback {
  clarityScore: number;
  whatClicked: string;
  missingGap: string;
  followUpQuestion: string;
  miniExplanation?: string;
  gapClosed?: boolean;
  providerUsed?: AiProviderId;
  providerLabel?: string;
  usedFallback?: boolean;
}

export function getProviderLabel(provider: AiProviderId): string {
  return AI_PROVIDERS.find((p) => p.id === provider)?.shortLabel ?? provider;
}

export async function getProviderKey(provider: AiProviderId): Promise<string | null> {
  try {
    const val = await SecureStore.getItemAsync(PROVIDER_STORAGE_KEYS[provider]);
    return val && val.trim().length > 0 ? val.trim() : null;
  } catch {
    return null;
  }
}

export async function saveProviderKey(
  provider: AiProviderId,
  apiKey: string
): Promise<void> {
  if (provider === "gemini") {
    cachedWorkingGeminiModel = null;
  }
  const trimmed = apiKey.trim();
  if (!trimmed) {
    await SecureStore.deleteItemAsync(PROVIDER_STORAGE_KEYS[provider]);
    return;
  }
  await SecureStore.setItemAsync(PROVIDER_STORAGE_KEYS[provider], trimmed);

  // If no other provider is connected yet, automatically promote this one to primary
  const summary = await getAiConfigSummary();
  const connectedCount = Object.values(summary.connected).filter(Boolean).length;
  if (connectedCount === 1) {
    await setPrimaryProvider(provider);
  }
}

export async function clearProviderKey(provider: AiProviderId): Promise<void> {
  if (provider === "gemini") {
    cachedWorkingGeminiModel = null;
  }
  await SecureStore.deleteItemAsync(PROVIDER_STORAGE_KEYS[provider]);
}

export async function getPrimaryProvider(): Promise<AiProviderId> {
  try {
    const stored = await SecureStore.getItemAsync(PRIMARY_PROVIDER_STORAGE);
    if (stored === "gemini" || stored === "openai" || stored === "claude") {
      return stored;
    }
    return "gemini";
  } catch {
    return "gemini";
  }
}

export async function setPrimaryProvider(provider: AiProviderId): Promise<void> {
  await SecureStore.setItemAsync(PRIMARY_PROVIDER_STORAGE, provider);
}

export async function getAllStoredProviderKeys(): Promise<
  Record<AiProviderId, string | null>
> {
  const [gemini, openai, claude] = await Promise.all([
    getProviderKey("gemini"),
    getProviderKey("openai"),
    getProviderKey("claude"),
  ]);
  return { gemini, openai, claude };
}

export async function getAiConfigSummary(): Promise<AiConfigSummary> {
  const [keys, storedPrimary] = await Promise.all([
    getAllStoredProviderKeys(),
    getPrimaryProvider(),
  ]);
  const connected: Record<AiProviderId, boolean> = {
    gemini: Boolean(keys.gemini),
    openai: Boolean(keys.openai),
    claude: Boolean(keys.claude),
  };
  const anyConnected = connected.gemini || connected.openai || connected.claude;
  const order = buildProviderFallbackOrder(storedPrimary, keys);
  const primary = order[0] ?? storedPrimary;
  return { primary, connected, anyConnected };
}

export async function hasAnyAiKey(): Promise<boolean> {
  const summary = await getAiConfigSummary();
  return summary.anyConnected;
}

function rankGeminiModels(available: string[]): string[] {
  const usable = available.filter(
    (name) =>
      name.includes("gemini") &&
      !name.includes("embedding") &&
      !name.includes("tts") &&
      !name.includes("image") &&
      !name.includes("audio") &&
      !name.includes("veo")
  );

  const ordered: string[] = [];
  for (const preferred of PREFERRED_GEMINI_MODELS) {
    if (usable.includes(preferred) && !ordered.includes(preferred)) {
      ordered.push(preferred);
    }
  }

  const remaining = usable
    .filter((name) => !ordered.includes(name))
    .sort((a, b) => {
      const aFlash = a.includes("flash") ? 1 : 0;
      const bFlash = b.includes("flash") ? 1 : 0;
      if (aFlash !== bFlash) return bFlash - aFlash;
      return b.localeCompare(a);
    });

  return [...ordered, ...remaining];
}

async function listRankedGeminiModels(apiKey: string): Promise<string[]> {
  const listUrl = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey.trim())}`;
  const response = await fetch(listUrl);

  if (!response.ok) {
    let detail = "";
    try {
      const errBody = (await response.json()) as { error?: { message?: string } };
      detail = errBody.error?.message ? `: ${errBody.error.message}` : "";
    } catch {}
    throw new Error(`Gemini API key check failed (${response.status})${detail}`);
  }

  const data = (await response.json()) as {
    models?: Array<{
      name?: string;
      supportedGenerationMethods?: string[];
    }>;
  };

  const available = (data.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
    .map((m) => (m.name ?? "").replace(/^models\//, ""))
    .filter((name) => name.length > 0);

  const ranked = rankGeminiModels(available);
  if (ranked.length === 0) {
    throw new Error("No Gemini text-generation models are enabled for this API key.");
  }
  return ranked;
}

async function callGeminiJson(
  prompt: string,
  apiKey: string,
  temperature: number
): Promise<string> {
  const ranked = await listRankedGeminiModels(apiKey);
  const candidates = cachedWorkingGeminiModel
    ? [
        cachedWorkingGeminiModel,
        ...ranked.filter((m) => m !== cachedWorkingGeminiModel),
      ]
    : ranked;

  let lastError = "Gemini request failed.";
  for (const model of candidates.slice(0, 5)) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!response.ok) {
      let detail = "";
      try {
        const errBody = (await response.json()) as { error?: { message?: string } };
        detail = errBody.error?.message ? ` — ${errBody.error.message}` : "";
      } catch {}
      lastError = `failed (${response.status} on ${model})${detail}`;
      if (
        response.status === 404 ||
        response.status === 429 ||
        response.status === 500 ||
        response.status === 502 ||
        response.status === 503 ||
        response.status === 504
      ) {
        if (response.status === 404 && cachedWorkingGeminiModel === model) {
          cachedWorkingGeminiModel = null;
        }
        continue;
      }
      throw new Error(lastError);
    }

    cachedWorkingGeminiModel = model;
    const payload = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) throw new Error("Gemini returned an empty response.");
    return rawText;
  }

  throw new Error(lastError);
}

async function callOpenAiJson(
  prompt: string,
  apiKey: string,
  temperature: number
): Promise<string> {
  let lastError = "ChatGPT request failed.";

  for (const model of PREFERRED_OPENAI_MODELS) {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey.trim()}`,
      },
      body: JSON.stringify({
        model,
        temperature,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "Return ONLY a single valid JSON object matching the user's schema. Never wrap in markdown or prose.",
          },
          { role: "user", content: prompt },
        ],
      }),
    });

    if (!response.ok) {
      let detail = "";
      try {
        const errBody = (await response.json()) as { error?: { message?: string } };
        detail = errBody.error?.message ? ` — ${errBody.error.message}` : "";
      } catch {}
      lastError = `failed (${response.status} on ${model})${detail}`;
      if (
        response.status === 404 ||
        response.status === 429 ||
        response.status === 500 ||
        response.status === 502 ||
        response.status === 503 ||
        response.status === 504
      ) {
        continue;
      }
      throw new Error(lastError);
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawText = payload.choices?.[0]?.message?.content;
    if (!rawText) throw new Error("ChatGPT returned an empty response.");
    return rawText;
  }

  throw new Error(lastError);
}

async function callClaudeJson(
  prompt: string,
  apiKey: string,
  temperature: number
): Promise<string> {
  let lastError = "Claude request failed.";

  for (const model of PREFERRED_CLAUDE_MODELS) {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey.trim(),
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        temperature,
        system:
          "Return ONLY a single valid JSON object matching the user's schema. Never include markdown fences or extra commentary.",
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!response.ok) {
      let detail = "";
      try {
        const errBody = (await response.json()) as { error?: { message?: string } };
        detail = errBody.error?.message ? ` — ${errBody.error.message}` : "";
      } catch {}
      lastError = `failed (${response.status} on ${model})${detail}`;
      if (
        response.status === 404 ||
        response.status === 429 ||
        response.status === 500 ||
        response.status === 502 ||
        response.status === 503 ||
        response.status === 504
      ) {
        continue;
      }
      throw new Error(lastError);
    }

    const payload = (await response.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const rawText = payload.content?.find((c) => c.type === "text")?.text;
    if (!rawText) throw new Error("Claude returned an empty response.");
    return rawText;
  }

  throw new Error(lastError);
}

export async function testProviderConnection(
  provider: AiProviderId,
  apiKey: string
): Promise<string> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    throw new Error(`Enter or save a ${getProviderLabel(provider)} key first.`);
  }

  if (provider === "gemini") {
    const ranked = await listRankedGeminiModels(trimmed);
    cachedWorkingGeminiModel = ranked[0];
    return ranked[0];
  }

  if (provider === "openai") {
    const response = await fetch("https://api.openai.com/v1/models", {
      headers: { Authorization: `Bearer ${trimmed}` },
    });
    if (!response.ok) {
      let detail = "";
      try {
        const errBody = (await response.json()) as { error?: { message?: string } };
        detail = errBody.error?.message ? `: ${errBody.error.message}` : "";
      } catch {}
      throw new Error(`ChatGPT key check failed (${response.status})${detail}`);
    }
    return PREFERRED_OPENAI_MODELS[0];
  }

  const response = await fetch("https://api.anthropic.com/v1/models", {
    headers: {
      "x-api-key": trimmed,
      "anthropic-version": "2023-06-01",
    },
  });
  if (!response.ok) {
    let detail = "";
    try {
      const errBody = (await response.json()) as { error?: { message?: string } };
      detail = errBody.error?.message ? `: ${errBody.error.message}` : "";
    } catch {}
    throw new Error(`Claude key check failed (${response.status})${detail}`);
  }
  return PREFERRED_CLAUDE_MODELS[0];
}

async function runJsonPromptWithFallback(
  prompt: string,
  temperature: number
): Promise<{
  rawText: string;
  provider: AiProviderId;
  providerLabel: string;
  usedFallback: boolean;
}> {
  const [keys, primary] = await Promise.all([
    getAllStoredProviderKeys(),
    getPrimaryProvider(),
  ]);
  const order = buildProviderFallbackOrder(primary, keys);

  if (order.length === 0) {
    throw new Error(
      "Connect at least one AI key (Gemini, ChatGPT, or Claude) in AI Settings first."
    );
  }

  const errors: string[] = [];

  for (let i = 0; i < order.length; i++) {
    const provider = order[i];
    const apiKey = keys[provider];
    if (!apiKey) continue;

    try {
      const rawText =
        provider === "gemini"
          ? await callGeminiJson(prompt, apiKey, temperature)
          : provider === "openai"
            ? await callOpenAiJson(prompt, apiKey, temperature)
            : await callClaudeJson(prompt, apiKey, temperature);

      return {
        rawText,
        provider,
        providerLabel: getProviderLabel(provider),
        usedFallback: i > 0,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Request failed";
      errors.push(`${getProviderLabel(provider)}: ${msg}`);
    }
  }

  throw new Error(
    errors.length > 1
      ? `All connected AI agents failed:\n${errors.join("\n")}`
      : (errors[0] ?? "AI request failed.")
  );
}

export async function generateLessonWithAi(
  rawNotes: string,
  existingSections: string[],
  mode: AiConversionMode = "enhance"
): Promise<AiGeneratedLessonResult> {
  const prompt = `${buildLessonPromptTemplate(existingSections, mode)}\n${rawNotes.trim()}`;
  const { rawText, provider, providerLabel, usedFallback } =
    await runJsonPromptWithFallback(prompt, mode === "exact" ? 0.1 : 0.25);

  const extracted = extractJsonObject(rawText);
  const decoded: unknown = JSON.parse(extracted);
  const concept = normalizeFlexibleLessonJson(decoded);

  const normalizedExisting = new Set(
    existingSections.map((s) => s.trim().toLowerCase())
  );
  const isNewSection = !normalizedExisting.has(
    concept.category.trim().toLowerCase()
  );

  return {
    concept,
    suggestedSection: concept.category,
    isNewSection,
    reason:
      concept.sectionReason ??
      (isNewSection
        ? `Suggested new section "${concept.category}" for this topic.`
        : `Fits existing section "${concept.category}".`),
    providerUsed: provider,
    providerLabel,
    usedFallback,
  };
}

export async function spotFeynmanGapsWithAi(params: {
  conceptTitle: string;
  referenceSummary: string;
  userExplanation: string;
}): Promise<AiFeynmanFeedback> {
  const prompt = `You are a friendly, curious beginner testing a student's Feynman Technique explanation.
Concept: ${params.conceptTitle}
Reference truth: ${params.referenceSummary}
Student's explanation: ${params.userExplanation}

If the student says they don't know or scores 1-2, DO NOT just scold them—give a warm 1-2 sentence plain-English "miniExplanation" teaching the exact missing concept so they can try explaining it again.

Return ONLY a compact JSON object (no markdown fences):
{
  "clarityScore": 1-5 integer,
  "whatClicked": "1 short sentence praising what they got right (or encouraging them if they said I don't know).",
  "missingGap": "1-2 short sentences spotting any blind spot, inaccuracy, or unexplained jargon.",
  "miniExplanation": "Required if clarityScore <= 2: 1-2 crisp plain-English sentences teaching the missing concept directly. Otherwise empty string.",
  "followUpQuestion": "1 curious beginner 'why/how' question targeting their weakest gap."
}`;

  const { rawText, provider, providerLabel, usedFallback } =
    await runJsonPromptWithFallback(prompt, 0.2);

  const parsed = JSON.parse(extractJsonObject(rawText)) as Partial<AiFeynmanFeedback>;
  const score = Math.max(1, Math.min(5, Number(parsed.clarityScore ?? 3)));
  const mini =
    typeof parsed.miniExplanation === "string" && parsed.miniExplanation.trim().length > 0
      ? parsed.miniExplanation.trim()
      : score <= 2
        ? params.referenceSummary
        : undefined;

  return {
    clarityScore: score,
    whatClicked: String(parsed.whatClicked ?? "You captured the core idea."),
    missingGap: String(parsed.missingGap ?? "Try adding one concrete example."),
    miniExplanation: mini,
    followUpQuestion: String(
      parsed.followUpQuestion ?? "How would you explain why this matters in practice?"
    ),
    gapClosed: score >= 5,
    providerUsed: provider,
    providerLabel,
    usedFallback,
  };
}

export async function evaluateFeynmanFollowUpWithAi(params: {
  conceptTitle: string;
  referenceSummary: string;
  previousExplanation: string;
  followUpQuestion: string;
  userFollowUpAnswer: string;
}): Promise<AiFeynmanFeedback> {
  const prompt = `You are a friendly, curious beginner verifying if a student closed the gap in their Feynman explanation.
Concept: ${params.conceptTitle}
Reference truth: ${params.referenceSummary}
Original explanation: ${params.previousExplanation}
Your follow-up question: ${params.followUpQuestion}
Student's follow-up answer: ${params.userFollowUpAnswer}

If the student says "I don't know" or scores <= 2, include a crisp 1-2 sentence plain-English "miniExplanation" teaching the exact answer so they actually learn it.

Return ONLY a compact JSON object (no markdown fences):
{
  "clarityScore": 1-5 integer,
  "gapClosed": true or false,
  "whatClicked": "1 short sentence confirming what they nailed (or encouraging them if they don't know yet).",
  "missingGap": "1 short sentence if a gap remains, or 'None — explanation is crystal clear.'",
  "miniExplanation": "Required if clarityScore <= 2: 1-2 plain sentences teaching the answer. Otherwise empty string.",
  "followUpQuestion": "If gapClosed is false and clarityScore >= 3, 1 short follow-up question; otherwise empty string."
}`;

  const { rawText, provider, providerLabel, usedFallback } =
    await runJsonPromptWithFallback(prompt, 0.2);

  const parsed = JSON.parse(extractJsonObject(rawText)) as Partial<AiFeynmanFeedback>;
  const score = Math.max(1, Math.min(5, Number(parsed.clarityScore ?? 4)));
  const closed = Boolean(parsed.gapClosed) || score >= 5;
  const mini =
    typeof parsed.miniExplanation === "string" && parsed.miniExplanation.trim().length > 0
      ? parsed.miniExplanation.trim()
      : score <= 2
        ? params.referenceSummary
        : undefined;

  return {
    clarityScore: score,
    gapClosed: closed,
    whatClicked: String(parsed.whatClicked ?? "Great follow-up answer."),
    missingGap: String(
      parsed.missingGap ?? (closed ? "None — explanation is crystal clear." : "Almost there.")
    ),
    miniExplanation: mini,
    followUpQuestion: closed ? "" : String(parsed.followUpQuestion ?? ""),
    providerUsed: provider,
    providerLabel,
    usedFallback,
  };
}
