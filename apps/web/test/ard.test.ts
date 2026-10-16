import { describe, expect, it } from 'vitest';

import { buildArdManifest, buildProjectsOpenApi } from '@/lib/ard';

// Rules from the ARD entry schema and Lighthouse's conformance tester.
const URN = /^urn:air:([a-zA-Z0-9.-]+)(?::([a-zA-Z0-9._:-]+))?:([a-zA-Z0-9._-]+)$/;

describe('ARD manifest', () => {
  const manifest = buildArdManifest('https://example.com/');

  it('has conformant entries anchored to the site domain', () => {
    expect(manifest.entries.length).toBeGreaterThan(0);
    for (const entry of manifest.entries) {
      expect(entry.identifier).toMatch(URN);
      expect(URN.exec(entry.identifier)?.[1]).toBe('example.com');
      expect(entry.displayName).toBeTruthy();
      expect(entry.type).toMatch(/^application\/[\w.+-]+$/);
      expect('url' in entry && !('data' in entry)).toBe(true);
      expect(entry.representativeQueries.length).toBeGreaterThanOrEqual(2);
      expect(entry.representativeQueries.length).toBeLessThanOrEqual(5);
    }
  });

  it('points to llms.txt and the OpenAPI document with absolute URLs', () => {
    expect(manifest.host.documentationUrl).toBe('https://example.com/llms.txt');
    expect(manifest.entries[0]?.url).toBe('https://example.com/openapi/projects.json');
  });
});

describe('projects OpenAPI', () => {
  const doc = buildProjectsOpenApi('https://catalog.example.com/', 'https://example.com');

  it('describes only the public read-only endpoints', () => {
    expect(doc.servers).toEqual([{ url: 'https://catalog.example.com' }]);
    expect(Object.keys(doc.paths).sort()).toEqual(['/projects', '/projects/{slug}', '/stacks']);
    for (const path of Object.values(doc.paths)) expect(Object.keys(path)).toEqual(['get']);
  });

  it('operation ids match the capabilities advertised in the manifest', () => {
    const ids = Object.values(doc.paths).map((p) => p.get.operationId);
    expect(ids.sort()).toEqual(
      [...(buildArdManifest('https://example.com').entries[0]?.capabilities ?? [])].sort(),
    );
  });
});
