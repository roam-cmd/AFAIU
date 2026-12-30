import React, { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Check } from "lucide-react-native";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import {
  formatSeriesPartTitle,
  type UserImportConcept,
  type UserImportSeries,
} from "@/schemas/lesson";

interface SeriesChecklistPreviewProps {
  series: UserImportSeries;
  sourceLabel: string;
  existingSections: string[];
  defaultSection?: string;
  allowReplaceToggle?: boolean;
  saving?: boolean;
  onCancel: () => void;
  onConfirmSave: (payload: {
    category: string;
    lessons: UserImportConcept[];
    replaceOriginal: boolean;
  }) => Promise<void>;
}

export function SeriesChecklistPreview({
  series,
  sourceLabel,
  existingSections,
  defaultSection,
  allowReplaceToggle = false,
  saving = false,
  onCancel,
  onConfirmSave,
}: SeriesChecklistPreviewProps) {
  const [selectedIndices, setSelectedIndices] = useState<number[]>(() =>
    series.lessons.map((_, idx) => idx)
  );
  const [targetSection, setTargetSection] = useState<string>(
    defaultSection?.trim() || series.category || existingSections[0] || "General"
  );
  const [replaceOriginal, setReplaceOriginal] = useState(allowReplaceToggle);

  useEffect(() => {
    setSelectedIndices(series.lessons.map((_, idx) => idx));
    setTargetSection(
      defaultSection?.trim() || series.category || existingSections[0] || "General"
    );
  }, [series, defaultSection, existingSections]);

  const toggleIndex = (idx: number) => {
    setSelectedIndices((prev) =>
      prev.includes(idx)
        ? prev.filter((i) => i !== idx)
        : [...prev, idx].sort((a, b) => a - b)
    );
  };

  const chosenLessons = useMemo(
    () =>
      selectedIndices
        .map((idx) => series.lessons[idx])
        .filter((item): item is UserImportConcept => item !== undefined),
    [selectedIndices, series.lessons]
  );

  const dedicatedFolderName = series.seriesTitle.trim();
  const hasDedicatedInList = existingSections.some(
    (s) => s.toLowerCase() === dedicatedFolderName.toLowerCase()
  );

  return (
    <Card className="p-4 border-foreground bg-background gap-3.5">
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Badge variant="default">
          {`${sourceLabel} · ${series.lessons.length} PARTS`}
        </Badge>
        <Text className="text-[11px] font-semibold text-muted-foreground">
          {`${chosenLessons.length} selected`}
        </Text>
      </View>

      <View className="gap-0.5">
        <Text className="text-base font-bold text-foreground">
          {series.seriesTitle}
        </Text>
        <Text className="text-xs text-muted-foreground leading-5">
          Parts are saved Unread in order and automatically chained (Part 1 → Part 2 → ...) on Journey.
        </Text>
      </View>

      {/* Checklist of proposed parts */}
      <View className="gap-2">
        {series.lessons.map((lesson, idx) => {
          const isChecked = selectedIndices.includes(idx);
          const posInSelection = selectedIndices.indexOf(idx);
          const displayTitle =
            isChecked && chosenLessons.length > 1
              ? formatSeriesPartTitle(lesson.title, posInSelection, chosenLessons.length)
              : lesson.title;
          return (
            <Pressable
              key={`sp-${idx}-${lesson.title}`}
              onPress={() => toggleIndex(idx)}
              className={`rounded-lg border p-3 flex-row items-start gap-2.5 active:opacity-80 ${
                isChecked
                  ? "border-foreground bg-card"
                  : "border-border bg-card/50 opacity-60"
              }`}
            >
              <View
                className={`w-5 h-5 rounded-md border items-center justify-center mt-0.5 ${
                  isChecked
                    ? "border-foreground bg-foreground"
                    : "border-muted-foreground bg-background"
                }`}
              >
                {isChecked ? (
                  <Check size={12} color="#000000" strokeWidth={2.8} />
                ) : null}
              </View>
              <View className="flex-1 min-w-0 gap-0.5">
                <Text
                  numberOfLines={2}
                  className="text-xs font-bold text-foreground leading-4"
                >
                  {displayTitle}
                </Text>
                <Text
                  numberOfLines={2}
                  className="text-[11px] text-muted-foreground leading-4"
                >
                  {lesson.tagline}
                </Text>
                <Text
                  style={{ fontFamily: "monospace" }}
                  className="text-[10px] text-muted-foreground mt-0.5"
                >
                  {`${lesson.blocks.length} block${lesson.blocks.length === 1 ? "" : "s"}`}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* Folder picker + 1-tap New Folder option */}
      <View className="gap-1.5">
        <Text className="text-[11px] uppercase tracking-widest text-muted-foreground">
          Save Series To Folder
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
        >
          {dedicatedFolderName && !hasDedicatedInList ? (
            <Pressable
              onPress={() => setTargetSection(dedicatedFolderName)}
              className={`rounded-full border px-3.5 py-2 ${
                targetSection === dedicatedFolderName
                  ? "border-foreground bg-foreground"
                  : "border-border bg-card"
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  targetSection === dedicatedFolderName
                    ? "text-background"
                    : "text-foreground"
                }`}
              >
                {`+ New: ${dedicatedFolderName}`}
              </Text>
            </Pressable>
          ) : null}
          {existingSections.map((name) => {
            const active = targetSection === name;
            return (
              <Pressable
                key={`sf-${name}`}
                onPress={() => setTargetSection(name)}
                className={`rounded-full border px-3.5 py-2 ${
                  active
                    ? "border-foreground bg-foreground"
                    : "border-border bg-card"
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    active ? "text-background" : "text-foreground"
                  }`}
                >
                  {name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Replace vs Keep Original toggle (for existing giant lessons) */}
      {allowReplaceToggle ? (
        <View className="gap-1.5">
          <Text className="text-[11px] uppercase tracking-widest text-muted-foreground">
            Original Giant Lesson
          </Text>
          <View className="flex-row gap-2">
            <Pressable
              onPress={() => setReplaceOriginal(true)}
              className={`flex-1 rounded-lg border py-2.5 px-3 items-center ${
                replaceOriginal
                  ? "border-foreground bg-foreground"
                  : "border-border bg-card"
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  replaceOriginal ? "text-background" : "text-foreground"
                }`}
              >
                Replace Original
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setReplaceOriginal(false)}
              className={`flex-1 rounded-lg border py-2.5 px-3 items-center ${
                !replaceOriginal
                  ? "border-foreground bg-foreground"
                  : "border-border bg-card"
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  !replaceOriginal ? "text-background" : "text-foreground"
                }`}
              >
                Keep Original
              </Text>
            </Pressable>
          </View>
          <Text className="text-[11px] text-muted-foreground leading-4">
            {replaceOriginal
              ? "Avoids duplicate Feynman reviews and re-wires existing Journey connections onto Part 1 and the last part."
              : "Keeps the original lesson untouched alongside the new linked parts."}
          </Text>
        </View>
      ) : null}

      <View className="flex-row gap-2 pt-1">
        <Button
          variant="outline"
          size="sm"
          disabled={saving}
          onPress={onCancel}
        >
          Cancel
        </Button>
        <Button
          variant="default"
          size="sm"
          className="flex-1"
          loading={saving}
          disabled={saving || chosenLessons.length === 0}
          onPress={() =>
            void onConfirmSave({
              category: targetSection,
              lessons: chosenLessons,
              replaceOriginal,
            })
          }
        >
          {`Save ${chosenLessons.length} Part${chosenLessons.length === 1 ? "" : "s"} to "${targetSection}"`}
        </Button>
      </View>
    </Card>
  );
}
