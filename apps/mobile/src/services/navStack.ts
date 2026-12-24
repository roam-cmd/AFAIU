export type ScreenMode =
  | "home"
  | "tutorial"
  | "clock"
  | "practice"
  | "journey"
  | "dateDial"
  | "section"
  | "detail"
  | "edit"
  | "feynman"
  | "import"
  | "settings";

export type DateDialViewMode = "dial" | "list";
export type ClockTabMode = "timer" | "record";

export interface NavEntry {
  mode: ScreenMode;
  selectedSlug: string | null;
  activeSectionName: string | null;
  dateDialView: DateDialViewMode;
  clockTab: ClockTabMode;
}

export function createHomeEntry(): NavEntry {
  return {
    mode: "home",
    selectedSlug: null,
    activeSectionName: null,
    dateDialView: "dial",
    clockTab: "timer",
  };
}

export function createTabEntry(
  tab: "home" | "practice" | "journey" | "dateDial",
  dateDialView: DateDialViewMode = "dial"
): NavEntry {
  return {
    mode: tab,
    selectedSlug: null,
    activeSectionName: null,
    dateDialView: tab === "dateDial" ? dateDialView : "dial",
    clockTab: "timer",
  };
}

export function areNavEntriesEqual(a: NavEntry, b: NavEntry): boolean {
  return (
    a.mode === b.mode &&
    a.selectedSlug === b.selectedSlug &&
    a.activeSectionName === b.activeSectionName
  );
}

/**
 * Push a new screen snapshot onto the stack. Avoids pushing an identical
 * duplicate on top of itself so rapid double-taps never require two Backs.
 */
export function pushNavEntry(stack: NavEntry[], next: NavEntry): NavEntry[] {
  const safeStack = stack.length > 0 ? stack : [createHomeEntry()];
  const top = safeStack[safeStack.length - 1];
  if (areNavEntriesEqual(top, next)) {
    return [
      ...safeStack.slice(0, -1),
      {
        ...next,
        dateDialView: next.dateDialView ?? top.dateDialView,
        clockTab: next.clockTab ?? top.clockTab,
      },
    ];
  }
  return [...safeStack, next];
}

/**
 * Update metadata (such as DateDial viewMode or Clock tab) on the top entry
 * without pushing a new Back step.
 */
export function patchTopNavEntry(
  stack: NavEntry[],
  patch: Partial<NavEntry>
): NavEntry[] {
  if (stack.length === 0) return [{ ...createHomeEntry(), ...patch }];
  const top = stack[stack.length - 1];
  return [...stack.slice(0, -1), { ...top, ...patch }];
}

/**
 * Replace the top entry (e.g., Import -> newly created Lesson Detail so Back
 * returns to the folder/Home where "+" was pressed instead of the empty form).
 */
export function replaceTopNavEntry(
  stack: NavEntry[],
  next: NavEntry
): NavEntry[] {
  if (stack.length === 0) return [next];
  return [...stack.slice(0, -1), next];
}

/**
 * Pop one screen off the stack. Never returns an empty stack (falls back to Home).
 */
export function popNavEntry(stack: NavEntry[]): {
  stack: NavEntry[];
  previous: NavEntry;
} {
  if (stack.length <= 1) {
    const home = createHomeEntry();
    return { stack: [home], previous: home };
  }
  const nextStack = stack.slice(0, -1);
  return { stack: nextStack, previous: nextStack[nextStack.length - 1] };
}

/**
 * Strip entries referencing deleted lesson slug(s) so Back never lands on a
 * deleted lesson screen.
 */
export function stripDeletedLessonEntries(
  stack: NavEntry[],
  deletedSlugs: string[]
): NavEntry[] {
  if (deletedSlugs.length === 0) return stack;
  const deletedSet = new Set(deletedSlugs);
  const filtered = stack.filter(
    (entry) =>
      !(
        (entry.mode === "detail" ||
          entry.mode === "edit" ||
          entry.mode === "feynman") &&
        entry.selectedSlug !== null &&
        deletedSet.has(entry.selectedSlug)
      )
  );
  return filtered.length > 0 ? filtered : [createHomeEntry()];
}

/**
 * Returns the nearest entry below the top that matches `predicate`, or null.
 */
export function findPreviousEntryIndex(
  stack: NavEntry[],
  predicate: (entry: NavEntry) => boolean
): number {
  for (let i = stack.length - 2; i >= 0; i -= 1) {
    if (predicate(stack[i])) return i;
  }
  return -1;
}

export function getPreviousEntry(stack: NavEntry[]): NavEntry | null {
  return stack.length >= 2 ? stack[stack.length - 2] : null;
}
