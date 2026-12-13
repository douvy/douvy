import React, { useEffect, useRef } from 'react';
import { FIRST_FLOWER, fetchMarker, layMarker, markerOut, type Marker } from './marker';
import { callButterfly, type VisitingButterfly } from './headerButterfly';

// One line colour, and a fill that matches the header background
const PALETTES = {
  dark: { '--ink': '#c5c9d1', '--paper': '#111216' },
  light: { '--ink': '#4a4d52', '--paper': '#f5f5f3' },
} as const;

// Drawing units (viewBox 34x34, the header line at y=30).
// How far below its full-peek position the head sits when fully ducked
const TRAVEL = 16.5;
// `peek` values: 0 is under the line, 1 is the normal peek
const PEEK = {
  ducked: 0.12, // a sliver of scalp
  eyes: 0.93, // eyes just over the line
  up: 1,
  hover: 1.22, // stretches up when pointed at
  out: 1.23, // the whole head, standing on the line
} as const;
// Per-frame easing: ducks fast, comes back slowly
const DUCK_RATE = 0.3;
const RISE_RATE = 0.07;
// The page counts as moving for this long after a scroll event
const SCROLLING_MS = 250;
// After it stops, the figure waits at eye level this long before coming up
const WARY_MS = 2200;
// Furthest the pupils move from centre
const GAZE = 1.4;
// Where the eyes rest when there is no pointer to follow: down at the page
const GAZE_REST = { x: 0.3, y: 0.9 };
// The pointer is forgotten after this long without moving
const POINTER_MS = 4000;
// Theme button: it hops along the line and headbutts the button
const HOP_PX = 170; // rough length of one hop; the count is fitted to the distance
const HOPS_MAX = 4; // the theme change waits for this, so it has to be quick
const HOP_HEIGHT = 24;
const HOP_MS = 230;
// Clicking it: it jumps down to an arch in the footer strip. If the page
// isn't at the bottom it is scrolled there first; this is how long to wait
// for that and for the strip to come up before giving up.
const ARCH_WAIT_MS = 5000;
// The strip's own slide-up (see .footer-grass in globals.css)
const STRIP_RISE_MS = 750;
// Sitting on the arch, it goes home once the page is this far from the bottom
const ARCH_LEAVE_PX = 60;

// End of the page: the footer's butterfly comes up and lands on the head.
// It is called this close to the bottom, and sent home this far from it.
const BUTTERFLY_CALL_PX = 24;
const BUTTERFLY_LEAVE_PX = 200;
// How long it sits on the head before flying home on its own
const BUTTERFLY_STAY_MS = 3500;

// End of the page, before the butterfly: it throws a marker down to the
// footer strip (marker.ts). Once per page load, after the page has been
// still this long.
const MARKER_AFTER_MS = 600;
// Under the line to fetch it
const MARKER_FETCH_MS = 260;
// Up with it balanced on its head: slower than usual, it is heavy
const MARKER_RISE_RATE = 0.085;
// ...holds it there this long once up, the marker rocking to a stop
const MARKER_SHOW_MS = 560;
const MARKER_ROCK = 9; // degrees, at first
// Then dips this far and for this long before bucking it off
const MARKER_DIP = 0.66;
const MARKER_DIP_MS = 210;
// The buck: up fast, and the marker leaves this long after it starts
const MARKER_BUCK_RATE = 0.5;
const MARKER_LEAVES_MS = 70;
// Stays stretched up this long afterwards, watching it fall
const MARKER_WATCH_MS = 1100;

// The first flower someone colours in with the marker: it is delighted, once.
// Brows up and eyes on the flower, a small dip, then up on its toes with its
// eyes squeezed into two arcs, bouncing twice and rocking its head; then its
// eyes open on the flower again and it settles.
const DELIGHT = {
  noticeMs: 130, // brows up, looking, the dip
  firstBounceMs: 300, // from the eyes closing to the second bounce
  gladMs: 620, // the rest of the time the eyes stay closed
  lingerMs: 520, // eyes open, still looking at the flower
  dip: -2.4, // kicks to the squash spring: down, then up
  spring: 3.6,
  bounce: [-36, -27], // kicks to the head-bob spring; negative is up
  rock: 6, // degrees, dying away
} as const;

// The butterfly sets off for the head this long after the delight ends
const BUTTERFLY_AFTER_DELIGHT_MS = 350;

// The line is redrawn with a different wobble this often, cycling through
// these noise seeds - the "boil" of hand-drawn animation
const BOIL_MS = 170;
const BOIL_SEEDS = [3, 11, 24];

interface HeaderCharacterProps {
  visible: boolean;
  theme: 'dark' | 'light';
  /** Called when the head hits the theme button at the end of its roll. */
  onBonk: () => void;
  /**
   * Filled in with a function that starts the roll toward the theme button.
   * It returns false when the figure can't do it (hidden, busy, reduced
   * motion), in which case the caller should switch the theme itself.
   */
  rollRef: React.MutableRefObject<(() => boolean) | null>;
}

// The head is traced from the profile drawing (its tilt and three-quarter
// turn included, which is why nothing here is symmetric). The face is only
// the part that shows under the hair: full cheeks and a small chin set left
// of centre. Its top edge is hidden by the hair, which is drawn over it.
const FACE =
  'M8.9 21L8.8 24.5C8.8 28 9.5 30.4 11.7 31.8C12.9 32.6 14.2 33 15.5 33C17.2 33 20.5 32.1 22.6 31C24 30.2 24.8 29.3 25 28L24.8 21Z';

