import "./global.css";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BackHandler, Keyboard, Platform, View } from "react-native";
import * as Notifications from "expo-notifications";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import {
  useFonts,
  Jura_400Regular,
  Jura_500Medium,
  Jura_600SemiBold,
  Jura_700Bold,
} from "@expo-google-fonts/jura";
import {
  FloatingNavBar,
  type NavTabId,
} from "@/components/ui/FloatingNavBar";
import { InlineConfirmCard } from "@/components/ui/inline-confirm-card";
import { ThemeProvider } from "@/components/ui/theme-provider";
import {
  ImportLessonSheet,
  type ImportDraftState,
} from "@/components/lessons/ImportLessonSheet";
import { DateDialModal } from "@/components/visuals/DateDialModal";
import {
  GridBackground,
  type GridPulsePoint,
} from "@/components/visuals/GridBackground";
import { IntroGridOverlay } from "@/components/visuals/IntroGridOverlay";
import { EditLessonScreen } from "@/screens/EditLessonScreen";
import { FeynmanScreen } from "@/screens/FeynmanScreen";
import { HomeScreen } from "@/screens/HomeScreen";
import { JourneyScreen } from "@/screens/JourneyScreen";
import {
  LessonDetailScreen,
  type ConnectMode,
} from "@/screens/LessonDetailScreen";
import { OnboardingTutorialScreen } from "@/screens/OnboardingTutorialScreen";
import { PracticeScreen } from "@/screens/PracticeScreen";
import { SectionDetailScreen } from "@/screens/SectionDetailScreen";
import { SettingsScreen } from "@/screens/SettingsScreen";
import { UpdateAvailableScreen } from "@/screens/UpdateAvailableScreen";
import { calculateNextReview, isReviewDue } from "@/services/feynmanEngine";
import {
  deleteSectionAndLessons,
  ensureSection,
  getAppMeta,
  initDatabase,
  listConceptLinks,
  listConcepts,
  listSections,
  removeConceptLink,
  renameSection,
  saveFeynmanReview,
  setAppMeta,
  softDeleteConcept,
  toggleConceptCompleted,
  updateConceptsOrder,
  upsertConceptLink,
  type ConceptWithProgress,
} from "@/db/conceptRepository";
import type { ConceptLink, Section } from "@/schemas/lesson";
import { hasAnyAiKey } from "@/services/aiLessonService";
import {
  checkForOtaUpdate,
  fetchAndReloadOtaUpdate,
  type OtaUpdateStatus,
} from "@/services/appUpdates";
import { syncSpacedReviewNotifications } from "@/services/reviewNotificationService";

type ScreenMode =
  | "home"
  | "tutorial"
  | "practice"
  | "journey"
  | "dateDial"
  | "section"
  | "detail"
  | "edit"
  | "feynman"
  | "import"
  | "settings";

type PendingConfirm =
  | {
      kind: "discardImport" | "discardSettings" | "exitFeynman" | "discardEdit";
      title: string;
      message: string;
      confirmLabel: string;
      cancelLabel: string;
    }
  | null;

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function createEmptyDraft(defaultSection: string): ImportDraftState {
  return {
    content: "",
    title: "",
    selectedSection: defaultSection,
    newSectionName: "",
    creatingNewSection: false,
    aiMode: "enhance",
    aiDraft: null,
  };
}

