/** Lab sections in page order; drives the sticky nav and each panel's number. */
export const LAB_SECTIONS = [
  ['payments', 'Payments'],
  ['auth', 'Auth & security'],
  ['rate-limit', 'Rate limiter'],
  ['cache', 'Cache'],
  ['polyglot', 'Polyglot race'],
  ['data', 'Data stores'],
  ['dashboard', 'Admin dashboard'],
  ['frontend', 'This site'],
] as const;

export type LabSectionId = (typeof LAB_SECTIONS)[number][0];

/** "01", "02", … for a section id (empty if unknown). */
export function labNumber(id: string): string {
  const i = LAB_SECTIONS.findIndex(([s]) => s === id);
  return i < 0 ? '' : String(i + 1).padStart(2, '0');
}
