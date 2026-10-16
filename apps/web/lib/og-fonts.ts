/**
 * Google Fonts for ImageResponse (social image, Apple icon), subset to the characters used.
 * Returns null when offline so the image still renders with the built-in font.
 */
export async function googleFont(
  family: string,
  weight: number,
  text: string,
): Promise<ArrayBuffer | null> {
  try {
    const css = await (
      await fetch(
        `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@${weight}&text=${encodeURIComponent(text)}`,
        { signal: AbortSignal.timeout(5_000) },
      )
    ).text();
    const url = css.match(/src: url\((.+?)\) format/)?.[1];
    if (!url) return null;
    return await (await fetch(url, { signal: AbortSignal.timeout(5_000) })).arrayBuffer();
  } catch {
    return null;
  }
}

export type OgFont = { name: string; data: ArrayBuffer; weight: 400 | 700 | 800; style: 'normal' };

/** Keeps only the fonts that loaded. */
export function loaded(fonts: (OgFont | { data: null })[]): OgFont[] {
  return fonts.filter((f): f is OgFont => f.data !== null);
}
