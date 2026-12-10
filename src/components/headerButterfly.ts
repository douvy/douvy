// The footer strip's butterfly, on a visit to the header character.
//
// The link between the two components is the DOM, as with the daisy
// (blowDaisy.ts): this takes a copy of `.footer-grass .butterfly`, hides the
// original, and flies the copy in a fixed layer above the page. The copy has
// to live outside the strip because the strip is transformed and clipped.

// The strip's colours are CSS variables on its wrapper; the copy is outside
// it, so they are copied across by value
const COLOUR_VARS = ['--ink', '--mark', '--cream', '--olive', '--accent', '--deep', '--mid', '--bright', '--pale', '--gold', '--coral'];
// Size of the butterfly's own box, and how it is turned at rest in the strip
// (see Butterfly.tsx and .footer-grass .butterfly)
const BOX = { width: 48, height: 36 };
const REST_TURN = -17;
// On the head it is shown smaller, so it sits on it like a bow
const PERCHED_SCALE = 0.62;
const FLIGHT_MS = 2400;
// Sideways wander at the start of a flight, in px; fades out toward the end
const WANDER = 34;

interface Point {
  x: number;
  y: number;
}

interface Pose extends Point {
  turn: number;
  scale: number;
}

export interface VisitingButterfly {
  /** 'coming' and 'leaving' are in the air. 'gone' means it is back in the strip and this object is finished. */
  state: 'coming' | 'landed' | 'leaving' | 'gone';
  /** Where it is in the window right now. */
  position(): Point;
  /** Fly back to its place in the strip. */
  leave(): void;
  /** Re-read the strip's colours (after a theme change). */
  recolour(): void;
  /** Put everything back at once, with no flight. */
  destroy(): void;
}

function centre(box: DOMRect): Point {
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

function transformFor(pose: Pose): string {
  return `translate(${pose.x - BOX.width / 2}px, ${pose.y - BOX.height / 2}px) rotate(${pose.turn}deg) scale(${pose.scale})`;
}

/** A wandering path between two poses: straight-line progress eased at both ends, plus a sideways weave. */
function flightFrames(from: Pose, to: Pose): Keyframe[] {
  const steps = 36;
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  // Unit vector across the direction of travel
  const across = { x: -(to.y - from.y) / length, y: (to.x - from.x) / length };
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const eased = t * t * (3 - 2 * t);
    const weave = Math.sin(t * Math.PI * 5) * WANDER * (1 - t) * Math.min(t * 6, 1);
    return {
      transform: transformFor({
        x: from.x + (to.x - from.x) * eased + across.x * weave,
        y: from.y + (to.y - from.y) * eased + across.y * weave,
        // Tips into each turn of the weave
        turn: from.turn + (to.turn - from.turn) * eased + Math.cos(t * Math.PI * 5) * 14 * (1 - t),
        scale: from.scale + (to.scale - from.scale) * eased,
      }),
    };
  });
}

/**
 * Sends the strip's butterfly to `perch` (a point in the window). Returns
 * null if the strip has no butterfly drawn yet.
 */
export function callButterfly(perch: Point): VisitingButterfly | null {
  const original = document.querySelector<HTMLElement>('.footer-grass .butterfly');
  if (!original || original.style.visibility === 'hidden') return null;
  const startBox = original.getBoundingClientRect();
  if (startBox.width === 0) return null;

  const copy = original.cloneNode(true) as HTMLElement;
  copy.className = 'header-butterfly';
  const wings = Array.from(copy.querySelectorAll<SVGGElement>('.butterfly-wing'));

  let flight: Animation | undefined;
  let flaps: Animation[] = [];

  const flap = (): void => {
    copy.classList.remove('is-settled');
    flaps = wings.map((wing) =>
      wing.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0.3)' }], {
        duration: 85,
        iterations: Infinity,
        direction: 'alternate',
        easing: 'ease-in-out',
      }),
    );
  };
  const settle = (): void => {
    flaps.forEach((animation) => animation.cancel());
    flaps = [];
    // Slow twitch from here on (see .header-butterfly in globals.css)
    copy.classList.add('is-settled');
  };

  const fly = (from: Pose, to: Pose, done: () => void): void => {
    flight?.cancel();
    flap();
    flight = copy.animate(flightFrames(from, to), { duration: FLIGHT_MS, fill: 'forwards' });
    flight.finished.then(done).catch(() => undefined);
  };

  const butterfly: VisitingButterfly = {
    state: 'coming',
    position: () => centre(copy.getBoundingClientRect()),
    recolour() {
      const strip = getComputedStyle(original);
      COLOUR_VARS.forEach((name) => copy.style.setProperty(name, strip.getPropertyValue(name)));
    },
    leave() {
      if (butterfly.state === 'leaving' || butterfly.state === 'gone') return;
      // From wherever it is now (it may still be on its way in)
      const here = butterfly.position();
      const scale = butterfly.state === 'landed' ? PERCHED_SCALE : 1;
      butterfly.state = 'leaving';
      // The original is hidden but still laid out, so this is where it
      // belongs right now even if the strip has moved
      const home = centre(original.getBoundingClientRect());
      fly({ ...here, turn: 0, scale }, { ...home, turn: REST_TURN, scale: 1 }, () => butterfly.destroy());
    },
    destroy() {
      flight?.cancel();
      flaps.forEach((animation) => animation.cancel());
      copy.remove();
      original.style.visibility = '';
      butterfly.state = 'gone';
    },
  };

  butterfly.recolour();
  document.body.appendChild(copy);
  original.style.visibility = 'hidden';
  fly(
    { ...centre(startBox), turn: REST_TURN, scale: 1 },
    { ...perch, turn: 0, scale: PERCHED_SCALE },
    () => {
      butterfly.state = 'landed';
      settle();
    },
  );
  return butterfly;
}
