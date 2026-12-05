import { Highlight } from '../types';

export interface CategoryFact {
  name: string;
  count: number;
  /** Share of the archive, 0–100, for bar widths. */
  share: number;
}

export interface ArchiveFacts {
  totalClips: number;
  /** Most-represented category first. */
  categories: CategoryFact[];
  categoryCount: number;
  /** Year of the earliest dated clip, or null when nothing is dated. */
  firstYear: string | null;
  latestYear: string | null;
  /** How many clips actually carry a date — most do not. */
  datedCount: number;
}

/**
 * Everything the page says about the archive, counted from the archive.
 *
 * This replaces a block of invented figures (2,400+ hours trained, 42 skills
 * mastered, 100% passion, per-skill scores out of 100, per-year scores rising
 * 81 -> 100). None of it was measured, and all of it went stale the moment a
 * clip was added. These numbers cannot: they are recomputed from HIGHLIGHTS on
 * every render, so adding a video updates the site.
 */
export function deriveArchiveFacts(clips: Highlight[]): ArchiveFacts {
  const counts = new Map<string, number>();
  for (const clip of clips) {
    counts.set(clip.category, (counts.get(clip.category) ?? 0) + 1);
  }

  const total = clips.length;
  const categories: CategoryFact[] = [...counts.entries()]
    .map(([name, count]) => ({
      name,
      count,
      share: total === 0 ? 0 : (count / total) * 100,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const years = clips
    .map(c => c.date)
    .filter((d): d is string => Boolean(d))
    .map(d => d.slice(0, 4))
    .filter(y => /^\d{4}$/.test(y))
    .sort();

  return {
    totalClips: total,
    categories,
    categoryCount: categories.length,
    firstYear: years[0] ?? null,
    latestYear: years[years.length - 1] ?? null,
    datedCount: years.length,
  };
}
