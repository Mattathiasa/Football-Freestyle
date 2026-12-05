import { useEffect } from 'react';

/**
 * Shared body-scroll lock.
 *
 * The mobile menu and the video player can both be open at once, and each used
 * to own `document.body.style.overflow` outright — whichever closed first reset
 * it to 'auto', unlocking the page behind the other. A module-level count means
 * the lock lifts only when the last holder releases it, and the original value
 * is restored rather than hardcoded.
 */
let lockCount = 0;
let restoreTo: string | null = null;

function acquire(): void {
  if (lockCount === 0) {
    restoreTo = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  lockCount += 1;
}

function release(): void {
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount === 0) {
    document.body.style.overflow = restoreTo ?? '';
    restoreTo = null;
  }
}

export function useScrollLock(locked: boolean): void {
  useEffect(() => {
    if (!locked) return;
    acquire();
    return release;
  }, [locked]);
}
