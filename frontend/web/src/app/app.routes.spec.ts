import { UrlSegment, type UrlSegmentGroup } from '@angular/router';
import { dashboardMatcher } from './app.routes';

describe('the dashboard route', () => {
  const match = (path: string) => {
    const segments = path
      .split('/')
      .filter(Boolean)
      .map((part) => new UrlSegment(part, {}));
    const result = dashboardMatcher(
      segments,
      {} as UrlSegmentGroup,
      {} as never,
    );
    return (
      result && {
        consumed: result.consumed.length,
        view: result.posParams?.['viewKind']?.path,
        folder: result.posParams?.['folderId']?.path,
      }
    );
  };

  it('is one route for every view of the diagrams', () => {
    expect(match('')).toEqual({ consumed: 0, view: 'all', folder: undefined });
    for (const view of ['favorites', 'shared', 'trash']) {
      expect(match(view)).toEqual({ consumed: 1, view, folder: undefined });
    }
    expect(match('folder/f1')).toEqual({
      consumed: 2,
      view: 'folder',
      folder: 'f1',
    });
  });

  it('leaves every other address to the routes after it', () => {
    for (const path of ['connect', 'settings', 'folder', 'folder/a/b', 'x']) {
      expect(match(path)).toBeNull();
    }
  });
});