// The hair is one closed shape, wider than the face, like a cap: a big
// smooth dome that comes down evenly on both sides to about eye level, a
// short tip at each end, and along its lower edge a side-swept fringe -
// parted high and left of centre, one lock under the part, then a long
// line across to the right temple.
const HAIR =
  'M6.5 23.9C6.3 17.8 11.2 11.4 17.9 11.4C24.9 11.3 29 16.6 28.5 23.6C28.4 25.4 27.7 26.7 26.5 27.8L25.6 24.5L24.1 23.4C21.7 23.3 19.4 22.7 17.2 22.2L16.7 22.9L14.1 19.5C12.6 20 10.6 21.3 8.9 24.5L8.2 26.3L7.6 24.5Z';

// Where the top of the hair is, in drawing units
const HEAD_TOP = 11.38;

// The body it turns out to have when it jumps down to sit on an arch: short
// torso, two arms, two legs. Each limb is drawn twice - a stroke in ink,
// then a narrower one in paper - which gives an even outline. Limbs are
// drawn hanging straight down; the loop turns each one about its joint
// (--arm-a/b at the shoulder, --thigh-a/b at the hip, --shin-a/b at the knee).
// In drawing units the seat is at y=38, 8 below the underside of the head.
const SEAT_Y = 38;
const SHOULDER_Y = 31.2;
const HIP_Y = 37.4;
const ARMS = [
  { name: 'arm-a', x: 15.6 },
  { name: 'arm-b', x: 18.4 },
] as const;
const ARM_LENGTH = 7.4;
// Legs bend at the knee: a short thigh from the hip, then a shin that hangs
// from it. Sitting, the thighs go out to the sides and the shins dangle.
const LEGS = [
  { name: 'a', x: 15.6, turnOut: -0.9 },
  { name: 'b', x: 18.4, turnOut: 0.9 },
] as const;
const THIGH_LENGTH = 3.8;
const SHIN_LENGTH = 6;
const KNEE_Y = HIP_Y + THIGH_LENGTH;

// Limb angles in degrees from straight down; positive swings toward the
// left. Shin angles are absolute, not relative to the thigh.
const POSES = {
  // Hidden under the head
  tucked: { arms: [0, 0], thighs: [0, 0], shins: [0, 0], squash: 1, head: 0 },
  // Pressed down before a jump
  crouch: { arms: [24, -24], thighs: [34, -34], shins: [-10, 10], squash: 0.76, head: 0.6 },
  // Arms flung out, legs trailing behind it
  air: { arms: [112, -112], thighs: [38, -38], shins: [78, -78], squash: 1.1, head: -0.8 },
  // Propped on its hands, knees apart, shins hanging; a little lopsided
  sit: { arms: [38, -38], thighs: [62, -56], shins: [7, -3], squash: 1, head: 0 },
} as const;
type Pose = keyof typeof POSES;

// Spring settings per part: stiffness and damping. Shins are loose so they
// swing past their rest and settle; the two differ so they never move as one.
const SPRINGS = {
  arm: { k: 150, c: 13 },
  thigh: { k: 170, c: 15 },
  shinA: { k: 72, c: 5.5 },
  shinB: { k: 54, c: 4.6 },
  squash: { k: 260, c: 15 },
  head: { k: 190, c: 11 },
} as const;

interface Sprung {
  x: number;
  v: number;
}

function spring(part: Sprung, target: number, rate: { k: number; c: number }, dt: number): void {
  part.v += (-rate.k * (part.x - target) - rate.c * part.v) * dt;
  part.x += part.v * dt;
}

function Outlined({ d, width }: { d: string; width: number }): React.ReactElement {
  return (
    <>
      <path d={d} className="hc-ink" strokeWidth={width} />
      <path d={d} className="hc-paper" strokeWidth={width - 2} />
    </>
  );
}

function Body(): React.ReactElement {
  const thigh = (x: number): string => `M${x} ${HIP_Y}V${KNEE_Y}`;
  const shin = (x: number): string => `M${x} ${KNEE_Y}V${KNEE_Y + SHIN_LENGTH}`;
  return (
    <g className="hc-body">
      {LEGS.map((leg) => {
        const knee = { transformOrigin: `${leg.x}px ${KNEE_Y}px` };
        return (
          <g key={leg.name} className={`hc-thigh-${leg.name}`} style={{ transformOrigin: `${leg.x}px ${HIP_Y}px` }}>
            {/* Both ink strokes go down before both paper strokes, so there
                is no outline across the knee. The shin is split across the
                two layers; both pieces carry the same turn. */}
            <path d={thigh(leg.x)} className="hc-ink" strokeWidth="3.2" />
            <g className={`hc-shin-${leg.name}`} style={knee}>
              <path d={shin(leg.x)} className="hc-ink" strokeWidth="3.2" />
              <ellipse cx={leg.x + leg.turnOut} cy={KNEE_Y + SHIN_LENGTH + 1.3} rx="2.3" ry="1.4" className="hc-shape" />
            </g>
            <path d={thigh(leg.x)} className="hc-paper" strokeWidth="1.2" />
            <g className={`hc-shin-${leg.name}`} style={knee}>
              <path d={shin(leg.x)} className="hc-paper" strokeWidth="1.2" />
            </g>
          </g>
        );
      })}
      {ARMS.map((arm) => (
        <g key={arm.name} className={`hc-${arm.name}`} style={{ transformOrigin: `${arm.x}px ${SHOULDER_Y}px` }}>
          <Outlined d={`M${arm.x} ${SHOULDER_Y}V${SHOULDER_Y + ARM_LENGTH}`} width={2.9} />
          <circle cx={arm.x} cy={SHOULDER_Y + ARM_LENGTH + 0.4} r="1.3" className="hc-shape" />
        </g>
      ))}
      <Outlined d={`M17 29.6V${HIP_Y - 0.4}`} width={4.6} />
    </g>
  );
}

