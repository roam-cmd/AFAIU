import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  TextInput,
  View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import {
  ChevronRight,
  BookOpen,
  Calendar,
  ChevronDown,
  Clock,
  Folder,
  FolderPlus,
  KeyRound,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InlineConfirmCard } from "@/components/ui/inline-confirm-card";
import { Input } from "@/components/ui/input";
import { KeyboardScrollView } from "@/components/ui/keyboard-scroll-view";
import { Text } from "@/components/ui/text";
import {
  FolderCabinet,
  FolderQuickOpenBar,
  FolderViewToggle,
  type FolderItem,
  type FolderViewMode,
} from "@/components/visuals/FolderCabinet";
import type { ConceptWithProgress } from "@/db/conceptRepository";
import type { Section } from "@/schemas/lesson";
import { groupFoldersForRoot } from "@/services/folderPaths";

interface HomeScreenProps {
  concepts: ConceptWithProgress[];
  sections: Section[];
  selectedDate: Date;
  loading: boolean;
  error: string | null;
  hasAiKey: boolean;
  clockRunning?: boolean;
  onOpenClock: () => void;
  onOpenDateDial: () => void;
  onCreateSection: (name: string, description: string) => Promise<void>;
  onRenameSection: (
    sectionId: string | null,
    oldName: string,
    newName: string,
    description: string
  ) => Promise<void>;
  onDeleteSection: (sectionId: string | null, sectionName: string) => Promise<void>;
  onRetry: () => void;
  onOpenSection: (sectionName: string) => void;
  onOpenConcept: (slug: string) => void;
  onOpenImport: (defaultSection?: string) => void;
  onOpenSettings: () => void;
  onOpenTutorial?: () => void;
  onGridTap?: (x: number, y: number) => void;
  createFolderRequestId?: number;
  folderViewMode?: FolderViewMode;
  onChangeFolderViewMode?: (mode: FolderViewMode) => void;
}

