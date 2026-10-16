import { ImageResponse } from 'next/og';

import { googleFont, loaded } from '@/lib/og-fonts';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

/** Home-screen icon: the "J." mark from the wordmark, white J and the blue dot on near-black. */
export default async function AppleIcon() {
  const display = await googleFont('Unbounded', 800, 'J');
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#0b0b0d',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-end' }}>
        <span
          style={{
            color: '#ffffff',
            fontSize: 112,
            fontWeight: 800,
            lineHeight: 1,
            fontFamily: display ? 'Unbounded' : 'sans-serif',
          }}
        >
          J
        </span>
        <span
          style={{
            width: 30,
            height: 30,
            borderRadius: 15,
            background: '#2a6ef5',
            marginLeft: 8,
            marginBottom: 10,
          }}
        />
      </div>
    </div>,
    {
      ...size,
      fonts: loaded([{ name: 'Unbounded', data: display, weight: 800, style: 'normal' }]),
    },
  );
}
