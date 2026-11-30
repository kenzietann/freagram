import type { FolderDto } from '@freagram/shared';

export interface FolderNode {
  folder: FolderDto;
  depth: number;
  children: FolderNode[];
}

const byName = (a: FolderDto, b: FolderDto) =>
  a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });

/** Turns the flat list from the API into a tree, siblings sorted by name. */
export function buildFolderTree(folders: readonly FolderDto[]): FolderNode[] {
  const childrenOf = new Map<string | null, FolderDto[]>();
  const ids = new Set(folders.map((folder) => folder.id));
  for (const folder of folders) {
    // A folder whose parent is missing is shown at the top rather than lost.
    const key =
      folder.parentId && ids.has(folder.parentId) ? folder.parentId : null;
    const siblings = childrenOf.get(key) ?? [];
    siblings.push(folder);
    childrenOf.set(key, siblings);
  }
  const build = (parentId: string | null, depth: number): FolderNode[] =>
    (childrenOf.get(parentId) ?? []).sort(byName).map((folder) => ({
      folder,
      depth,
      children: build(folder.id, depth + 1),
    }));
  return build(null, 0);
}

/** The folder and its ancestors, outermost first (for breadcrumbs). */
export function folderPath(
  folders: readonly FolderDto[],
  folderId: string | null,
): FolderDto[] {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const path: FolderDto[] = [];
  let current = folderId ? byId.get(folderId) : undefined;
  // The length guard makes a (theoretically impossible) cycle harmless.
  while (current && path.length <= folders.length) {
    path.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return path;
}

/** Ids of the folder and everything nested inside it. */
export function subtreeIds(
  folders: readonly FolderDto[],
  folderId: string,
): Set<string> {
  const result = new Set<string>([folderId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const folder of folders) {
      if (
        folder.parentId &&
        result.has(folder.parentId) &&
        !result.has(folder.id)
      ) {
        result.add(folder.id);
        grew = true;
      }
    }
  }
  return result;
}

/** Depth-first, flattened view of the tree (for pickers and menus). */
export function flattenTree(nodes: readonly FolderNode[]): FolderNode[] {
  return nodes.flatMap((node) => [node, ...flattenTree(node.children)]);
}
