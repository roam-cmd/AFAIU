import React from "react";
import { Pressable, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { Text } from "@/components/ui/text";

interface InlineConfirmCardProps {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function InlineConfirmCard({
  title,
  message,
  confirmLabel,
  cancelLabel = "Cancel",
  loading = false,
  onConfirm,
  onCancel,
}: InlineConfirmCardProps) {
  return (
    <Animated.View
      entering={FadeInDown.duration(160)}
      className="rounded-xl bg-foreground p-4 border border-foreground gap-3"
    >
      <View className="gap-1">
        <Text className="text-base font-bold text-background">{title}</Text>
        <Text className="text-xs text-background/75 leading-5">{message}</Text>
      </View>

      <View className="flex-row gap-2">
        <Pressable
          disabled={loading}
          onPress={onCancel}
          className="flex-1 rounded-lg border border-background/25 py-2.5 px-3 items-center justify-center active:opacity-75"
        >
          <Text className="text-xs font-semibold text-background">
            {cancelLabel}
          </Text>
        </Pressable>
        <Pressable
          disabled={loading}
          onPress={onConfirm}
          className="flex-1 rounded-lg bg-background py-2.5 px-3 items-center justify-center active:opacity-80"
        >
          <Text className="text-xs font-semibold text-foreground">
            {loading ? "Working..." : confirmLabel}
          </Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}
