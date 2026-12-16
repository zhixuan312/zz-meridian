// Named cli-* so the payload leaves it out: it reads this repository's own CHANGELOG.md, which a product does not have.
// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// The Atlas reads the repository on the server; plain Node has no guard module to resolve.
vi.mock('server-only', () => ({}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children?: unknown }) => createElement('a', { href, ...rest }, children as never),
}));

import { changelogPage, entries, releaseHref, specOf } from '@/system/content';
import { headings } from '@/system/markdown';
import { Article } from '../app/system/(atlas)/_article';

const ROOT = path.resolve(import.meta.dirname, '..');
const raw = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
const entry = entries().find((e) => e.section === 'system' && e.id === 'changelog')!;
const spec = specOf(entry);
const releaseVersion = (line: string) => line.match(/^## \[([^\]]+)\]/)?.[1];
const headingVersions = spec.body.split('\n').filter((l) => l.startsWith('## [')).map((l) => releaseVersion(l)!);
const earlier = spec.earlier ?? [];
const html = renderToStaticMarkup(createElement(Article, { e: entry }));

// What CHANGELOG.md says now, not names that move when [Unreleased] is dated and a release empties it.
const HEADING = /^## \[([^\]]+)\](?: · ([^\n]+))?/;
const blocks = raw.split(/^(?=## \[)/m).filter((b) => b.trim().length);
const parsed = blocks
  .map((block) => {
    const m = block.match(HEADING);
    if (!m) return null;
    return { version: m[1]!, date: (m[2] ?? '').trim(), hasContent: block.slice(m[0].length).trim().length > 0 };
  })
  .filter((r): r is NonNullable<typeof r> => r !== null);
const hasUnreleased = parsed.some((r) => r.version === 'Unreleased' && r.hasContent);
const releases = parsed.filter((r) => r.version !== 'Unreleased');
const fullExpected = releases.slice(0, 10);
const olderExpected = releases.slice(10);
const headingTitle = (r: { version: string; date: string }) => `[${r.version}]${r.date ? ` · ${r.date}` : ''}`;
const tocExpected = [...(hasUnreleased ? ['[Unreleased]'] : []), ...fullExpected.map(headingTitle)];

describe('the changelog page', () => {
  it('keeps [Unreleased] only with its content, and the ten newest dated releases in full, newest first', () => {
    expect(headingVersions).toEqual([...(hasUnreleased ? ['Unreleased'] : []), ...fullExpected.map((r) => r.version)]);
    expect(headingVersions.filter((v) => v !== 'Unreleased')).toHaveLength(10);
    for (let i = 1; i < fullExpected.length; i++) {
      expect(spec.body.indexOf(`## [${fullExpected[i - 1]!.version}]`), fullExpected[i - 1]!.version).toBeLessThan(spec.body.indexOf(`## [${fullExpected[i]!.version}]`));
    }
  });

  it('lists every older release one line each in Earlier releases, newest first, with its version and date', () => {
    expect(earlier).toHaveLength(olderExpected.length);
    expect(earlier.map((r) => ({ version: r.version, date: r.date, href: r.href }))).toEqual(olderExpected.map((r) => ({ version: r.version, date: r.date, href: releaseHref(r.version) })));
    expect(earlier[0]).toMatchObject({ version: olderExpected[0]!.version, date: olderExpected[0]!.date });
    expect(earlier.at(-1)?.version).toBe(releases.at(-1)?.version);
    const versions = earlier.map((r) => r.version);
    expect(versions).toEqual([...versions].sort((a, b) => b.localeCompare(a, undefined, { numeric: true })));
    expect(html).toContain('id="earlier-releases"');
    expect(html).toContain('>Earlier releases');
    for (const r of earlier) {
      expect(html, r.version).toContain(`href="${r.href}"`);
    }
  });

  it('leaves no release unreadable: every version today is a full heading or an Earlier releases line', () => {
    const today = [...raw.matchAll(/^## \[([^\]]+)\]/gm)].map((m) => m[1]!);
    const listed = earlier.map((r) => r.version);
    const shown = headingVersions.filter((v) => v !== 'Unreleased');
    expect([...shown, ...listed].sort()).toEqual(today.filter((v) => v !== 'Unreleased').sort());
  });

  it('gives every release line the id its heading had, so an old #anchor still lands on that release', () => {
    // [Unreleased] is not a release: an empty one is left out of the page, a dated release it becomes is a release heading.
    const releaseIds = (ids: string[]) => ids.filter((id) => id !== 'unreleased');
    const oldIds = releaseIds(headings(raw).map((h) => h.id));
    const pageIds = releaseIds([...headings(spec.body).map((h) => h.id), ...earlier.map((r) => r.id)]);
    expect(pageIds).toEqual(oldIds);
    expect(new Set(oldIds).size).toBe(oldIds.length);
    if (hasUnreleased) expect(pageIds).toHaveLength(releases.length);
    else expect(oldIds).toHaveLength(releases.length);
    for (const r of earlier) {
      expect(html, `${r.version} ${r.id}`).toContain(`<li id="${r.id}"`);
    }
    for (const h of headings(spec.body)) {
      expect(html, h.title).toContain(`id="${h.id}"`);
    }
  });

  it('links a version with a GitHub Release to it, and one without to CHANGELOG.md on GitHub', () => {
    expect(releaseHref(releases[0]!.version)).toBe(`https://github.com/zhixuan312/zz-meridian/releases/tag/v${releases[0]!.version}`);
    expect(releaseHref(olderExpected[0]!.version)).toBe(`https://github.com/zhixuan312/zz-meridian/releases/tag/v${olderExpected[0]!.version}`);
    // The two oldest versions predate GitHub Releases: they keep the link to the file, inside the ten newest or below.
    for (const version of ['0.1.0', '0.6.0']) {
      expect(raw).toContain(`## [${version}]`);
      expect(releaseHref(version)).toBe('https://github.com/zhixuan312/zz-meridian/blob/master/CHANGELOG.md');
      const shown = earlier.find((r) => r.version === version);
      if (shown) expect(shown.href).toBe('https://github.com/zhixuan312/zz-meridian/blob/master/CHANGELOG.md');
    }
  });

  it('omits [Unreleased] when it has no content, and keeps a preamble', () => {
    const md = 'A note first.\n\n## [Unreleased]\n\n## [1.0.1] · 2026-01-02\n\n- one\n\n## [1.0.0] · 2026-01-01\n\n- two\n';
    const page = changelogPage(md, 1);
    expect(page.body).toContain('A note first.');
    expect(page.body).not.toContain('[Unreleased]');
    expect(page.body).toContain('## [1.0.1]');
    expect(page.body).not.toContain('## [1.0.0]');
    expect(page.earlier).toEqual([{ version: '1.0.0', date: '2026-01-01', href: 'https://github.com/zhixuan312/zz-meridian/releases/tag/v1.0.0', id: '1-0-0-2026-01-01' }]);
  });

  it('gives every "On this page" anchor a matching heading in the rendered page, and lists the full releases only', () => {
    const toc = headings(spec.body);
    expect(toc.map((h) => h.title)).toEqual(tocExpected);
    expect(new Set(toc.map((h) => h.id)).size).toBe(toc.length);
    for (const h of toc) {
      expect(html, h.id).toContain(`href="#${h.id}"`);
      expect(html, h.id).toContain(`id="${h.id}"`);
    }
    expect(html).toContain(`href="${earlier[0]!.href}"`);
    expect(html).toContain('href="https://github.com/zhixuan312/zz-meridian/blob/master/CHANGELOG.md"');
  });
});
