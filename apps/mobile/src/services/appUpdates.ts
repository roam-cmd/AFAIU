import * as Updates from "expo-updates";

export interface OtaUpdateStatus {
  supported: boolean;
  available: boolean;
  releaseLabel: string | null;
  releaseNotes: string[];
}

function extractReleaseDetails(manifest: unknown): {
  releaseLabel: string | null;
  releaseNotes: string[];
} {
  if (!manifest || typeof manifest !== "object") {
    return { releaseLabel: null, releaseNotes: [] };
  }
  const rec = manifest as Record<string, unknown>;
  const extra = (rec.extra as Record<string, unknown> | undefined) ?? undefined;
  const expoClient =
    (extra?.expoClient as Record<string, unknown> | undefined) ?? undefined;
  const clientExtra =
    (expoClient?.extra as Record<string, unknown> | undefined) ?? extra;

  const rawLabel = clientExtra?.releaseLabel;
  const releaseLabel =
    typeof rawLabel === "string" && rawLabel.trim().length > 0
      ? rawLabel.trim()
      : null;

  const rawNotes = clientExtra?.releaseNotes;
  const releaseNotes = Array.isArray(rawNotes)
    ? rawNotes
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .map((item) => item.trim())
    : [];

  return { releaseLabel, releaseNotes };
}

export async function checkForOtaUpdate(): Promise<OtaUpdateStatus> {
  if (__DEV__ || !Updates.isEnabled) {
    return {
      supported: false,
      available: false,
      releaseLabel: null,
      releaseNotes: [],
    };
  }

  try {
    const result = await Updates.checkForUpdateAsync();
    if (!result.isAvailable) {
      return {
        supported: true,
        available: false,
        releaseLabel: null,
        releaseNotes: [],
      };
    }
    const { releaseLabel, releaseNotes } = extractReleaseDetails(result.manifest);
    return {
      supported: true,
      available: true,
      releaseLabel,
      releaseNotes,
    };
  } catch {
    return {
      supported: true,
      available: false,
      releaseLabel: null,
      releaseNotes: [],
    };
  }
}

export async function fetchAndReloadOtaUpdate(): Promise<void> {
  if (__DEV__ || !Updates.isEnabled) {
    return;
  }
  await Updates.fetchUpdateAsync();
  await Updates.reloadAsync();
}
