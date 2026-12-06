import React, { useState } from "react";
import { ScrollView, View } from "react-native";
import Animated, { FadeInRight } from "react-native-reanimated";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InlineConfirmCard } from "@/components/ui/inline-confirm-card";
import { Text } from "@/components/ui/text";
import { LessonRenderer } from "@/components/lessons/LessonRenderer";
import { BackgroundPaths } from "@/components/visuals/BackgroundPaths";
import type { ConceptWithProgress } from "@/db/conceptRepository";

interface LessonDetailScreenProps {
  concept: ConceptWithProgress;
  onBack: () => void;
  onStartFeynman: (concept: ConceptWithProgress) => void;
  onToggleDone: (concept: ConceptWithProgress) => void;
  onDelete: (concept: ConceptWithProgress) => void;
}

export function LessonDetailScreen({
  concept,
  onBack,
  onStartFeynman,
  onToggleDone,
  onDelete,
}: LessonDetailScreenProps) {
  const isDone = concept.completedAt !== null;
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  return (
    <Animated.View entering={FadeInRight.duration(200)} className="flex-1 bg-background">
    <ScrollView
      className="flex-1"
      contentContainerStyle={{ paddingBottom: 48 }}
    >
      <View className="relative px-5 pt-4 pb-6 border-b border-border overflow-hidden">
        <BackgroundPaths height={210} lineCount={14} />
        <View className="flex-row items-center justify-between mb-4">
          <Button variant="outline" size="sm" onPress={onBack}>
            Back
          </Button>
          <View className="flex-row items-center gap-2">
            {concept.isCustomOverride ? (
              <Badge variant="secondary">CUSTOM</Badge>
            ) : null}
            <Badge variant="outline">{concept.category}</Badge>
          </View>
        </View>
        <Text variant="h2" className="text-foreground">
          {concept.title}
        </Text>
        <Text variant="muted" className="mt-2 leading-6">
          {concept.tagline}
        </Text>
      </View>

      <View className="px-5 pt-5">
        <LessonRenderer blocks={concept.blocks} />

        <View className="mt-6 gap-2.5">
          <Button
            variant="default"
            onPress={() => onStartFeynman(concept)}
          >
            Practice with Feynman
          </Button>
          <Button
            variant="outline"
            onPress={() => onToggleDone(concept)}
          >
            {isDone ? "Completed — Mark Unread" : "Mark Lesson Complete"}
          </Button>
          {confirmingDelete ? (
            <InlineConfirmCard
              title="Delete Lesson?"
              message={`Remove "${concept.title}" from your local library?`}
              confirmLabel="Delete"
              onCancel={() => setConfirmingDelete(false)}
              onConfirm={() => {
                setConfirmingDelete(false);
                onDelete(concept);
              }}
            />
          ) : (
            <Button variant="ghost" onPress={() => setConfirmingDelete(true)}>
              Delete Lesson
            </Button>
          )}
        </View>
      </View>
    </ScrollView>
    </Animated.View>
  );
}
