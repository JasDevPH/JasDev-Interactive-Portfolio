import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { ImageResponse } from 'next/og';

import { googleFont, loaded } from '@/lib/og-fonts';
import { profile } from '@/lib/profile';
import { site } from '@/lib/site';

export const alt = `${site.name} · ${site.role}: ${site.headline}`;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const STRIP = 'FULL-STACK DEVELOPER · ANTIPOLO CITY, PH · NEXT.JS · TYPESCRIPT · GO · PYTHON';
const DOMAIN = 'jayarnonsinahunon.site';

const HEADLINE = [
  'I build production-grade',
  'web platforms',
  'from requirements',
  'to deployment.',
];

/** Social preview in the Kinetic style: near-black, the blue strip, headline and portrait. */
export default async function OpengraphImage() {
  const [display, body, portrait] = await Promise.all([
    googleFont('Unbounded', 800, `${HEADLINE.join(' ')}${profile.fullName}.`),
    googleFont('Geist', 700, STRIP + DOMAIN),
    readFile(path.join(process.cwd(), 'public', profile.photo.replace(/^\//, ''))).catch(
      () => null,
    ),
  ]);
  const fonts = loaded([
    { name: 'Unbounded', data: display, weight: 800, style: 'normal' },
    { name: 'Geist', data: body, weight: 700, style: 'normal' },
  ]);
  const displayFamily = display ? 'Unbounded' : 'sans-serif';
  const bodyFamily = body ? 'Geist' : 'sans-serif';

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: '#0b0b0d',
        color: '#f4f4f6',
        fontFamily: bodyFamily,
        position: 'relative',
      }}
    >
      {portrait && (
        // ImageResponse renders to PNG with Satori: a plain <img> is the only option here.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`data:image/jpeg;base64,${portrait.toString('base64')}`}
          alt=""
          width={504}
          height={630}
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            width: 504,
            height: 630,
            objectFit: 'cover',
            opacity: 0.55,
          }}
        />
      )}
      {/* Fade the portrait into the background. */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          background:
            'linear-gradient(90deg, #0b0b0d 0%, #0b0b0d 52%, rgba(11,11,13,0.55) 75%, rgba(11,11,13,0.2) 100%)',
        }}
      />
      <div
        style={{
          display: 'flex',
          background: '#2a6ef5',
          color: '#ffffff',
          padding: '14px 64px',
          fontSize: 20,
          letterSpacing: 2,
          fontWeight: 700,
          position: 'relative',
        }}
      >
        {STRIP}
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          flex: 1,
          padding: '0 64px',
          position: 'relative',
        }}
      >
        <div style={{ display: 'flex', fontFamily: displayFamily, fontSize: 30, fontWeight: 800 }}>
          {profile.fullName}
          <span style={{ color: '#4d94ff' }}>.</span>
        </div>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            marginTop: 28,
            fontFamily: displayFamily,
            fontWeight: 800,
            fontSize: 60,
            lineHeight: 1.08,
            letterSpacing: -1.5,
          }}
        >
          {HEADLINE.map((line) => (
            <span key={line} style={{ color: line === 'web platforms' ? '#4d94ff' : '#f4f4f6' }}>
              {line}
            </span>
          ))}
        </div>
        <div style={{ display: 'flex', marginTop: 32, fontSize: 24, color: '#a9abb2' }}>
          {DOMAIN}
        </div>
      </div>
    </div>,
    { ...size, fonts },
  );
}
