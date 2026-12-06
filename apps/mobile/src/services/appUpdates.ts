import * as Updates from "expo-updates";

export interface OtaUpdateStatus {
  supported: boolean;
  available: boolean;
}

export async function checkForOtaUpdate(): Promise<OtaUpdateStatus> {
  if (__DEV__ || !Updates.isEnabled) {
    return { supported: false, available: false };
  }

  try {
    const result = await Updates.checkForUpdateAsync();
    return { supported: true, available: result.isAvailable };
  } catch {
    return { supported: true, available: false };
  }
}

export async function fetchAndReloadOtaUpdate(): Promise<void> {
  if (__DEV__ || !Updates.isEnabled) {
    return;
  }
  await Updates.fetchUpdateAsync();
  await Updates.reloadAsync();
}
