// The marker the header character throws down at the end of the page.
//
// It is a real object: it falls, bounces on the hills of the footer strip
// (squashing as it lands and knocking the plants there aside) and comes to
// rest lying along the slope. Pick it up and it colours in the strip:
// whatever its tip touches - a plant, a hill and its pebbles - turns green
// and orange. Let go and it drops back to the ground from wherever it is.
// Nothing is saved: a reload puts the strip back in blue.
//
// As with the daisy and the butterfly, the link to the other components is
// the DOM: the hills are read from `.footer-grass g[data-arch]`, and a
// coloured plant or hill is its `<g>` with data-coloured set (the colours
// themselves are in globals.css).
//
// Where it lives: at rest it is a child of the strip, so it slides away and
// comes back with it. In the air or in the hand it is in a fixed layer on
// the body, because the strip clips its contents.

interface Point {
  x: number;
  y: number;
}

/**
 * Sent on `window` when a plant of any kind is coloured in. `detail` is where
 * in the window: a daisy's head, otherwise the marker's tip. The header
 * character listens (HeaderCharacter.tsx) and cancels the event when it
 * reacts; after that it is not sent again this page load. Until then every
 * newly coloured plant sends it, so a reaction missed while the character
 * was busy happens on the next plant.
 */
export const FIRST_FLOWER = 'douvy:first-flower';
let flowerColoured = false;

export interface Marker {
  /**
   * 'carried' is on the header character's head before the throw, 'flying'
   * covers every fall and bounce, 'held' is in the visitor's hand.
   */
  state: 'carried' | 'flying' | 'resting' | 'held';
  /** Its centre in the window right now. */
  position(): Point;
  /** While carried: lies on `top` (a window position), tilted by `tilt` degrees. */
  carry(top: Point, tilt: number): void;
  /** Ends the carry: thrown up and along from where it is. */
  launch(): void;
}

// Size on the page. Drawn in a 64x16 box, tip at the left end: a felt nib,
// a tapered neck, a white barrel and a plug in the far end.
const LENGTH = 68;
const THICK = 17;
// Centre to the point that touches the drawing
const REACH = LENGTH / 2 - 2;

const DRAWING = `<svg viewBox="0 0 64 16" width="${LENGTH}" height="${THICK}" aria-hidden="true">
  <g stroke="var(--ink)" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">
    <path d="M56 3.4H59.4C61.4 3.4 62.4 4.8 62.4 8C62.4 11.2 61.4 12.6 59.4 12.6H56Z" fill="var(--olive)"/>
    <path d="M1.6 8C1.6 6.5 4.2 5.5 8.4 5.3V10.7C4.2 10.5 1.6 9.5 1.6 8Z" fill="var(--olive)"/>
    <path d="M8.4 4.3L14.5 2.2V13.8L8.4 11.7Z" fill="var(--cream)"/>
    <rect x="14" y="1.4" width="42.4" height="13.2" rx="2.8" fill="var(--cream)"/>
  </g>
  <path d="M19.6 2.4V13.6M22.4 2.4V13.6M50.6 2.4V13.6M29 8H44" stroke="var(--ink)" stroke-width="1.1" stroke-linecap="round" fill="none"/>
</svg>`;
// The strip's colours, carried by value while the marker is outside it
const COLOUR_VARS = ['--ink', '--cream', '--olive'];

// Falling, in px and seconds
const GRAVITY = 2400;
// Speed kept on each bounce: upward, and along the ground
const BOUNCE = 0.48;
const GRIP = 0.6;
// A landing slower than this doesn't bounce again
const REST_SPEED = 150;
// The throw: how far above where it is let go it tops out, how far along it
// first lands, and how fast it tumbles (degrees a second)
const THROW_RISE = 34;
const THROW_REACH = 200;
const THROW_SPIN = 470;
// Landing: it flattens by up to this fraction, in proportion to how hard it
// hit, and springs back
const SQUASH_MOST = 0.34;
const SQUASH_PER_SPEED = 1 / 4200;
const SQUASH_FADE = 14;
// ...and plants rooted within this many px are knocked aside by up to this
// many degrees, then swing back
const KNOCK_WITHIN = 90;
const KNOCK_MOST = 9;
// A plant shivers this much as it is coloured in
const TOUCH_WOBBLE = 4;
// Kept this far inside the window's sides
const WALL = 30;
// Coming to rest: a loose spring turns it to lie along the slope, so it
// rocks once or twice first
const SETTLE = { k: 220, c: 12 };

