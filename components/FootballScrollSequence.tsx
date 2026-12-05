import React, { useRef, useEffect, useState, useCallback } from 'react';
import { PLAYER_NAME, PLAYER_TAGLINE, HIGHLIGHTS } from '../constants';
import { deriveArchiveFacts } from '../data/archiveFacts';
import { usePrefersReducedMotion } from './showcase/useReducedMotion';

// ─── Types ────────────────────────────────────────────────────────────────────

interface Point3D { x: number; y: number; z: number; }
interface Beat    { id: string; start: number; end: number; }

// ─── Config ───────────────────────────────────────────────────────────────────

const ACCENT     = 'rgba(204,255,0,1)';
const ACCENT_RGB = '204, 255, 0';
const BG         = '#050505';
// Total section height. The sticky stage is one viewport of that, so the scroll
// *travel* is SCROLL_VH - 100 — five beats across ~44vh each. At 700 this was
// seven screens of animation between the hero and the first clip, which is a
// long way to scroll on a site whose point is the clips.
const SCROLL_VH  = 320;

const PHOTO_URL =
  'https://res.cloudinary.com/dg1xa7q5c/image/upload/v1770104603/IMG_20260203_104103_lksr5s.png';

const BEATS: Beat[] = [
  // Starts just before 0 so the intro is already at full opacity when the
  // section is at rest. bOpacity returns 0 for prog <= start, so with start at
  // exactly 0.00 the stage was blank until you nudged the scroll — which is
  // what the Journey nav link landed you on.
  { id: 'intro',     start: -0.04, end: 0.17 },
  { id: 'about',     start: 0.21, end: 0.40 },
  { id: 'counts',    start: 0.44, end: 0.61 },
  { id: 'breakdown', start: 0.65, end: 0.82 },
  { id: 'cta',       start: 0.86, end: 1.00 },
];

/**
 * Every figure below is counted from the archive by deriveArchiveFacts.
 *
 * What used to be here: five skill scores out of 100 (Ball Control 96,
 * Technique 92, Vision 88, Movement 85, Creativity 94), six per-year ratings
 * climbing 81 -> 100, and four milestone tiles claiming 2,400+ hours trained,
 * 42 skills mastered and 100% passion. None of it was measured and none of it
 * updated when a clip was added.
 */
const FACTS = deriveArchiveFacts(HIGHLIGHTS);

const COUNT_TILES: { value: string; label: string; sub: string }[] = [
  { value: String(FACTS.totalClips),   label: 'Clips',      sub: 'In the archive' },
  { value: String(FACTS.categoryCount), label: 'Kinds',     sub: 'Of session'     },
  { value: FACTS.firstYear ?? '—',     label: 'First',      sub: 'Clip dated'     },
  { value: FACTS.latestYear ?? '—',    label: 'Latest',     sub: 'Clip dated'     },
];

// Pentagon face centres of truncated icosahedron on unit sphere
const PENTAGONS: Point3D[] = [
  { x:  0.000, y: -1.000, z:  0.000 },
  { x:  0.894, y: -0.447, z:  0.000 },
  { x:  0.276, y: -0.447, z: -0.851 },
  { x: -0.724, y: -0.447, z: -0.526 },
  { x: -0.724, y: -0.447, z:  0.526 },
  { x:  0.276, y: -0.447, z:  0.851 },
  { x:  0.724, y:  0.447, z: -0.526 },
  { x: -0.276, y:  0.447, z: -0.851 },
  { x: -0.894, y:  0.447, z:  0.000 },
  { x: -0.276, y:  0.447, z:  0.851 },
  { x:  0.724, y:  0.447, z:  0.526 },
  { x:  0.000, y:  1.000, z:  0.000 },
];

// ─── Math helpers ─────────────────────────────────────────────────────────────

const clamp    = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const lerp     = (a: number, b: number, t: number)   => a + (b - a) * clamp(t, 0, 1);
const easeOut3 = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const smooth   = (s: number, e: number, t: number)   => clamp((t - s) / (e - s), 0, 1);

function rotateY(p: Point3D, angle: number): Point3D {
  const c = Math.cos(angle), s = Math.sin(angle);
  return { x: p.x * c + p.z * s, y: p.y, z: -p.x * s + p.z * c };
}

