#!/usr/bin/env node
/**
 * Regression guard for the Football-Freestyle security and build fixes.
 *
 * The site was originally generated from an AI Studio template; if it is ever
 * regenerated, or if a fix gets reverted, this script will fail loudly with a
 * list of what slipped. Run via `npm run check`.
 *
 * Exits 0 when every invariant holds.
 */
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const read = (p) => existsSync(join(root, p)) ? readFileSync(join(root, p), 'utf8') : '';
const missing = (p) => !existsSync(join(root, p));

const failures = [];
const ok = (name, cond, detail = '') => {
  if (cond) {
    console.log('  ok  ' + name);
  } else {
    failures.push(name + (detail ? ` — ${detail}` : ''));
    console.log(' FAIL ' + name + (detail ? ` — ${detail}` : ''));
  }
};

console.log('Football-Freestyle regression guard');
console.log('');

// ── Build-time Tailwind instead of the Play CDN ───────────────────────────
const html = read('index.html');
ok('index.html has no cdn.tailwindcss.com',
  !html.includes('cdn.tailwindcss.com'));
ok('index.html has no esm.sh import',
  !html.includes('esm.sh'));
ok('index.html has no importmap',
  !html.includes('importmap'));
ok('tailwind.config.cjs present',
  !missing('tailwind.config.cjs'));