function Hand({ x }: { x: number }): React.ReactElement {
  return (
    <>
      <rect x={x - 2.6} y="28.2" width="5.2" height="3.6" rx="1.7" className="hc-shape" />
      <path d={`M${x - 0.8} 29.6V31.4M${x + 0.9} 29.6V31.4`} className="hc-thin" />
    </>
  );
}

/**
 * The header logo: someone behind the header's bottom border, peeking over
 * it. Only the top of the head, the eyes and two hands on the line are ever
 * drawn.
 *
 * It is curious but shy. Scrolling makes it duck; when the page stops it
 * comes back up as far as its eyes, looks left and right, then comes up
 * properly. Its eyes follow the pointer, or rest on the page below. Pointing
 * at it makes it stretch up.
 *
 * Clicking the theme button sends it there first: it lets go, hops along
 * the line as a rolling head, and headbutts the button, which is what
 * switches the theme. Then it drops behind the line and turns up back home.
 *
 * Clicking the figure itself (on the home page) is an easter egg instead of
 * a link: the page scrolls to the bottom and it jumps down to sit on top of
 * one of the arches in the footer strip. A body unfolds from under the head
 * for the jump: it crouches, goes over in a thrown arc with its arms up and
 * legs trailing, squashes on landing, and sits with its legs swinging to a
 * stop. The limbs, squash and head bob are springs stepped in the loop. It goes
 * home when you scroll away or click it again.
 *
 * At the very bottom of the page it first throws a marker down (marker.ts):
 * it goes under the line and comes back up slowly with the marker balanced
 * across its head, eyes turned up at it while it rocks to a stop. Then it
 * dips and bucks the marker off, and stays on its toes watching it fall and
 * bounce on the hills of the footer strip. The marker stays there to be
 * picked up and coloured with.
 *
 * The first time a flower is coloured in with it, the figure is delighted
 * (DELIGHT): the one time its eyes close into a smile.
 *
 * After that, the footer's butterfly flies up and lands
 * on its head (headerButterfly.ts). It comes up to watch it arrive, then
 * holds still looking up at it. It stays a few seconds, then flies home
 * (sooner if you scroll away).
 *
 * One rAF loop (only while visible) writes --peek-y, --gaze-x and --gaze-y
 * on the link and steps the line wobble. No React state.
 */
