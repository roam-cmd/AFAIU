export const FOLDER_SEPARATOR = " / ";
export const PARENT_SCOPE_PREFIX = "__parent__:";

export interface ParsedFolderPath {
  parent: string | null;
  child: string;
  full: string;
  isSubfolder: boolean;
}

export interface FolderSummaryInput {
  id: string | null;
  name: string;
  description: string;
  total: number;
  completed: number;
}

export interface GroupedFolderSummary extends FolderSummaryInput {
  percent: number;
  status: "Completed" | "In Progress" | "New";
  subfolderCount: number;
  isParentGroup: boolean;
}

export interface SubfolderSummary extends GroupedFolderSummary {
  shortName: string;
  parentName: string;
}

/**
 * Splits strictly on " / " (space-slash-space) so labels like "CI/CD" or
 * "TCP/IP" stay intact while "AWS / EC2" maps to parent "AWS" and child "EC2".
 * Intentionally capped at 1 nesting level ("Parent / Subfolder").
 */
export function parseFolderPath(rawName: string): ParsedFolderPath {
  const cleaned = rawName.trim();
  const idx = cleaned.indexOf(FOLDER_SEPARATOR);
  if (idx <= 0) {
    return {
      parent: null,
      child: cleaned,
      full: cleaned,
      isSubfolder: false,
    };
  }
  const parent = cleaned.slice(0, idx).trim();
  const child = cleaned
    .slice(idx + FOLDER_SEPARATOR.length)
    .split(FOLDER_SEPARATOR)
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" - ");

  if (!parent || !child) {
    return {
      parent: null,
      child: cleaned,
      full: cleaned,
      isSubfolder: false,
    };
  }
  return {
    parent,
    child,
    full: `${parent}${FOLDER_SEPARATOR}${child}`,
    isSubfolder: true,
  };
}

export function formatFolderPath(parent: string | null | undefined, name: string): string {
  const cleanChild = name
    .trim()
    .split(FOLDER_SEPARATOR)
    .map((p) => p.trim())
    .filter(Boolean)
    .join(" - ");
  const cleanParent = parent?.trim();
  if (!cleanParent) {
    return parseFolderPath(name).full;
  }
  const normalizedParent = parseFolderPath(cleanParent).parent ?? cleanParent;
  if (!cleanChild) return normalizedParent;
  return `${normalizedParent}${FOLDER_SEPARATOR}${cleanChild}`;
}

export function isParentScopeValue(scope: string): boolean {
  return scope.startsWith(PARENT_SCOPE_PREFIX);
}

export function makeParentScopeValue(parentName: string): string {
  return `${PARENT_SCOPE_PREFIX}${parentName}`;
}

export function unwrapParentScopeValue(scope: string): string | null {
  return isParentScopeValue(scope)
    ? scope.slice(PARENT_SCOPE_PREFIX.length)
    : null;
}

export function isInParentFolder(category: string, parentName: string): boolean {
  const cleanParent = parentName.trim();
  if (!cleanParent) return false;
  return (
    category === cleanParent ||
    category.startsWith(`${cleanParent}${FOLDER_SEPARATOR}`)
  );
}

export function matchesFolderScope(category: string, scope: string): boolean {
  if (!scope || scope === "ALL") return true;
  const parentTarget = unwrapParentScopeValue(scope);
  if (parentTarget !== null) {
    return isInParentFolder(category, parentTarget);
  }
  return category === scope;
}

export function getScopeDisplayLabel(scope: string): string {
  const parentTarget = unwrapParentScopeValue(scope);
  if (parentTarget !== null) {
    return `${parentTarget} (All)`;
  }
  return scope;
}

export function getParentFolderNames(folderNames: string[]): string[] {
  const parents = new Set<string>();
  for (const name of folderNames) {
    const parsed = parseFolderPath(name);
    if (parsed.isSubfolder && parsed.parent) {
      parents.add(parsed.parent);
    }
  }
  return Array.from(parents).sort((a, b) => a.localeCompare(b));
}