// In the hand: tip down and to the left, the way a right hand holds it
const HOLD_TURN = -60;
// It leans into a sideways move, by up to this many degrees
const HOLD_LEAN = 18;
const HOLD = { k: 300, c: 26 };
// A finger would cover the tip, so on touch the tip sits clear of it
const TOUCH_OFFSET = { x: -14, y: -26 };
// Fastest it can be flung on release, px a second
const FLING = 1400;

// Colouring. The tip counts as touching a shape within this many px of it,
// and a fast stroke is checked this often along its length.
const TIP_RADIUS = 6;
const CHECK_EVERY = 8;
// Plants sway a couple of degrees about their roots, so a plant can be this
// far outside the place it was drawn
const SWAY_ROOM = 14;

const rad = (degrees: number): number => (degrees * Math.PI) / 180;
const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
/** The angle equal to `target` (mod `period`) that is closest to `from`. */
const nearest = (target: number, from: number, period: number): number =>
  target + Math.round((from - target) / period) * period;

/** Whether the strip is fully up, as it is at the end of the page. */
function stripUp(strip: HTMLElement): boolean {
  return !strip.classList.contains('is-hidden') && !strip.classList.contains('is-peeking');
}

interface Ground {
  y: number;
  /** Degrees; positive runs downhill to the right. */
  slope: number;
}

/**
 * The top of the hills at window position x, as it is when the strip is up.
 * Each hill is the arc FooterGrass marks with data-arch="x,y,span,rise":
 * its top at (x, y), dropping `rise` to either end of `span`.
 */
function hills(strip: HTMLElement): (x: number) => Ground {
  const svg = strip.querySelector('svg');
  const width = Number(svg?.getAttribute('width')) || strip.clientWidth;
  // The drawing is wider than the strip and centred on it
  const left = (strip.clientWidth - width) / 2;
  const top = window.innerHeight - strip.offsetHeight;
  const arcs = Array.from(strip.querySelectorAll<SVGGElement>('g[data-arch]'))
    .map((group) => (group.dataset.arch ?? '').split(',').map(Number))
    .filter((arc) => arc.length === 4 && arc.every(Number.isFinite));
  return (x) => {
    // Bare ground between hills, if there is any
    let best: Ground = { y: window.innerHeight - 16, slope: 0 };
    for (const [archX, archY, span, rise] of arcs) {
      // -1 at the hill's left end, 0 at its top, 1 at its right end
      const u = (x - left - archX) / (span / 2);
      if (Math.abs(u) > 1) continue;
      const y = top + archY + rise * u * u;
      if (y < best.y) best = { y, slope: (Math.atan((4 * rise * u) / span) * 180) / Math.PI };
    }
    return best;
  };
}

interface Plant {
  group: SVGGElement;
  /** Where it was drawn, in the drawing's own coordinates. */
  left: number;
  right: number;
  top: number;
  root: number;
}

/** A push and the swing back, on top of the plant's own sway. */
function wobble(group: SVGGElement, degrees: number): void {
  group.animate(
    [
      { transform: 'rotate(0deg)' },
      { transform: `rotate(${degrees}deg)`, offset: 0.16 },
      { transform: `rotate(${-degrees * 0.5}deg)`, offset: 0.42 },
      { transform: `rotate(${degrees * 0.22}deg)`, offset: 0.7 },
      { transform: 'rotate(0deg)' },
    ],
    // 'add' puts it after the sway animation's own rotation, not instead of it
    { duration: 950, easing: 'ease-out', composite: 'add' },
  );
}

/**
 * What the strip is made of, as far as the marker is concerned: plants that
 * sway (which it can knock about and colour in) and hills (which it colours
 * in, pebbles and all). The loose specks in the air are left alone.
 */
