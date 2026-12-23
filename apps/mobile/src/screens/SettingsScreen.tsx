import React, { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Animated, { FadeInRight } from "react-native-reanimated";
import { Eye, EyeOff } from "lucide-react-native";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InlineConfirmCard } from "@/components/ui/inline-confirm-card";
import { Input } from "@/components/ui/input";
import { KeyboardScrollView } from "@/components/ui/keyboard-scroll-view";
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
  EmailNotVerifiedError,
  formatLastSynced,
  getCloudServerUrl,
  getCloudSession,
  loginCloudAccount,
  registerCloudAccount,
  requestPasswordReset,
  resendVerificationCode,
  resetCloudPassword,
  signOutCloudAccount,
  syncNow,
  verifyCloudEmail,
  type CloudSessionState,
} from "@/services/cloudSyncService";
import { evaluatePasswordStrength } from "@/services/passwordPolicy";
import {
  checkForOtaUpdate,
  type OtaUpdateStatus,
} from "@/services/appUpdates";
import {
  formatReminderTime12h,
  getReviewNotificationSettings,
  saveReviewNotificationSettings,
  sendTestReviewNotification,
  type ReviewNotificationSettings,
} from "@/services/reviewNotificationService";
import appConfig from "../../app.json";

interface SettingsScreenProps {
  onAiKeyChanged: (hasKey: boolean) => void;
  onLibrarySynced: () => Promise<void>;
  onReminderSettingsChanged: () => Promise<number>;
  onUpdateFound?: (status: OtaUpdateStatus) => void;
  onDirtyChange: (isDirty: boolean) => void;
  onRequestClose: () => void;
}

const REMINDER_PRESETS: Array<{ hour: number; minute: number; label: string }> = [
  { hour: 8, minute: 0, label: "8:00 AM" },
  { hour: 9, minute: 0, label: "9:00 AM" },
  { hour: 12, minute: 0, label: "12:00 PM" },
  { hour: 18, minute: 0, label: "6:00 PM" },
  { hour: 20, minute: 0, label: "8:00 PM" },
];

