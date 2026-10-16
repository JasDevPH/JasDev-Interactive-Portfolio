import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import * as chromeLauncher from 'chrome-launcher';
import lighthouse from 'lighthouse';
import desktopConfig from 'lighthouse/core/config/desktop-config.js';

const out = process.argv[2];
const BASE = 'https://jayarnonsinahunon.site';
const PAGES = ['/', '/projects', '/projects/cortex-path', '/about', '/contact', '/lab'];
await mkdir(out, { recursive: true });
const summary = [];
for (const formFactor of ['mobile', 'desktop']) {
  for (const path of PAGES) {
    const chrome = await chromeLauncher.launch({
      chromePath: chromium.executablePath(),
      chromeFlags: ['--headless=new', '--no-sandbox'],
    });
    try {
      const r = await lighthouse(
        BASE + path,
        { port: chrome.port, output: 'json', logLevel: 'error' },
        formFactor === 'desktop' ? desktopConfig : undefined,
      );
      const lhr = r.lhr;
      const s = Object.fromEntries(
        ['performance', 'accessibility', 'best-practices', 'seo'].map((k) => [
          k,
          Math.round((lhr.categories[k]?.score ?? 0) * 100),
        ]),
      );
      const m = lhr.audits;
      const fails = Object.values(m)
        .filter(
          (a) =>
            a.score !== null &&
            a.score < 0.9 &&
            a.scoreDisplayMode !== 'informative' &&
            a.scoreDisplayMode !== 'notApplicable' &&
            a.scoreDisplayMode !== 'manual',
        )
        .map((a) => `${a.id}(${a.score})`);
      summary.push({
        formFactor,
        path,
        ...s,
        LCP: m['largest-contentful-paint']?.displayValue,
        TBT: m['total-blocking-time']?.displayValue,
        CLS: m['cumulative-layout-shift']?.displayValue,
        fails: fails.slice(0, 14).join(' '),
      });
      await writeFile(`${out}/${formFactor}${path.replace(/\W+/g, '-') || '-home'}.json`, r.report);
    } finally {
      await chrome.kill();
    }
  }
}
for (const x of summary)
  console.log(
    `${x.formFactor.padEnd(7)} ${x.path.padEnd(22)} P${x.performance} A${x.accessibility} BP${x['best-practices']} SEO${x.seo} | LCP ${x.LCP} TBT ${x.TBT} CLS ${x.CLS}\n        fails: ${x.fails}`,
  );
