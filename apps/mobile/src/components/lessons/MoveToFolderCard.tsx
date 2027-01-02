import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { Folder, FolderPlus, Search, X } from "lucide-react-native";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import {
  FOLDER_SEPARATOR,
  formatFolderPath,
  getParentFolderNames,
  parseFolderPath,
} from "@/services/folderPaths";

interface MoveToFolderCardProps {
  title: string;
  currentCategory?: string;
  existingSections: string[];
  busy?: boolean;
  onCancel: () => void;
  onSelectTarget: (targetCategory: string) => Promise<void>;
}

export function MoveToFolderCard({
  title,
  currentCategory,
  existingSections,
  busy = false,
  onCancel,
  onSelectTarget,
}: MoveToFolderCardProps) {
  const [query, setQuery] = useState("");
  const [creatingNew, setCreatingNew] = useState(false);
  const [newParent, setNewParent] = useState<string>("");
  const [newName, setNewName] = useState("");

  const sortedSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...existingSections]
      .sort((a, b) => a.localeCompare(b))
      .filter((name) => !q || name.toLowerCase().includes(q));
  }, [existingSections, query]);

  const parentCandidates = useMemo(() => {
    const set = new Set<string>(getParentFolderNames(existingSections));
    for (const name of existingSections) {
      const parsed = parseFolderPath(name);
      if (!parsed.isSubfolder) set.add(parsed.full);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [existingSections]);

  const previewTarget = useMemo(() => {
    const trimmed = newName.trim();
    if (!trimmed) return "";
    return newParent ? formatFolderPath(newParent, trimmed) : parseFolderPath(trimmed).full;
  }, [newParent, newName]);

  return (
    <Animated.View entering={FadeInDown.duration(160)}>
      <Card className="p-4 border-foreground bg-card gap-3">
        <View className="flex-row items-center justify-between gap-2">
          <Text className="text-xs font-bold uppercase tracking-widest text-foreground flex-1 min-w-0">
            {title}
          </Text>
          <Pressable
            onPress={onCancel}
            hitSlop={8}
            disabled={busy}
            className="p-1 rounded-md active:opacity-70"
          >
            <X size={16} color="#A1A1AA" />
          </Pressable>
        </View>

        {!creatingNew ? (
          <>
            {existingSections.length > 5 ? (
              <Input
                value={query}
                onChangeText={setQuery}
                placeholder="Filter folders or subfolders..."
                leadingIcon={<Search size={14} color="#A1A1AA" />}
                trailingIcon={
                  query.length > 0 ? (
                    <Pressable onPress={() => setQuery("")} hitSlop={8}>
                      <X size={14} color="#A1A1AA" />
                    </Pressable>
                  ) : undefined
                }
              />
            ) : null}

            <ScrollView
              style={{ maxHeight: 220 }}
              nestedScrollEnabled
              showsVerticalScrollIndicator={false}
            >
              <View className="gap-1.5">
                {sortedSections.map((sec) => {
                  const isCurrent = currentCategory === sec;
                  const parsed = parseFolderPath(sec);
                  return (
                    <Pressable
                      key={`mv-${sec}`}
                      disabled={busy || isCurrent}
                      onPress={() => void onSelectTarget(sec)}
                      className={`rounded-lg border px-3 py-2.5 flex-row items-center justify-between gap-2 ${
                        isCurrent
                          ? "border-border bg-secondary/50 opacity-50"
                          : "border-border bg-background active:border-foreground"
                      }`}
                    >
                      <View className="flex-row items-center gap-2 flex-1 min-w-0">
                        <Folder size={14} color={isCurrent ? "#71717A" : "#FFFFFF"} />
                        <Text
                          numberOfLines={1}
                          className="text-xs text-foreground flex-1 min-w-0"
                        >
                          {parsed.isSubfolder && parsed.parent ? (
                            <>
                              <Text className="text-xs text-muted-foreground">
                                {`${parsed.parent}${FOLDER_SEPARATOR}`}
                              </Text>
                              <Text className="text-xs font-semibold text-foreground">
                                {parsed.child}
                              </Text>
                            </>
                          ) : (
                            <Text className="text-xs font-semibold text-foreground">
                              {parsed.full}
                            </Text>
                          )}
                        </Text>
                      </View>
                      <Text
                        style={{ fontFamily: "monospace" }}
                        className="text-[10px] uppercase tracking-wider text-muted-foreground shrink-0"
                      >
                        {isCurrent ? "Current" : "Move"}
                      </Text>
                    </Pressable>
                  );
                })}
                {sortedSections.length === 0 ? (
                  <Text className="text-xs text-muted-foreground py-2 text-center">
                    No matching folders. Create a new folder or subfolder below.
                  </Text>
                ) : null}
              </View>
            </ScrollView>

            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              icon={<FolderPlus size={14} color="#FFFFFF" />}
              onPress={() => setCreatingNew(true)}
            >
              + New Folder or Subfolder
            </Button>
          </>
        ) : (
          <View className="gap-2.5">
            <View className="gap-1.5">
              <Text className="text-[11px] uppercase tracking-wider text-muted-foreground">
                Parent Folder (Optional)
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6 }}
              >
                <Pressable
                  onPress={() => setNewParent("")}
                  className={`rounded-full border px-3 py-1.5 ${
                    !newParent
                      ? "border-foreground bg-foreground"
                      : "border-border bg-background"
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      !newParent ? "text-background" : "text-foreground"
                    }`}
                  >
                    None (Top-Level)
                  </Text>
                </Pressable>
                {parentCandidates.map((p) => {
                  const active = newParent === p;
                  return (
                    <Pressable
                      key={`mvp-${p}`}
                      onPress={() => setNewParent(p)}
                      className={`rounded-full border px-3 py-1.5 ${
                        active
                          ? "border-foreground bg-foreground"
                          : "border-border bg-background"
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold ${
                          active ? "text-background" : "text-foreground"
                        }`}
                      >
                        {p}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            <Input
              autoFocus
              value={newName}
              onChangeText={setNewName}
              placeholder={
                newParent
                  ? `Subfolder name (e.g. EC2)`
                  : `Folder or "Parent / Subfolder"`
              }
            />

            {previewTarget ? (
              <Text className="text-[11px] text-muted-foreground">
                {`Destination: ${previewTarget}`}
              </Text>
            ) : null}

            <View className="flex-row gap-2">
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                disabled={busy}
                onPress={() => setCreatingNew(false)}
              >
                Back
              </Button>
              <Button
                variant="default"
                size="sm"
                className="flex-1"
                loading={busy}
                disabled={
                  busy ||
                  !previewTarget ||
                  previewTarget === currentCategory
                }
                onPress={() => void onSelectTarget(previewTarget)}
              >
                Create & Move
              </Button>
            </View>
          </View>
        )}
      </Card>
    </Animated.View>
  );
}