function readStrip(strip: HTMLElement, reduceMotion: boolean): {
  /** Colours whatever is touched between two window positions. */
  colour(from: Point, to: Point): void;
  /** Knocks aside the plants around window position x. */
  knock(x: number, power: number): void;
} {
  const svg = strip.querySelector('svg');
  if (!svg) return { colour: () => undefined, knock: () => undefined };
  const plants: Plant[] = Array.from(svg.querySelectorAll<SVGGElement>('g.sway')).map((group) => {
    const box = group.getBBox();
    return {
      group,
      left: box.x - SWAY_ROOM,
      right: box.x + box.width + SWAY_ROOM,
      top: box.y - SWAY_ROOM,
      // FooterGrass sets each plant's root as its transform origin
      root: parseFloat(group.style.transformOrigin) || box.x + box.width / 2,
    };
  });
  // Coloured ones are dropped from this list
  let blank = plants;
  // A hill is hit-tested against its first shape, the mound itself. In
  // drawing order, so the last one that contains a point is the one on top.
  const mounds = Array.from(svg.querySelectorAll<SVGGElement>('g[data-arch]')).map((group) => ({
    group,
    shape: group.querySelector('path'),
  }));
  const point = svg.createSVGPoint();

  const inside = (path: SVGPathElement, matrix: DOMMatrix, x: number, y: number): boolean => {
    point.x = x;
    point.y = y;
    return path.isPointInFill(point.matrixTransform(matrix));
  };

  const touches = (group: SVGGElement, x: number, y: number): boolean => {
    // The window position in the plant's own coordinates, sway included
    const matrix = group.getScreenCTM()?.inverse();
    if (!matrix) return false;
    const probes = [[0, 0], [TIP_RADIUS, 0], [-TIP_RADIUS, 0], [0, TIP_RADIUS], [0, -TIP_RADIUS]];
    return Array.from(group.querySelectorAll('path')).some((path) =>
      probes.some(([dx, dy]) => inside(path, matrix, x + dx, y + dy)),
    );
  };

  return {
    colour(from, to) {
      const drawing = svg.getBoundingClientRect();
      const matrix = svg.getScreenCTM()?.inverse();
      const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / CHECK_EVERY));
      for (let i = 1; i <= steps; i++) {
        const x = from.x + ((to.x - from.x) * i) / steps;
        const y = from.y + ((to.y - from.y) * i) / steps;
        const localX = x - drawing.left;
        const localY = y - drawing.top;
        blank = blank.filter((plant) => {
          if (localX < plant.left || localX > plant.right || localY < plant.top) return true;
          if (!touches(plant.group, x, y)) return true;
          plant.group.dataset.coloured = '';
          if (!reduceMotion) wobble(plant.group, Math.sign(to.x - from.x || 1) * TOUCH_WOBBLE);
          const head = plant.group.querySelector('path[data-head]');
          if (!flowerColoured) {
            const box = head?.getBoundingClientRect();
            const detail = box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : { x, y };
            // dispatchEvent is false when a listener cancelled it
            flowerColoured = !window.dispatchEvent(new CustomEvent<Point>(FIRST_FLOWER, { detail, cancelable: true }));
          }
          return false;
        });
        // Only the hill on top at this point, not the ones behind it
        const mound = matrix && mounds.findLast(({ shape }) => shape !== null && inside(shape, matrix, x, y));
        if (mound) mound.group.dataset.coloured = '';
      }
    },
    knock(x, power) {
      if (reduceMotion) return;
      const localX = x - svg.getBoundingClientRect().left;
      plants.forEach((plant) => {
        const away = plant.root - localX;
        const near = 1 - Math.abs(away) / KNOCK_WITHIN;
        if (near > 0) wobble(plant.group, Math.sign(away || 1) * KNOCK_MOST * near * power);
      });
    },
  };
}

// One per page load
let marker: Marker | null = null;

/** Whether the marker has been brought out already. */
export function markerOut(): boolean {
  return marker !== null;
}