function bOpacity(prog: number, beat: Beat): number {
  const { start, end } = beat;
  if (prog <= start || prog >= end) return 0;
  const fade = (end - start) * 0.18;
  if (prog < start + fade) return (prog - start) / fade;
  if (prog > end   - fade) return (end - prog) / fade;
  return 1;
}

function bY(prog: number, beat: Beat): number {
  const { start, end } = beat;
  if (prog <= start || prog >= end) return 20;
  const fade = (end - start) * 0.18;
  if (prog < start + fade) return 20 * (1 - (prog - start) / fade);
  if (prog > end   - fade) return -20 * (1 - (end - prog) / fade);
  return 0;
}

// ─── Canvas helpers ───────────────────────────────────────────────────────────

function tracePentagon(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, rot: number) {
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = rot + (i * Math.PI * 2) / 5;
    i === 0 ? ctx.moveTo(cx + r * Math.cos(a), cy + r * Math.sin(a))
            : ctx.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  ctx.closePath();
}

// ─── Canvas render ────────────────────────────────────────────────────────────

function renderFrame(
  ctx:      CanvasRenderingContext2D,
  vw:       number,
  vh:       number,
  progress: number,
  elapsed:  number,
) {
  ctx.clearRect(0, 0, vw, vh);

  // Ball steps aside for whichever side panel is on screen (desktop only).
  // Windows are the BEATS ranges above: about 0.21-0.40 puts a panel on the
  // left, breakdown 0.65-0.82 puts one on the right.
  let shiftX = 0;
  if (vw >= 768) {
    const aboutIn     = smooth(0.21, 0.27, progress) * (1 - smooth(0.37, 0.40, progress));
    const breakdownIn = smooth(0.65, 0.71, progress) * (1 - smooth(0.79, 0.82, progress));
    shiftX = aboutIn * (vw * 0.14) - breakdownIn * (vw * 0.14);
  }

  // The counts beat (0.44-0.61) fills the middle with tiles, so the ball lifts
  // clear of them rather than sitting behind the numbers.
  let shiftY = 0;
  if (vw >= 768) {
    const countsIn = smooth(0.44, 0.50, progress) * (1 - smooth(0.58, 0.61, progress));
    shiftY = -countsIn * vh * 0.17;
  }

  // The closing CTA is centred and has nowhere to move to, so the ball gets out
  // of its way instead — white display type over a white sphere was unreadable
  // at every width. Fully clear by the time the CTA reaches full opacity.
  const outro = 1 - smooth(0.82, 0.88, progress);

  const cx = vw / 2 + shiftX;
  const cy = vh / 2 + shiftY;
  const R  = Math.min(vw, vh) * 0.22;

  // Phase windows (map to canvas phases)
  const ballFade    = clamp(progress / 0.06, 0, 1) * outro;
  const assemblePct = clamp(progress / 0.30, 0, 1);
  const rotatePct   = clamp((progress - 0.26) / 0.30, 0, 1);
  // Rings and HUD come up with the counts beat, and leave with the ball.
  const dataPct     = clamp((progress - 0.44) / 0.40, 0, 1) * outro;
  const rotAngle    = elapsed * 0.26 + rotatePct * Math.PI * 1.6;

  // ── Ambient glow ──────────────────────────────────────────────────────────
  if (dataPct > 0) {
    const gr = ctx.createRadialGradient(cx, cy, R, cx, cy, R * (1.9 + dataPct * 0.4));
    gr.addColorStop(0, `rgba(${ACCENT_RGB},${dataPct * 0.10})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // ── Shadow ─────────────────────────────────────────────────────────────────
  {
    const sg = ctx.createRadialGradient(cx, cy + R * 1.1, 0, cx, cy + R * 1.1, R * 0.65);
    sg.addColorStop(0, `rgba(0,0,0,${0.45 * ballFade})`);
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(cx, cy + R * 1.08, R * 0.65, R * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // ── Ball sphere ────────────────────────────────────────────────────────────
  {
    const bg = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.08, cx, cy, R);
    bg.addColorStop(0.00, `rgba(255,255,255,${ballFade})`);
    bg.addColorStop(0.45, `rgba(208,208,208,${ballFade})`);
    bg.addColorStop(0.82, `rgba(112,112,112,${ballFade})`);
    bg.addColorStop(1.00, `rgba(26,26,26,${ballFade})`);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
  }

  // ── Pentagon patches ───────────────────────────────────────────────────────
  if (assemblePct > 0 && ballFade > 0) {
    const rotated = PENTAGONS.map(p => rotateY(p, rotAngle));
    const FOV = 2.6;

    [...rotated.keys()]
      .sort((a, b) => rotated[a].z - rotated[b].z)
      .forEach(idx => {
        const rp = rotated[idx];
        if (rp.z < -0.92) return;

        const appearAt = (idx / PENTAGONS.length) * 0.75;
        const pAppear  = easeOut3(clamp((assemblePct - appearAt) / 0.1, 0, 1));
        if (pAppear <= 0) return;

        const persp = FOV / (FOV + rp.z * 0.38);
        const sx = cx + rp.x * R * 0.88 * persp;
        const sy = cy + rp.y * R * 0.88 * persp;

        const flyX = lerp(cx + (sx - cx) * 2.8, sx, pAppear);
        const flyY = lerp(cy + (sy - cy) * 2.8, sy, pAppear);

        const isFront = rp.z <= 0.15;
        const alpha = (isFront
          ? clamp(0.88 - rp.z * 0.55, 0.5, 0.92)
          : clamp(0.28 - rp.z * 0.30, 0.00, 0.28)) * ballFade * pAppear;
        const shade = Math.round(18 + 14 * Math.max(0, 1 - alpha));

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, R * 0.96, 0, Math.PI * 2);
        ctx.clip();
        tracePentagon(ctx, flyX, flyY, R * 0.185 * persp, rotAngle * 1.8 + idx * 0.9);
        ctx.fillStyle = `rgba(${shade},${shade},${shade},${alpha})`;
        ctx.fill();
        if (isFront && pAppear > 0.6) {
          ctx.strokeStyle = `rgba(255,255,255,${0.06 * pAppear * ballFade})`;
          ctx.lineWidth = 0.6;
          ctx.stroke();
        }
        ctx.restore();
      });
  }

  // ── Specular highlight ─────────────────────────────────────────────────────
  {
    const sg = ctx.createRadialGradient(cx - R * 0.28, cy - R * 0.28, 0, cx - R * 0.28, cy - R * 0.28, R * 0.52);
    sg.addColorStop(0, `rgba(255,255,255,${0.30 * ballFade})`);
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
  }

  // ── Motion trail ──────────────────────────────────────────────────────────
  if (rotatePct > 0.05 && rotatePct < 0.82) {
    const trailA = rotatePct * (1 - rotatePct * 1.22) * 1.8;
    for (let t = 0; t < 10; t++) {
      const f = t / 10;
      ctx.fillStyle = `rgba(${ACCENT_RGB},${trailA * (1 - f) * 0.26})`;
      ctx.beginPath();
      ctx.arc(
        cx + Math.cos(rotAngle - f * 0.9) * R * 0.48,
        cy + Math.sin(rotAngle - f * 0.9) * R * 0.28,
        R * 0.055 * (1 - f), 0, Math.PI * 2,
      );
      ctx.fill();
    }
  }

  // ── Data rings ─────────────────────────────────────────────────────────────
  if (dataPct > 0) {
    for (let i = 0; i < 3; i++) {
      const rp = easeOut3(clamp((dataPct - i * 0.13) / 0.45, 0, 1));
      if (rp <= 0) continue;
      const ringR = R * (1.45 + i * 0.38);
      const dir   = i % 2 === 0 ? 1 : -1;

      ctx.save();
      ctx.strokeStyle = `rgba(${ACCENT_RGB},${rp * 0.20})`;
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 9]);
      ctx.lineDashOffset = -elapsed * 22 * dir + i * 18;
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const dotCount = 6 + i * 5;
      for (let d = 0; d < dotCount; d++) {
        const da = (d / dotCount) * Math.PI * 2 + elapsed * 0.11 * dir;
        ctx.fillStyle = `rgba(${ACCENT_RGB},${rp * 0.6})`;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(da) * ringR, cy + Math.sin(da) * ringR, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // HUD brackets
    const bSize  = R * 0.22;
    const bDist  = R * (1.96 + easeOut3(dataPct) * 0.12);
    const bAlpha = clamp(dataPct * 2.2, 0, 1);

    ctx.strokeStyle = `rgba(${ACCENT_RGB},${bAlpha * 0.80})`;
    ctx.lineWidth   = 1.5;
    ctx.setLineDash([]);

    ([ [cx - bDist, cy - bDist,  1,  1],
       [cx + bDist, cy - bDist, -1,  1],
       [cx - bDist, cy + bDist,  1, -1],
       [cx + bDist, cy + bDist, -1, -1],
    ] as [number, number, number, number][]).forEach(([bx, by, dx, dy]) => {
      ctx.beginPath();
      ctx.moveTo(bx, by + dy * bSize);
      ctx.lineTo(bx, by);
      ctx.lineTo(bx + dx * bSize, by);
      ctx.stroke();
    });

  }
}

// ─── Shared overlay styles ────────────────────────────────────────────────────

// The label argument used to be ignored: every eyebrow rendered "Chapter_0n",
// so the reader got a counter instead of being told what they were looking at.
const eyebrow = (label: string, align: 'left' | 'center' | 'right' = 'left') => (
  <div className={`flex items-center gap-3 mb-5 ${align === 'center' ? 'justify-center' : align === 'right' ? 'justify-end' : ''}`}>
    {align !== 'right'  && <div className="w-6 h-px" style={{ background: ACCENT }} />}
    <span className="font-mono text-[11px] uppercase tracking-[0.35em]" style={{ color: ACCENT }}>
      {label}
    </span>
    {align !== 'left' && <div className="w-6 h-px" style={{ background: ACCENT }} />}
  </div>
);

// ─── Component ────────────────────────────────────────────────────────────────

const FootballScrollSequence: React.FC = () => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const stageRef   = useRef<HTMLDivElement>(null);
  const canvasRef  = useRef<HTMLCanvasElement>(null);
  const rawProg    = useRef(0);
  const smoothProg = useRef(0);
  const rafRef     = useRef<number>(0);
  const lastTs     = useRef(0);
  const startTs    = useRef<number | null>(null);

  const [dp, setDp] = useState(0); // display progress (throttled for React)
  const reducedMotion = usePrefersReducedMotion();

  // Size the backing store from the canvas' own box. It is `absolute inset-0`
  // inside an svh-tall stage, so window.innerHeight (the *dynamic* viewport on
  // mobile) described a different rectangle and the scene came out stretched.
  // Capping the ratio at 2 also stops 3x phones from filling nine times the
  // pixels per frame for a scene that is mostly soft gradients.
  const handleResize = useCallback(() => {
    const c = canvasRef.current;
    if (!c) return;
    const { clientWidth: w, clientHeight: h } = c;
    if (w === 0 || h === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width  = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }, []);

  const handleScroll = useCallback(() => {
    const w = wrapperRef.current;
    const stage = stageRef.current;
    if (!w || !stage) return;
    // Travel is the wrapper minus the sticky stage, both measured, so the beat
    // timing stays correct no matter how the stage height is expressed.
    const travel = w.offsetHeight - stage.offsetHeight;
    rawProg.current =
      travel > 0 ? clamp(-w.getBoundingClientRect().top / travel, 0, 1) : 0;
  }, []);

  // Only animate while the stage is actually on screen. The loop used to run
  // for the lifetime of the page, repainting full-viewport gradients at 60fps
  // and re-rendering this tree every frame while the reader was down in the
  // archive or the footer.
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const io = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { rootMargin: '10% 0px' },
    );
    io.observe(wrapper);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    handleResize();
    handleScroll();

    const canvas = canvasRef.current;
    const ro = canvas ? new ResizeObserver(handleResize) : null;
    if (canvas && ro) ro.observe(canvas);

    const draw = (elapsed: number) => {
      const c = canvasRef.current;
      if (!c || c.clientWidth === 0 || c.clientHeight === 0) return;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      // Derived from the backing store actually in place, so it tracks the
      // capped ratio above rather than re-reading devicePixelRatio.
      const scale = c.width / c.clientWidth;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      renderFrame(ctx, c.clientWidth, c.clientHeight, smoothProg.current, elapsed);
    };

    // Reduced motion: nothing animates on its own. The scene is redrawn only
    // when the reader scrolls, against a frozen clock, so the ball does not
    // spin and the rings do not travel.
    if (reducedMotion) {
      const onScroll = () => {
        handleScroll();
        smoothProg.current = rawProg.current;
        setDp(Math.round(rawProg.current * 300) / 300);
        draw(0);
      };
      onScroll();
      window.addEventListener('resize', onScroll);
      window.addEventListener('scroll', onScroll, { passive: true });
      return () => {
        ro?.disconnect();
        window.removeEventListener('resize', onScroll);
        window.removeEventListener('scroll', onScroll);
      };
    }

    window.addEventListener('resize', handleScroll);
    window.addEventListener('scroll', handleScroll, { passive: true });

    const stop = () => {
      ro?.disconnect();
      window.removeEventListener('resize', handleScroll);
      window.removeEventListener('scroll', handleScroll);
    };

    if (!inView) {
      // Leave one correct frame on the canvas, then idle.
      draw((lastTs.current - (startTs.current ?? lastTs.current)) / 1000);
      return stop;
    }

    const tick = (ts: number) => {
      if (!startTs.current) startTs.current = ts;
      const elapsed = (ts - startTs.current) / 1000;
      const dt      = Math.min((ts - lastTs.current) / 1000, 0.05);
      lastTs.current = ts;

      smoothProg.current += (rawProg.current - smoothProg.current) * (1 - Math.exp(-9 * dt));
      const q = Math.round(smoothProg.current * 300) / 300;
      setDp(prev => Math.abs(prev - q) > 0.002 ? q : prev);

      draw(elapsed);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafRef.current);
      stop();
    };
  }, [handleResize, handleScroll, inView, reducedMotion]);

  const goToHighlights = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    document.getElementById('highlights')?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  // Helper: get opacity + y for a beat
  const vis = (id: string) => {
    const b = BEATS.find(x => x.id === id)!;
    return { opacity: bOpacity(dp, b), y: bY(dp, b) };
  };

  const breakdownBeat = BEATS.find(b => b.id === 'breakdown')!;
  const breakdownVisible = bOpacity(dp, breakdownBeat) > 0.4;
  // Bars read against the largest category, not the whole archive: as a share
  // of 53 the single-clip categories were a 2% sliver no one could see.
  const peakCategory = FACTS.categories[0]?.count ?? 1;
  const skipVisible = dp > 0.03 && dp < 0.84;

  return (
    <section
      ref={wrapperRef}
      id="journey"
      style={{ height: `${SCROLL_VH}vh` }}
      className="relative"
    >
      <div ref={stageRef} className="sticky top-0 h-svh w-full overflow-hidden" style={{ background: BG }}>

        {/* Canvas */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full"
          style={{ background: 'transparent' }}
        />

        {/* ── Beat 1: INTRO ──────────────────────────────────────────────────── */}
        {(() => { const { opacity, y } = vis('intro'); return opacity > 0.01 && (
          <div
            className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-6 pt-[calc(var(--nav-height)+1rem)] pb-24"
            style={{ opacity, transform: `translateY(${y}px)` }}
          >
            {eyebrow('The Beautiful Game', 'center')}
            <h2
              className="font-display font-black uppercase italic leading-none tracking-tighter text-white/92 mb-6"
              style={{ fontSize: 'clamp(3.2rem, 9.5vw, 8.5rem)' }}
            >
              THE<br />BEAUTIFUL<br />GAME
            </h2>
            <p className="font-mono uppercase tracking-[0.3em] text-sm" style={{ color: 'rgba(255,255,255,0.55)' }}>
              Played without compromise.
            </p>
          </div>
        ); })()}

        {/* ── Beat 2: ABOUT ──────────────────────────────────────────────────── */}
        {(() => { const { opacity, y } = vis('about'); return opacity > 0.01 && (
          <>
            {/* Desktop: left panel */}
            <div
              className="absolute top-1/2 left-[5%] -translate-y-1/2 hidden md:flex flex-col pointer-events-none"
              style={{ opacity, transform: `translateY(calc(-50% + ${y}px))`, maxWidth: '28vw' }}
            >
              {eyebrow('Player Profile')}
              <h2
                className="font-display font-black uppercase italic leading-none tracking-tighter mb-4"
                style={{ fontSize: 'clamp(2.2rem, 4vw, 3.8rem)', color: 'rgba(255,255,255,0.92)' }}
              >
                {PLAYER_NAME.split(' ')[0]}<br />
                <span style={{ color: 'rgba(255,255,255,0.40)' }}>{PLAYER_NAME.split(' ')[1]}</span>
              </h2>

              <div className="relative w-28 h-28 mb-5 flex-shrink-0">
                <div className="absolute inset-0 rounded-sm overflow-hidden border border-white/10">
                  <img src={PHOTO_URL} alt={PLAYER_NAME} className="w-full h-full object-cover object-top grayscale brightness-60" />
                </div>
                <div className="corner-tl" style={{ width: 10, height: 10 }} />
                <div className="corner-br" style={{ width: 10, height: 10 }} />
              </div>

              <p className="font-mono text-white/60 text-xs uppercase tracking-[0.2em] mb-6 leading-relaxed max-w-xs">
                [ {PLAYER_TAGLINE} ]
              </p>
              <p className="font-mono text-white/60 text-xs leading-relaxed mb-6 max-w-xs border-l-2 border-[#CCFF00]/20 pl-4">
                Solo football — touch, control, creativity and precision. No shortcuts. Just the ball and the work.
              </p>
              <div className="flex gap-3 flex-wrap">
                {([
                  ['Origin', 'Addis Ababa'],
                  ['Since', FACTS.firstYear ?? '—'],
                  ['Clips', String(FACTS.totalClips)],
                ] as const).map(([k, v]) => (
                  <div key={k} className="glass border-white/5 px-3 py-2">
                    <div className="font-mono text-[10px] text-white/50 uppercase tracking-widest">{k}</div>
                    <div className="font-display font-black italic tracking-tight" style={{ fontSize: '1rem', color: ACCENT }}>{v}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Mobile: top panel */}
            <div
              className="absolute top-[calc(var(--nav-height)+1rem)] left-4 right-4 flex flex-col items-center text-center md:hidden pointer-events-none"
              style={{ opacity, transform: `translateY(${y}px)` }}
            >
              {eyebrow('Player Profile', 'center')}
              <h2
                className="font-display font-black uppercase italic leading-none tracking-tighter mb-3"
                style={{ fontSize: 'clamp(2.2rem, 8vw, 3.5rem)', color: 'rgba(255,255,255,0.92)' }}
              >
                {PLAYER_NAME.split(' ')[0]}&nbsp;
                <span style={{ color: 'rgba(255,255,255,0.40)' }}>{PLAYER_NAME.split(' ')[1]}</span>
              </h2>
              <p className="font-mono text-white/60 text-[11px] uppercase tracking-[0.25em]">
                [ {PLAYER_TAGLINE} ]
              </p>
              <div className="flex gap-2 mt-3">
                {[
                  'Addis Ababa',
                  `Since ${FACTS.firstYear ?? '—'}`,
                  `${FACTS.totalClips} clips`,
                ].map(v => (
                  <div key={v} className="glass px-2 py-1 border-white/5">
                    <span className="font-mono text-[9px]" style={{ color: ACCENT }}>{v}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        ); })()}

        {/* ── Beat 3: BY THE NUMBERS ─────────────────────────────────────────── */}
        {(() => { const { opacity, y } = vis('counts'); return opacity > 0.01 && (
          <div
            className="absolute inset-0 pointer-events-none flex flex-col justify-end items-center px-6 pt-[calc(var(--nav-height)+1rem)] pb-28"
            style={{ opacity, transform: `translateY(${y}px)` }}
          >
            {eyebrow('By The Numbers', 'center')}
            <h2
              className="font-display font-black uppercase italic leading-none tracking-tighter mb-6 text-center"
              style={{ fontSize: 'clamp(1.75rem, 4vw, 3rem)', color: 'rgba(255,255,255,0.92)' }}
            >
              BY THE <span style={{ color: 'rgba(255,255,255,0.40)' }}>NUMBERS</span>
            </h2>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-8 w-full max-w-4xl">
              {COUNT_TILES.map((tile, i) => (
                <div
                  key={tile.label}
                  className="glass p-4 md:p-5 border-white/5 flex flex-col items-center text-center"
                  style={{
                    opacity: opacity > 0.3 ? 1 : 0,
                    transform: `translateY(${opacity > 0.3 ? 0 : 20}px)`,
                    transition: `opacity 0.5s ease ${i * 0.1}s, transform 0.5s ease ${i * 0.1}s`,
                  }}
                >
                  <div
                    className="font-display font-black italic tracking-tighter leading-none mb-1"
                    style={{ fontSize: 'clamp(1.75rem, 3.6vw, 2.75rem)', color: ACCENT }}
                  >
                    {tile.value}
                  </div>
                  <div className="h-px w-8 my-2" style={{ background: `rgba(${ACCENT_RGB},0.3)` }} />
                  <div className="font-mono text-white/60 text-[10px] uppercase tracking-widest">{tile.label}</div>
                  <div className="font-mono text-white/50 text-[10px] uppercase tracking-widest mt-0.5">{tile.sub}</div>
                </div>
              ))}
            </div>
          </div>
        ); })()}

        {/* ── Beat 4: WHAT IS INSIDE ─────────────────────────────────────────── */}
        {(() => { const { opacity, y } = vis('breakdown'); return opacity > 0.01 && (
          <>
            {/* Desktop: right panel, ball steps left to make room */}
            <div
              className="absolute top-1/2 right-[7%] -translate-y-1/2 hidden md:flex flex-col pointer-events-none"
              style={{ opacity, transform: `translateY(calc(-50% + ${y}px))`, width: 'min(30vw, 400px)' }}
            >
              {eyebrow('Archive Breakdown', 'right')}
              <h2
                className="font-display font-black uppercase italic leading-none tracking-tighter mb-7 text-right"
                style={{ fontSize: 'clamp(1.75rem, 3.2vw, 2.75rem)', color: 'rgba(255,255,255,0.92)' }}
              >
                WHAT&apos;S<br /><span style={{ color: 'rgba(255,255,255,0.40)' }}>INSIDE</span>
              </h2>
              <div className="flex flex-col gap-2.5">
                {FACTS.categories.map((cat, i) => (
                  <div key={cat.name}>
                    <div className="flex justify-between items-baseline mb-1">
                      <span className="font-mono text-[10px] text-white/60 uppercase tracking-widest">{cat.name}</span>
                      <span className="font-display font-black italic text-base" style={{ color: ACCENT }}>{cat.count}</span>
                    </div>
                    <div className="h-[3px] bg-white/8 overflow-hidden">
                      <div
                        className="h-full"
                        style={{
                          background: `rgb(${ACCENT_RGB})`,
                          width: breakdownVisible ? `${(cat.count / peakCategory) * 100}%` : '0%',
                          transition: `width 0.9s cubic-bezier(0.16,1,0.3,1) ${i * 0.08}s`,
                          opacity: 0.85,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Mobile: bottom panel */}
            <div
              className="absolute bottom-28 left-4 right-4 flex flex-col md:hidden pointer-events-none"
              style={{ opacity, transform: `translateY(${y}px)` }}
            >
              {eyebrow('Archive Breakdown')}
              <div className="grid grid-cols-2 gap-2">
                {FACTS.categories.map(cat => (
                  <div key={cat.name} className="glass px-3 py-2 border-white/5 flex items-baseline justify-between gap-2">
                    <span className="font-mono text-[10px] text-white/60 uppercase tracking-widest truncate">{cat.name}</span>
                    <span className="font-display font-black italic text-base shrink-0" style={{ color: ACCENT }}>{cat.count}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        ); })()}

        {/* ── Beat 5: CTA ────────────────────────────────────────────────────── */}
        {(() => { const { opacity, y } = vis('cta'); return opacity > 0.01 && (
          <div
            className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 pointer-events-none pt-[calc(var(--nav-height)+1rem)] pb-24"
            style={{ opacity, transform: `translateY(${y}px)` }}
          >
            {eyebrow('The Archive', 'center')}
            <h2
              className="font-display font-black uppercase italic leading-none tracking-tighter mb-6"
              style={{ fontSize: 'clamp(3rem, 9vw, 8rem)', color: 'rgba(255,255,255,0.92)' }}
            >
              EXPLORE<br /><span style={{ color: 'rgba(255,255,255,0.40)' }}>THE JOURNEY</span>
            </h2>
            <p className="font-mono uppercase tracking-[0.25em] text-xs mb-10" style={{ color: 'rgba(255,255,255,0.55)' }}>
              {FACTS.totalClips} clips
              {FACTS.firstYear && FACTS.latestYear ? `, ${FACTS.firstYear}–${FACTS.latestYear}` : ''}
            </p>
            <a
              href="#highlights"
              onClick={goToHighlights}
              className="font-display font-black italic uppercase tracking-[0.3em] border no-underline transition-colors duration-300"
              style={{
                pointerEvents: 'auto',
                padding: '1.1rem 2.8rem',
                fontSize: 'clamp(0.65rem, 1.1vw, 0.8rem)',
                color: ACCENT,
                borderColor: `rgba(${ACCENT_RGB},0.35)`,
                background: `rgba(${ACCENT_RGB},0.04)`,
              }}
              onMouseEnter={e => { const el = e.currentTarget as HTMLAnchorElement; el.style.background = ACCENT; el.style.color = BG; }}
              onMouseLeave={e => { const el = e.currentTarget as HTMLAnchorElement; el.style.background = `rgba(${ACCENT_RGB},0.04)`; el.style.color = ACCENT; }}
            >
              WATCH HIGHLIGHTS
            </a>
          </div>
        ); })()}

        {/* Scroll indicator */}
        <div
          className="absolute bottom-16 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2.5 pointer-events-none select-none"
          style={{ opacity: clamp(1 - dp / 0.06, 0, 1) }}
        >
          <span className="font-mono uppercase tracking-[0.55em]" style={{ fontSize: '9px', color: 'rgba(255,255,255,0.50)' }}>
            Scroll to Explore
          </span>
          <div style={{ width: 1, height: 40, background: `linear-gradient(to bottom, rgba(${ACCENT_RGB},0.45), transparent)` }} />
        </div>

        {/* Escape hatch: the clips are the point, so there is always a way
            straight to them without scrolling the whole section. Hidden during
            the closing CTA beat, which already offers the same jump. */}
        <a
          href="#highlights"
          onClick={goToHighlights}
          aria-hidden={!skipVisible}
          tabIndex={skipVisible ? 0 : -1}
          className={`absolute bottom-5 right-4 md:bottom-8 md:right-8 z-20 flex items-center gap-2 px-4 py-2.5 glass border-[#CCFF00]/25 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-[#CCFF00] no-underline transition-opacity duration-500 hover:bg-[#CCFF00] hover:text-black ${
            skipVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        >
          Skip to videos
          <svg className="w-3 h-3" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path fillRule="evenodd" d="M10.293 3.293a1 1 0 011.414 0l6 6a1 1 0 010 1.414l-6 6a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-4.293-4.293a1 1 0 010-1.414z" clipRule="evenodd" />
          </svg>
        </a>

        {/* Progress dots */}
        <div className="absolute left-1/2 -translate-x-1/2 bottom-7 flex flex-row gap-2 md:left-auto md:translate-x-0 md:bottom-auto md:right-6 md:top-1/2 md:-translate-y-1/2 md:flex-col pointer-events-none">
          {BEATS.map(b => {
            const active = dp >= b.start && dp <= b.end;
            const passed = dp > b.end;
            return (
              <div
                key={b.id}
                className="rounded-full transition-all duration-500"
                style={{
                  width:  active ? 6 : 3,
                  height: active ? 6 : 3,
                  background: active ? ACCENT : passed ? 'rgba(204,255,0,0.3)' : 'rgba(255,255,255,0.15)',
                  boxShadow: active ? `0 0 8px ${ACCENT}` : 'none',
                }}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default FootballScrollSequence;