export default function HeaderCharacter({ visible, theme, onBonk, rollRef }: HeaderCharacterProps): React.ReactElement {
  const linkRef = useRef<HTMLAnchorElement>(null);
  // Kept in a ref so a new callback each render doesn't restart the loop
  const onBonkRef = useRef(onBonk);
  onBonkRef.current = onBonk;
  const guestRef = useRef<VisitingButterfly | null>(null);

  // The butterfly's copy carries the footer's colours by value
  useEffect(() => {
    guestRef.current?.recolour();
  }, [theme]);

  useEffect(() => {
    const link = linkRef.current;
    if (!link || !visible) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const noise = link.querySelector('feTurbulence');
    let boilStep = -1;
    let frame = 0;

    // Starts under the line, so it rises into view each time it appears
    let peek = reduceMotion ? PEEK.up : 0;
    let lastScroll = -Infinity;
    let hovering = false;
    let pointer: { x: number; y: number; at: number } | null = null;
    const gaze = { ...GAZE_REST };
    // Tricks: 'duck' and 'drop' are under the line, 'out' is the whole head
    // loose and on the move, 'sitting' is the whole head at rest on an arch
    // 'toss' is the marker throw, where `act` says how far up it is
    let trick: 'none' | 'duck' | 'out' | 'drop' | 'sitting' | 'toss' = 'none';
    let rolling = false;
    // The body: which pose its springs are heading for, and the springs
    let pose: Pose = 'tucked';
    const arms: Sprung[] = [{ x: 0, v: 0 }, { x: 0, v: 0 }];
    const thighs: Sprung[] = [{ x: 0, v: 0 }, { x: 0, v: 0 }];
    const shins: Sprung[] = [{ x: 0, v: 0 }, { x: 0, v: 0 }];
    const squash: Sprung = { x: 1, v: 0 };
    const headBob: Sprung = { x: 0, v: 0 };
    // Where the whole figure is, as an offset in px from its place in the header
    const offset = { x: 0, y: 0 };
    // A jump in progress: a thrown arc from one offset to another
    let flight: {
      startedAt: number;
      duration: number;
      from: { x: number; y: number };
      dx: number;
      // y = a*u*u + b*u for u from 0 to 1, a parabola that peaks above the start
      a: number;
      b: number;
      land: () => void;
    } | null = null;
    let lean = 0;
    let lastFrame = 0;
    // Where the eyes point during a trick
    let trickGaze = { x: GAZE, y: 0 };
    let cancelled = false;
    const running: Animation[] = [];
    let atBottom = false;
    let lastCall = -Infinity;
    // One visit per trip to the bottom; scrolling away re-arms it
    let visited = false;
    let landedAt: number | null = null;
    // The marker: on its head before the throw, then in the air from it
    let carried: Marker | null = null;
    let thrown: Marker | null = null;
    // Which part of the throw it is in, and when the carry began
    let act: 'none' | 'carry' | 'dip' | 'buck' = 'none';
    let carriedAt = 0;
    // How long the figure stays stretched up watching the marker fall
    let watchUntil = 0;
    let lastThrowTry = -Infinity;
    // Delight at the first coloured flower: where the flower is while it
    // lasts, and when the head started rocking
    let flower: { x: number; y: number } | null = null;
    let rockingFrom: number | null = null;
    // When the delight ended. The butterfly waits for that, so its visit
    // answers the first coloured plant.
    let delightedAt: number | null = null;

    // Turns the eyes toward a point in the window. `reach` is how far the
    // pupils go (0 to GAZE).
    const lookAt = (x: number, y: number, full: boolean): { x: number; y: number } => {
      const box = link.getBoundingClientRect();
      const dx = x - (box.left + box.width / 2);
      const dy = y - (box.top + box.height / 2);
      const distance = Math.hypot(dx, dy) || 1;
      // Eyes turn fully once the thing is a little way off
      const reach = (full ? 1 : Math.min(distance / 120, 1)) * GAZE;
      return { x: (dx / distance) * reach, y: (dy / distance) * reach };
    };

    const tick = (now: number): void => {
      const sinceScroll = now - lastScroll;
      const wary = sinceScroll < SCROLLING_MS + WARY_MS;

      let target: number = PEEK.up;
      if (sinceScroll < SCROLLING_MS) target = PEEK.ducked;
      else if (wary) target = PEEK.eyes;
      else if (hovering) target = PEEK.hover;
      if (reduceMotion) target = PEEK.up;
      let guest = guestRef.current;
      if (guest?.state === 'gone') {
        guestRef.current = null;
        guest = null;
      }
      if (guest?.state === 'landed') {
        landedAt ??= now;
        if (now - landedAt > BUTTERFLY_STAY_MS) guest.leave();
      } else {
        landedAt = null;
      }
      // Asked for here rather than in the scroll handler: when the bottom is
      // first reached the strip may not have drawn its butterfly yet, and
      // there may be no further scroll event to try again on
      // The marker goes first; the butterfly waits for it to be out
      if (atBottom && !markerOut() && trick === 'none' && sinceScroll > MARKER_AFTER_MS && now - lastThrowTry > 300) {
        lastThrowTry = now;
        if (reduceMotion) layMarker(link.getBoundingClientRect().right + Math.min(200, window.innerWidth * 0.3));
        else void tossMarker();
      }
      if (thrown && thrown.state !== 'flying') thrown = null;
      const invited = delightedAt !== null && now - delightedAt > BUTTERFLY_AFTER_DELIGHT_MS;
      if (atBottom && !visited && !guest && trick === 'none' && !reduceMotion && invited && now - lastCall > 300) {
        lastCall = now;
        // Lands on top of the head as it is when fully up
        const box = link.getBoundingClientRect();
        const unit = box.width / 34;
        guest = callButterfly({ x: box.left + 17 * unit, y: box.top + HEAD_TOP * unit - 7 });
        guestRef.current = guest;
        visited = guest !== null;
      }
      // Comes up to watch the butterfly in, and stays up while it is there
      const hosting = guest !== null && guest.state !== 'leaving';
      if (hosting) target = PEEK.up;
      if (now < watchUntil || flower) target = PEEK.hover;
      if (trick !== 'none') target = trick === 'out' || trick === 'sitting' ? PEEK.out : 0;
      let rate: number = trick !== 'none' || target < peek ? DUCK_RATE : RISE_RATE;
      if (trick === 'toss') {
        target = act === 'dip' ? MARKER_DIP : act === 'buck' ? PEEK.hover : PEEK.up;
        rate = act === 'buck' ? MARKER_BUCK_RATE : act === 'dip' ? 0.2 : MARKER_RISE_RATE;
      }
      peek += (target - peek) * rate;

      // Where to look
      let lookX = GAZE_REST.x;
      let lookY = GAZE_REST.y;
      if (trick !== 'none' && trick !== 'sitting') {
        // Eyes on where it is going
        lookX = trickGaze.x;
        lookY = trickGaze.y;
      } else if (flower) {
        ({ x: lookX, y: lookY } = lookAt(flower.x, flower.y, true));
      } else if (thrown) {
        // Watches the marker all the way down
        const at = thrown.position();
        ({ x: lookX, y: lookY } = lookAt(at.x, at.y, true));
      } else if (guest) {
        // Can't take its eyes off the butterfly, coming or going
        const at = guest.position();
        ({ x: lookX, y: lookY } = lookAt(at.x, at.y, true));
      } else if (wary && !reduceMotion) {
        // Checking both ways before coming up
        lookX = Math.sin(now / 330) * GAZE;
        lookY = 0;
      } else if (pointer && now - pointer.at < POINTER_MS) {
        ({ x: lookX, y: lookY } = lookAt(pointer.x, pointer.y, false));
      }
      gaze.x += (lookX - gaze.x) * 0.18;
      gaze.y += (lookY - gaze.y) * 0.18;

      // Body: move along the jump, then step every spring toward the pose
      const dt = Math.min((now - (lastFrame || now)) / 1000, 0.034);
      lastFrame = now;
      let speed = 0;
      if (flight) {
        const u = (now - flight.startedAt) / flight.duration;
        if (u >= 1) {
          offset.x = flight.from.x + flight.dx;
          offset.y = flight.from.y + flight.a + flight.b;
          const { land } = flight;
          flight = null;
          lean = 0;
          land();
        } else {
          offset.x = flight.from.x + flight.dx * u;
          offset.y = flight.from.y + flight.a * u * u + flight.b * u;
          speed = (Math.hypot(flight.dx, 2 * flight.a * u + flight.b) / flight.duration) * 1000;
          // Leans the way it is going, upright again by the time it lands
          lean = Math.sign(flight.dx) * 13 * (1 - u) * (1 - u);
        }
      }
      // Rocks its head from side to side, less each time
      if (rockingFrom !== null && !flight) {
        const since = now - rockingFrom;
        lean = Math.sin(since / 85) * DELIGHT.rock * Math.exp(-since / 420);
      }
      const to = POSES[pose];
      // In the air the shins flutter and it stretches with its speed;
      // sitting, each shin drifts slowly either side of its rest
      const flutter = pose === 'air' ? Math.sin(now / 70) * 7 : 0;
      const drift = pose === 'sit' ? 5 : 0;
      spring(arms[0], to.arms[0] + flutter * 0.5, SPRINGS.arm, dt);
      spring(arms[1], to.arms[1] + flutter * 0.5, SPRINGS.arm, dt);
      spring(thighs[0], to.thighs[0], SPRINGS.thigh, dt);
      spring(thighs[1], to.thighs[1], SPRINGS.thigh, dt);
      spring(shins[0], to.shins[0] + flutter + Math.sin(now / 900) * drift, SPRINGS.shinA, dt);
      spring(shins[1], to.shins[1] - flutter + Math.sin(now / 1150 + 1) * drift, SPRINGS.shinB, dt);
      spring(squash, pose === 'air' ? 1 + Math.min(speed / 4200, 0.2) : to.squash, SPRINGS.squash, dt);
      spring(headBob, to.head, SPRINGS.head, dt);

      link.style.setProperty('--at-x', `${offset.x.toFixed(1)}px`);
      link.style.setProperty('--at-y', `${offset.y.toFixed(1)}px`);
      link.style.setProperty('--lean', lean.toFixed(1));
      link.style.setProperty('--squash-y', squash.x.toFixed(3));
      // Wider as it gets shorter, so it keeps its volume
      link.style.setProperty('--squash-x', (1 / Math.sqrt(Math.max(squash.x, 0.4))).toFixed(3));
      link.style.setProperty('--arm-a', arms[0].x.toFixed(1));
      link.style.setProperty('--arm-b', arms[1].x.toFixed(1));
      link.style.setProperty('--thigh-a', thighs[0].x.toFixed(1));
      link.style.setProperty('--thigh-b', thighs[1].x.toFixed(1));
      // The shin group sits inside the thigh's, so take the thigh's turn off
      link.style.setProperty('--shin-a', (shins[0].x - thighs[0].x).toFixed(1));
      link.style.setProperty('--shin-b', (shins[1].x - thighs[1].x).toFixed(1));

      link.style.setProperty('--peek-y', ((1 - peek) * TRAVEL + headBob.x).toFixed(2));
      link.style.setProperty('--gaze-x', gaze.x.toFixed(2));
      link.style.setProperty('--gaze-y', gaze.y.toFixed(2));

      // The marker rides on top of the head, rocking less and less
      if (carried) {
        const box = link.getBoundingClientRect();
        const unit = box.width / 34;
        const since = now - carriedAt;
        carried.carry(
          { x: box.left + 17 * unit, y: box.top + (HEAD_TOP + (1 - peek) * TRAVEL + headBob.x) * unit + 1 },
          Math.sin(since / 105) * MARKER_ROCK * Math.exp(-since / 520) - 3,
        );
      }

      const step = Math.floor(now / BOIL_MS) % BOIL_SEEDS.length;
      if (!reduceMotion && noise && step !== boilStep) {
        boilStep = step;
        noise.setAttribute('seed', String(BOIL_SEEDS[step]));
      }
      frame = requestAnimationFrame(tick);
    };

    const onScroll = (): void => {
      lastScroll = performance.now();

      const fromBottom = document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
      atBottom = fromBottom < BUTTERFLY_CALL_PX;
      if (fromBottom > BUTTERFLY_LEAVE_PX) {
        guestRef.current?.leave();
        visited = false;
      }
      // The strip is about to slide away under it
      if (trick === 'sitting' && fromBottom > ARCH_LEAVE_PX) void leaveArch();
    };
    const onPointerMove = (event: PointerEvent): void => {
      // Touches aren't a pointer to follow
      if (event.pointerType === 'mouse') {
        pointer = { x: event.clientX, y: event.clientY, at: performance.now() };
      }
    };
    const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

    // Back behind the line at home, to come up the cautious way
    const goHome = (): void => {
      running.splice(0).forEach((animation) => animation.cancel());
      link.classList.remove('is-trick', 'is-away', 'is-sprawled');
      trick = 'none';
      rolling = false;
      peek = 0;
      flight = null;
      pose = 'tucked';
      offset.x = 0;
      offset.y = 0;
      lean = 0;
      [...arms, ...thighs, ...shins, headBob].forEach((part) => {
        part.x = 0;
        part.v = 0;
      });
      squash.x = 1;
      squash.v = 0;
      lastScroll = performance.now();
    };

    // Anticipation: down first, then out from behind the line
    const letGo = async (): Promise<boolean> => {
      trick = 'duck';
      await pause(180);
      if (cancelled) return false;
      link.classList.add('is-trick');
      trick = 'out';
      return true;
    };

    const rollToButton = async (): Promise<void> => {
      const svg = link.querySelector('svg');
      const button = link.parentElement?.querySelector('button');
      if (!svg || !button) {
        onBonkRef.current();
        return;
      }
      rolling = true;
      trickGaze = { x: GAZE, y: 0 };
      if (!(await letGo())) return;

      // From the right edge of the head to the left edge of the button
      const box = svg.getBoundingClientRect();
      const unit = box.width / 34;
      const distance = Math.max(button.getBoundingClientRect().left - (box.left + 27 * unit), 0);
      const hops = Math.min(Math.max(2, Math.round(distance / HOP_PX)), HOPS_MAX);
      const samples = hops * 10;
      const frames = Array.from({ length: samples + 1 }, (_, i) => {
        const t = i / samples;
        const y = -HOP_HEIGHT * Math.abs(Math.sin(t * hops * Math.PI));
        // One full turn per hop
        return { transform: `translate(${distance * t}px, ${y}px) rotate(${360 * hops * t}deg)` };
      });
      const roll = svg.animate(frames, { duration: hops * HOP_MS, fill: 'forwards' });
      running.push(roll);
      await roll.finished.catch(() => undefined);
      if (cancelled) return;

      onBonkRef.current();
      running.push(
        button.animate(
          [
            { transform: 'translateX(0)' },
            { transform: 'translateX(7px) rotate(2deg)' },
            { transform: 'translateX(-3px) rotate(-1deg)' },
            { transform: 'translateX(2px)' },
            { transform: 'translateX(0)' },
          ],
          { duration: 380, easing: 'ease-out' },
        ),
      );
      // Knocked back off the button
      const recoil = svg.animate(
        [
          { transform: `translate(${distance}px, 0) rotate(0deg)` },
          { transform: `translate(${distance - 14}px, -12px) rotate(-30deg)` },
          // Lands upright: the clip at the line turns with the svg, so it has
          // to be level again before the head sinks behind it
          { transform: `translate(${distance - 24}px, 0) rotate(0deg)` },
        ],
        { duration: 300, fill: 'forwards' },
      );
      running.push(recoil);
      await recoil.finished.catch(() => undefined);
      if (cancelled) return;

      // Sinks behind the line where it landed, then turns up back home
      link.classList.remove('is-trick');
      link.classList.add('is-away');
      trick = 'drop';
      await pause(380);
      if (cancelled) return;
      goHome();
    };

    const onFirstFlower = (event: Event): void => {
      // Only if it is there to see it: peeking as usual, or sitting on a hill
      if (reduceMotion || flower || (trick !== 'none' && trick !== 'sitting')) return;
      event.preventDefault(); // seen: the marker stops sending these
      void delight((event as CustomEvent<{ x: number; y: number }>).detail);
    };

    const delight = async (at: { x: number; y: number }): Promise<void> => {
      const done = (): void => {
        link.classList.remove('is-lit', 'is-glad');
        flower = null;
        rockingFrom = null;
        if (!flight) lean = 0;
        delightedAt = performance.now();
      };
      flower = at;
      link.classList.add('is-lit');
      squash.v = DELIGHT.dip;
      await pause(DELIGHT.noticeMs);
      if (cancelled) return done();
      link.classList.add('is-glad');
      squash.v = DELIGHT.spring;
      headBob.v = DELIGHT.bounce[0];
      rockingFrom = performance.now();
      await pause(DELIGHT.firstBounceMs);
      if (cancelled) return done();
      headBob.v = DELIGHT.bounce[1];
      await pause(DELIGHT.gladMs);
      if (cancelled) return done();
      link.classList.remove('is-glad');
      await pause(DELIGHT.lingerMs);
      done();
    };

    // The marker throw, start to finish
    const tossMarker = async (): Promise<void> => {
      trick = 'duck';
      await pause(MARKER_FETCH_MS);
      if (cancelled) return;
      const box = link.getBoundingClientRect();
      const marker = fetchMarker(box.top + 30 * (box.width / 34));
      if (!marker) {
        // Nothing to land on yet: leave it a while before ducking again
        trick = 'none';
        lastThrowTry = performance.now() + 1200;
        return;
      }
      // Up with it, eyes on it
      carried = marker;
      carriedAt = performance.now();
      trickGaze = { x: 0.2, y: -GAZE };
      trick = 'toss';
      act = 'carry';
      const giveUpAt = performance.now() + 1500;
      while (peek < 0.92 && performance.now() < giveUpAt) {
        await pause(30);
        if (cancelled) return;
      }
      await pause(MARKER_SHOW_MS);
      if (cancelled) return;
      // Down a little, pressing itself flat, then up hard
      act = 'dip';
      squash.v = -2.6;
      await pause(MARKER_DIP_MS);
      if (cancelled) return;
      act = 'buck';
      squash.v = 3.6;
      await pause(MARKER_LEAVES_MS);
      if (cancelled) return;
      carried = null;
      marker.launch();
      thrown = marker;
      watchUntil = performance.now() + MARKER_WATCH_MS;
      act = 'none';
      trick = 'none';
    };

    // The top of the highest arch of the footer strip that is on screen, in
    // window coordinates (FooterGrass marks each arch with data-arch)
    const findArch = (): { x: number; y: number } | null => {
      let best: { x: number; y: number } | null = null;
      document.querySelectorAll<SVGGElement>('.footer-grass g[data-arch]').forEach((group) => {
        const drawing = group.ownerSVGElement?.getBoundingClientRect();
        const [archX, archY] = (group.dataset.arch ?? '').split(',').map(Number);
        if (!drawing || Number.isNaN(archX) || Number.isNaN(archY)) return;
        const x = drawing.left + archX;
        const y = drawing.top + archY;
        if (x < 40 || x > window.innerWidth - 40 || y < 0 || y > window.innerHeight - 20) return;
        if (!best || y < best.y) best = { x, y };
      });
      return best;
    };

    // Throws the figure from where it is to `to` (an offset from home),
    // rising `rise` px above its start first. Resolves when it lands.
    const jumpTo = (to: { x: number; y: number }, rise: number, duration: number): Promise<void> =>
      new Promise((resolve) => {
        const dy = Math.max(to.y - offset.y, 1 - rise);
        // Parabola through 0 at u=0 and dy at u=1 whose highest point is -rise
        const b = -2 * rise - Math.sqrt(4 * rise * rise + 4 * rise * dy);
        flight = {
          startedAt: performance.now(),
          duration,
          from: { ...offset },
          dx: to.x - offset.x,
          a: dy - b,
          b,
          land: resolve,
        };
      });

    // The arch it is sitting on, as an offset from home, and where its top
    // is in the window; kept for the way back
    let seat = { x: 0, y: 0 };
    let seatTop = 0;

    const hopToArch = async (): Promise<void> => {
      const svg = link.querySelector('svg');
      if (!svg) return;
      trickGaze = { x: 0.4, y: GAZE };
      if (!(await letGo())) return;

      // The strip is only up at the end of the page, so go there, and wait
      // for it to finish rising
      const strip = document.querySelector('.footer-grass');
      const stripUp = (): boolean =>
        strip !== null &&
        !strip.classList.contains('is-hidden') &&
        !strip.classList.contains('is-peeking') &&
        document.documentElement.scrollHeight - window.innerHeight - window.scrollY < 4;
      if (!stripUp()) {
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
        const giveUpAt = performance.now() + ARCH_WAIT_MS;
        while (!stripUp() && performance.now() < giveUpAt) {
          await pause(100);
          if (cancelled) return;
        }
        await pause(STRIP_RISE_MS);
        if (cancelled) return;
      }

      const arch = findArch();
      if (!arch) {
        // Nothing to land on: back behind the line
        link.classList.remove('is-trick');
        trick = 'drop';
        await pause(300);
        if (!cancelled) goHome();
        return;
      }

      const box = svg.getBoundingClientRect();
      const unit = box.width / 34;
      seat = { x: arch.x - (box.left + 17 * unit), y: arch.y - (box.top + SEAT_Y * unit) };
      seatTop = arch.y;

      // Presses down, then goes: the body comes out as it leaves the line
      pose = 'crouch';
      await pause(190);
      if (cancelled) return;
      link.classList.add('is-sprawled');
      pose = 'air';
      squash.v = 3.4;
      await jumpTo(seat, 48, Math.min(Math.max(620 + seat.y * 0.5, 720), 1150));
      if (cancelled) return;

      // Lands on its seat: the body squashes, the head dips after it, and
      // the legs are left to swing down and settle on their springs
      pose = 'sit';
      squash.v = -4.4;
      headBob.v = 30;
      trick = 'sitting';
    };

    // Pushes off the arch and drops out of the bottom of the window, then is home
    const leaveArch = async (): Promise<void> => {
      if (trick !== 'sitting') return;
      trick = 'out';
      trickGaze = { x: GAZE, y: 0.6 };
      pose = 'crouch';
      await pause(150);
      if (cancelled) return;
      pose = 'air';
      squash.v = 3;
      await jumpTo({ x: seat.x + 36, y: seat.y + (window.innerHeight - seatTop) + 90 }, 26, 620);
      if (!cancelled) goHome();
    };

    rollRef.current = (): boolean => {
      // Already on its way: the bonk will switch the theme
      if (rolling) return true;
      if (trick !== 'none' || reduceMotion) return false;
      guestRef.current?.leave();
      void rollToButton();
      return true;
    };

    const onClick = (event: MouseEvent): void => {
      // Anywhere but the home page, and for modified clicks, it is a link
      if (
        window.location.pathname !== '/' ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      event.preventDefault();
      if (reduceMotion) return;
      if (trick === 'sitting') {
        void leaveArch();
      } else if (trick === 'none') {
        // The butterfly doesn't stay for this
        guestRef.current?.leave();
        void hopToArch();
      }
    };

    // The arch moves with the window, so it can't stay sitting through a resize
    const onResize = (): void => {
      if (trick === 'sitting') void leaveArch();
    };

    const onEnter = (): void => { hovering = true; };
    const onLeave = (): void => { hovering = false; };

    frame = requestAnimationFrame(tick);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    link.addEventListener('pointerenter', onEnter);
    link.addEventListener('pointerleave', onLeave);
    link.addEventListener('click', onClick);
    window.addEventListener('resize', onResize);
    window.addEventListener(FIRST_FLOWER, onFirstFlower);
    return () => {
      cancelled = true;
      // Never left sitting on a head that is no longer there
      carried?.launch();
      guestRef.current?.destroy();
      guestRef.current = null;
      running.forEach((animation) => animation.cancel());
      link.classList.remove('is-trick', 'is-away', 'is-sprawled', 'is-lit', 'is-glad');
      window.removeEventListener(FIRST_FLOWER, onFirstFlower);
      link.removeEventListener('click', onClick);
      window.removeEventListener('resize', onResize);
      rollRef.current = null;
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointermove', onPointerMove);
      link.removeEventListener('pointerenter', onEnter);
      link.removeEventListener('pointerleave', onLeave);
    };
  }, [visible]);

  return (
    <a
      ref={linkRef}
      href="/"
      id="header-logo"
      aria-label="douvy - Home"
      className={`header-char${visible ? ' is-in' : ''}`}
      style={PALETTES[theme] as React.CSSProperties}
    >
      <svg viewBox="0 0 34 34" aria-hidden="true">
        <defs>
          {/* Pushes the drawing around by under a unit, so no line is quite
              straight or quite the same weight along its length */}
          <filter id="hc-rough" x="-20%" y="-20%" width="140%" height="140%">
            <feTurbulence type="fractalNoise" baseFrequency="0.11" numOctaves="2" seed={BOIL_SEEDS[0]} />
            <feDisplacementMap in="SourceGraphic" scale="1" />
          </filter>
          {/* Everything above the header line: the head is cut off at it */}
          <clipPath id="hc-above-line">
            <rect x="-10" y="-40" width="54" height="70" />
          </clipPath>
        </defs>
        <g filter="url(#hc-rough)">
          {/* Leans and squashes about the seat */}
          <g className="hc-figure">
          <Body />
          <g className="hc-clip" clipPath="url(#hc-above-line)">
            <g className="hc-head">
              {/* Face, the one ear the hair leaves showing, eyes and
                  brows, then the hair over the top (it covers the outer
                  end of the left brow, as in the drawing). */}
              <path d="M25 27.8C27 27.3 27.3 30.4 24.5 30.7" className="hc-shape" />
              <path d={FACE} className="hc-shape" />
              <g className="hc-gaze">
                <g className="hc-eyes">
                  {/* Three tones: an outlined eye, a half-tone iris, a
                      solid pupil, and a heavier upper lid. The right eye
                      is larger - it is the nearer one. The drawing has it
                      lower too; here the two are levelled, which reads
                      better at this size. */}
                  <path d="M9.3 26.7C9.8 25.1 12.3 24.9 13.1 26.2C13.4 27.9 12.5 28.4 11.2 28.4C10 28.4 9.1 27.8 9.3 26.7Z" className="hc-eye" />
                  <circle cx="11.3" cy="26.8" r="1.41" className="hc-iris" />
                  <circle cx="11.3" cy="26.8" r="0.73" className="hc-dot" />
                  <path d="M9.1 26.8C9.7 25.1 12.4 24.8 13.3 26.3" className="hc-ink" strokeWidth="1" />
                  <path d="M22.1 26.5C21.5 24.9 18.7 24.8 17.7 26C17.4 28 18.4 28.8 19.8 28.8C21.2 28.8 22.3 28 22.1 26.5Z" className="hc-eye" />
                  <circle cx="19.9" cy="26.9" r="1.64" className="hc-iris" />
                  <circle cx="19.9" cy="26.9" r="0.88" className="hc-dot" />
                  <path d="M22.3 26.6C21.6 24.8 18.7 24.6 17.5 26.1" className="hc-ink" strokeWidth="1" />
                </g>
                {/* Eyes squeezed shut in a smile: shown instead of the eyes
                    for a moment when it is delighted (is-glad) */}
                <g className="hc-glad">
                  <path d="M9.3 27.7Q11.2 24.7 13.2 27.5" className="hc-ink" strokeWidth="1" />
                  <path d="M17.5 27.8Q19.9 24.4 22.3 27.7" className="hc-ink" strokeWidth="1" />
                </g>
                {/* One brow slanting in, one flat - the deadpan look */}
                <g className="hc-brows">
                  <path d="M9.2 22.5L13.4 23.6" className="hc-thin" />
                  <path d="M17.7 23.9L22.9 24" className="hc-thin" />
                </g>
              </g>
              <path d={HAIR} className="hc-shape" />
            </g>
          </g>
          </g>
          {/* Hands stay on the line, in front of it, whatever the head does */}
          <g className="hc-hands">
            <Hand x={5} />
            <Hand x={29} />
          </g>
        </g>
      </svg>
    </a>
  );
}