/**
 * Builds folder filter options for Practice / Journey screens:
 * parent-group rollup options ("__parent__:AWS") appear right before their
 * individual subfolders ("AWS / EC2", "AWS / S3", ...).
 */
export function buildFolderScopeOptions(
  folderNames: string[]
): Array<{ value: string; label: string; isParentGroup: boolean }> {
  const parents = new Set(getParentFolderNames(folderNames));
  const sortedNames = [...folderNames].sort((a, b) => a.localeCompare(b));
  const result: Array<{ value: string; label: string; isParentGroup: boolean }> = [];
  const emittedParents = new Set<string>();

  for (const name of sortedNames) {
    const parsed = parseFolderPath(name);
    const groupKey = parsed.isSubfolder && parsed.parent ? parsed.parent : name;

    if (parents.has(groupKey) && !emittedParents.has(groupKey)) {
      result.push({
        value: makeParentScopeValue(groupKey),
        label: `${groupKey} (All)`,
        isParentGroup: true,
      });
      emittedParents.add(groupKey);
    }

    if (parsed.isSubfolder) {
      result.push({
        value: name,
        label: name,
        isParentGroup: false,
      });
    } else if (!parents.has(name)) {
      result.push({
        value: name,
        label: name,
        isParentGroup: false,
      });
    }
  }

  return result;
}

function deriveStatus(
  total: number,
  completed: number
): "Completed" | "In Progress" | "New" {
  if (total > 0 && completed === total) return "Completed";
  if (completed > 0) return "In Progress";
  return "New";
}

/**
 * Rolls up 1-level subfolders ("AWS / EC2") into a single root folder card ("AWS")
 * while keeping top-level standalone folders unchanged.
 */
export function groupFoldersForRoot(
  items: FolderSummaryInput[]
): GroupedFolderSummary[] {
  const grouped = new Map<
    string,
    {
      id: string | null;
      name: string;
      description: string;
      total: number;
      completed: number;
      subfolderNames: Set<string>;
      directExists: boolean;
    }
  >();

  for (const item of items) {
    const parsed = parseFolderPath(item.name);
    const rootName = parsed.isSubfolder && parsed.parent ? parsed.parent : item.name;
    const existing = grouped.get(rootName) ?? {
      id: null,
      name: rootName,
      description: "",
      total: 0,
      completed: 0,
      subfolderNames: new Set<string>(),
      directExists: false,
    };

    existing.total += item.total;
    existing.completed += item.completed;

    if (!parsed.isSubfolder) {
      existing.directExists = true;
      existing.id = item.id;
      if (item.description) {
        existing.description = item.description;
      }
    } else {
      existing.subfolderNames.add(item.name);
    }

    grouped.set(rootName, existing);
  }

  return Array.from(grouped.values()).map((entry) => {
    const subfolderCount = entry.subfolderNames.size;
    const percent =
      entry.total > 0 ? Math.round((entry.completed / entry.total) * 100) : 0;
    const fallbackDesc =
      subfolderCount > 0 && !entry.description
        ? `${subfolderCount} subfolder${subfolderCount === 1 ? "" : "s"}`
        : entry.description;
    return {
      id: entry.id,
      name: entry.name,
      description: fallbackDesc,
      total: entry.total,
      completed: entry.completed,
      percent,
      status: deriveStatus(entry.total, entry.completed),
      subfolderCount,
      isParentGroup: subfolderCount > 0,
    };
  });
}

export function getSubfoldersForParent(
  items: FolderSummaryInput[],
  parentName: string
): SubfolderSummary[] {
  const cleanParent = parentName.trim();
  const result: SubfolderSummary[] = [];

  for (const item of items) {
    const parsed = parseFolderPath(item.name);
    if (!parsed.isSubfolder || parsed.parent !== cleanParent) continue;
    const percent =
      item.total > 0 ? Math.round((item.completed / item.total) * 100) : 0;
    result.push({
      ...item,
      percent,
      status: deriveStatus(item.total, item.completed),
      subfolderCount: 0,
      isParentGroup: false,
      shortName: parsed.child,
      parentName: cleanParent,
    });
  }

  return result.sort((a, b) => a.shortName.localeCompare(b.shortName));
}
