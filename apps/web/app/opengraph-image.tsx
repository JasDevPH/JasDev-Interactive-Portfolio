import { ImageResponse } from 'next/og';

import { site } from '@/lib/site';

export const alt = `${site.name} · ${site.role}`;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 80,
        background: 'linear-gradient(135deg, #0f1117 0%, #1e1b4b 100%)',
        color: '#f4f4f8',
        fontFamily: 'sans-serif',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: 14,
            background: '#6366f1',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 36,
            fontWeight: 700,
          }}
        >
          J
        </div>
        <div style={{ fontSize: 40, fontWeight: 600 }}>{site.name}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ fontSize: 68, fontWeight: 700, lineHeight: 1.1, maxWidth: 950 }}>
          Production-grade web platforms, proven live.
        </div>
        <div style={{ fontSize: 30, color: '#a5b4fc' }}>
          Next.js · Express · FastAPI · Go · Postgres · MongoDB · Redis
        </div>
      </div>
    </div>,
    size,
  );
}
