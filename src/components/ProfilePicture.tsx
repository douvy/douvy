import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { createBlowDaisy, findCollageDaisy, type BlowDaisy, type CollageDaisy } from '@/components/blowDaisy';

const normalSrc = '/img/milady-no-bg.png';
const blinkSrc = '/img/milady-blink.png';
const mouthOpenSrc = '/img/milady-mouth-open.png';
const allSrcs = [normalSrc, blinkSrc, mouthOpenSrc];

// The animation runs in rounds of this length. Each round has one mouth
// event: usually a brief open mouth, sometimes the daisy.
const ROUND_MS = 20000;

// A daisy from the footer strip floats up to her in the first round, then
// every Nth round after - every round would wear thin
const DAISY_EVERY = 3;
// How long she is on screen before the daisy lifts off. It crosses the bio
// on its way up, so it waits until a visitor has had time to read the name
// and the first paragraph (about 30 words).
const DAISY_STARTS_AT = 8000;

const between = (min: number, max: number): number => min + Math.random() * (max - min);

export default function ProfilePicture(): React.ReactElement {
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const pfpRef = useRef<HTMLDivElement>(null);
  // Frames that finished loading (or failed - a missing frame must not
  // block the animation forever)
  const settledFrames = useRef<Set<string>>(new Set());

  const handleFrameSettled = (src: string): void => {
    settledFrames.current.add(src);
    if (settledFrames.current.size === allSrcs.length) setIsLoaded(true);
  };

  // The whole animation is one sequential async script that writes straight
  // to the DOM: no React renders per frame, and no overlapping timers to race.
  useEffect(() => {
    const pfp = pfpRef.current;
    const container = pfp?.parentElement;
    if (!isLoaded || !pfp || !container) return;

    const imgs = Array.from(pfp.querySelectorAll('img'));
    let timer: ReturnType<typeof setTimeout> | undefined;
    let endSleep: (() => void) | undefined;
    // Set by a click/tap: cut the current round short; she opens her mouth
    let skipRequested = false;
    let daisy: BlowDaisy | undefined;
    // True while the daisy hangs in front of her, waiting to be blown
    let daisyWaiting = false;
    let blowNow = false;
    let roundsUntilDaisy = 0;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const show = (src: string): void => {
      imgs.forEach((img) => {
        img.style.opacity = img.dataset.frame === src ? '1' : '0';
      });
    };

    // After cleanup these promises never settle, which parks the script for good.
    const sleep = (ms: number): Promise<void> =>
      skipRequested
        ? Promise.resolve()
        : new Promise((resolve) => {
            endSleep = resolve;
            timer = setTimeout(resolve, ms);
          });

    // Only animate while the picture is on screen in a visible tab
    let inView = true;
    let wake: (() => void) | undefined;
    const isActive = (): boolean => inView && !document.hidden;
    const onActivityChange = (): void => {
      if (isActive()) {
        wake?.();
        wake = undefined;
      }
    };
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        inView = entry.isIntersecting;
      });
      onActivityChange();
    });
    observer.observe(container);
    document.addEventListener('visibilitychange', onActivityChange);
    const whenActive = (): Promise<void> =>
      isActive() ? Promise.resolve() : new Promise((resolve) => { wake = resolve; });

    const blink = async (): Promise<void> => {
      show(blinkSrc);
      await sleep(200); // 200ms reads as a natural blink
      show(normalSrc);
    };

    const doubleBlink = async (): Promise<void> => {
      await blink();
      await sleep(120);
      await blink();
    };

    const moveMouth = async (): Promise<void> => {
      show(mouthOpenSrc);
      await sleep(800);
      show(normalSrc);
    };

    // A daisy floats up from the footer strip to her mouth, she blows, the
    // petals fly off. A skip or unmount removes the daisy, which rejects
    // whatever is awaited.
    const blowDaisy = async (from: CollageDaisy): Promise<void> => {
      const flower = createBlowDaisy(container, from);
      daisy = flower;
      blowNow = false;
      try {
        const rising = flower.rise();
        // The climb takes a few seconds; she keeps blinking while it comes
        await sleep(1700);
        await blink();
        await sleep(2600);
        await blink();
        await rising;

        // It hangs in front of her for a few seconds before she decides to
        // blow. A click/tap during the wait makes her blow right away.
        flower.hover();
        daisyWaiting = true;
        // She blinks at it as it comes to rest in front of her: the one blink
        // that answers the daisy, where the others only pass the time
        await sleep(350);
        if (!blowNow) await blink();
        if (!blowNow) await sleep(1400);
        if (!blowNow) await blink();
        if (!blowNow) await sleep(900);
        daisyWaiting = false;

        show(mouthOpenSrc);
        const scattered = flower.scatter();
        scattered.catch(() => {}); // settles after leave(); handled by the await below
        await sleep(850);
        show(normalSrc);
        // She watches what's left wobble to a stop before it sinks away
        await sleep(900);
        await blink();
        await sleep(1100);
        await flower.leave();
        await scattered;
      } catch {
        // Removed mid-animation (the component unmounted)
      } finally {
        daisyWaiting = false;
        flower.remove();
        daisy = undefined;
      }
    };

    // One round: blinks at irregular intervals (a fixed interval looks
    // mechanical) and one mouth event. Returns early on skip.
    const round = async (): Promise<void> => {
      skipRequested = false;

      const daisyDue = !reducedMotion && roundsUntilDaisy <= 0;
      if (!daisyDue) roundsUntilDaisy--;
      const mouthAt = daisyDue ? DAISY_STARTS_AT : 3000;
      // No scheduled blinks during the daisy; it does its own
      const mouthLasts = daisyDue ? 14000 : 1300;
      // A daisy round lasts until the daisy is done (cues run one at a time,
      // so the closing cue simply waits its turn)
      const duration = daisyDue ? DAISY_STARTS_AT + 500 : ROUND_MS;

      type Cue = { at: number; run: () => Promise<void> };
      const cues: Cue[] = [
        { at: duration, run: async () => {} },
        {
          at: mouthAt,
          run: async () => {
            if (!daisyDue) return moveMouth();
            roundsUntilDaisy = DAISY_EVERY - 1;
            await blowDaisy(findCollageDaisy(container));
          },
        },
      ];
      for (let at = between(800, 1800); at < duration - 500; at += between(2000, 6000)) {
        // Keep blinks from butting up against the mouth movement
        if (at > mouthAt - 500 && at < mouthAt + mouthLasts) continue;
        cues.push({ at, run: Math.random() < 0.2 ? doubleBlink : blink });
      }
      cues.sort((a, b) => a.at - b.at);

      let start = performance.now();
      for (const cue of cues) {
        await sleep(start + cue.at - performance.now());
        if (skipRequested) return;
        await whenActive();

        // After a pause (off screen, background tab) push the rest of the
        // round back instead of replaying the missed cues in a burst
        const late = performance.now() - (start + cue.at);
        if (late > 1000) start += late;

        await cue.run();
        if (skipRequested) return;
      }
    };

    const run = async (): Promise<void> => {
      for (;;) {
        await round();
        if (skipRequested) {
          // Clicked: she opens her mouth, then a new round starts
          skipRequested = false;
          await moveMouth();
        }
      }
    };

    // Click, tap, Enter or Space makes her open her mouth - except while the
    // daisy is playing, which a click must never cut short. Then it does
    // nothing, or, if the daisy is waiting in front of her, makes her blow.
    const skip = (): void => {
      if (daisy) {
        if (daisyWaiting) {
          blowNow = true;
          clearTimeout(timer);
          endSleep?.();
        }
        return;
      }
      skipRequested = true;
      clearTimeout(timer);
      endSleep?.();
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault(); // Space would scroll the page
        skip();
      }
    };
    container.addEventListener('click', skip);
    container.addEventListener('keydown', onKeyDown);

    run().catch(() => {});

    return () => {
      clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener('visibilitychange', onActivityChange);
      container.removeEventListener('click', skip);
      container.removeEventListener('keydown', onKeyDown);
      daisy?.remove();
      show(normalSrc);
    };
  }, [isLoaded]);

  return (
    <div
      className="hero-image relative cursor-pointer"
      role="button"
      tabIndex={0}
      aria-label="douvy profile picture"
      style={{
        backgroundImage: "url('/img/milady-bg.jpg')",
        backgroundSize: "cover",
        backgroundPosition: "center center",
        position: "relative",
        overflow: "hidden",
        // No grey flash or double-tap zoom delay when tapped on mobile
        WebkitTapHighlightColor: "transparent",
        touchAction: "manipulation"
      }}
    >
      <div
        ref={pfpRef}
        id="pfp"
        className="relative w-[180px] h-[180px] float-right sm:w-[120px] sm:h-[120px] md:w-[180px] md:h-[180px]"
        style={{ outline: "none", border: "none" }}
      >
        {/* Every frame stays mounted and stacked. The animation flips opacity
            on the DOM nodes directly, so the opacity rendered here is only the
            initial state and must stay constant - React would otherwise
            overwrite the animation on re-render. Swapping src instead would
            refetch/decode mid-animation and flash. */}
        {allSrcs.map((src) => (
          <Image
            key={src}
            data-frame={src}
            src={src}
            alt={src === normalSrc ? "douvy profile" : ""}
            aria-hidden={src !== normalSrc}
            fill
            sizes="(max-width: 768px) 120px, 180px"
            priority={src === normalSrc}
            loading={src === normalSrc ? undefined : "eager"}
            // Decode with the paint: async decoding can show the background
            // for a frame the first time a hidden frame becomes visible
            decoding="sync"
            draggable={false}
            style={{ opacity: src === normalSrc ? 1 : 0 }}
            onLoad={() => handleFrameSettled(src)}
            onError={() => handleFrameSettled(src)}
          />
        ))}
      </div>
    </div>
  );
}
