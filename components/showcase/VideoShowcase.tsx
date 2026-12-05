import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { HIGHLIGHTS } from '../../constants';
import { Highlight } from '../../types';
import FeaturedReel from './FeaturedReel';
import ArchiveGrid from './ArchiveGrid';
import { getFeaturedClips } from './featured';
import { useScrollLock } from '../useScrollLock';

const VideoPlayer = React.lazy(() => import('../VideoPlayer'));

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

/** #clip/<id> — the open clip lives in the URL so it can be linked and shared. */
const CLIP_HASH = /^#clip\/(.+)$/;

const clipIdFromHash = (): string | null => {
  const match = CLIP_HASH.exec(window.location.hash);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
};

const VideoShowcase: React.FC = () => {
  const [activeHighlight, setActiveHighlight] = useState<Highlight | null>(null);
  const featured = useMemo(() => getFeaturedClips(HIGHLIGHTS), []);
  // Whether this session opened the player, so Close can decide between going
  // back and simply dropping the hash on a cold deep link.
  const pushedRef = useRef(false);

  useScrollLock(activeHighlight !== null);

  // The hash is the single source of truth: a deep link opens the clip on load,
  // and the browser's Back button closes the player for free.
  useEffect(() => {
    const sync = () => {
      const id = clipIdFromHash();
      setActiveHighlight(id ? HIGHLIGHTS.find(h => h.id === id) ?? null : null);
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  const openClip = useCallback((clip: Highlight) => {
    pushedRef.current = true;
    window.location.hash = `clip/${encodeURIComponent(clip.id)}`;
  }, []);

  const closeClip = useCallback(() => {
    if (pushedRef.current) {
      pushedRef.current = false;
      window.history.back();
      return;
    }
    // Arrived straight on #clip/<id>: going back would leave the site, so drop
    // the hash in place instead. replaceState fires no hashchange, hence the
    // explicit close.
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setActiveHighlight(null);
  }, []);

  // Re-measure pin/trigger positions once everything above (hero video poster,
  // fonts, thumbnails) has settled. The app mounts after the LoadingScreen, so
  // the window load event may have already fired.
  useEffect(() => {
    const refresh = () => ScrollTrigger.refresh();
    if (document.readyState === 'complete') {
      const raf = requestAnimationFrame(refresh);
      return () => cancelAnimationFrame(raf);
    }
    window.addEventListener('load', refresh);
    return () => window.removeEventListener('load', refresh);
  }, []);

  return (
    <section id="highlights" className="bg-obsidian relative overflow-x-clip">
      <FeaturedReel clips={featured} onOpen={openClip} />
      <ArchiveGrid clips={HIGHLIGHTS} onOpen={openClip} />

      {activeHighlight && (
        <Suspense fallback={null}>
          <VideoPlayer highlight={activeHighlight} onClose={closeClip} />
        </Suspense>
      )}
    </section>
  );
};

export default VideoShowcase;