function build(strip: HTMLElement): {
  marker: Marker;
  fetch(lineY: number): void;
  lay(x: number): void;
} {
  const air = document.createElement('div');
  air.className = 'marker-air';
  const el = document.createElement('div');
  el.className = 'marker';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = DRAWING;
  el.style.width = `${LENGTH}px`;
  el.style.height = `${THICK}px`;

  // Centre and turn, in window coordinates as they are when the strip is up
  const at = { x: 0, y: 0, turn: 0 };
  const v = { x: 0, y: 0, turn: 0 };
  let frame = 0;
  let last = 0;
  let settling = false;
  // How flattened it is from a landing: 0 is its own shape
  let squash = 0;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let field: ReturnType<typeof readStrip> | null = null;
  const stripField = (): ReturnType<typeof readStrip> => (field ??= readStrip(strip, reduceMotion));

  const show = (): void => {
    // Inside the strip, positions are measured from the strip's own top
    const dy = self.state === 'resting' ? window.innerHeight - strip.offsetHeight : 0;
    // Flattened against the ground, whichever way it is turned: wider,
    // shorter, and moved down so its underside stays put
    const flat = `translateY(${(squash * THICK * 0.5).toFixed(1)}px) scale(${(1 + squash * 0.5).toFixed(3)}, ${(1 - squash).toFixed(3)})`;
    el.style.transform = `translate(${(at.x - LENGTH / 2).toFixed(1)}px, ${(at.y - dy - THICK / 2).toFixed(1)}px) ${squash > 0.004 ? flat : ''} rotate(${at.turn.toFixed(1)}deg)`;
  };

  // Into the fixed layer. The strip's colours don't reach out here, so they
  // are carried by value.
  const lift = (): void => {
    const colours = getComputedStyle(strip);
    COLOUR_VARS.forEach((name) => el.style.setProperty(name, colours.getPropertyValue(name)));
    el.classList.remove('is-resting');
    air.appendChild(el);
    if (!air.isConnected) document.body.appendChild(air);
  };

  // Lying on the ground at at.x, as part of the strip
  const rest = (): void => {
    cancelAnimationFrame(frame);
    const ground = hills(strip)(at.x);
    at.y = ground.y - THICK / 2;
    // Either way up, whichever is nearer, then kept small for next time
    at.turn = nearest(ground.slope, at.turn, 180) % 360;
    self.state = 'resting';
    settling = false;
    squash = 0;
    COLOUR_VARS.forEach((name) => el.style.removeProperty(name));
    el.classList.remove('is-held');
    el.classList.add('is-resting');
    strip.appendChild(el);
    air.remove();
    show();
  };

  const fall = (now: number): void => {
    const dt = Math.min((now - last) / 1000, 0.034);
    last = now;
    // With the strip slid away there is no ground: it drops out of the
    // window and is put back in its place in the strip
    const up = stripUp(strip);
    const ground = up ? hills(strip)(at.x) : { y: window.innerHeight + 80, slope: 0 };
    // How far below its centre it reaches: half its thickness lying flat,
    // half its length standing on end
    const reach = (): number =>
      THICK / 2 + (LENGTH / 2 - THICK / 2) * Math.abs(Math.sin(rad(at.turn - ground.slope)));
    squash *= Math.exp(-SQUASH_FADE * dt);

    if (settling) {
      const target = nearest(ground.slope, at.turn, 180);
      v.turn += (-SETTLE.k * (at.turn - target) - SETTLE.c * v.turn) * dt;
      at.turn += v.turn * dt;
      v.x *= 0.9;
      at.x += v.x * dt;
      at.y = ground.y - reach();
      if (Math.abs(at.turn - target) < 0.4 && Math.abs(v.turn) < 5 && Math.abs(v.x) < 5) {
        rest();
        return;
      }
    } else {
      v.y += GRAVITY * dt;
      at.x += v.x * dt;
      at.y += v.y * dt;
      at.turn += v.turn * dt;
      if ((at.x < WALL && v.x < 0) || (at.x > window.innerWidth - WALL && v.x > 0)) v.x = -v.x * BOUNCE;
      if (at.y + reach() >= ground.y) {
        if (!up) {
          rest();
          return;
        }
        at.y = ground.y - reach();
        if (v.y > 0) {
          if (v.y < REST_SPEED) {
            settling = true;
            v.y = 0;
          } else {
            squash = Math.min(SQUASH_MOST, v.y * SQUASH_PER_SPEED);
            stripField().knock(at.x, squash / SQUASH_MOST);
            v.y = -v.y * BOUNCE;
            v.x *= GRIP;
            // Each landing knocks the tumble back the other way
            v.turn = -v.turn * 0.5;
          }
        }
      }
    }
    show();
    frame = requestAnimationFrame(fall);
  };

  const drop = (): void => {
    self.state = 'flying';
    settling = false;
    last = performance.now();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(fall);
  };

  // In the hand
  const tip = { x: 0, y: 0 };
  const want = { x: 0, y: 0 };
  const hand = { x: 0, y: 0 };
  let pressed: (Point & { at: number }) | null = null;
  let lastTip = { x: 0, y: 0 };

  const hold = (now: number): void => {
    const dt = Math.min((now - last) / 1000, 0.034);
    last = now;
    tip.x += (want.x - tip.x) * 0.5;
    tip.y += (want.y - tip.y) * 0.5;
    const target = nearest(HOLD_TURN, at.turn, 360) + clamp(hand.x * 0.03, -HOLD_LEAN, HOLD_LEAN);
    v.turn += (-HOLD.k * (at.turn - target) - HOLD.c * v.turn) * dt;
    at.turn += v.turn * dt;
    at.x = tip.x + REACH * Math.cos(rad(at.turn));
    at.y = tip.y + REACH * Math.sin(rad(at.turn));
    if (Math.hypot(tip.x - lastTip.x, tip.y - lastTip.y) > 1) {
      stripField().colour(lastTip, tip);
      lastTip = { ...tip };
    }
    show();
    frame = requestAnimationFrame(hold);
  };

  const aim = (event: PointerEvent): void => {
    const offset = event.pointerType === 'mouse' ? { x: 0, y: 0 } : TOUCH_OFFSET;
    want.x = event.clientX + offset.x;
    want.y = event.clientY + offset.y;
  };

  el.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || self.state === 'held' || self.state === 'carried') return;
    event.preventDefault();
    cancelAnimationFrame(frame);
    // From wherever it is, on the ground or mid-bounce
    const here = self.position();
    at.x = here.x;
    at.y = here.y;
    lift();
    self.state = 'held';
    el.classList.add('is-held');
    el.setPointerCapture(event.pointerId);
    tip.x = at.x - REACH * Math.cos(rad(at.turn));
    tip.y = at.y - REACH * Math.sin(rad(at.turn));
    aim(event);
    hand.x = 0;
    hand.y = 0;
    v.turn = 0;
    pressed = { x: event.clientX, y: event.clientY, at: event.timeStamp };
    lastTip = { ...tip };
    squash = 0;
    last = performance.now();
    frame = requestAnimationFrame(hold);
  });

  el.addEventListener('pointermove', (event) => {
    if (self.state !== 'held' || !pressed) return;
    aim(event);
    // Smoothed speed of the hand, for the lean and for the fling on release
    const dt = Math.max(event.timeStamp - pressed.at, 1) / 1000;
    hand.x += ((event.clientX - pressed.x) / dt - hand.x) * 0.4;
    hand.y += ((event.clientY - pressed.y) / dt - hand.y) * 0.4;
    pressed = { x: event.clientX, y: event.clientY, at: event.timeStamp };
  });

  const release = (): void => {
    if (self.state !== 'held') return;
    el.classList.remove('is-held');
    pressed = null;
    if (reduceMotion) {
      // No fall: it is put down on the ground under where it was let go
      at.x = clamp(at.x, WALL, window.innerWidth - WALL);
      rest();
      return;
    }
    v.x = clamp(hand.x, -FLING, FLING);
    v.y = clamp(hand.y, -FLING, FLING);
    v.turn = clamp(hand.x * 0.5, -400, 400);
    drop();
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  // The browser can take the pointer away without either of those
  el.addEventListener('lostpointercapture', release);

  // The hills are drawn for the window as it was; after a resize the same x
  // is a different place on them
  window.addEventListener('resize', () => {
    if (self.state !== 'resting') return;
    at.x = clamp(at.x, WALL, window.innerWidth - WALL);
    rest();
  });

  const self: Marker = {
    state: 'carried',
    position: () => {
      const box = el.getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    },
    carry(top, tilt) {
      if (self.state !== 'carried') return;
      at.x = top.x;
      at.y = top.y - THICK / 2;
      at.turn = tilt;
      show();
    },
    launch() {
      if (self.state !== 'carried') return;
      air.style.clipPath = '';
      const reach = Math.min(THROW_REACH, window.innerWidth * 0.3);
      v.y = -Math.sqrt(2 * GRAVITY * THROW_RISE);
      // Sideways speed that brings it down `reach` along
      const fallBy = hills(strip)(at.x + reach).y - (at.y - THROW_RISE);
      v.x = reach / (-v.y / GRAVITY + Math.sqrt((2 * Math.max(fallBy, 1)) / GRAVITY));
      v.turn = THROW_SPIN;
      drop();
    },
  };

  return {
    marker: self,
    fetch(lineY) {
      // Whatever of it is below the header line is behind the line
      air.style.clipPath = `inset(0 0 ${Math.max(0, window.innerHeight - lineY)}px 0)`;
      at.y = lineY + THICK * 2;
      lift();
      show();
    },
    lay(x) {
      at.x = x;
      rest();
    },
  };
}

/**
 * Brings the marker out, hidden behind the header line at `lineY`, to be
 * carried and then launched by the header character. Returns null if the
 * footer strip isn't up to land on, or the marker is already out.
 */
export function fetchMarker(lineY: number): Marker | null {
  const strip = document.querySelector<HTMLElement>('.footer-grass');
  if (marker || !strip || !stripUp(strip) || !strip.querySelector('g[data-arch]')) return null;
  const made = build(strip);
  marker = made.marker;
  made.fetch(lineY);
  return marker;
}

/** Reduced motion: the marker is just there, lying on the ground. */
export function layMarker(x: number): Marker | null {
  const strip = document.querySelector<HTMLElement>('.footer-grass');
  if (marker || !strip || !strip.querySelector('g[data-arch]')) return null;
  const made = build(strip);
  marker = made.marker;
  made.lay(x);
  return marker;
}