export function SettingsScreen({
  onAiKeyChanged,
  onLibrarySynced,
  onReminderSettingsChanged,
  onUpdateFound,
  onDirtyChange,
  onRequestClose,
}: SettingsScreenProps) {
  // App Updates state
  const currentReleaseLabel = appConfig.expo.extra.releaseLabel;
  const currentAppVersion = appConfig.expo.version;
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateNotice, setUpdateNotice] = useState<string | null>(null);
  const [foundUpdate, setFoundUpdate] = useState<OtaUpdateStatus | null>(null);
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
  const [confirmPasswordInput, setConfirmPasswordInput] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [verificationCode, setVerificationCode] = useState("");
  const [resetStep, setResetStep] = useState<"none" | "request" | "confirm">("none");
  const [resetCode, setResetCode] = useState("");
  const [resetNewPassword, setResetNewPassword] = useState("");
  const [resetConfirmPassword, setResetConfirmPassword] = useState("");
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showResetConfirmPassword, setShowResetConfirmPassword] = useState(false);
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

  // Spaced Repetition Notifications state
  const [notif, setNotif] = useState<ReviewNotificationSettings>({
    enabled: false,
    hour: 9,
    minute: 0,
    permissionGranted: false,
  });
  const [notifBusy, setNotifBusy] = useState(false);
  const [notifNotice, setNotifNotice] = useState<string | null>(null);

  const passwordChecks = useMemo(
    () => evaluatePasswordStrength(passwordInput),
    [passwordInput]
  );

  const resetPasswordChecks = useMemo(
    () => evaluatePasswordStrength(resetNewPassword),
    [resetNewPassword]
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
    const [nextAi, nextCloud, nextNotif] = await Promise.all([
      getAiConfigSummary(),
      getCloudSession(),
      getReviewNotificationSettings(),
    ]);
    setConfig(nextAi);
    setCloud(nextCloud);
    setNotif(nextNotif);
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
    if (authTab === "register" && passwordInput !== confirmPasswordInput) {
      setCloudNotice("Passwords do not match.");
      return;
    }

    setCloudBusy(true);
    setCloudNotice(null);
    try {
      if (authTab === "register") {
        const regResult = await registerCloudAccount(
          trimmedEmail,
          passwordInput,
          setCloudNotice
        );
        if (regResult.status === "verification_required") {
          setPendingVerificationEmail(regResult.email);
          setVerificationCode("");
          setCloudNotice(regResult.message);
          return;
        }
        setCloud(regResult.session);
      } else {
        const nextSession = await loginCloudAccount(
          trimmedEmail,
          passwordInput,
          setCloudNotice
        );
        setCloud(nextSession);
      }
      setEmailInput("");
      setPasswordInput("");
      setConfirmPasswordInput("");
      setShowPassword(false);
      setShowConfirmPassword(false);
      setPendingVerificationEmail(null);
      setVerificationCode("");
      await onLibrarySynced();
      setCloudNotice(
        authTab === "register"
          ? "Account created & library synced."
          : "Signed in & library synced."
      );
    } catch (err) {
      if (err instanceof EmailNotVerifiedError) {
        setPendingVerificationEmail(err.email);
        setVerificationCode("");
        setCloudNotice(err.message);
        return;
      }
      setCloudNotice(
        err instanceof Error ? err.message : "Could not reach cloud sync server."
      );
    } finally {
      setCloudBusy(false);
    }
  };

  const handleVerifyCode = async () => {
    if (!pendingVerificationEmail || verificationCode.trim().length !== 6) return;
    setCloudBusy(true);
    setCloudNotice(null);
    try {
      const nextSession = await verifyCloudEmail(
        pendingVerificationEmail,
        verificationCode.trim(),
        setCloudNotice
      );
      setCloud(nextSession);
      setEmailInput("");
      setPasswordInput("");
      setConfirmPasswordInput("");
      setShowPassword(false);
      setShowConfirmPassword(false);
      setPendingVerificationEmail(null);
      setVerificationCode("");
      await onLibrarySynced();
      setCloudNotice("Email verified & library synced.");
    } catch (err) {
      setCloudNotice(
        err instanceof Error ? err.message : "Could not verify code."
      );
    } finally {
      setCloudBusy(false);
    }
  };

  const handleResendCode = async () => {
    if (!pendingVerificationEmail) return;
    setCloudBusy(true);
    setCloudNotice(null);
    try {
      const msg = await resendVerificationCode(
        pendingVerificationEmail,
        setCloudNotice
      );
      setCloudNotice(msg);
    } catch (err) {
      setCloudNotice(
        err instanceof Error ? err.message : "Could not resend verification code."
      );
    } finally {
      setCloudBusy(false);
    }
  };

  const exitResetFlow = () => {
    setResetStep("none");
    setResetCode("");
    setResetNewPassword("");
    setResetConfirmPassword("");
    setShowResetPassword(false);
    setShowResetConfirmPassword(false);
    setCloudNotice(null);
  };

  const handleRequestPasswordReset = async () => {
    const trimmedEmail = emailInput.trim();
    if (!trimmedEmail) return;
    setCloudBusy(true);
    setCloudNotice(null);
    try {
      const msg = await requestPasswordReset(trimmedEmail, setCloudNotice);
      setResetStep("confirm");
      setResetCode("");
      setCloudNotice(msg);
    } catch (err) {
      setCloudNotice(
        err instanceof Error ? err.message : "Could not request password reset."
      );
    } finally {
      setCloudBusy(false);
    }
  };

  const handleConfirmPasswordReset = async () => {
    const trimmedEmail = emailInput.trim();
    if (!trimmedEmail || resetCode.trim().length !== 6) return;
    if (!resetPasswordChecks.valid) {
      setCloudNotice("Meet all password requirements before resetting.");
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setCloudNotice("Passwords do not match.");
      return;
    }
    setCloudBusy(true);
    setCloudNotice(null);
    try {
      const nextSession = await resetCloudPassword(
        trimmedEmail,
        resetCode.trim(),
        resetNewPassword,
        setCloudNotice
      );
      setCloud(nextSession);
      setEmailInput("");
      setPasswordInput("");
      setConfirmPasswordInput("");
      setShowPassword(false);
      setShowConfirmPassword(false);
      exitResetFlow();
      await onLibrarySynced();
      setCloudNotice("Password reset! Signed in & library synced.");
    } catch (err) {
      setCloudNotice(
        err instanceof Error ? err.message : "Could not reset password."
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

  const handleUpdateReminders = async (
    enabled: boolean,
    hour: number,
    minute: number
  ) => {
    setNotifBusy(true);
    setNotifNotice(null);
    try {
      const updated = await saveReviewNotificationSettings({
        enabled,
        hour,
        minute,
      });
      setNotif(updated);
      if (enabled && !updated.permissionGranted) {
        setNotifNotice(
          "Notification permission was denied in Android settings. Allow notifications for AFAIU to enable due-day alerts."
        );
        return;
      }
      const scheduledDays = await onReminderSettingsChanged();
      if (updated.enabled) {
        setNotifNotice(
          scheduledDays > 0
            ? `Active at ${formatReminderTime12h(updated.hour, updated.minute)} · ${scheduledDays} due review day${scheduledDays === 1 ? "" : "s"} scheduled.`
            : `Active at ${formatReminderTime12h(updated.hour, updated.minute)} · alerts will fire automatically on days with due reviews.`
        );
      } else {
        setNotifNotice("Spaced repetition notifications turned off.");
      }
    } finally {
      setNotifBusy(false);
    }
  };

  const handleShiftReminderMinutes = (deltaMinutes: number) => {
    const total = (notif.hour * 60 + notif.minute + deltaMinutes + 1440) % 1440;
    const nextH = Math.floor(total / 60);
    const nextM = total % 60;
    void handleUpdateReminders(true, nextH, nextM);
  };

  const handleSendTestAlert = async () => {
    setNotifBusy(true);
    setNotifNotice(null);
    try {
      const sent = await sendTestReviewNotification();
      setNotifNotice(
        sent
          ? "Test notification scheduled — arrives in 2 seconds."
          : "Enable notification permissions for AFAIU in Android Settings first."
      );
    } finally {
      setNotifBusy(false);
    }
  };

  const connectedCount = Object.values(config.connected).filter(Boolean).length;

  return (
    <Animated.View entering={FadeInRight.duration(200)} className="flex-1 bg-transparent">
      <KeyboardScrollView
        className="flex-1"
        basePaddingBottom={56}
        contentContainerStyle={{ padding: 20 }}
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

        {/* Spaced Repetition Reminders (Android Local Notifications) */}
        <View className="mb-6 gap-2.5">
          <Text className="text-base font-bold text-foreground">
            Spaced Repetition Reminders
          </Text>
          <Card className="p-4 border-border bg-card gap-3.5">
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-1">
                <Text className="text-sm font-semibold text-foreground">
                  Due-Day Android Alerts
                </Text>
                <Text className="text-xs text-muted-foreground mt-0.5 leading-5">
                  {notif.enabled
                    ? "Active — fires on days when lessons are due for Feynman review."
                    : "Currently OFF — toggle ON to receive Android alerts for due Feynman reviews."}
                </Text>
              </View>
              <Pressable
                disabled={notifBusy}
                onPress={() =>
                  void handleUpdateReminders(
                    !notif.enabled,
                    notif.hour,
                    notif.minute
                  )
                }
                className={`rounded-full border px-3.5 py-2 min-w-16 items-center ${
                  notif.enabled
                    ? "border-foreground bg-foreground"
                    : "border-border bg-background"
                }`}
              >
                <Text
                  className={`text-xs font-bold ${
                    notif.enabled ? "text-background" : "text-muted-foreground"
                  }`}
                >
                  {notif.enabled ? "ON" : "OFF"}
                </Text>
              </Pressable>
            </View>

            <View className="gap-2 pt-1 border-t border-border">
              <View className="flex-row items-center justify-between">
                <Text className="text-[11px] uppercase tracking-wider text-muted-foreground">
                  Reminder Time
                </Text>
                <View className="flex-row items-center gap-1.5">
                  <Pressable
                    disabled={notifBusy}
                    onPress={() => handleShiftReminderMinutes(-30)}
                    className="rounded border border-border bg-background px-2 py-1 active:opacity-75"
                  >
                    <Text
                      style={{ fontFamily: "monospace" }}
                      className="text-[11px] font-semibold text-foreground"
                    >
                      -30m
                    </Text>
                  </Pressable>
                  <Badge variant="default">
                    {formatReminderTime12h(notif.hour, notif.minute)}
                  </Badge>
                  <Pressable
                    disabled={notifBusy}
                    onPress={() => handleShiftReminderMinutes(30)}
                    className="rounded border border-border bg-background px-2 py-1 active:opacity-75"
                  >
                    <Text
                      style={{ fontFamily: "monospace" }}
                      className="text-[11px] font-semibold text-foreground"
                    >
                      +30m
                    </Text>
                  </Pressable>
                </View>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
              >
                {REMINDER_PRESETS.map((preset) => {
                  const active =
                    notif.hour === preset.hour && notif.minute === preset.minute;
                  return (
                    <Pressable
                      key={preset.label}
                      disabled={notifBusy}
                      onPress={() =>
                        void handleUpdateReminders(
                          true,
                          preset.hour,
                          preset.minute
                        )
                      }
                      className={`rounded-full border px-3 py-1.5 ${
                        active
                          ? "border-foreground bg-secondary"
                          : "border-border bg-background"
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold ${
                          active ? "text-foreground" : "text-muted-foreground"
                        }`}
                      >
                        {preset.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Button
                variant="outline"
                size="sm"
                loading={notifBusy}
                onPress={() => void handleSendTestAlert()}
              >
                Send Test Notification
              </Button>
            </View>

            {notifNotice ? (
              <View className="rounded-lg bg-foreground px-3.5 py-2.5 border border-foreground">
                <Text className="text-xs font-medium text-background leading-5">
                  {notifNotice}
                </Text>
              </View>
            ) : null}
          </Card>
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
            ) : pendingVerificationEmail ? (
              <View className="gap-3">
                <View className="gap-1">
                  <Text className="text-sm font-bold text-foreground">
                    Verify your email
                  </Text>
                  <Text className="text-xs text-muted-foreground leading-5">
                    {`Enter the 6-digit code sent to ${pendingVerificationEmail}. Check spam/junk if you don't see it.`}
                  </Text>
                </View>

                <Input
                  value={verificationCode}
                  onChangeText={(val) =>
                    setVerificationCode(val.replace(/[^0-9]/g, "").slice(0, 6))
                  }
                  placeholder="6-digit code"
                  keyboardType="number-pad"
                  maxLength={6}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={{ fontFamily: "monospace", letterSpacing: 6 }}
                />

                <Button
                  variant="default"
                  loading={cloudBusy}
                  disabled={verificationCode.trim().length !== 6}
                  onPress={() => void handleVerifyCode()}
                >
                  Verify & Sync
                </Button>

                <View className="flex-row gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    disabled={cloudBusy}
                    onPress={() => void handleResendCode()}
                  >
                    Resend Code
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    disabled={cloudBusy}
                    onPress={() => {
                      setPendingVerificationEmail(null);
                      setVerificationCode("");
                      setCloudNotice(null);
                    }}
                  >
                    Back
                  </Button>
                </View>
              </View>
            ) : resetStep !== "none" ? (
              <View className="gap-3">
                <View className="gap-1">
                  <Text className="text-sm font-bold text-foreground">
                    Reset your password
                  </Text>
                  <Text className="text-xs text-muted-foreground leading-5">
                    {resetStep === "request"
                      ? "Enter your account email and we'll send a 6-digit reset code."
                      : `Enter the 6-digit code sent to ${emailInput.trim()} and choose a new password. Check spam/junk if you don't see it.`}
                  </Text>
                </View>

                {resetStep === "request" ? (
                  <>
                    <Input
                      value={emailInput}
                      onChangeText={setEmailInput}
                      placeholder="Email address"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                    <Button
                      variant="default"
                      loading={cloudBusy}
                      disabled={!emailInput.trim()}
                      onPress={() => void handleRequestPasswordReset()}
                    >
                      Send Reset Code
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={cloudBusy}
                      onPress={exitResetFlow}
                    >
                      Back to Sign In
                    </Button>
                  </>
                ) : (
                  <>
                    <Input
                      value={resetCode}
                      onChangeText={(val) =>
                        setResetCode(val.replace(/[^0-9]/g, "").slice(0, 6))
                      }
                      placeholder="6-digit reset code"
                      keyboardType="number-pad"
                      maxLength={6}
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={{ fontFamily: "monospace", letterSpacing: 6 }}
                    />

                    <Input
                      value={resetNewPassword}
                      onChangeText={setResetNewPassword}
                      placeholder="New password"
                      secureTextEntry={!showResetPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      trailingIcon={
                        <Pressable
                          onPress={() => setShowResetPassword((prev) => !prev)}
                          hitSlop={8}
                          accessibilityRole="button"
                          accessibilityLabel={
                            showResetPassword ? "Hide new password" : "Show new password"
                          }
                        >
                          {showResetPassword ? (
                            <EyeOff size={18} color="#A1A1AA" />
                          ) : (
                            <Eye size={18} color="#A1A1AA" />
                          )}
                        </Pressable>
                      }
                    />

                    <View className="flex-row flex-wrap gap-1.5">
                      {[
                        { ok: resetPasswordChecks.hasMinLength, label: "8+ chars" },
                        { ok: resetPasswordChecks.hasUpper, label: "1 uppercase" },
                        { ok: resetPasswordChecks.hasLower, label: "1 lowercase" },
                        { ok: resetPasswordChecks.hasNumber, label: "1 number" },
                        { ok: resetPasswordChecks.hasSpecial, label: "1 special" },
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

                    <Input
                      value={resetConfirmPassword}
                      onChangeText={setResetConfirmPassword}
                      placeholder="Confirm new password"
                      secureTextEntry={!showResetConfirmPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      trailingIcon={
                        <Pressable
                          onPress={() => setShowResetConfirmPassword((prev) => !prev)}
                          hitSlop={8}
                          accessibilityRole="button"
                          accessibilityLabel={
                            showResetConfirmPassword
                              ? "Hide confirm password"
                              : "Show confirm password"
                          }
                        >
                          {showResetConfirmPassword ? (
                            <EyeOff size={18} color="#A1A1AA" />
                          ) : (
                            <Eye size={18} color="#A1A1AA" />
                          )}
                        </Pressable>
                      }
                    />

                    {resetConfirmPassword.length > 0 ? (
                      <Text
                        className={`text-[11px] font-medium ${
                          resetNewPassword === resetConfirmPassword
                            ? "text-foreground"
                            : "text-muted-foreground"
                        }`}
                      >
                        {resetNewPassword === resetConfirmPassword
                          ? "✓ Passwords match"
                          : "○ Passwords do not match"}
                      </Text>
                    ) : null}

                    <Button
                      variant="default"
                      loading={cloudBusy}
                      disabled={
                        resetCode.trim().length !== 6 ||
                        !resetPasswordChecks.valid ||
                        resetNewPassword !== resetConfirmPassword
                      }
                      onPress={() => void handleConfirmPasswordReset()}
                    >
                      Reset Password & Sign In
                    </Button>

                    <View className="flex-row gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        disabled={cloudBusy}
                        onPress={() => void handleRequestPasswordReset()}
                      >
                        Resend Code
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        disabled={cloudBusy}
                        onPress={exitResetFlow}
                      >
                        Back
                      </Button>
                    </View>
                  </>
                )}
              </View>
            ) : (
              <>
                {/* Sign In / Register Toggle */}
                <View className="flex-row rounded-lg border border-border bg-background p-1 gap-1">
                  <Pressable
                    onPress={() => {
                      setAuthTab("login");
                      setConfirmPasswordInput("");
                      setShowPassword(false);
                      setShowConfirmPassword(false);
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
                      setConfirmPasswordInput("");
                      setShowPassword(false);
                      setShowConfirmPassword(false);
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
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  trailingIcon={
                    <Pressable
                      onPress={() => setShowPassword((prev) => !prev)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <EyeOff size={18} color="#A1A1AA" />
                      ) : (
                        <Eye size={18} color="#A1A1AA" />
                      )}
                    </Pressable>
                  }
                />

                {authTab === "register" ? (
                  <>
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

                    <Input
                      value={confirmPasswordInput}
                      onChangeText={setConfirmPasswordInput}
                      placeholder="Confirm password"
                      secureTextEntry={!showConfirmPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      trailingIcon={
                        <Pressable
                          onPress={() => setShowConfirmPassword((prev) => !prev)}
                          hitSlop={8}
                          accessibilityRole="button"
                          accessibilityLabel={
                            showConfirmPassword
                              ? "Hide confirm password"
                              : "Show confirm password"
                          }
                        >
                          {showConfirmPassword ? (
                            <EyeOff size={18} color="#A1A1AA" />
                          ) : (
                            <Eye size={18} color="#A1A1AA" />
                          )}
                        </Pressable>
                      }
                    />

                    {confirmPasswordInput.length > 0 ? (
                      <Text
                        className={`text-[11px] font-medium ${
                          passwordInput === confirmPasswordInput
                            ? "text-foreground"
                            : "text-muted-foreground"
                        }`}
                      >
                        {passwordInput === confirmPasswordInput
                          ? "✓ Passwords match"
                          : "○ Passwords do not match"}
                      </Text>
                    ) : null}
                  </>
                ) : (
                  <Pressable
                    onPress={() => {
                      setCloudNotice(null);
                      setResetStep("request");
                    }}
                    className="self-end py-0.5 active:opacity-70"
                  >
                    <Text className="text-xs font-medium text-muted-foreground underline">
                      Forgot password?
                    </Text>
                  </Pressable>
                )}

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
                    (authTab === "register" &&
                      (!passwordChecks.valid || passwordInput !== confirmPasswordInput))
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

          {/* App Updates Card */}
          <Card className="p-4 border-border bg-card gap-3 mt-1">
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-1">
                <Text variant="h4" className="text-foreground">
                  App Updates
                </Text>
                <Text className="text-xs text-muted-foreground mt-0.5">
                  {`Installed: ${currentReleaseLabel} (v${currentAppVersion})`}
                </Text>
              </View>
              <Badge variant={foundUpdate?.available ? "default" : "outline"}>
                {foundUpdate?.available ? "UPDATE READY" : "UP TO DATE"}
              </Badge>
            </View>

            <Button
              variant="outline"
              loading={checkingUpdate}
              onPress={async () => {
                setCheckingUpdate(true);
                setUpdateNotice(null);
                try {
                  const status = await checkForOtaUpdate();
                  if (!status.supported) {
                    setFoundUpdate(null);
                    setUpdateNotice(
                      "Update checks run inside the installed Android APK build."
                    );
                  } else if (status.available) {
                    setFoundUpdate(status);
                    setUpdateNotice(
                      `Update available: ${status.releaseLabel ?? "New version"}.`
                    );
                  } else {
                    setFoundUpdate(null);
                    setUpdateNotice(
                      `You're already on the latest version (${currentReleaseLabel}).`
                    );
                  }
                } catch (err) {
                  setUpdateNotice(
                    err instanceof Error
                      ? err.message
                      : "Could not check for updates right now."
                  );
                } finally {
                  setCheckingUpdate(false);
                }
              }}
            >
              Check for App Updates
            </Button>

            {foundUpdate?.available && onUpdateFound ? (
              <Button
                variant="default"
                onPress={() => onUpdateFound(foundUpdate)}
              >
                {`Install ${foundUpdate.releaseLabel ?? "Update"}`}
              </Button>
            ) : null}

            {updateNotice ? (
              <View className="rounded-lg bg-foreground px-3.5 py-2.5 border border-foreground">
                <Text className="text-xs font-medium text-background leading-5">
                  {updateNotice}
                </Text>
              </View>
            ) : null}
          </Card>
        </View>
      </KeyboardScrollView>
    </Animated.View>
  );
}
