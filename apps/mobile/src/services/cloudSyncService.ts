import * as SecureStore from "expo-secure-store";
import {
  applySyncSnapshot,
  exportSyncSnapshot,
  type SyncSnapshotPayload,
} from "@/db/conceptRepository";

const ACCESS_TOKEN_KEY = "afaiu_cloud_access_token";
const REFRESH_TOKEN_KEY = "afaiu_cloud_refresh_token";
const USER_EMAIL_KEY = "afaiu_cloud_user_email";
const LAST_SYNCED_KEY = "afaiu_cloud_last_synced_at";

const DEFAULT_API_URL = "https://afaiu-api.onrender.com";

export interface CloudSessionState {
  signedIn: boolean;
  email: string | null;
  lastSyncedAt: string | null;
  serverUrl: string;
}

interface AuthResponse {
  access_token: string;
  refresh_token: string;
  user: { id: string; email: string; created_at: string };
}

interface SyncApiResponse extends SyncSnapshotPayload {
  server_time: string;
  stats: {
    sections_merged: number;
    concepts_merged: number;
    progress_merged: number;
    graphs_merged: number;
  };
}

export function getCloudServerUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  const base = configured && configured.length > 0 ? configured : DEFAULT_API_URL;
  return base.replace(/\/+$/, "");
}

export async function getCloudSession(): Promise<CloudSessionState> {
  const [accessToken, email, lastSyncedAt] = await Promise.all([
    SecureStore.getItemAsync(ACCESS_TOKEN_KEY).catch(() => null),
    SecureStore.getItemAsync(USER_EMAIL_KEY).catch(() => null),
    SecureStore.getItemAsync(LAST_SYNCED_KEY).catch(() => null),
  ]);
  return {
    signedIn: Boolean(accessToken && email),
    email,
    lastSyncedAt,
    serverUrl: getCloudServerUrl(),
  };
}

async function persistAuth(data: AuthResponse): Promise<void> {
  await Promise.all([
    SecureStore.setItemAsync(ACCESS_TOKEN_KEY, data.access_token),
    SecureStore.setItemAsync(REFRESH_TOKEN_KEY, data.refresh_token),
    SecureStore.setItemAsync(USER_EMAIL_KEY, data.user.email),
  ]);
}

export async function signOutCloudAccount(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
    SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
    SecureStore.deleteItemAsync(USER_EMAIL_KEY),
    SecureStore.deleteItemAsync(LAST_SYNCED_KEY),
  ]);
}

async function extractApiError(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as {
      detail?: string | Array<{ msg?: string }>;
    };
    if (typeof body.detail === "string" && body.detail.trim()) {
      return body.detail;
    }
    if (Array.isArray(body.detail) && body.detail[0]?.msg) {
      return body.detail[0].msg.replace(/^Value error,\s*/i, "");
    }
  } catch {}
  return `${fallback} (${response.status})`;
}

async function fetchWithColdStartNotice(
  url: string,
  init: RequestInit,
  onStatus?: (msg: string) => void
): Promise<Response> {
  const controller = new AbortController();
  const coldStartTimer = setTimeout(() => {
    onStatus?.("Waking up server (free-tier cold start)...");
  }, 4000);
  const timeoutTimer = setTimeout(() => controller.abort(), 65000);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Server took too long to wake up. Please tap Sync Now again.");
    }
    throw err;
  } finally {
    clearTimeout(coldStartTimer);
    clearTimeout(timeoutTimer);
  }
}

async function refreshAccessToken(onStatus?: (msg: string) => void): Promise<string> {
  const refreshToken = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  if (!refreshToken) {
    throw new Error("Session expired. Please sign in again.");
  }

  const res = await fetchWithColdStartNotice(
    `${getCloudServerUrl()}/auth/refresh`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    },
    onStatus
  );

  if (!res.ok) {
    await signOutCloudAccount();
    throw new Error("Session expired. Please sign in again.");
  }

  const data = (await res.json()) as AuthResponse;
  await persistAuth(data);
  return data.access_token;
}

export async function registerCloudAccount(
  email: string,
  password: string,
  onStatus?: (msg: string) => void
): Promise<CloudSessionState> {
  onStatus?.("Creating account...");
  const res = await fetchWithColdStartNotice(
    `${getCloudServerUrl()}/auth/register`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    },
    onStatus
  );

  if (!res.ok) {
    throw new Error(await extractApiError(res, "Registration failed"));
  }

  const data = (await res.json()) as AuthResponse;
  await persistAuth(data);
  await syncNow(onStatus);
  return getCloudSession();
}

export async function loginCloudAccount(
  email: string,
  password: string,
  onStatus?: (msg: string) => void
): Promise<CloudSessionState> {
  onStatus?.("Signing in...");
  const res = await fetchWithColdStartNotice(
    `${getCloudServerUrl()}/auth/login`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    },
    onStatus
  );

  if (!res.ok) {
    throw new Error(await extractApiError(res, "Sign in failed"));
  }

  const data = (await res.json()) as AuthResponse;
  await persistAuth(data);
  await syncNow(onStatus);
  return getCloudSession();
}

export async function syncNow(
  onStatus?: (msg: string) => void
): Promise<{ syncedAt: string; sectionsCount: number; conceptsCount: number }> {
  let token = await SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
  if (!token) {
    throw new Error("Sign in first to sync your library.");
  }

  onStatus?.("Syncing with cloud...");
  const localSnapshot = await exportSyncSnapshot();
  const endpoint = `${getCloudServerUrl()}/sync`;

  let res = await fetchWithColdStartNotice(
    endpoint,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(localSnapshot),
    },
    onStatus
  );

  if (res.status === 401) {
    token = await refreshAccessToken(onStatus);
    res = await fetchWithColdStartNotice(
      endpoint,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(localSnapshot),
      },
      onStatus
    );
  }

  if (!res.ok) {
    throw new Error(await extractApiError(res, "Cloud sync failed"));
  }

  const serverData = (await res.json()) as SyncApiResponse;
  await applySyncSnapshot({
    sections: serverData.sections,
    concepts: serverData.concepts,
    progress: serverData.progress,
    journey_graphs: serverData.journey_graphs,
    feynman_attempts: serverData.feynman_attempts ?? [],
    concept_links: serverData.concept_links ?? [],
  });

  const syncedAt = serverData.server_time || new Date().toISOString();
  await SecureStore.setItemAsync(LAST_SYNCED_KEY, syncedAt);

  return {
    syncedAt,
    sectionsCount: serverData.sections.filter((s) => !s.deleted_at).length,
    conceptsCount: serverData.concepts.filter((c) => !c.deleted_at).length,
  };
}

export function formatLastSynced(iso: string | null): string {
  if (!iso) return "Not synced yet";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Not synced yet";
  return d.toLocaleString("en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}
