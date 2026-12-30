import * as SecureStore from "expo-secure-store";
import {
  buildLessonPromptTemplate,
  buildLessonSeriesPromptTemplate,
  extractJsonObject,
  extractJsonPayload,
  normalizeFlexibleLessonJson,
  normalizeFlexibleSeriesJson,
  type AiConversionMode,
  type Concept,
  type SeriesPartCount,
  type UserImportConcept,
  type UserImportSeries,
} from "@/schemas/lesson";
import {
  buildFolderQuizPrompt,
  parseFolderQuizJson,
  type FolderQuizMode,
  type FolderQuizQuestion,
} from "@/services/folderQuizService";

import {
  buildProviderFallbackOrder,
  type AiProviderId,
} from "@/services/aiProviderOrder";
import { classifyAiNetworkError } from "@/services/feynmanEngine";
import {
  sanitizeJourneyEdges,
  type JourneyEdge,
} from "@/services/journeyGraph";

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
  {
    id: "openrouter",
    label: "OpenRouter",
    shortLabel: "OpenRouter",
    placeholder: "Paste your OpenRouter key (sk-or-...)...",
  },
];

const PROVIDER_STORAGE_KEYS: Record<AiProviderId, string> = {
  gemini: "omega_byok_gemini_api_key",
  openai: "omega_byok_openai_api_key",
  claude: "omega_byok_claude_api_key",
  openrouter: "omega_byok_openrouter_api_key",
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

const PREFERRED_OPENROUTER_MODELS = [
  "baidu/ernie-5.5-flash-preview:free",
  "nvidia/nemotron-3.5-super-vl:free",
  "nvidia/nemotron-3-ultra-550b-a55b:free",
];

let cachedWorkingGeminiModel: string | null = null;
const deadGeminiModels = new Set<string>();
let cachedWorkingOpenRouterModel: string | null = null;
let cachedKeys: Record<AiProviderId, string | null> | null = null;
let cachedPrimary: AiProviderId | null = null;

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 18000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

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
  cachedKeys = null;
  if (provider === "gemini") cachedWorkingGeminiModel = null;
  if (provider === "openrouter") cachedWorkingOpenRouterModel = null;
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
  cachedKeys = null;
  if (provider === "gemini") cachedWorkingGeminiModel = null;
  if (provider === "openrouter") cachedWorkingOpenRouterModel = null;
  await SecureStore.deleteItemAsync(PROVIDER_STORAGE_KEYS[provider]);
}

export async function getPrimaryProvider(): Promise<AiProviderId> {
  if (cachedPrimary) return cachedPrimary;
  try {
    const stored = await SecureStore.getItemAsync(PRIMARY_PROVIDER_STORAGE);
    if (
      stored === "gemini" ||
      stored === "openai" ||
      stored === "claude" ||
      stored === "openrouter"
    ) {
      cachedPrimary = stored;
      return stored;
    }
    return "gemini";
  } catch {
    return "gemini";
  }
}

export async function setPrimaryProvider(provider: AiProviderId): Promise<void> {
  cachedPrimary = provider;
  await SecureStore.setItemAsync(PRIMARY_PROVIDER_STORAGE, provider);
}

export async function getAllStoredProviderKeys(): Promise<
  Record<AiProviderId, string | null>
> {
  if (cachedKeys) return cachedKeys;
  const [gemini, openai, claude, openrouter] = await Promise.all([
    getProviderKey("gemini"),
    getProviderKey("openai"),
    getProviderKey("claude"),
    getProviderKey("openrouter"),
  ]);
  cachedKeys = { gemini, openai, claude, openrouter };
  return cachedKeys;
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
    openrouter: Boolean(keys.openrouter),
  };
  const anyConnected =
    connected.gemini ||
    connected.openai ||
    connected.claude ||
    connected.openrouter;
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

const MIN_RETRY_BUDGET_MS = 1500;

function getRemainingBudgetMs(deadlineMs: number): number {
  return deadlineMs - Date.now();
}

