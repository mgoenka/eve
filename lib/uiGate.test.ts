// Gate checks on Eve's own screens (source scan, no browser): the footer every app shows, 44 px tap areas on small
// buttons and links, and no icons under 11 px. Kit files (ui-kit/) are checked in app-platform.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DIR = join(import.meta.dirname, '..', 'components');
const files = readdirSync(DIR).filter((f) => f.endsWith('.tsx'));
const src = (f: string) => readFileSync(join(DIR, f), 'utf8');

test('no hand-made footer bar: pages use the kit AppFooter (same Last Updated build time, 44 px links)', () => {
  for (const f of files) {
    const s = src(f);
    assert.ok(!s.includes('document.lastModified'), `${f}: use the kit AppFooter / lastUpdatedText, not document.lastModified`);
    assert.ok(!/<footer[\s>]/.test(s), `${f}: a <footer> of its own; use <AppFooter> (sign-off text can go above it)`);
  }
});

test('every page shows the kit footer', () => {
  const pages: Record<string, string> = { 'DinerView.tsx': '', 'RestaurantView.tsx': '', 'PricingPage.tsx': '', 'CityLanding.tsx': '', 'AccountData.tsx': 'DataPage' };
  for (const [f, fn] of Object.entries(pages)) {
    let s = src(f);
    if (fn) s = s.slice(s.indexOf(`function ${fn}`));
    assert.ok(s.includes('<AppFooter'), `${f}${fn ? ` (${fn})` : ''}: no <AppFooter>`);
  }
});

// A button or link whose own padding/size makes it shorter than 44 px needs the hit-44 tap layer (index.css) or an
// invisible before: layer with BOTH an x and a y inset (a y inset alone is a 0-wide layer).
const SMALL = /(^|\s)(py-0\.5|py-1|py-1\.5|py-2|h-6|h-7|h-8|h-9|h-10|w-7)(\s|$)/;
const HIT = /(^|\s)(hit-44|min-h-11|min-h-12|h-11|h-12|h-14)(\s|$)|before:-inset-x-\S+[^"]*before:-inset-y-|before:-inset-y-\S+[^"]*before:-inset-x-|before:-inset-\d/;

test('small buttons and links have a 44 px tap area', () => {
  const misses: string[] = [];
  for (const f of files) {
    const s = src(f);
    const re = /<(button|a)\b/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(s))) {
      const rest = s.slice(m.index, m.index + 1500);
      const end = rest.search(/\n\s*>\s*\n|\/>|>\s*\{|>[A-Za-z<]/);
      const tag = end > 0 ? rest.slice(0, end) : rest;
      const cls = tag.match(/className=(?:"([^"]*)"|\{`([^`]*)`\})/);
      if (!cls) continue;
      const c = cls[1] ?? cls[2] ?? '';
      if (SMALL.test(c) && !HIT.test(c)) misses.push(`${f}:${s.slice(0, m.index).split('\n').length} ${c.slice(0, 70)}`);
    }
  }
  assert.deepEqual(misses, [], `small tap targets without hit-44:\n${misses.join('\n')}`);
});

test('no icons under 11 px', () => {
  const misses: string[] = [];
  for (const f of files) {
    src(f).split('\n').forEach((line, i) => {
      for (const m of line.matchAll(/<[A-Z]\w*\s[^>]*\bsize=\{(\d+)\}/g)) if (Number(m[1]) < 11) misses.push(`${f}:${i + 1} size ${m[1]}`);
    });
  }
  assert.deepEqual(misses, []);
});

// phaseRef / eveSpeakingRef are read right after awaits (Eve's intro loop, echo filtering), so they are written with
// the state, never copied by an effect after the render (a fast local-AI intro could read the old phase).
test('DinerView sets phaseRef and eveSpeakingRef together with their state', () => {
  const s = src('DinerView.tsx');
  for (const [setter, ref] of [['setPhase', 'phaseRef'], ['setEveSpeaking', 'eveSpeakingRef']] as const) {
    const lines = s.split('\n');
    lines.forEach((line, i) => {
      if (!new RegExp(`\\b${setter}\\(`).test(line)) return;
      const near = lines.slice(Math.max(0, i - 3), i + 4).join('\n');
      assert.ok(near.includes(`${ref}.current =`), `DinerView.tsx:${i + 1}: ${setter}(…) without ${ref}.current = …`);
    });
    assert.ok(!new RegExp(`useEffect\\(\\(\\) => \\{\\s*${ref}\\.current = `).test(s), `${ref} copied by an effect`);
  }
});

// Mohit (2026-12-12): no "free" wording shown in the apps (the Android app is paid). Text in components and App.tsx,
// comments left out; dietary words ("Gluten-free") and identifiers (freeText, free-form) are not that word.
test('no "free" wording on Eve\'s screens', () => {
  const misses: string[] = [];
  const sources = [...files.map((f) => [f, src(f)] as const), ['App.tsx', readFileSync(join(DIR, '..', 'App.tsx'), 'utf8')] as const];
  for (const [f, s] of sources) {
    const code = s.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
    code.split('\n').forEach((line, i) => {
      for (const m of line.matchAll(/(?<![\w-])free(?![\w-])/gi)) misses.push(`${f}:${i + 1} …${line.slice(Math.max(0, m.index! - 30), m.index! + 30).trim()}…`);
    });
  }
  assert.deepEqual(misses, [], `"free" in visible text:\n${misses.join('\n')}`);
});