function AfaiuApp() {
  const [fontsLoaded] = useFonts({
    Jura_400Regular,
    Jura_500Medium,
    Jura_600SemiBold,
    Jura_700Bold,
  });
  const [showIntro, setShowIntro] = useState(true);
  const [gridPulse, setGridPulse] = useState<GridPulsePoint | null>(null);
  const [concepts, setConcepts] = useState<ConceptWithProgress[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [conceptLinks, setConceptLinks] = useState<ConceptLink[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [activeSectionName, setActiveSectionName] = useState<string | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [mode, setMode] = useState<ScreenMode>("home");
  const [settingsReturnTo, setSettingsReturnTo] = useState<
    "home" | "import" | "feynman" | "edit"
  >("home");
  const [importReturnTo, setImportReturnTo] = useState<"home" | "section">("home");
  const [feynmanReturnTo, setFeynmanReturnTo] = useState<
    "home" | "section" | "detail"
  >("detail");
  const [reviewQueueSlugs, setReviewQueueSlugs] = useState<string[]>([]);
  const [reviewQueueIndex, setReviewQueueIndex] = useState(0);
  const [pendingNotifReview, setPendingNotifReview] = useState(false);
  const [feynmanDirty, setFeynmanDirty] = useState(false);
  const [editDirty, setEditDirty] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const showEv = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEv = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const s1 = Keyboard.addListener(showEv, () => setKeyboardOpen(true));
    const s2 = Keyboard.addListener(hideEv, () => setKeyboardOpen(false));
    return () => {
      s1.remove();
      s2.remove();
    };
  }, []);
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [practiceSessionActive, setPracticeSessionActive] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null);

  const [importDraft, setImportDraft] = useState<ImportDraftState>(() =>
    createEmptyDraft("General")
  );

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasAiKey, setHasAiKey] = useState(false);
  const [otaUpdate, setOtaUpdate] = useState<OtaUpdateStatus | null>(null);
  const [dismissedUpdate, setDismissedUpdate] = useState(false);
  const [createFolderRequestId, setCreateFolderRequestId] = useState(0);

  const loadLibrary = useCallback(async () => {
    try {
      setError(null);
      await initDatabase();
      const [conceptRows, sectionRows, linkRows, aiConnected, onboardingDone] =
        await Promise.all([
          listConcepts(),
          listSections(),
          listConceptLinks(),
          hasAnyAiKey(),
          getAppMeta("onboarding_completed"),
        ]);
      setConcepts(conceptRows);
      setSections(sectionRows);
      setConceptLinks(linkRows);
      setHasAiKey(aiConnected);
      if (onboardingDone !== "1") {
        setMode("tutorial");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load your library.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLibrary();
    void checkForOtaUpdate().then((status) => {
      if (status.available) {
        setOtaUpdate(status);
      }
    });
  }, [loadLibrary]);

  useEffect(() => {
    const handleResponse = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const action = response.notification.request.content.data?.action;
      if (action === "start_due_review") {
        setPendingNotifReview(true);
      }
    };

    void Notifications.getLastNotificationResponseAsync().then(handleResponse);
    const sub = Notifications.addNotificationResponseReceivedListener(handleResponse);
    return () => {
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (!loading) {
      void syncSpacedReviewNotifications(concepts);
    }
  }, [concepts, loading]);

  const completionsByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const concept of concepts) {
      if (!concept.completedAt) continue;
      const key = toDateKey(new Date(concept.completedAt));
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [concepts]);

  const dueByDate = useMemo(() => {
    const map = new Map<string, number>();
    const todayStr = toDateKey(new Date());
    for (const concept of concepts) {
      if (!concept.nextReviewAt) continue;
      const key = toDateKey(new Date(concept.nextReviewAt));
      const effectiveKey = key < todayStr ? todayStr : key;
      map.set(effectiveKey, (map.get(effectiveKey) ?? 0) + 1);
    }
    return map;
  }, [concepts]);

  const dueTodayCount = useMemo(
    () => concepts.filter((c) => isReviewDue(c.nextReviewAt)).length,
    [concepts]
  );

  const hasUnsavedImportDraft = useMemo(
    () =>
      importDraft.content.trim().length > 0 ||
      importDraft.title.trim().length > 0 ||
      importDraft.aiDraft !== null,
    [importDraft]
  );

  const sectionNameList = useMemo(
    () => sections.map((s) => s.name),
    [sections]
  );

  const goHome = useCallback(() => {
    setPendingConfirm(null);
    setSelectedSlug(null);
    setActiveSectionName(null);
    setReviewQueueSlugs([]);
    setReviewQueueIndex(0);
    setFeynmanDirty(false);
    setMode("home");
  }, []);

  const performCloseImport = useCallback(() => {
    setPendingConfirm(null);
    setImportDraft(createEmptyDraft(sectionNameList[0] ?? "General"));
    setMode(importReturnTo === "section" && activeSectionName ? "section" : "home");
  }, [importReturnTo, activeSectionName, sectionNameList]);

  const requestCloseImport = useCallback(() => {
    if (hasUnsavedImportDraft) {
      setPendingConfirm({
        kind: "discardImport",
        title: "Discard unsaved lesson?",
        message: "Your pasted notes haven't been saved yet.",
        confirmLabel: "Discard",
        cancelLabel: "Keep Editing",
      });
      return;
    }
    performCloseImport();
  }, [hasUnsavedImportDraft, performCloseImport]);

  const performCloseSettings = useCallback(() => {
    setPendingConfirm(null);
    setSettingsDirty(false);
    setMode(settingsReturnTo);
  }, [settingsReturnTo]);

  const requestCloseSettings = useCallback(() => {
    if (settingsDirty) {
      setPendingConfirm({
        kind: "discardSettings",
        title: "Discard unsaved key?",
        message: "You typed an API key that hasn't been saved yet.",
        confirmLabel: "Discard",
        cancelLabel: "Keep Editing",
      });
      return;
    }
    performCloseSettings();
  }, [settingsDirty, performCloseSettings]);

  const performCloseFeynman = useCallback(() => {
    setPendingConfirm(null);
    setFeynmanDirty(false);
    setReviewQueueSlugs([]);
    setReviewQueueIndex(0);
    if (feynmanReturnTo === "detail" && selectedSlug) {
      setMode("detail");
    } else if (feynmanReturnTo === "section" && activeSectionName) {
      setSelectedSlug(null);
      setMode("section");
    } else {
      setMode("home");
    }
  }, [feynmanReturnTo, selectedSlug, activeSectionName]);

  const requestCloseFeynman = useCallback(() => {
    if (feynmanDirty) {
      setPendingConfirm({
        kind: "exitFeynman",
        title: "Exit Feynman session?",
        message: "Your written explanation hasn't been saved yet.",
        confirmLabel: "Exit",
        cancelLabel: "Keep Practicing",
      });
      return;
    }
    performCloseFeynman();
  }, [feynmanDirty, performCloseFeynman]);

  const performCloseEdit = useCallback(() => {
    setPendingConfirm(null);
    setEditDirty(false);
    setMode("detail");
  }, []);

  const requestCloseEdit = useCallback(() => {
    if (editDirty) {
      setPendingConfirm({
        kind: "discardEdit",
        title: "Discard lesson edits?",
        message: "Your unsaved changes to this lesson will be lost.",
        confirmLabel: "Discard",
        cancelLabel: "Keep Editing",
      });
      return;
    }
    performCloseEdit();
  }, [editDirty, performCloseEdit]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (pendingConfirm) {
        setPendingConfirm(null);
        return true;
      }
      if (mode === "tutorial") {
        void setAppMeta("onboarding_completed", "1");
        setMode("home");
        return true;
      }
      if (mode === "dateDial" || mode === "journey") {
        setMode("home");
        return true;
      }
      if (mode === "practice" && !practiceSessionActive) {
        setMode("home");
        return true;
      }
      if (mode === "edit") {
        requestCloseEdit();
        return true;
      }
      if (mode === "feynman") {
        requestCloseFeynman();
        return true;
      }
      if (mode === "import") {
        requestCloseImport();
        return true;
      }
      if (mode === "settings") {
        requestCloseSettings();
        return true;
      }
      if (mode === "detail") {
        setSelectedSlug(null);
        setMode(activeSectionName ? "section" : "home");
        return true;
      }
      if (mode === "section") {
        setActiveSectionName(null);
        setMode("home");
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [
    mode,
    pendingConfirm,
    practiceSessionActive,
    activeSectionName,
    requestCloseEdit,
    requestCloseFeynman,
    requestCloseImport,
    requestCloseSettings,
  ]);

  const activeConcept = useMemo(
    () => concepts.find((c) => c.slug === selectedSlug) ?? null,
    [concepts, selectedSlug]
  );

  const sectionConcepts = useMemo(
    () =>
      activeSectionName
        ? concepts.filter((c) => c.category === activeSectionName)
        : [],
    [concepts, activeSectionName]
  );

  const openImportFlow = (defaultSection?: string, returnTo: "home" | "section" = "home") => {
    const target = defaultSection ?? sectionNameList[0] ?? "General";
    setPendingConfirm(null);
    setImportDraft(createEmptyDraft(target));
    setImportReturnTo(returnTo);
    setMode("import");
  };

  const handleToggleDone = async (concept: ConceptWithProgress) => {
    const nextCompleted = concept.completedAt === null;
    await toggleConceptCompleted(concept.id, nextCompleted);
    const updated = await listConcepts();
    setConcepts(updated);
    if (nextCompleted) {
      goHome();
    }
  };

  const handleDeleteConcept = async (concept: ConceptWithProgress) => {
    await softDeleteConcept(concept.id);
    const [updated, updatedLinks] = await Promise.all([
      listConcepts(),
      listConceptLinks(),
    ]);
    setConcepts(updated);
    setConceptLinks(updatedLinks);
    goHome();
  };

  const handleConnectLesson = async (
    currentConceptId: string,
    otherConceptId: string,
    connectMode: ConnectMode
  ) => {
    if (connectMode === "prereq") {
      await upsertConceptLink({
        sourceId: otherConceptId,
        targetId: currentConceptId,
        relation: "prerequisite",
      });
    } else if (connectMode === "next") {
      await upsertConceptLink({
        sourceId: currentConceptId,
        targetId: otherConceptId,
        relation: "prerequisite",
      });
    } else {
      await upsertConceptLink({
        sourceId: currentConceptId,
        targetId: otherConceptId,
        relation: "related",
      });
    }
    const updatedLinks = await listConceptLinks();
    setConceptLinks(updatedLinks);
  };

  const handleUnlinkLesson = async (linkId: string) => {
    await removeConceptLink(linkId);
    const updatedLinks = await listConceptLinks();
    setConceptLinks(updatedLinks);
  };

  const handleReorderSectionConcepts = async (orderedIds: string[]) => {
    await updateConceptsOrder(orderedIds);
    const updated = await listConcepts();
    setConcepts(updated);
  };

  const handleCreateSection = async (name: string, description: string) => {
    await ensureSection(name, description);
    const updatedSections = await listSections();
    setSections(updatedSections);
  };

  const handleRenameSection = async (
    sectionId: string,
    oldName: string,
    newName: string,
    description: string
  ) => {
    await renameSection(sectionId, oldName, newName, description);
    const [updatedConcepts, updatedSections] = await Promise.all([
      listConcepts(),
      listSections(),
    ]);
    setConcepts(updatedConcepts);
    setSections(updatedSections);
    if (activeSectionName === oldName) {
      setActiveSectionName(newName);
    }
  };

  const handleDeleteSection = async (sectionId: string, sectionName: string) => {
    await deleteSectionAndLessons(sectionId, sectionName);
    const [updatedConcepts, updatedSections] = await Promise.all([
      listConcepts(),
      listSections(),
    ]);
    setConcepts(updatedConcepts);
    setSections(updatedSections);
    if (activeSectionName === sectionName) {
      goHome();
    }
  };

  const handleStartReviewForDate = (dateKey: string) => {
    const todayStr = toDateKey(new Date());
    const dueSlugs = concepts
      .filter((c) => {
        if (!c.nextReviewAt) return false;
        const k = toDateKey(new Date(c.nextReviewAt));
        const effective = k < todayStr ? todayStr : k;
        return effective === dateKey;
      })
      .map((c) => c.slug);

    if (dueSlugs.length === 0) return;
    setReviewQueueSlugs(dueSlugs);
    setReviewQueueIndex(0);
    setSelectedSlug(dueSlugs[0]);
    setFeynmanReturnTo("home");
    setMode("feynman");
  };

  const handleClozeRated = async (conceptId: string, gotIt: boolean) => {
    const target = concepts.find((c) => c.id === conceptId);
    if (!target) return;
    const scheduled = calculateNextReview(
      {
        intervalDays: target.intervalDays,
        easeFactor: target.easeFactor,
        repetitions: target.repetitions,
        nextReviewAt: target.nextReviewAt,
      },
      gotIt ? "nailed" : "forgot"
    );
    await saveFeynmanReview({
      conceptId: target.id,
      nextReviewAt: scheduled.nextReviewAt,
      intervalDays: scheduled.intervalDays,
      easeFactor: scheduled.easeFactor,
      repetitions: scheduled.repetitions,
      feynmanNote: target.feynmanNote ?? "",
      markCompleted: true,
    });
    const updated = await listConcepts();
    setConcepts(updated);
  };

  const handleStartDueTodayQueue = useCallback(() => {
    const dueSlugs = concepts
      .filter((c) => isReviewDue(c.nextReviewAt))
      .map((c) => c.slug);
    if (dueSlugs.length === 0) return;
    setPendingConfirm(null);
    setFeynmanDirty(false);
    setReviewQueueSlugs(dueSlugs);
    setReviewQueueIndex(0);
    setSelectedSlug(dueSlugs[0]);
    setFeynmanReturnTo("home");
    setMode("feynman");
  }, [concepts]);

  useEffect(() => {
    if (!pendingNotifReview || loading || mode === "tutorial") return;
    setPendingNotifReview(false);
    void Notifications.clearLastNotificationResponseAsync?.();
    handleStartDueTodayQueue();
  }, [pendingNotifReview, loading, mode, handleStartDueTodayQueue]);

  const handleGridTap = useCallback((x: number, y: number) => {
    setGridPulse({ x, y, key: Date.now() });
  }, []);

  const showUpdateTakeover =
    Boolean(otaUpdate?.available) && !dismissedUpdate;

  const showFloatingNav =
    !showUpdateTakeover &&
    !keyboardOpen &&
    (mode === "home" ||
      mode === "journey" ||
      mode === "dateDial" ||
      (mode === "practice" && !practiceSessionActive));

  const activeNavTab: NavTabId =
    mode === "practice" || mode === "journey" || mode === "dateDial"
      ? mode
      : "home";

  return (
    <View style={{ flex: 1, backgroundColor: "#000000" }}>
      <GridBackground pulsePoint={mode === "home" || mode === "dateDial" ? gridPulse : null} />
      <SafeAreaView style={{ flex: 1, backgroundColor: "transparent" }} edges={["top", "bottom"]}>
      {/* Inline White Confirmation Banner (Zero Native Alert / Zero Modal) */}
      {pendingConfirm ? (
        <View className="px-5 pt-3 pb-2 bg-background">
          <InlineConfirmCard
            title={pendingConfirm.title}
            message={pendingConfirm.message}
            confirmLabel={pendingConfirm.confirmLabel}
            cancelLabel={pendingConfirm.cancelLabel}
            onCancel={() => setPendingConfirm(null)}
            onConfirm={() => {
              if (pendingConfirm.kind === "discardImport") {
                performCloseImport();
              } else if (pendingConfirm.kind === "discardSettings") {
                performCloseSettings();
              } else if (pendingConfirm.kind === "discardEdit") {
                performCloseEdit();
              } else {
                performCloseFeynman();
              }
            }}
          />
        </View>
      ) : null}

      {/* Keep FeynmanScreen & EditLessonScreen mounted when jumping to Settings to add an AI key so drafts are 100% preserved */}
      {activeConcept &&
      (mode === "feynman" ||
        (mode === "settings" && settingsReturnTo === "feynman")) ? (
        <View
          style={{
            flex: 1,
            display: mode === "feynman" ? "flex" : "none",
          }}
        >
          <FeynmanScreen
            key={activeConcept.id}
            concept={activeConcept}
            hasAiKey={hasAiKey}
            queuePosition={
              reviewQueueSlugs.length > 1
                ? {
                    current: reviewQueueIndex + 1,
                    total: reviewQueueSlugs.length,
                  }
                : null
            }
            onDirtyChange={setFeynmanDirty}
            onOpenSettings={() => {
              setPendingConfirm(null);
              setSettingsReturnTo("feynman");
              setMode("settings");
            }}
            onRequestClose={requestCloseFeynman}
            onViewNotes={() => {
              setPendingConfirm(null);
              setFeynmanDirty(false);
              setReviewQueueSlugs([]);
              setReviewQueueIndex(0);
              setMode("detail");
            }}
            onCompleteReview={async (payload) => {
              const lessonFolder = activeConcept.category;
              await saveFeynmanReview(payload);
              const updated = await listConcepts();
              setConcepts(updated);
              if (
                reviewQueueSlugs.length > 0 &&
                reviewQueueIndex + 1 < reviewQueueSlugs.length
              ) {
                const nextIdx = reviewQueueIndex + 1;
                setReviewQueueIndex(nextIdx);
                setSelectedSlug(reviewQueueSlugs[nextIdx]);
              } else {
                setPendingConfirm(null);
                setSelectedSlug(null);
                setReviewQueueSlugs([]);
                setReviewQueueIndex(0);
                setFeynmanDirty(false);
                setActiveSectionName(lessonFolder);
                setMode("section");
              }
            }}
          />
        </View>
      ) : null}

      {activeConcept &&
      (mode === "edit" ||
        (mode === "settings" && settingsReturnTo === "edit")) ? (
        <View
          style={{
            flex: 1,
            display: mode === "edit" ? "flex" : "none",
          }}
        >
          <EditLessonScreen
            key={`edit-${activeConcept.id}`}
            concept={activeConcept}
            sections={sectionNameList}
            hasAiKey={hasAiKey}
            onDirtyChange={setEditDirty}
            onOpenSettings={() => {
              setPendingConfirm(null);
              setSettingsReturnTo("edit");
              setMode("settings");
            }}
            onRequestClose={requestCloseEdit}
            onSaved={async (updatedConcept) => {
              const [refreshedConcepts, refreshedSections] = await Promise.all([
                listConcepts(),
                listSections(),
              ]);
              setConcepts(refreshedConcepts);
              setSections(refreshedSections);
              setSelectedSlug(updatedConcept.slug);
              if (activeSectionName) {
                setActiveSectionName(updatedConcept.category);
              }
              setMode("detail");
            }}
          />
        </View>
      ) : null}

      {showUpdateTakeover && otaUpdate ? (
        <UpdateAvailableScreen
          releaseLabel={otaUpdate.releaseLabel}
          releaseNotes={otaUpdate.releaseNotes}
          onApplyUpdate={fetchAndReloadOtaUpdate}
          onSkipOffline={() => setDismissedUpdate(true)}
        />
      ) : mode === "feynman" || mode === "edit" ? null : mode === "tutorial" ? (
        <OnboardingTutorialScreen
          onFinish={() => {
            void setAppMeta("onboarding_completed", "1");
            setMode("home");
          }}
        />
      ) : mode === "dateDial" ? (
        <DateDialModal
          concepts={concepts}
          selectedDate={selectedDate}
          completionsByDate={completionsByDate}
          dueByDate={dueByDate}
          onSelectDate={setSelectedDate}
          onStartReviewForDate={handleStartReviewForDate}
          onOpenConcept={(slug) => {
            setActiveSectionName(null);
            setSelectedSlug(slug);
            setMode("detail");
          }}
          onStartFeynmanConcept={(slug) => {
            setReviewQueueSlugs([]);
            setReviewQueueIndex(0);
            setSelectedSlug(slug);
            setFeynmanReturnTo("home");
            setMode("feynman");
          }}
          onClose={() => setMode("home")}
          onGridTap={handleGridTap}
        />
      ) : mode === "practice" ? (
        <PracticeScreen
          concepts={concepts}
          folderNames={sectionNameList}
          hasAiKey={hasAiKey}
          onStartFeynmanConcept={(slug) => {
            setReviewQueueSlugs([]);
            setReviewQueueIndex(0);
            setSelectedSlug(slug);
            setFeynmanReturnTo("home");
            setMode("feynman");
          }}
          onStartDueReviewQueue={handleStartDueTodayQueue}
          onClozeRated={handleClozeRated}
          onSessionActiveChange={setPracticeSessionActive}
        />
      ) : mode === "journey" ? (
        <JourneyScreen
          concepts={concepts}
          conceptLinks={conceptLinks}
          folderNames={sectionNameList}
          hasAiKey={hasAiKey}
          onOpenLesson={(slug) => {
            setActiveSectionName(null);
            setSelectedSlug(slug);
            setMode("detail");
          }}
          onStartFeynman={(slug) => {
            setReviewQueueSlugs([]);
            setReviewQueueIndex(0);
            setSelectedSlug(slug);
            setFeynmanReturnTo("home");
            setMode("feynman");
          }}
        />
      ) : mode === "settings" ? (
        <SettingsScreen
          onAiKeyChanged={setHasAiKey}
          onLibrarySynced={async () => {
            const [refreshedConcepts, refreshedSections, refreshedLinks, updateStatus] =
              await Promise.all([
                listConcepts(),
                listSections(),
                listConceptLinks(),
                checkForOtaUpdate(),
              ]);
            setConcepts(refreshedConcepts);
            setSections(refreshedSections);
            setConceptLinks(refreshedLinks);
            if (updateStatus.available) {
              setDismissedUpdate(false);
              setOtaUpdate(updateStatus);
            }
          }}
          onReminderSettingsChanged={() =>
            syncSpacedReviewNotifications(concepts)
          }
          onDirtyChange={setSettingsDirty}
          onRequestClose={requestCloseSettings}
        />
      ) : mode === "import" ? (
        <ImportLessonSheet
          sections={sectionNameList}
          hasAiKey={hasAiKey}
          draft={importDraft}
          onChangeDraft={setImportDraft}
          onOpenSettings={() => {
            setPendingConfirm(null);
            setSettingsReturnTo("import");
            setMode("settings");
          }}
          onRequestClose={requestCloseImport}
          onImported={async (concept) => {
            const [refreshedConcepts, refreshedSections] = await Promise.all([
              listConcepts(),
              listSections(),
            ]);
            setConcepts(refreshedConcepts);
            setSections(refreshedSections);
            setImportDraft(createEmptyDraft(concept.category));
            setActiveSectionName(concept.category);
            setSelectedSlug(concept.slug);
            setMode("detail");
          }}
        />
      ) : mode === "detail" && activeConcept ? (
        <LessonDetailScreen
          concept={activeConcept}
          allConcepts={concepts}
          conceptLinks={conceptLinks}
          existingSections={sectionNameList}
          hasAiKey={hasAiKey}
          onBack={() => {
            setSelectedSlug(null);
            setMode(activeSectionName ? "section" : "home");
          }}
          onEdit={(concept) => {
            setPendingConfirm(null);
            setEditDirty(false);
            setSelectedSlug(concept.slug);
            setMode("edit");
          }}
          onLessonUpdated={async (updatedConcept) => {
            const [refreshedConcepts, refreshedSections, refreshedLinks] =
              await Promise.all([
                listConcepts(),
                listSections(),
                listConceptLinks(),
              ]);
            setConcepts(refreshedConcepts);
            setSections(refreshedSections);
            setConceptLinks(refreshedLinks);
            setSelectedSlug(updatedConcept.slug);
          }}
          onOpenLesson={(slug) => {
            setSelectedSlug(slug);
            setMode("detail");
          }}
          onStartFeynman={(concept) => {
            setReviewQueueSlugs([]);
            setReviewQueueIndex(0);
            setSelectedSlug(concept.slug);
            setFeynmanReturnTo("detail");
            setMode("feynman");
          }}
          onConnectLesson={(otherId, connectMode) =>
            handleConnectLesson(activeConcept.id, otherId, connectMode)
          }
          onUnlinkLesson={handleUnlinkLesson}
          onToggleDone={(concept) => void handleToggleDone(concept)}
          onDelete={(concept) => void handleDeleteConcept(concept)}
        />
      ) : mode === "section" && activeSectionName ? (
        <SectionDetailScreen
          sectionName={activeSectionName}
          concepts={sectionConcepts}
          onBack={() => {
            setActiveSectionName(null);
            setMode("home");
          }}
          onOpenConcept={(slug) => {
            const target = concepts.find((c) => c.slug === slug);
            if (target && isReviewDue(target.nextReviewAt)) {
              setPendingConfirm(null);
              setFeynmanDirty(false);
              setReviewQueueSlugs([]);
              setReviewQueueIndex(0);
              setSelectedSlug(slug);
              setFeynmanReturnTo("section");
              setMode("feynman");
              return;
            }
            setSelectedSlug(slug);
            setMode("detail");
          }}
          onReorderConcepts={handleReorderSectionConcepts}
          onAddLessonHere={() => openImportFlow(activeSectionName, "section")}
        />
      ) : (
        <HomeScreen
          concepts={concepts}
          sections={sections}
          selectedDate={selectedDate}
          loading={loading}
          error={error}
          hasAiKey={hasAiKey}
          onOpenDateDial={() => setMode("dateDial")}
          onCreateSection={handleCreateSection}
          onRenameSection={handleRenameSection}
          onDeleteSection={handleDeleteSection}
          onRetry={() => void loadLibrary()}
          onOpenSection={(sectionName) => {
            setActiveSectionName(sectionName);
            setMode("section");
          }}
          onOpenConcept={(slug) => {
            setActiveSectionName(null);
            setSelectedSlug(slug);
            setMode("detail");
          }}
          onOpenImport={(defaultSection) => openImportFlow(defaultSection, "home")}
          onOpenSettings={() => {
            setPendingConfirm(null);
            setSettingsReturnTo("home");
            setMode("settings");
          }}
          onOpenTutorial={() => {
            setPendingConfirm(null);
            setMode("tutorial");
          }}
          onGridTap={handleGridTap}
          createFolderRequestId={createFolderRequestId}
        />
      )}
      </SafeAreaView>
      {showFloatingNav ? (
        <FloatingNavBar
          activeTab={activeNavTab}
          dueCount={dueTodayCount}
          onSelectTab={(tab) => {
            setPendingConfirm(null);
            setMode(tab);
          }}
          onPressNewLesson={() => openImportFlow(undefined, "home")}
          onPressNewFolder={() => {
            setPendingConfirm(null);
            setMode("home");
            setCreateFolderRequestId((n) => n + 1);
          }}
        />
      ) : null}
      {showIntro ? (
        <IntroGridOverlay
          fontsReady={fontsLoaded}
          onFinish={() => setShowIntro(false)}
        />
      ) : null}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider defaultTheme="dark">
        <StatusBar style="light" />
        <AfaiuApp />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