// ── No API key injected into the client build ─────────────────────────────
const vite = read('vite.config.ts');
ok('vite.config.ts does not define API/KEY from env',
  !/define\s*:\s*\{[\s\S]*?(API_KEY|GEMINI|process\.env)/.test(vite));
ok('vite dev server bound to loopback',
  vite.includes('127.0.0.1'));
ok('vite base keeps the Pages subpath for non-Vercel builds',
  vite.includes('/Football-Freestyle/'));

// ── No committed cloud credential URLs in source ──────────────────────────
const srcFiles = (p) => {
  if (missing(p)) return [];
  const walk = (dir) => {
    const out = [];
    for (const f of existsSync(dir) ? readdirSync(dir) : []) {
      const full = join(dir, f);
      if (f === 'node_modules' || f === 'dist') continue;
      const st = existsSync(full) ? statSync(full) : null;
      if (!st) continue;
      if (st.isDirectory()) out.push(...walk(full));
      else if (/\.(tsx|ts|js|css|html)$/.test(f)) out.push(full);
    }
    return out;
  };
  return walk(join(root, p));
};
let leak = '';
for (const f of srcFiles('.')) {
  const s = readFileSync(f, 'utf8');
  if (/dropbox(\.com|usercontent)|dl\.dropbox/i.test(s)) leak = f;
  const keyMatch = s.match(/"?[A-Z0-9_]{12,}"?\s*[:=]\s*["'](AIza[a-zA-Z0-9_-]{20,}|sk-[A-Za-z0-9]{20,})/);
  if (keyMatch) leak = f + ' (key-like literal)';
}
ok('no Dropbox URLs or key-like literals in source', !leak, leak);

// ── CSP + SEO metas present ───────────────────────────────────────────────
ok('CSP meta present in index.html', /Content-Security-Policy/.test(html));
ok('CSP meta does not ship frame-ancestors (ignored + logs errors)',
  !/frame-ancestors/.test(html));
ok('description meta present', /name="description"/.test(html));
ok('open graph / twitter metas present',
  /property="og:title"/.test(html) && /name="twitter:card"/.test(html));

// ── Deploy surface ────────────────────────────────────────────────────────
ok('public/robots.txt present', !missing('public/robots.txt'));
ok('public/favicon.svg present', !missing('public/favicon.svg'));
ok('.github/workflows/deploy.yml present', !missing('.github/workflows/deploy.yml'));

// ── Dead architecture that presented fake analytics ───────────────────────
ok('no dead PlayerBio component', missing('components/PlayerBio.tsx'));
ok('no dead PerformanceDashboard component', missing('components/PerformanceDashboard.tsx'));
ok('no dead Pitch component', missing('components/Pitch.tsx'));
ok('no dead StatsBar component', missing('components/StatsBar.tsx'));
ok('no charts/ directory', missing('components/charts'));
ok('no orphaned performance-dashboard.css', missing('styles/performance-dashboard.css'));

// ── Content honesty ───────────────────────────────────────────────────────
const constants = read('constants.tsx');
ok('no fabricated 150+ video count', !constants.includes('150+'));
ok('no duplicate video titles',
  !(() => {
    const titles = [...constants.matchAll(/"title": "([^"]+)"/g)].map((m) => m[1]);
    return titles.some((t) => titles.filter((x) => x === t).length > 1);
  })());

// ── UI repair pass: coverage, honesty and correctness ─────────────────────
// Several fixes are *described* in comments that name the thing they removed,
// so assertions below test code with comments stripped.
const code = (src) =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

const nav       = read('components/Navigation.tsx');
const hero      = read('components/Hero.tsx');
const logo      = read('components/Logo.tsx');
const journey   = read('components/FootballScrollSequence.tsx');
const player    = read('components/VideoPlayer.tsx');
const reel      = read('components/showcase/FeaturedReel.tsx');
const grid      = read('components/showcase/ArchiveGrid.tsx');
const showcase  = read('components/showcase/VideoShowcase.tsx');
const app       = read('App.tsx');

// Nothing covered: full-height boxes must use svh, never 100vh.
for (const [name, src] of [['Hero', hero], ['journey', journey], ['reel pin', reel], ['App', app]]) {
  ok(`${name} has no h-screen (100vh hides content under mobile chrome)`,
    !/\bh-screen\b|\bmin-h-screen\b/.test(src));
}
ok('index.html sets scroll-padding-top so anchors clear the nav',
  /scroll-padding-top/.test(html));

// The nav logo must resolve under both deploy bases, i.e. out of public/.
ok('logo is served from public/ via BASE_URL, not /assets/',
  logo.includes('import.meta.env.BASE_URL') && !logo.includes('/assets/logos/'));
ok('public/favicon.svg still present (the logo source)', !missing('public/favicon.svg'));

// Anchors must be measured, not derived from offsetTop.
ok('nav anchors do not use offsetTop (wrong under the GSAP pin)',
  !/offsetTop/.test(code(nav)));
ok('nav reads the --nav-height token rather than a hardcoded offset',
  nav.includes('--nav-height'));

// One owner for the scroll lock.
ok('useScrollLock exists', !missing('components/useScrollLock.ts'));
for (const [name, src] of [['Navigation', nav], ['VideoShowcase', showcase], ['VideoPlayer', player]]) {
  ok(`${name} does not set body.style.overflow directly`,
    !/body\.style\.overflow/.test(src));
}

// The player must not reach out and restyle the nav.
ok('player hides the nav via a data attribute, not nav.style.display',
  !/nav\.style\.display/.test(code(player)) && player.includes('playerOpen'));
ok('player fullscreens its own container, not documentElement',
  !/documentElement\.requestFullscreen/.test(player));
ok('player control timer is held in a ref, not state',
  player.includes('hideTimerRef') && !/\[isPlaying, controlsTimeout\]/.test(player));
ok('player reserves the controls strip so it cannot cover the clip',
  player.includes('controlsHeight'));

// The journey must stay short, pausable and reduced-motion aware.
const scrollVh = Number((journey.match(/const SCROLL_VH\s*=\s*(\d+)/) || [])[1]);
ok('journey is at most 350vh (it was 700)',
  Number.isFinite(scrollVh) && scrollVh <= 350, `SCROLL_VH=${scrollVh}`);
ok('journey animation is gated on visibility',
  journey.includes('IntersectionObserver'));
ok('journey honours prefers-reduced-motion',
  journey.includes('usePrefersReducedMotion'));
ok('journey offers a skip to the videos',
  /Skip to videos/i.test(journey));

// Stated numbers come from the data, not from literals.
ok('archive facts module present', !missing('data/archiveFacts.ts'));
ok('no invented MILESTONES block in constants',
  !constants.includes('hoursTrained') && !constants.includes('passionLevel'));
ok('journey figures come from deriveArchiveFacts',
  journey.includes('deriveArchiveFacts'));
for (const dead of ['const SKILLS', 'const YEAR_DATA', 'const PERF_STATS']) {
  ok(`no ${dead} table of invented scores`, !code(journey).includes(dead));
}
ok('canvas draws no invented telemetry text', !/fillText\(/.test(code(journey)));
ok('hero renders no fake tracking readout', !/TRACKING_POSITION/.test(code(hero)));
ok('journey eyebrows render their label, not a chapter counter',
  !/Chapter_0/.test(code(journey)));

// The regenerate script rewrites constants.tsx from a hardcoded array that
// carries no date/rating/featured fields; it must not be runnable by accident.
const regen = read('scripts/clean-and-regenerate-thumbnails.js');
ok('regenerate script is gated behind --force',
  regen.includes("process.argv.includes('--force')"));
ok('regenerate script cannot reinstate the invented MILESTONES',
  !regen.includes('hoursTrained') && !regen.includes('150+'));

// Archive controls must match the data that exists.
ok('archive has a search control', /archive-search/.test(grid));
ok('archive has no sort-by-date/rating (42 of 53 clips lack both)',
  !/sortBy|sortOrder/.test(grid));
ok('no machine-speak labels left in the archive',
  !/_Units_Logged|No_Signals_In_This_Channel|Reset_Filters|Load_\+/.test(grid));

// Shareable clips.
ok('open clip is reflected in the URL hash', showcase.includes('#clip/') || showcase.includes('clip/${'));

// One contact surface.
ok('no duplicate #connect CTA section in App', !app.includes('id="connect"'));

console.log('');
if (failures.length) {
  console.error(`Guard failed: ${failures.length} invariant(s) broken`);
  process.exit(1);
} else {
  console.log('All invariants hold.');
}