async function listRankedGeminiModels(
  apiKey: string,
  timeoutMs = 12000
): Promise<string[]> {
  const listUrl = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey.trim())}`;
  const response = await fetchWithTimeout(listUrl, {}, timeoutMs);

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
  temperature: number,
  deadlineMs: number
): Promise<string> {
  // Fast path: if we already have a working model cached, try it immediately
  // without paying an extra /v1beta/models round-trip.
  const tryModel = async (
    model: string
  ): Promise<
    { ok: true; text: string } | { ok: false; retryable: boolean; error: string }
  > => {
    const remaining = getRemainingBudgetMs(deadlineMs);
    if (remaining < MIN_RETRY_BUDGET_MS) {
      return {
        ok: false,
        retryable: false,
        error: "Request timed out due to slow internet.",
      };
    }
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
    let response: Response;
    try {
      response = await fetchWithTimeout(
        endpoint,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature,
              responseMimeType: "application/json",
            },
          }),
        },
        remaining
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "Network error";
      const kind = classifyAiNetworkError(message);
      return {
        ok: false,
        // Never retry other models when completely offline or out of time budget
        retryable: kind === null,
        error: message,
      };
    }

    if (!response.ok) {
      let detail = "";
      try {
        const errBody = (await response.json()) as { error?: { message?: string } };
        detail = errBody.error?.message ? ` — ${errBody.error.message}` : "";
      } catch {}
      const retryable =
        response.status === 404 ||
        response.status === 429 ||
        response.status === 500 ||
        response.status === 502 ||
        response.status === 503 ||
        response.status === 504;
      return {
        ok: false,
        retryable,
        error: `failed (${response.status} on ${model})${detail}`,
      };
    }

    const payload = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return { ok: false, retryable: true, error: "Gemini returned an empty response." };
    }
    return { ok: true, text: rawText };
  };

  let lastError = "Gemini request failed.";
  const tried = new Set<string>();

  if (cachedWorkingGeminiModel && !deadGeminiModels.has(cachedWorkingGeminiModel)) {
    tried.add(cachedWorkingGeminiModel);
    const fast = await tryModel(cachedWorkingGeminiModel);
    if (fast.ok) return fast.text;
    lastError = fast.error;
    if (fast.error.includes("(404 ")) {
      deadGeminiModels.add(cachedWorkingGeminiModel);
    }
    if (!fast.retryable) throw new Error(lastError);
    cachedWorkingGeminiModel = null;
  }

  const listBudget = getRemainingBudgetMs(deadlineMs);
  if (listBudget < MIN_RETRY_BUDGET_MS) {
    throw new Error(lastError);
  }
  const ranked = await listRankedGeminiModels(apiKey, listBudget);
  for (const model of ranked.slice(0, 8)) {
    if (tried.has(model) || deadGeminiModels.has(model)) continue;
    if (getRemainingBudgetMs(deadlineMs) < MIN_RETRY_BUDGET_MS) break;
    tried.add(model);
    const res = await tryModel(model);
    if (res.ok) {
      cachedWorkingGeminiModel = model;
      return res.text;
    }
    lastError = res.error;
    if (res.error.includes("(404 ")) {
      deadGeminiModels.add(model);
    }
    if (!res.retryable) throw new Error(lastError);
  }

  throw new Error(lastError);
}

async function callOpenAiJson(
  prompt: string,
  apiKey: string,
  temperature: number,
  deadlineMs: number
): Promise<string> {
  let lastError = "ChatGPT request failed.";

  for (const model of PREFERRED_OPENAI_MODELS) {
    const remaining = getRemainingBudgetMs(deadlineMs);
    if (remaining < MIN_RETRY_BUDGET_MS) {
      throw new Error("Request timed out due to slow internet.");
    }
    const response = await fetchWithTimeout(
      "https://api.openai.com/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey.trim()}`,
        },
        body: JSON.stringify({
          model,
          temperature,
          messages: [
            {
              role: "system",
              content:
                "Return ONLY a single valid JSON object matching the user's schema. Never wrap in markdown or prose.",
            },
            { role: "user", content: prompt },
          ],
        }),
      },
      remaining
    );

    if (!response.ok) {
      let detail = "";
      try {
        const errBody = (await response.json()) as { error?: { message?: string } };
        detail = errBody.error?.message ? ` — ${errBody.error.message}` : "";
      } catch {}
      lastError = `failed (${response.status} on ${model})${detail}`;
      if (
        response.status === 400 ||
        response.status === 402 ||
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
  temperature: number,
  deadlineMs: number
): Promise<string> {
  let lastError = "Claude request failed.";

  for (const model of PREFERRED_CLAUDE_MODELS) {
    const remaining = getRemainingBudgetMs(deadlineMs);
    if (remaining < MIN_RETRY_BUDGET_MS) {
      throw new Error("Request timed out due to slow internet.");
    }
    const response = await fetchWithTimeout(
      "https://api.anthropic.com/v1/messages",
      {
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
      },
      remaining
    );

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

async function callOpenRouterJson(
  prompt: string,
  apiKey: string,
  temperature: number,
  deadlineMs: number
): Promise<string> {
  let lastError = "OpenRouter request failed.";
  const candidates = cachedWorkingOpenRouterModel
    ? [
        cachedWorkingOpenRouterModel,
        ...PREFERRED_OPENROUTER_MODELS.filter(
          (m) => m !== cachedWorkingOpenRouterModel
        ),
      ]
    : PREFERRED_OPENROUTER_MODELS;

  for (const model of candidates) {
    if (!model.endsWith(":free")) continue;
    const remaining = getRemainingBudgetMs(deadlineMs);
    if (remaining < MIN_RETRY_BUDGET_MS) {
      throw new Error("Request timed out due to slow internet.");
    }
    let response: Response;
    try {
      response = await fetchWithTimeout(
        "https://openrouter.ai/api/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey.trim()}`,
            "HTTP-Referer": "https://afaiu.app",
            "X-Title": "AFAIU",
          },
          body: JSON.stringify({
            model,
            temperature,
            messages: [
              {
                role: "system",
                content:
                  "Return ONLY a single valid JSON object matching the user's schema. Never wrap in markdown or prose.",
              },
              { role: "user", content: prompt },
            ],
          }),
        },
        remaining
      );
    } catch (err) {
      lastError = err instanceof Error ? err.message : "OpenRouter timed out";
      if (cachedWorkingOpenRouterModel === model) {
        cachedWorkingOpenRouterModel = null;
      }
      // Do not keep trying other models when completely offline or out of time budget
      if (classifyAiNetworkError(lastError) !== null) {
        throw new Error(lastError);
      }
      continue;
    }

    if (!response.ok) {
      let detail = "";
      try {
        const errBody = (await response.json()) as { error?: { message?: string } };
        detail = errBody.error?.message ? ` — ${errBody.error.message}` : "";
      } catch {}
      lastError = `failed (${response.status} on ${model})${detail}`;
      if (
        response.status === 400 ||
        response.status === 402 ||
        response.status === 404 ||
        response.status === 429 ||
        response.status === 500 ||
        response.status === 502 ||
        response.status === 503 ||
        response.status === 504
      ) {
        if (cachedWorkingOpenRouterModel === model) {
          cachedWorkingOpenRouterModel = null;
        }
        continue;
      }
      throw new Error(lastError);
    }

    cachedWorkingOpenRouterModel = model;
    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawText = payload.choices?.[0]?.message?.content;
    if (!rawText) throw new Error("OpenRouter returned an empty response.");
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

  if (provider === "openrouter") {
    const response = await fetch("https://openrouter.ai/api/v1/auth/key", {
      headers: { Authorization: `Bearer ${trimmed}` },
    });
    if (!response.ok) {
      let detail = "";
      try {
        const errBody = (await response.json()) as { error?: { message?: string } };
        detail = errBody.error?.message ? `: ${errBody.error.message}` : "";
      } catch {}
      throw new Error(`OpenRouter key check failed (${response.status})${detail}`);
    }
    return PREFERRED_OPENROUTER_MODELS[0];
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

export function formatFriendlyAiError(
  providerLabel: string,
  rawMessage: string
): string {
  const lower = rawMessage.toLowerCase();
  if (
    lower.includes("429") ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("rate-limit") ||
    lower.includes("resource_exhausted")
  ) {
    return `${providerLabel}: Free quota limit reached for now. Try again later, switch primary AI in Settings, or use Copy Prompt.`;
  }
  if (
    lower.includes("401") ||
    lower.includes("403") ||
    lower.includes("api key") ||
    lower.includes("unauthorized") ||
    lower.includes("invalid_api_key")
  ) {
    return `${providerLabel}: API key looks invalid or expired. Check your key in Settings.`;
  }
  if (lower.includes("404") || lower.includes("no longer available")) {
    return `${providerLabel}: Model is currently unavailable. Try another AI provider in Settings or use Copy Prompt.`;
  }
  const netKind = classifyAiNetworkError(rawMessage);
  if (netKind === "offline") {
    return `${providerLabel}: No internet connection. Check your Wi-Fi or mobile data and try again.`;
  }
  if (netKind === "timeout") {
    return `${providerLabel}: Slow internet connection — request timed out. Try again when your signal is stronger.`;
  }
  const cleaned = rawMessage
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\*[\s\S]*$/m, "")
    .replace(/\s+/g, " ")
    .trim();
  const short = cleaned.length > 140 ? `${cleaned.slice(0, 137)}...` : cleaned;
  return `${providerLabel}: ${short || "Request failed. Please try again."}`;
}

async function runJsonPromptWithFallback(
  prompt: string,
  temperature: number,
  timeoutMs = 18000,
  context: "default" | "feynman" = "default"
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
      "Connect at least one AI key (Gemini, ChatGPT, Claude, or OpenRouter) in AI Settings first."
    );
  }

  const deadlineMs = Date.now() + timeoutMs;
  const errors: string[] = [];

  for (let i = 0; i < order.length; i++) {
    const provider = order[i];
    const apiKey = keys[provider];
    if (!apiKey) continue;

    if (getRemainingBudgetMs(deadlineMs) < MIN_RETRY_BUDGET_MS) {
      throw new Error(
        context === "feynman"
          ? "Slow internet connection — AI check timed out. Try again when your signal is stronger, or continue offline and review later in History."
          : "Slow internet connection — request timed out. Try again when your signal is stronger."
      );
    }

    try {
      const rawText =
        provider === "gemini"
          ? await callGeminiJson(prompt, apiKey, temperature, deadlineMs)
          : provider === "openai"
            ? await callOpenAiJson(prompt, apiKey, temperature, deadlineMs)
            : provider === "openrouter"
              ? await callOpenRouterJson(prompt, apiKey, temperature, deadlineMs)
              : await callClaudeJson(prompt, apiKey, temperature, deadlineMs);

      return {
        rawText,
        provider,
        providerLabel: getProviderLabel(provider),
        usedFallback: i > 0,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Request failed";
      const netKind = classifyAiNetworkError(msg);
      if (netKind === "offline") {
        throw new Error(
          context === "feynman"
            ? "No internet connection — no AI review or follow-up right now. Your answer is safe; retry when online or finish offline and inspect later in History."
            : "No internet connection. Check your Wi-Fi or mobile data and try again."
        );
      }
      if (netKind === "timeout") {
        throw new Error(
          context === "feynman"
            ? "Slow internet connection — AI check timed out. Try again when your signal is stronger, or continue offline and review later in History."
            : "Slow internet connection — request timed out. Try again when your signal is stronger."
        );
      }
      errors.push(formatFriendlyAiError(getProviderLabel(provider), msg));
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
  const prompt = buildLessonPromptTemplate(existingSections, mode, rawNotes);
  const { rawText, provider, providerLabel, usedFallback } =
    await runJsonPromptWithFallback(prompt, mode === "exact" ? 0.1 : 0.25, 28000);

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
  userImplementation?: string;
}): Promise<AiFeynmanFeedback> {
  const implLine = params.userImplementation?.trim()
    ? `\nStudent's implementation answer: ${params.userImplementation.trim()}`
    : `\nStudent's implementation answer: Not applicable / conceptual topic.`;

  const prompt = `You are a friendly, curious beginner testing a student's Feynman Technique explanation.
Concept: ${params.conceptTitle}
Reference lesson digest:
${params.referenceSummary}

Student's explanation: ${params.userExplanation}${implLine}

Evaluate both the conceptual explanation and (if provided) how they implement it in practice.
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
    await runJsonPromptWithFallback(prompt, 0.2, 15000, "feynman");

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
  userImplementation?: string;
  followUpQuestion: string;
  userFollowUpAnswer: string;
}): Promise<AiFeynmanFeedback> {
  const implLine = params.userImplementation?.trim()
    ? `\nOriginal implementation answer: ${params.userImplementation.trim()}`
    : "";

  const prompt = `You are a friendly, curious beginner verifying if a student closed the gap in their Feynman explanation.
Concept: ${params.conceptTitle}
Reference lesson digest:
${params.referenceSummary}

Original explanation: ${params.previousExplanation}${implLine}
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
    await runJsonPromptWithFallback(prompt, 0.2, 15000, "feynman");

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

export async function generateJourneyGraphWithAi(params: {
  scopeLabel: string;
  existingEdges?: JourneyEdge[];
  concepts: Array<{
    id: string;
    title: string;
    category: string;
    tagline: string;
  }>;
}): Promise<{
  edges: JourneyEdge[];
  providerLabel: string;
  usedFallback: boolean;
}> {
  // Map long UUIDs -> short "0", "1", "2" tokens so AI output is ~5x smaller & faster
  const idToShort = new Map<string, string>();
  const shortToId = new Map<string, string>();
  params.concepts.forEach((c, idx) => {
    const s = String(idx);
    idToShort.set(c.id, s);
    shortToId.set(s, c.id);
  });

  const listText = params.concepts
    .map((c, idx) => `${idx}: ${c.title} [${c.category}] — ${c.tagline}`)
    .join("\n");

  const compactExisting = (params.existingEdges ?? [])
    .map((e) => {
      const f = idToShort.get(e.from);
      const t = idToShort.get(e.to);
      return f && t ? [f, t] : null;
    })
    .filter((pair): pair is [string, string] => pair !== null);

  const existingSection =
    compactExisting.length > 0
      ? `\nExisting edges (keep stable, only wire new nodes): ${JSON.stringify(compactExisting)}\n`
      : "";

  const prompt = `Organize these "${params.scopeLabel}" concepts into a prerequisite DAG (tree, fan-in, fan-out, or parallel tracks).
Concepts:
${listText}
${existingSection}
Return ONLY compact JSON using the numeric IDs above (no cycles, max 2 parents per node):
{"edges":[["0","1"],["1","2"]]}`;

  const { rawText, providerLabel, usedFallback } =
    await runJsonPromptWithFallback(prompt, 0);

  const parsed = JSON.parse(extractJsonObject(rawText)) as {
    edges?: Array<unknown>;
  };

  const expanded: Array<{ from?: unknown; to?: unknown; label?: unknown }> = [];
  if (Array.isArray(parsed.edges)) {
    for (const item of parsed.edges) {
      if (Array.isArray(item) && item.length >= 2) {
        expanded.push({
          from: shortToId.get(String(item[0])) ?? String(item[0]),
          to: shortToId.get(String(item[1])) ?? String(item[1]),
        });
      } else if (item && typeof item === "object") {
        const rec = item as { from?: unknown; to?: unknown; label?: unknown };
        expanded.push({
          from: shortToId.get(String(rec.from)) ?? rec.from,
          to: shortToId.get(String(rec.to)) ?? rec.to,
          label: rec.label,
        });
      }
    }
  }

  const validIds = new Set(params.concepts.map((c) => c.id));
  const edges = sanitizeJourneyEdges(expanded, validIds);

  return { edges, providerLabel, usedFallback };
}

export function buildRedoLessonPrompt(params: {
  currentLesson: {
    title: string;
    category: string;
    tagline: string;
    blocks: unknown[];
  };
  instruction: string;
  existingSections: string[];
  mode?: AiConversionMode;
}): string {
  const mode = params.mode ?? "enhance";
  const schemaGuide = buildLessonPromptTemplate(params.existingSections, mode);
  return `${schemaGuide}

You are REDOING an EXISTING lesson using the style mode above because the user wants a better explanation.
Keep the same topic, accurate facts, and category ("${params.currentLesson.category}") unless the user asks otherwise.
Remember: flow_diagram nodes MUST use {"id","label","sublabel"} (never title/detail).

CURRENT LESSON JSON:
${JSON.stringify(params.currentLesson)}

USER INSTRUCTIONS:
${params.instruction.trim() || "Redo this lesson cleanly following the selected Lesson Style Blueprint above."}

Return ONLY the updated single JSON object inside a \`\`\`json code block matching the exact schema:`;
}

export async function refineLessonWithAi(params: {
  currentLesson: {
    title: string;
    category: string;
    tagline: string;
    blocks: unknown[];
  };
  instruction: string;
  existingSections: string[];
  mode?: AiConversionMode;
}): Promise<{
  concept: UserImportConcept;
  providerLabel: string;
  usedFallback: boolean;
}> {
  const prompt = buildRedoLessonPrompt(params);

  const { rawText, providerLabel, usedFallback } =
    await runJsonPromptWithFallback(prompt, params.mode === "exact" ? 0.1 : 0.25);

  const decoded: unknown = JSON.parse(extractJsonObject(rawText));
  const concept = normalizeFlexibleLessonJson(decoded);
  return { concept, providerLabel, usedFallback };
}

export async function generateFolderQuizWithAi(params: {
  folderName: string;
  concepts: Concept[];
  difficultyMode: FolderQuizMode;
  count: number;
}): Promise<{
  title: string;
  questions: FolderQuizQuestion[];
  providerLabel: string;
  usedFallback: boolean;
}> {
  const prompt = buildFolderQuizPrompt(params);
  const { rawText, providerLabel, usedFallback } =
    await runJsonPromptWithFallback(prompt, 0.25, 32000);
  const parsed = parseFolderQuizJson(rawText, params.concepts);
  return {
    title: parsed.title,
    questions: parsed.questions,
    providerLabel,
    usedFallback,
  };
}

export interface AiGeneratedSeriesResult {
  series: UserImportSeries;
  providerLabel: string;
  usedFallback: boolean;
  isNewSection: boolean;
}

export async function generateLessonSeriesWithAi(
  rawNotes: string,
  existingSections: string[],
  mode: AiConversionMode = "enhance",
  partCount: SeriesPartCount = "auto"
): Promise<AiGeneratedSeriesResult> {
  const prompt = buildLessonSeriesPromptTemplate(
    existingSections,
    mode,
    partCount,
    rawNotes
  );
  const { rawText, providerLabel, usedFallback } =
    await runJsonPromptWithFallback(prompt, mode === "exact" ? 0.1 : 0.25, 42000);

  const decoded: unknown = JSON.parse(extractJsonPayload(rawText));
  const series = normalizeFlexibleSeriesJson(decoded);
  const matchedSection = existingSections.find(
    (s) => s.toLowerCase() === series.category.toLowerCase()
  );

  return {
    series: matchedSection ? { ...series, category: matchedSection } : series,
    providerLabel,
    usedFallback,
    isNewSection: !matchedSection,
  };
}

export async function splitExistingLessonWithAi(params: {
  currentLesson: {
    title: string;
    category: string;
    tagline: string;
    blocks: unknown[];
  };
  existingSections: string[];
  mode?: AiConversionMode;
  partCount?: SeriesPartCount;
  instruction?: string;
}): Promise<AiGeneratedSeriesResult> {
  const mode = params.mode ?? "enhance";
  const partCount = params.partCount ?? "auto";
  const basePrompt = buildLessonSeriesPromptTemplate(
    params.existingSections,
    mode,
    partCount
  );
  const prompt = `${basePrompt}

You are SPLITTING an EXISTING giant lesson into smaller progressive Feynman-sized parts.
Preserve 100% of the accurate concepts, commands, examples, and pitfalls across the combined series.
Keep category as "${params.currentLesson.category}" unless the user explicitly asks to move it.

USER INSTRUCTIONS:
${params.instruction?.trim() || "Break this into crisp, logical parts where each part teaches one recallable idea."}

CURRENT LESSON JSON:
${JSON.stringify(params.currentLesson)}`;

  const { rawText, providerLabel, usedFallback } =
    await runJsonPromptWithFallback(prompt, mode === "exact" ? 0.1 : 0.25, 42000);

  const decoded: unknown = JSON.parse(extractJsonPayload(rawText));
  const series = normalizeFlexibleSeriesJson(decoded);
  const matchedSection = params.existingSections.find(
    (s) => s.toLowerCase() === series.category.toLowerCase()
  );

  return {
    series: matchedSection ? { ...series, category: matchedSection } : series,
    providerLabel,
    usedFallback,
    isNewSection: !matchedSection,
  };
}
