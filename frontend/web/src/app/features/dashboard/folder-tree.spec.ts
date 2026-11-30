import type { FolderDto } from '@freagram/shared';
import {
  buildFolderTree,
  flattenTree,
  folderPath,
  subtreeIds,
} from './folder-tree';

function folder(id: string, name: string, parentId: string | null): FolderDto {
  return { id, name, parentId, diagramCount: 0, createdAt: '2026-01-01' };
}

const folders = [
  folder('w', 'work', null),
  folder('p', 'Personal', null),
  folder('s', 'Specs', 'w'),
  folder('a', 'Archive', 'w'),
  folder('d', 'Drafts', 's'),
];

describe('folder tree', () => {
  it('nests folders and sorts siblings by name, ignoring case', () => {
    const tree = buildFolderTree(folders);
    expect(tree.map((node) => node.folder.name)).toEqual(['Personal', 'work']);
    const work = tree[1];
    expect(work.children.map((node) => node.folder.name)).toEqual([
      'Archive',
      'Specs',
    ]);
    expect(work.children[1].children[0]).toMatchObject({
      depth: 2,
      folder: { name: 'Drafts' },
    });
  });

  it('shows a folder with a missing parent at the top instead of dropping it', () => {
    const tree = buildFolderTree([folder('x', 'Orphan', 'gone')]);
    expect(tree.map((node) => node.folder.name)).toEqual(['Orphan']);
  });

  it('builds the breadcrumb path from the outermost folder inwards', () => {
    expect(folderPath(folders, 'd').map((f) => f.name)).toEqual([
      'work',
      'Specs',
      'Drafts',
    ]);
    expect(folderPath(folders, null)).toEqual([]);
    expect(folderPath(folders, 'missing')).toEqual([]);
  });

  it('collects a folder together with everything inside it', () => {
    expect([...subtreeIds(folders, 'w')].sort()).toEqual(['a', 'd', 's', 'w']);
    expect([...subtreeIds(folders, 'd')]).toEqual(['d']);
  });

  it('flattens depth-first', () => {
    expect(
      flattenTree(buildFolderTree(folders)).map((node) => node.folder.name),
    ).toEqual(['Personal', 'work', 'Archive', 'Specs', 'Drafts']);
  });

  it('terminates on cyclic data', () => {
    const cyclic = [folder('a', 'A', 'b'), folder('b', 'B', 'a')];
    expect(folderPath(cyclic, 'a').length).toBeLessThanOrEqual(3);
    expect(buildFolderTree(cyclic)).toEqual([]);
  });
});
