import React, { useMemo } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Animated, { FadeInDown, FadeInRight } from "react-native-reanimated";
import { Check, Plus } from "lucide-react-native";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import { BackgroundPaths } from "@/components/visuals/BackgroundPaths";
import type { ConceptWithProgress } from "@/db/conceptRepository";

interface SectionDetailScreenProps {
  sectionName: string;
  concepts: ConceptWithProgress[];
  onBack: () => void;
  onOpenConcept: (slug: string) => void;
  onAddLessonHere: () => void;
}

export function SectionDetailScreen({
  sectionName,
  concepts,
  onBack,
  onOpenConcept,
  onAddLessonHere,
}: SectionDetailScreenProps) {
  const completedCount = useMemo(
    () => concepts.filter((c) => c.completedAt !== null).length,
    [concepts]
  );
  const percent =
    concepts.length > 0 ? Math.round((completedCount / concepts.length) * 100) : 0;

  return (
    <Animated.View entering={FadeInRight.duration(220)} className="flex-1 bg-background">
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
            <Button
              variant="default"
              size="sm"
              icon={<Plus size={14} color="#000000" />}
              onPress={onAddLessonHere}
            >
              Add Lesson
            </Button>
          </View>

          <Text variant="h2" className="text-foreground">
            {sectionName}
          </Text>
          <View className="flex-row items-center gap-3 mt-3">
            <View className="flex-1 h-1.5 rounded-full bg-secondary overflow-hidden">
              <View
                className="h-full bg-foreground rounded-full"
                style={{ width: `${percent}%` }}
              />
            </View>
            <Text className="text-xs font-semibold text-muted-foreground">
              {`${completedCount}/${concepts.length} (${percent}%)`}
            </Text>
          </View>
        </View>

        <View className="px-5 pt-5">
          {concepts.length === 0 ? (
            <Card className="p-6 border-border bg-card items-center gap-3">
              <Text className="text-base font-semibold text-foreground">
                This section is empty
              </Text>
              <Text variant="muted" className="text-center">
                Paste notes or a ChatGPT lesson to start learning here.
              </Text>
              <Button variant="default" size="sm" onPress={onAddLessonHere}>
                Add First Lesson
              </Button>
            </Card>
          ) : (
            <View className="gap-3">
              {concepts.map((concept, idx) => {
                const isDone = concept.completedAt !== null;
                return (
                  <Animated.View
                    key={concept.id}
                    entering={FadeInDown.delay(idx * 35).duration(220)}
                  >
                    <Pressable onPress={() => onOpenConcept(concept.slug)}>
                      <Card className="p-4 border-border bg-card active:opacity-80">
                        <View className="flex-row items-center justify-between mb-1.5">
                          <Text className="text-xs uppercase tracking-wider text-muted-foreground">
                            {isDone ? "Completed" : "Ready to study"}
                          </Text>
                          {isDone ? (
                            <View className="w-5 h-5 rounded-full bg-foreground items-center justify-center">
                              <Check size={12} color="#000000" />
                            </View>
                          ) : null}
                        </View>
                        <Text className="text-base font-semibold text-foreground">
                          {concept.title}
                        </Text>
                        <Text variant="muted" className="mt-1 leading-5">
                          {concept.tagline}
                        </Text>
                      </Card>
                    </Pressable>
                  </Animated.View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </Animated.View>
  );
}
