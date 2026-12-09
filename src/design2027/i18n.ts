/** Order of the depth chambers. Must match scripts/nanobanana/scenes.json and the page's section order. */
export const CHAMBER_IDS = ['hero', 'experience', 'projects', 'skills', 'books', 'credentials', 'contact'] as const;
export type ChamberId = (typeof CHAMBER_IDS)[number];

/** Fog / accent per chamber (also used for procedural plates if no layers were generated yet). */
export const CHAMBER_PALETTE: Record<ChamberId, { fog: string; accent: string }> = {
  hero: { fog: '#0a0d1c', accent: '#6366f1' },
  experience: { fog: '#0b1220', accent: '#38bdf8' },
  projects: { fog: '#0b0d1a', accent: '#6366f1' },
  skills: { fog: '#07131a', accent: '#10b981' },
  books: { fog: '#0d0b16', accent: '#f0c27a' },
  credentials: { fog: '#0c1424', accent: '#38bdf8' },
  contact: { fog: '#16101a', accent: '#ffb38a' },
};
