import React, { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Animated, { FadeInRight } from "react-native-reanimated";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InlineConfirmCard } from "@/components/ui/inline-confirm-card";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import {
  AI_PROVIDERS,
  clearProviderKey,
  getAiConfigSummary,
  getProviderKey,
  getProviderLabel,
  saveProviderKey,
  setPrimaryProvider,
  testProviderConnection,
  type AiConfigSummary,
  type AiProviderId,
} from "@/services/aiLessonService";
import {
  formatLastSynced,
  getCloudServerUrl,
  getCloudSession,
  loginCloudAccount,
  registerCloudAccount,
  signOutCloudAccount,
  syncNow,
  type CloudSessionState,
} from "@/services/cloudSyncService";
import { evaluatePasswordStrength } from "@/services/passwordPolicy";

interface SettingsScreenProps {
  onAiKeyChanged: (hasKey: boolean) => void;
  onLibrarySynced: () => Promise<void>;
  onDirtyChange: (isDirty: boolean) => void;
  onRequestClose: () => void;
}

export function SettingsScreen({
  onAiKeyChanged,
  onLibrarySynced,
  onDirtyChange,
  onRequestClose,
}: SettingsScreenProps) {
  // Cloud Account & Multi-Device Sync state
  const [cloud, setCloud] = useState<CloudSessionState>({
    signedIn: false,
    email: null,
    lastSyncedAt: null,
    serverUrl: getCloudServerUrl(),
  });
  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  // AI Providers state
  const [config, setConfig] = useState<AiConfigSummary>({
    primary: "gemini",
    connected: { gemini: false, openai: false, claude: false, openrouter: false },
    anyConnected: false,
  });
  const [inputs, setInputs] = useState<Record<AiProviderId, string>>({
    gemini: "",
    openai: "",
    claude: "",
    openrouter: "",
  });
  const [busyProvider, setBusyProvider] = useState<AiProviderId | null>(null);
  const [testingProvider, setTestingProvider] = useState<AiProviderId | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<AiProviderId | null>(null);
  const [providerNotices, setProviderNotices] = useState<
    Partial<Record<AiProviderId, string>>
  >({});

  const passwordChecks = useMemo(
    () => evaluatePasswordStrength(passwordInput),
    [passwordInput]
  );

  const setProviderNotice = (provider: AiProviderId, message: string | null) => {
    setProviderNotices((prev) => {
      if (message === null) {
        const next = { ...prev };
        delete next[provider];
        return next;
      }
      return { ...prev, [provider]: message };
    });
  };

  const refreshConfig = async () => {
    const [nextAi, nextCloud] = await Promise.all([
      getAiConfigSummary(),
      getCloudSession(),
    ]);
    setConfig(nextAi);
    setCloud(nextCloud);
    onAiKeyChanged(nextAi.anyConnected);
  };

  useEffect(() => {
    void refreshConfig();
  }, []);

  useEffect(() => {
    const anyTyped = Object.values(inputs).some((v) => v.trim().length > 0);
    onDirtyChange(anyTyped);
  }, [inputs, onDirtyChange]);

  const handleAuthSubmit = async () => {
    const trimmedEmail = emailInput.trim();
    if (!trimmedEmail || !passwordInput) return;
    if (authTab === "register" && !passwordChecks.valid) {
      setCloudNotice("Meet all password requirements before registering.");
      return;
    }

    setCloudBusy(true);
    setCloudNotice(null);
    try {
      const nextSession =
        authTab === "register"
          ? await registerCloudAccount(trimmedEmail, passwordInput, setCloudNotice)
          : await loginCloudAccount(trimmedEmail, passwordInput, setCloudNotice);
      setCloud(nextSession);
      setEmailInput("");
      setPasswordInput("");
      await onLibrarySynced();
      setCloudNotice(
        authTab === "register"
          ? "Account created & library synced."
          : "Signed in & library synced."
      );
    } catch (err) {
      setCloudNotice(
        err instanceof Error ? err.message : "Could not reach cloud sync server."
      );
    } finally {
      setCloudBusy(false);
    }
  };

  const handleSyncNow = async () => {
    setCloudBusy(true);
    setCloudNotice(null);
    try {
      const result = await syncNow(setCloudNotice);
      const nextSession = await getCloudSession();
      setCloud(nextSession);
      await onLibrarySynced();
      setCloudNotice(
        `Synced ${result.sectionsCount} folder${result.sectionsCount === 1 ? "" : "s"} & ${result.conceptsCount} lesson${result.conceptsCount === 1 ? "" : "s"}.`
      );
    } catch (err) {
      setCloudNotice(
        err instanceof Error ? err.message : "Cloud sync failed."
      );
    } finally {
      setCloudBusy(false);
    }
  };

  const handleConfirmSignOut = async () => {
    setCloudBusy(true);
    try {
      await signOutCloudAccount();
      setConfirmSignOut(false);
      const nextSession = await getCloudSession();
      setCloud(nextSession);
      setCloudNotice("Signed out. Your local library stays on this phone.");
    } finally {
      setCloudBusy(false);
    }
  };

  const updateInput = (provider: AiProviderId, value: string) => {
    setInputs((prev) => ({ ...prev, [provider]: value }));
  };

  const handleSave = async (provider: AiProviderId) => {
    const val = inputs[provider].trim();
    if (!val) return;
    setBusyProvider(provider);
    setProviderNotice(provider, null);
    try {
      await saveProviderKey(provider, val);
      setInputs((prev) => ({ ...prev, [provider]: "" }));
      await refreshConfig();
      setProviderNotice(
        provider,
        `${getProviderLabel(provider)} key saved privately on your phone.`
      );
    } finally {
      setBusyProvider(null);
    }
  };

  const handleRemove = async (provider: AiProviderId) => {
    setBusyProvider(provider);
    setProviderNotice(provider, null);
    try {
      await clearProviderKey(provider);
      setConfirmRemove(null);
      await refreshConfig();
      setProviderNotice(provider, `${getProviderLabel(provider)} key removed.`);
    } finally {
      setBusyProvider(null);
    }
  };

  const handleSetPrimary = async (provider: AiProviderId) => {
    await setPrimaryProvider(provider);
    await refreshConfig();
    setProviderNotice(
      provider,
      `${getProviderLabel(provider)} is now your primary agent. Other connected agents will auto-fallback if it fails.`
    );
  };

  const handleTest = async (provider: AiProviderId) => {
    setTestingProvider(provider);
    setProviderNotice(provider, null);
    try {
      const key = inputs[provider].trim() || (await getProviderKey(provider));
      if (!key) {
        setProviderNotice(
          provider,
          `Enter or save a ${getProviderLabel(provider)} key first.`
        );
        return;
      }
      const model = await testProviderConnection(provider, key);
      setProviderNotice(
        provider,
        `${getProviderLabel(provider)} connected — active model: ${model}`
      );
    } catch (err) {
      setProviderNotice(
        provider,
        err instanceof Error ? err.message : "Could not connect with that key."
      );
    } finally {
      setTestingProvider(null);
    }
  };

  const connectedCount = Object.values(config.connected).filter(Boolean).length;

  return (
    <Animated.View entering={FadeInRight.duration(200)} className="flex-1 bg-transparent">
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 20, paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="flex-row items-center justify-between mb-5">
          <View className="flex-1 pr-3">
            <Text variant="h3" className="text-foreground">
              Settings
            </Text>
            <Text variant="muted" className="mt-0.5">
              Cloud sync & on-device AI agents.
            </Text>
          </View>
          <Button variant="outline" size="sm" onPress={onRequestClose}>
            Close
          </Button>
        </View>

        {/* Cloud Account & Multi-Device Sync (Monochrome AFAIU Theme) */}
        <View className="mb-6 gap-2.5">
          <Text className="text-base font-bold text-foreground">
            Cloud Account & Multi-Device Sync (Optional)
          </Text>

          <Card className="p-4 border-border bg-card gap-3.5">
            {cloud.signedIn ? (
              <>
                <View className="gap-1.5">
                  <Text className="text-base font-bold text-foreground">
                    {`Signed in as ${cloud.email}`}
                  </Text>
                  <Text
                    style={{ fontFamily: "monospace" }}
                    className="text-xs text-muted-foreground"
                  >
                    {`Server: ${cloud.serverUrl}`}
                  </Text>
                  <Text className="text-xs text-muted-foreground">
                    {`Last synced: ${formatLastSynced(cloud.lastSyncedAt)}`}
                  </Text>
                  <Text className="text-xs text-muted-foreground leading-5 mt-0.5">
                    Your AI API keys stay strictly on this phone and are never synced.
                  </Text>
                </View>

                {confirmSignOut ? (
                  <InlineConfirmCard
                    title="Sign out of Cloud Sync?"
                    message="Your local folders and lessons remain on this phone. You can sign back in anytime."
                    confirmLabel="Sign Out"
                    loading={cloudBusy}
                    onCancel={() => setConfirmSignOut(false)}
                    onConfirm={() => void handleConfirmSignOut()}
                  />
                ) : (
                  <View className="flex-row gap-2.5">
                    <Button
                      variant="default"
                      className="flex-1"
                      loading={cloudBusy}
                      onPress={() => void handleSyncNow()}
                    >
                      Sync Now
                    </Button>
                    <Button
                      variant="outline"
                      className="flex-1"
                      disabled={cloudBusy}
                      onPress={() => setConfirmSignOut(true)}
                    >
                      Sign Out
                    </Button>
                  </View>
                )}
              </>
            ) : (
              <>
                {/* Sign In / Register Toggle */}
                <View className="flex-row rounded-lg border border-border bg-background p-1 gap-1">
                  <Pressable
                    onPress={() => {
                      setAuthTab("login");
                      setCloudNotice(null);
                    }}
                    className={`flex-1 rounded-md py-2 items-center ${
                      authTab === "login" ? "bg-foreground" : "bg-transparent"
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        authTab === "login" ? "text-background" : "text-muted-foreground"
                      }`}
                    >
                      Sign In
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setAuthTab("register");
                      setCloudNotice(null);
                    }}
                    className={`flex-1 rounded-md py-2 items-center ${
                      authTab === "register" ? "bg-foreground" : "bg-transparent"
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        authTab === "register" ? "text-background" : "text-muted-foreground"
                      }`}
                    >
                      Register
                    </Text>
                  </Pressable>
                </View>

                <Input
                  value={emailInput}
                  onChangeText={setEmailInput}
                  placeholder="Email address"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                />

                <Input
                  value={passwordInput}
                  onChangeText={setPasswordInput}
                  placeholder="Password"
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                />

                {authTab === "register" ? (
                  <View className="flex-row flex-wrap gap-1.5">
                    {[
                      { ok: passwordChecks.hasMinLength, label: "8+ chars" },
                      { ok: passwordChecks.hasUpper, label: "1 uppercase" },
                      { ok: passwordChecks.hasLower, label: "1 lowercase" },
                      { ok: passwordChecks.hasNumber, label: "1 number" },
                      { ok: passwordChecks.hasSpecial, label: "1 special" },
                    ].map((rule) => (
                      <View
                        key={rule.label}
                        className={`rounded-full border px-2.5 py-1 ${
                          rule.ok
                            ? "border-foreground bg-foreground"
                            : "border-border bg-background"
                        }`}
                      >
                        <Text
                          className={`text-[10px] font-semibold ${
                            rule.ok ? "text-background" : "text-muted-foreground"
                          }`}
                        >
                          {`${rule.ok ? "✓" : "○"} ${rule.label}`}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                <View className="gap-1">
                  <Text
                    style={{ fontFamily: "monospace" }}
                    className="text-[11px] text-muted-foreground"
                  >
                    {`Server: ${cloud.serverUrl}`}
                  </Text>
                  <Text className="text-[11px] text-muted-foreground leading-4">
                    Your AI API keys stay strictly on this phone and are never synced.
                  </Text>
                </View>

                <Button
                  variant="default"
                  loading={cloudBusy}
                  disabled={
                    !emailInput.trim() ||
                    !passwordInput ||
                    (authTab === "register" && !passwordChecks.valid)
                  }
                  onPress={() => void handleAuthSubmit()}
                >
                  {authTab === "register" ? "Create Account & Sync" : "Sign In & Sync"}
                </Button>
              </>
            )}

            {cloudNotice ? (
              <View className="rounded-lg bg-foreground px-3.5 py-2.5 border border-foreground">
                <Text className="text-xs font-medium text-background leading-5">
                  {cloudNotice}
                </Text>
              </View>
            ) : null}
          </Card>
        </View>

        {/* AI Agents Section */}
        <View className="mb-3">
          <Text className="text-base font-bold text-foreground">
            AI Agents (On-Device Only)
          </Text>
          <Text className="text-xs text-muted-foreground mt-0.5">
            Connect Gemini, ChatGPT, Claude, or OpenRouter with automatic fallback.
          </Text>
        </View>

        {/* Fallback Status Summary */}
        <Card className="p-4 mb-4 border-border bg-card gap-2">
          <View className="flex-row items-center justify-between">
            <Text className="text-xs uppercase tracking-widest text-muted-foreground">
              Automatic Fallback
            </Text>
            <Badge variant={config.anyConnected ? "default" : "outline"}>
              {connectedCount > 0 ? `${connectedCount} CONNECTED` : "OFFLINE"}
            </Badge>
          </View>
          <Text className="text-xs text-muted-foreground leading-5">
            {connectedCount >= 2
              ? `Primary: ${getProviderLabel(config.primary)}. If it hits a rate limit or error, AFAIU automatically falls back to your other connected agent${connectedCount > 2 ? "s" : ""}.`
              : connectedCount === 1
                ? `Primary: ${getProviderLabel(config.primary)}. Connect a second agent below to enable automatic fallback.`
                : "All keys stay privately on your phone. Without a key, AFAIU still works 100% offline."}
          </Text>
        </Card>

        <View className="gap-4">
          {AI_PROVIDERS.map((provider) => {
            const isConnected = config.connected[provider.id];
            const isPrimary = config.primary === provider.id && isConnected;
            const draftVal = inputs[provider.id];
            const isBusy = busyProvider === provider.id;
            const isTesting = testingProvider === provider.id;

            return (
              <Card key={provider.id} className="p-4 border-border bg-card gap-3">
                <View className="flex-row flex-wrap items-center justify-between gap-2">
                  <Text className="text-base font-semibold text-foreground">
                    {provider.label}
                  </Text>
                  <View className="flex-row flex-wrap items-center gap-1.5">
                    {isPrimary ? <Badge variant="default">PRIMARY</Badge> : null}
                    <Badge variant={isConnected ? "secondary" : "outline"}>
                      {isConnected ? "CONNECTED" : "OFFLINE"}
                    </Badge>
                  </View>
                </View>

                <Input
                  value={draftVal}
                  onChangeText={(text) => updateInput(provider.id, text)}
                  placeholder={
                    isConnected
                      ? "Paste a new key to replace..."
                      : provider.placeholder
                  }
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                />

                <View className="flex-row gap-2">
                  <Button
                    variant="default"
                    size="sm"
                    className="flex-1"
                    loading={isBusy}
                    disabled={!draftVal.trim()}
                    onPress={() => void handleSave(provider.id)}
                  >
                    Save Key
                  </Button>
                  {isConnected ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onPress={() => setConfirmRemove(provider.id)}
                    >
                      Remove
                    </Button>
                  ) : null}
                </View>

                {confirmRemove === provider.id ? (
                  <InlineConfirmCard
                    title={`Remove ${provider.shortLabel} key?`}
                    message="You can paste a new key anytime. Other connected agents will still work."
                    confirmLabel="Remove"
                    loading={isBusy}
                    onCancel={() => setConfirmRemove(null)}
                    onConfirm={() => void handleRemove(provider.id)}
                  />
                ) : null}

                {isConnected || draftVal.trim().length > 0 ? (
                  <View className="flex-row gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      loading={isTesting}
                      onPress={() => void handleTest(provider.id)}
                    >
                      Test Connection
                    </Button>
                    {isConnected && !isPrimary ? (
                      <Pressable
                        onPress={() => void handleSetPrimary(provider.id)}
                        className="rounded-md border border-foreground bg-foreground px-3.5 py-2 justify-center items-center active:opacity-80"
                      >
                        <Text className="text-xs font-semibold text-background">
                          Set Primary
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}

                {providerNotices[provider.id] ? (
                  <View className="rounded-lg bg-foreground px-3.5 py-2.5 border border-foreground">
                    <Text className="text-xs font-medium text-background leading-5">
                      {providerNotices[provider.id]}
                    </Text>
                  </View>
                ) : null}
              </Card>
            );
          })}
        </View>
      </ScrollView>
    </Animated.View>
  );
}