const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function HomeScreen({
  concepts,
  sections,
  selectedDate,
  loading,
  error,
  hasAiKey,
  clockRunning = false,
  onOpenClock,
  onOpenDateDial,
  onCreateSection,
  onRenameSection,
  onDeleteSection,
  onRetry,
  onOpenSection,
  onOpenConcept,
  onOpenImport,
  onOpenSettings,
  onOpenTutorial,
  onGridTap,
  createFolderRequestId,
  folderViewMode = "cabinet",
  onChangeFolderViewMode,
}: HomeScreenProps) {
  const insets = useSafeAreaInsets();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedFolderName, setSelectedFolderName] = useState<string | null>(null);

  // Zero-Modal inline white cards
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [topMenuOpen, setTopMenuOpen] = useState(false);
  const [sectionMenuTarget, setSectionMenuTarget] = useState<FolderItem | null>(null);
  const [sectionFormMode, setSectionFormMode] = useState<"create" | "edit" | null>(null);
  const [sectionNameDraft, setSectionNameDraft] = useState("");
  const [sectionDescDraft, setSectionDescDraft] = useState("");
  const [editingTarget, setEditingTarget] = useState<{
    id: string | null;
    oldName: string;
    oldDescription: string;
  } | null>(null);
  const [confirmDiscardForm, setConfirmDiscardForm] = useState(false);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<FolderItem | null>(null);

  useEffect(() => {
    if (!createFolderRequestId) return;
    setAddMenuOpen(false);
    setTopMenuOpen(false);
    setSectionMenuTarget(null);
    setSectionNameDraft("");
    setSectionDescDraft("");
    setEditingTarget(null);
    setSectionFormMode("create");
  }, [createFolderRequestId]);

  const headerDateLabel = useMemo(() => {
    const month = MONTHS_SHORT[selectedDate.getMonth()];
    const day = String(selectedDate.getDate()).padStart(2, "0");
    const weekday = WEEKDAYS_SHORT[selectedDate.getDay()];
    return `${month} ${day} · ${weekday}`;
  }, [selectedDate]);

  const folderItems = useMemo<FolderItem[]>(() => {
    const byName = new Map<
      string,
      { id: string | null; name: string; description: string; total: number; completed: number }
    >();

    for (const sec of sections) {
      byName.set(sec.name, {
        id: sec.id,
        name: sec.name,
        description: sec.description ?? "",
        total: 0,
        completed: 0,
      });
    }
    for (const concept of concepts) {
      const existing = byName.get(concept.category) ?? {
        id: null,
        name: concept.category,
        description: "",
        total: 0,
        completed: 0,
      };
      existing.total += 1;
      if (concept.completedAt !== null) {
        existing.completed += 1;
      }
      byName.set(concept.category, existing);
    }

    return groupFoldersForRoot(Array.from(byName.values()));
  }, [sections, concepts]);

  const normalizedQuery = query.trim().toLowerCase();

  const matchingFolders = useMemo(() => {
    if (!normalizedQuery) return folderItems;
    return folderItems.filter(
      (f) =>
        f.name.toLowerCase().includes(normalizedQuery) ||
        f.description.toLowerCase().includes(normalizedQuery)
    );
  }, [folderItems, normalizedQuery]);

  const matchingLessons = useMemo(() => {
    if (!normalizedQuery) return [];
    return concepts.filter(
      (c) =>
        c.title.toLowerCase().includes(normalizedQuery) ||
        c.tagline.toLowerCase().includes(normalizedQuery) ||
        c.category.toLowerCase().includes(normalizedQuery)
    );
  }, [concepts, normalizedQuery]);

  // Single O(N) top-3 partial selection (avoids full sort & repeated Date.parse calls)
  const recentLessons = useMemo(() => {
    if (concepts.length === 0) return [];
    const top: Array<{ concept: ConceptWithProgress; time: number }> = [];
    for (let i = 0; i < concepts.length; i++) {
      const c = concepts[i];
      const parsed = Date.parse(c.updatedAt);
      const time = Number.isNaN(parsed) ? 0 : parsed;
      let insertAt = top.length;
      while (insertAt > 0) {
        const prev = top[insertAt - 1];
        if (
          time > prev.time ||
          (time === prev.time && c.id.localeCompare(prev.concept.id) > 0)
        ) {
          insertAt -= 1;
        } else {
          break;
        }
      }
      if (insertAt < 3) {
        top.splice(insertAt, 0, { concept: c, time });
        if (top.length > 3) top.pop();
      }
    }
    return top.map((entry) => entry.concept);
  }, [concepts]);

  const resetSectionForm = () => {
    setSectionFormMode(null);
    setSectionNameDraft("");
    setSectionDescDraft("");
    setEditingTarget(null);
    setConfirmDiscardForm(false);
  };

  const closeSectionFormSafely = () => {
    const origName = editingTarget?.oldName ?? "";
    const origDesc = editingTarget?.oldDescription ?? "";
    const dirty =
      sectionNameDraft.trim() !== origName ||
      sectionDescDraft.trim() !== origDesc;

    if (dirty && (sectionNameDraft.trim() || sectionDescDraft.trim())) {
      setConfirmDiscardForm(true);
      return;
    }
    resetSectionForm();
  };

  const handleConfirmSectionForm = async () => {
    const trimmedName = sectionNameDraft.trim();
    const trimmedDesc = sectionDescDraft.trim();
    if (!trimmedName) return;

    if (sectionFormMode === "create") {
      await onCreateSection(trimmedName, trimmedDesc);
      setSelectedFolderName(trimmedName);
    } else if (sectionFormMode === "edit" && editingTarget) {
      await onRenameSection(
        editingTarget.id,
        editingTarget.oldName,
        trimmedName,
        trimmedDesc
      );
      setSelectedFolderName(trimmedName);
    }
    resetSectionForm();
  };

  const activeCabinetFolder = useMemo(() => {
    if (matchingFolders.length === 0) return null;
    return (
      matchingFolders.find((f) => f.name === selectedFolderName) ??
      matchingFolders[0]
    );
  }, [matchingFolders, selectedFolderName]);

  const showQuickOpenBar =
    !loading &&
    !error &&
    folderViewMode === "cabinet" &&
    !sectionFormMode &&
    !sectionMenuTarget &&
    !confirmDeleteTarget &&
    activeCabinetFolder !== null;

  return (
    <View
      className="flex-1 bg-transparent"
      onTouchStart={(e) =>
        onGridTap?.(e.nativeEvent.pageX, e.nativeEvent.pageY)
      }
    >
      <KeyboardScrollView
        className="flex-1"
        basePaddingBottom={showQuickOpenBar ? 196 : 124}
      >
        {/* Minimal Monochrome Header with Date Pill + Toggleable Search */}
        <View className="relative px-5 pt-4 pb-5 border-b border-border overflow-hidden">

          <View className="flex-row items-center justify-between">
            <Pressable
              onPress={onOpenDateDial}
              accessibilityLabel="Open date dial"
              className="flex-row items-center gap-2 rounded-full border border-border bg-card/90 px-3.5 py-2 active:opacity-80"
            >
              <Calendar size={14} color="#FFFFFF" />
              <Text className="text-xs font-semibold text-foreground">
                {headerDateLabel}
              </Text>
              <ChevronDown size={14} color="#A1A1AA" />
            </Pressable>

            <View className="flex-row items-center gap-1">
              <Pressable
                onPress={onOpenClock}
                accessibilityLabel="Open study clock"
                className="w-10 h-10 rounded-full items-center justify-center active:opacity-70"
              >
                <Clock size={19} color="#FFFFFF" />
                {clockRunning ? (
                  <View
                    style={{
                      position: "absolute",
                      top: 8,
                      right: 8,
                      width: 7,
                      height: 7,
                      borderRadius: 4,
                      backgroundColor: "#FFFFFF",
                      borderWidth: 1.5,
                      borderColor: "#000000",
                    }}
                  />
                ) : null}
              </Pressable>
              <Pressable
                onPress={() => {
                  setSearchOpen((prev) => {
                    if (prev) setQuery("");
                    return !prev;
                  });
                }}
                accessibilityLabel="Search"
                className="w-10 h-10 rounded-full items-center justify-center active:opacity-70"
              >
                {searchOpen ? (
                  <X size={19} color="#FFFFFF" />
                ) : (
                  <Search size={19} color="#FFFFFF" />
                )}
              </Pressable>
              <Pressable
                onPress={() => {
                  setTopMenuOpen(false);
                  setSectionMenuTarget(null);
                  setAddMenuOpen((prev) => !prev);
                }}
                accessibilityLabel="Create new lesson or folder"
                className="w-10 h-10 rounded-full items-center justify-center active:opacity-70"
              >
                {addMenuOpen ? (
                  <X size={19} color="#FFFFFF" />
                ) : (
                  <Plus size={20} color="#FFFFFF" />
                )}
              </Pressable>
              <Pressable
                onPress={() => {
                  setAddMenuOpen(false);
                  setSectionMenuTarget(null);
                  setTopMenuOpen((prev) => !prev);
                }}
                accessibilityLabel="More options"
                className="w-10 h-10 rounded-full items-center justify-center active:opacity-70"
              >
                {topMenuOpen ? (
                  <X size={19} color="#FFFFFF" />
                ) : (
                  <MoreVertical size={20} color="#FFFFFF" />
                )}
              </Pressable>
            </View>
          </View>
        </View>

        <View className="px-5 pt-5 gap-4">
          {/* Inline White Plus Menu Card: New Lesson / New Folder (Zero Modal) */}
          {addMenuOpen ? (
            <Animated.View
              entering={FadeInDown.duration(160)}
              className="rounded-xl bg-foreground p-4 border border-foreground gap-1.5"
            >
              <Text
                style={{ fontFamily: "monospace" }}
                className="text-[11px] font-bold uppercase tracking-widest text-background/60 mb-1"
              >
                CREATE
              </Text>
              <Pressable
                onPress={() => {
                  setAddMenuOpen(false);
                  onOpenImport(selectedFolderName ?? undefined);
                }}
                className="flex-row items-center gap-3 rounded-lg px-3 py-3 active:bg-background/10"
              >
                <Plus size={18} color="#000000" />
                <Text className="text-sm font-semibold text-background">
                  New Lesson
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setAddMenuOpen(false);
                  setTopMenuOpen(false);
                  setSectionMenuTarget(null);
                  setSectionNameDraft("");
                  setSectionDescDraft("");
                  setEditingTarget(null);
                  setSectionFormMode("create");
                }}
                className="flex-row items-center gap-3 rounded-lg px-3 py-3 active:bg-background/10"
              >
                <FolderPlus size={18} color="#000000" />
                <Text className="text-sm font-semibold text-background">
                  New Folder
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setAddMenuOpen(false)}
                className="mt-1 rounded-lg border border-background/20 py-2.5 items-center active:opacity-75"
              >
                <Text className="text-xs font-semibold text-background">Close</Text>
              </Pressable>
            </Animated.View>
          ) : null}

          {/* Inline White Menu Card (Zero Modal) */}
          {topMenuOpen ? (
            <Animated.View
              entering={FadeInDown.duration(160)}
              className="rounded-xl bg-foreground p-4 border border-foreground gap-1.5"
            >
              <Text
                style={{ fontFamily: "monospace" }}
                className="text-[11px] font-bold uppercase tracking-widest text-background/60 mb-1"
              >
                MENU
              </Text>
              <Pressable
                onPress={() => {
                  setTopMenuOpen(false);
                  setSectionMenuTarget(null);
                  setSectionNameDraft("");
                  setSectionDescDraft("");
                  setEditingTarget(null);
                  setSectionFormMode("create");
                }}
                className="flex-row items-center gap-3 rounded-lg px-3 py-3 active:bg-background/10"
              >
                <FolderPlus size={18} color="#000000" />
                <Text className="text-sm font-semibold text-background">
                  New Folder
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setTopMenuOpen(false);
                  onOpenSettings();
                }}
                className="flex-row items-center gap-3 rounded-lg px-3 py-3 active:bg-background/10"
              >
                <KeyRound size={18} color="#000000" />
                <Text className="text-sm font-semibold text-background">
                  {hasAiKey ? "Settings & AI (Connected)" : "Settings & Cloud Sync"}
                </Text>
              </Pressable>
              {onOpenTutorial ? (
                <Pressable
                  onPress={() => {
                    setTopMenuOpen(false);
                    onOpenTutorial();
                  }}
                  className="flex-row items-center gap-3 rounded-lg px-3 py-3 active:bg-background/10"
                >
                  <BookOpen size={18} color="#000000" />
                  <Text className="text-sm font-semibold text-background">
                    App Tutorial
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => setTopMenuOpen(false)}
                className="mt-1 rounded-lg border border-background/20 py-2.5 items-center active:opacity-75"
              >
                <Text className="text-xs font-semibold text-background">Close</Text>
              </Pressable>
            </Animated.View>
          ) : null}

          {/* Inline White Folder Actions Card (Zero Modal) */}
          {sectionMenuTarget ? (
            <Animated.View
              entering={FadeInDown.duration(160)}
              className="rounded-xl bg-foreground p-4 border border-foreground gap-1.5"
            >
              <Text
                style={{ fontFamily: "monospace" }}
                className="text-[11px] font-bold uppercase tracking-widest text-background/60"
              >
                FOLDER ACTIONS
              </Text>
              <Text className="text-base font-extrabold text-background mb-1">
                {sectionMenuTarget.name}
              </Text>
              <Pressable
                onPress={() => {
                  const name = sectionMenuTarget.name;
                  setSectionMenuTarget(null);
                  onOpenImport(name);
                }}
                className="flex-row items-center gap-3 rounded-lg px-3 py-3 active:bg-background/10"
              >
                <Plus size={18} color="#000000" />
                <Text className="text-sm font-semibold text-background">
                  Add Lesson Here
                </Text>
              </Pressable>
              {sectionMenuTarget ? (
                <>
                  <Pressable
                    onPress={() => {
                      const target = sectionMenuTarget;
                      setSectionMenuTarget(null);
                      setEditingTarget({
                        id: target.id,
                        oldName: target.name,
                        oldDescription: target.description,
                      });
                      setSectionNameDraft(target.name);
                      setSectionDescDraft(target.description);
                      setSectionFormMode("edit");
                    }}
                    className="flex-row items-center gap-3 rounded-lg px-3 py-3 active:bg-background/10"
                  >
                    <Pencil size={18} color="#000000" />
                    <Text className="text-sm font-semibold text-background">
                      Edit Name & Description
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      const target = sectionMenuTarget;
                      setSectionMenuTarget(null);
                      setConfirmDeleteTarget(target);
                    }}
                    className="flex-row items-center gap-3 rounded-lg px-3 py-3 active:bg-background/10"
                  >
                    <Trash2 size={18} color="#000000" />
                    <Text className="text-sm font-semibold text-background">
                      Delete Folder & Lessons
                    </Text>
                  </Pressable>
                </>
              ) : null}
              <Pressable
                onPress={() => setSectionMenuTarget(null)}
                className="mt-1 rounded-lg border border-background/20 py-2.5 items-center active:opacity-75"
              >
                <Text className="text-xs font-semibold text-background">Cancel</Text>
              </Pressable>
            </Animated.View>
          ) : null}

          {/* Inline White Delete Folder Confirmation (Zero Alert) */}
          {confirmDeleteTarget ? (
            <InlineConfirmCard
              title="Delete Folder?"
              message={`Delete "${confirmDeleteTarget.name}" and all ${confirmDeleteTarget.total} lesson${confirmDeleteTarget.total === 1 ? "" : "s"} inside it? This cannot be undone.`}
              confirmLabel="Delete All"
              onCancel={() => setConfirmDeleteTarget(null)}
              onConfirm={() => {
                const target = confirmDeleteTarget;
                setConfirmDeleteTarget(null);
                if (selectedFolderName === target.name) {
                  setSelectedFolderName(null);
                }
                void onDeleteSection(target.id, target.name);
              }}
            />
          ) : null}

          {/* Inline White Create / Edit Folder Form Card (Zero Modal) */}
          {sectionFormMode ? (
            <Animated.View
              entering={FadeInDown.duration(160)}
              className="rounded-xl bg-foreground p-4 border border-foreground gap-3"
            >
              <Text className="text-base font-extrabold text-background">
                {sectionFormMode === "edit" ? "Edit Folder" : "New Folder"}
              </Text>
              <TextInput
                value={sectionNameDraft}
                onChangeText={setSectionNameDraft}
                placeholder='Folder name (e.g. AWS or AWS / EC2)'
                placeholderTextColor="#71717A"
                autoFocus
                style={{
                  borderWidth: 1,
                  borderColor: "#D4D4D8",
                  borderRadius: 8,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  color: "#000000",
                  backgroundColor: "#FAFAFA",
                  fontSize: 14,
                }}
              />
              <TextInput
                multiline
                numberOfLines={3}
                value={sectionDescDraft}
                onChangeText={setSectionDescDraft}
                placeholder="Short description (optional)..."
                placeholderTextColor="#71717A"
                textAlignVertical="top"
                style={{
                  borderWidth: 1,
                  borderColor: "#D4D4D8",
                  borderRadius: 8,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  color: "#000000",
                  backgroundColor: "#FAFAFA",
                  fontSize: 14,
                  minHeight: 84,
                }}
              />

              {confirmDiscardForm ? (
                <View className="rounded-lg bg-background p-3 gap-2">
                  <Text className="text-xs font-semibold text-foreground">
                    Discard unsaved folder changes?
                  </Text>
                  <View className="flex-row gap-2">
                    <Pressable
                      onPress={() => setConfirmDiscardForm(false)}
                      className="flex-1 rounded-md border border-border py-2 items-center"
                    >
                      <Text className="text-xs font-semibold text-foreground">
                        Keep Editing
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={resetSectionForm}
                      className="flex-1 rounded-md bg-foreground py-2 items-center"
                    >
                      <Text className="text-xs font-semibold text-background">
                        Discard
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <View className="flex-row gap-2">
                  <Pressable
                    onPress={closeSectionFormSafely}
                    className="flex-1 rounded-lg border border-background/25 py-2.5 items-center active:opacity-75"
                  >
                    <Text className="text-xs font-semibold text-background">
                      Cancel
                    </Text>
                  </Pressable>
                  <Pressable
                    disabled={!sectionNameDraft.trim()}
                    onPress={() => void handleConfirmSectionForm()}
                    className={`flex-1 rounded-lg bg-background py-2.5 items-center ${
                      !sectionNameDraft.trim() ? "opacity-40" : "active:opacity-80"
                    }`}
                  >
                    <Text className="text-xs font-semibold text-foreground">
                      {sectionFormMode === "edit" ? "Save Changes" : "Create Folder"}
                    </Text>
                  </Pressable>
                </View>
              )}
            </Animated.View>
          ) : null}

          {searchOpen ? (
            <Animated.View
              entering={FadeInDown.duration(180)}
              className="flex-row items-center rounded-lg border border-border bg-card px-3"
            >
              <Search size={16} color="#A1A1AA" />
              <Input
                value={query}
                onChangeText={setQuery}
                placeholder="Search folders or lessons..."
                autoFocus
                className="flex-1 border-0 bg-transparent px-2.5"
              />
              {query.length > 0 ? (
                <Pressable onPress={() => setQuery("")} className="p-1.5">
                  <X size={16} color="#A1A1AA" />
                </Pressable>
              ) : null}
            </Animated.View>
          ) : null}

          {loading ? (
            <View className="py-16 items-center">
              <ActivityIndicator size="small" color="#FFFFFF" />
              <Text variant="muted" className="mt-3">
                Loading your folders...
              </Text>
            </View>
          ) : error ? (
            <Card className="p-4 border-foreground bg-card gap-3">
              <Text className="text-sm font-semibold text-foreground">
                Could not load library
              </Text>
              <Text variant="muted">{error}</Text>
              <Button variant="outline" size="sm" onPress={onRetry}>
                Retry
              </Button>
            </Card>
          ) : (
            <>
              {normalizedQuery && matchingLessons.length > 0 ? (
                <View className="gap-2.5">
                  <Text className="text-xs uppercase tracking-widest text-muted-foreground">
                    Matching Lessons
                  </Text>
                  {matchingLessons.map((lesson) => (
                    <Pressable
                      key={lesson.id}
                      onPress={() => onOpenConcept(lesson.slug)}
                    >
                      <Card className="p-3.5 border-border bg-card active:opacity-80">
                        <Text className="text-xs text-muted-foreground">
                          {lesson.category}
                        </Text>
                        <Text className="text-base font-semibold text-foreground mt-0.5">
                          {lesson.title}
                        </Text>
                      </Card>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {!normalizedQuery && recentLessons.length > 0 ? (
                <View className="gap-2 items-start w-full">
                  <Text className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                    Recently Added
                  </Text>
                  <View className="w-full gap-2">
                    {recentLessons.map((lesson) => (
                      <Pressable
                        key={`recent-${lesson.id}`}
                        onPress={() => onOpenConcept(lesson.slug)}
                        className="w-full rounded-lg border border-border bg-card px-3.5 py-2.5 active:opacity-80"
                      >
                        <Text
                          numberOfLines={1}
                          className="text-sm font-semibold text-foreground text-left"
                        >
                          {lesson.title}
                        </Text>
                        <Text
                          numberOfLines={1}
                          className="text-[11px] text-muted-foreground text-left mt-0.5"
                        >
                          {lesson.category}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}

              {matchingFolders.length > 0 ? (
                <View className="flex-row items-center justify-between gap-2 pt-1">
                  <Text className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                    {`Folders (${matchingFolders.length})`}
                  </Text>
                  {onChangeFolderViewMode ? (
                    <FolderViewToggle
                      mode={folderViewMode}
                      onChange={onChangeFolderViewMode}
                    />
                  ) : null}
                </View>
              ) : null}

              {matchingFolders.length === 0 ? (
                <Card className="p-6 border-border bg-card items-center gap-2">
                  <Text className="text-base font-semibold text-foreground">
                    {normalizedQuery ? "No matching folders" : "No folders yet"}
                  </Text>
                  <Text variant="muted" className="text-center">
                    {normalizedQuery
                      ? "Try another keyword or clear search."
                      : "Tap ⋮ above to create your first folder, or + to add a lesson."}
                  </Text>
                </Card>
              ) : folderViewMode === "list" ? (
                <View className="gap-2.5">
                  {matchingFolders.map((folder) => (
                    <Pressable
                      key={`fl-${folder.name}`}
                      onPress={() => onOpenSection(folder.name)}
                    >
                      <Card className="p-3.5 border-border bg-card active:opacity-80 gap-2">
                        <View className="flex-row items-center justify-between gap-2">
                          <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
                            <Folder size={16} color="#FFFFFF" />
                            <View className="flex-1 min-w-0">
                              <Text
                                numberOfLines={1}
                                className="text-sm font-bold text-foreground"
                              >
                                {folder.name}
                              </Text>
                              {folder.description ? (
                                <Text
                                  numberOfLines={1}
                                  className="text-[11px] text-muted-foreground"
                                >
                                  {folder.description}
                                </Text>
                              ) : null}
                            </View>
                          </View>
                          <View className="flex-row items-center gap-1.5 shrink-0">
                            <Text
                              style={{ fontFamily: "monospace" }}
                              className="text-[11px] text-muted-foreground"
                            >
                              {`${folder.completed}/${folder.total}`}
                            </Text>
                            <Pressable
                              onPress={(e) => {
                                e.stopPropagation();
                                setTopMenuOpen(false);
                                setSectionMenuTarget(folder);
                              }}
                              hitSlop={10}
                              className="w-8 h-8 rounded-full items-center justify-center active:opacity-70"
                            >
                              <MoreVertical size={15} color="#A1A1AA" />
                            </Pressable>
                            <ChevronRight size={15} color="#A1A1AA" />
                          </View>
                        </View>
                        <View className="h-1 rounded-full bg-secondary overflow-hidden">
                          <View
                            className="h-full bg-foreground rounded-full"
                            style={{ width: `${folder.percent}%` }}
                          />
                        </View>
                      </Card>
                    </Pressable>
                  ))}
                </View>
              ) : (
                <FolderCabinet
                  folders={matchingFolders}
                  selectedFolderName={selectedFolderName}
                  onSelectFolder={setSelectedFolderName}
                  onOpenFolder={onOpenSection}
                  onOpenFolderMenu={(folder) => {
                    setTopMenuOpen(false);
                    setSectionMenuTarget(folder);
                  }}
                />
              )}
            </>
          )}
        </View>
      </KeyboardScrollView>

      {showQuickOpenBar && activeCabinetFolder ? (
        <FolderQuickOpenBar
          label={activeCabinetFolder.name}
          subtitle={`${activeCabinetFolder.completed}/${activeCabinetFolder.total} done · Double-tap tab or tap Open`}
          bottomOffset={Math.max(8, insets.bottom) + 84}
          onOpen={() => onOpenSection(activeCabinetFolder.name)}
          onOpenMenu={() => {
            setTopMenuOpen(false);
            setSectionMenuTarget(activeCabinetFolder);
          }}
        />
      ) : null}
    </View>
  );
}
