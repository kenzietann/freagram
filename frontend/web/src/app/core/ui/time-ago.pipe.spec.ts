import { timeAgo } from './time-ago.pipe';

describe('timeAgo', () => {
  const now = new Date('2026-06-15T12:00:00Z').getTime();
  const at = (iso: string) => timeAgo(iso, now);

  it.each([
    ['2026-06-15T11:59:40Z', 'just now'],
    ['2026-06-15T11:55:00Z', '5 minutes ago'],
    ['2026-06-15T09:00:00Z', '3 hours ago'],
    ['2026-06-14T12:00:00Z', 'yesterday'],
    ['2026-06-10T12:00:00Z', '5 days ago'],
    ['2026-06-01T12:00:00Z', '2 weeks ago'],
    ['2026-03-15T12:00:00Z', '3 months ago'],
    ['2024-06-15T12:00:00Z', '2 years ago'],
    ['2026-06-20T12:00:00Z', 'in 5 days'],
  ])('%s -> %s', (iso, expected) => {
    expect(at(iso)).toBe(expected);
  });
});
