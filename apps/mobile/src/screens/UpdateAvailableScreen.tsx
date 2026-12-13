import React, { useState } from "react";
import { ScrollView, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { Download, Sparkles } from "lucide-react-native";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";

interface UpdateAvailableScreenProps {
  releaseLabel: string | null;
  releaseNotes: string[];
  onApplyUpdate: () => Promise<void>;
  onSkipOffline: () => void;
}

export function UpdateAvailableScreen({
  releaseLabel,
  releaseNotes,
  onApplyUpdate,
  onSkipOffline,
}: UpdateAvailableScreenProps) {
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUpdate = async () => {
    if (applying) return;
    setApplying(true);
    setError(null);
    try {
      await onApplyUpdate();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not download the update right now. You can continue offline and try again later."
      );
      setApplying(false);
    }
  };

  const displayNotes =
    releaseNotes.length > 0
      ? releaseNotes
      : [
          "New features, visual improvements, and bug fixes are ready.",
          "Your local lessons, schedules, and API keys stay completely safe.",
        ];

  return (
    <Animated.View
      entering={FadeIn.duration(220)}
      className="flex-1 bg-transparent justify-between"
    >
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 24, paddingTop: 28, gap: 18 }}
      >
        <View className="flex-row items-center justify-between">
          <Badge variant="default">
            {releaseLabel ? `UPDATE READY · ${releaseLabel}` : "UPDATE READY"}
          </Badge>
        </View>

        {/* Monochrome Hero Card */}
        <View className="rounded-2xl bg-foreground p-5 border border-foreground gap-3">
          <View className="w-12 h-12 rounded-xl bg-background/10 items-center justify-center">
            <Sparkles size={24} color="#000000" />
          </View>
          <View className="gap-1.5">
            <Text
              style={{ fontFamily: "Jura_700Bold", fontSize: 26, lineHeight: 32 }}
              className="text-background font-extrabold"
            >
              {releaseLabel
                ? `AFAIU ${releaseLabel} Is Ready`
                : "A New Update Is Ready"}
            </Text>
            <Text className="text-sm text-background/75 leading-5">
              Download the latest over-the-air update in seconds. All your folders, Feynman history, and schedules stay intact.
            </Text>
          </View>
        </View>

        {/* What's New Details */}
        <Card className="p-4 border-border bg-card gap-3">
          <Text className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
            What&apos;s New in This Update
          </Text>
          <View className="gap-2.5">
            {displayNotes.map((note, idx) => (
              <View
                key={`rn-${idx}`}
                className="flex-row items-start gap-2.5 rounded-lg border border-border bg-background p-3"
              >
                <Text
                  style={{ fontFamily: "monospace" }}
                  className="text-xs font-bold text-foreground mt-0.5"
                >
                  {`0${idx + 1}`}
                </Text>
                <Text className="flex-1 text-xs text-foreground leading-5">
                  {note}
                </Text>
              </View>
            ))}
          </View>
        </Card>

        {error ? (
          <View className="rounded-xl bg-foreground p-3.5 border border-foreground">
            <Text className="text-xs font-medium text-background leading-5">
              {error}
            </Text>
          </View>
        ) : null}
      </ScrollView>

      {/* Bottom Action Bar */}
      <View className="px-6 pt-3 pb-6 border-t border-border bg-background/90 gap-2.5">
        <Button
          variant="default"
          loading={applying}
          icon={<Download size={16} color="#000000" />}
          onPress={() => void handleUpdate()}
        >
          {applying ? "Downloading Update..." : "Update & Restart Now"}
        </Button>
        <Button
          variant="outline"
          disabled={applying}
          onPress={onSkipOffline}
        >
          Not Now (Study Offline)
        </Button>
      </View>
    </Animated.View>
  );
}
