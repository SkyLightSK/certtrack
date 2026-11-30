import { describe, expect, it } from 'vitest';
import { fileSize, percent, timeAgo } from './format';

describe('timeAgo', () => {
  const now = new Date('2026-11-30T12:00:00Z');

  it.each([
    ['2026-11-30T11:59:40Z', 'just now'],
    ['2026-11-30T11:15:00Z', '45 minutes ago'],
    ['2026-11-29T12:00:00Z', 'yesterday'],
    ['2026-11-26T12:00:00Z', '4 days ago'],
    ['2026-11-16T12:00:00Z', '2 weeks ago'],
  ])('%s is "%s"', (iso, expected) => {
    expect(timeAgo(iso, now)).toBe(expected);
  });
});

describe('fileSize', () => {
  it('picks a readable unit', () => {
    expect(fileSize(512)).toBe('512 B');
    expect(fileSize(20 * 1024)).toBe('20 KB');
    expect(fileSize(3.5 * 1024 * 1024)).toBe('3.5 MB');
  });
});

describe('percent', () => {
  it('rounds and handles an empty total', () => {
    expect(percent(2, 15)).toBe(13);
    expect(percent(0, 0)).toBe(0);
  });
});
