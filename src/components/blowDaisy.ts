// A daisy is picked from the footer strip, floats up to the profile picture,
// stands in the frame for a moment, and has its petals blown off.
//
// Plain DOM + Web Animations rather than React: it exists for a few seconds,
// and the profile picture's animation script drives it step by step.
//
// What flies is the strip's own drawing of that daisy (`lifted`): its head,
// petal for petal, and the top of its stem, in the colours it has there. So
// nothing changes on the frame it leaves the ground: the stem breaks, the
// stub stays behind and springs back. Only when there is no strip daisy to
// take (`drawn`) is one made up.
//
// It grows on the way up, and its outlines do not: they keep the weight the
// pen has in the strip (`DAISY_INK`), as they would if it were drawn again
// larger. Grown with it, they were most of the flower: it arrived black.
// (On a phone the frame is small and the flower shrinks on the way. There the
// outlines shrink with it.)

const SVG_NS = "http://www.w3.org/2000/svg";
const INK = "#111216";
const CREAM = "#e6e2cf";
const BLUE = "#74a8e6";
const TAN = "#b3ab92";

/** The pen weights of a strip daisy's outlines, in px. footerPlants.ts draws with these. */
export const DAISY_INK = { stem: 1.8, petals: 1.5, centre: 2, eye: 1.2 } as const;

/** How FooterGrass describes each of its daisies (the g[data-daisy] attribute). */
export interface DaisyShape {
  radius: number;
  /** Vertical squash of the head, 0-1, as if seen at an angle */
  squash: number;
  /** Rotation of the head in radians */
  turn: number;
  petals: number;
  /** Palette slot of the centre */
  centre: string;
}

/** The daisy that will fly: normally one from the footer strip. */
export interface CollageDaisy extends DaisyShape {
  /** Centre of its head, in window coordinates */
  x: number;
  y: number;
  /** Its drawing in the strip, which is what flies. None for a stand-in. */
  group?: SVGGElement;
  /** Index of the first shape of its head in that drawing (the stem comes before). */
  headFrom?: number;
  /**
   * Takes its head off the strip. Its stem goes too, unless `keepStem`: then
   * the flying copy has cut it, and what is left stays as a stub.
   * (Nothing to do for a stand-in.)
   */
  pick(keepStem?: boolean): void;
}

export interface BlowDaisy {
  /** Lifts off the strip and drifts up to her mouth. */
  rise(): Promise<void>;
  /** Hangs almost still beside her mouth. Runs until scatter(). */
  hover(): void;
  /** Petals come off, nearest the mouth first, and drift away to the right. */
  scatter(): Promise<void>;
  /** What's left sinks out of the frame. */
  leave(): Promise<void>;
  /** Stops everything and removes it from the page. Safe to call twice. */
  remove(): void;
}

type Point = [number, number];

/** One petal, and where it is on the head. */
interface Petal {
  node: SVGElement;
  /** Direction from the head's centre, as it is seen */
  angle: number;
  middle: Point;
}

/** The flying daisy's shapes, however they were come by. */
interface Parts {
  stem: SVGElement[];
  petals: Petal[];
  centre: SVGElement[];
  /** Where the stem ends: at rest, under the frame's bottom border */
  foot: Point;
  /** Leaves the stub in the strip, which springs back `after` ms from now. */
  cut?(after: number): Animation[];
}

// A strip path is closed outlines, each "Mx yLx y...Z" (footerPlants.ts).
const outlines = (path: SVGPathElement): { d: string; points: Point[] }[] =>
  (path.getAttribute("d") ?? "")
    .split("Z")
    .filter(Boolean)
    .map((part) => ({
      d: `${part}Z`,
      points: part
        .slice(1)
        .split("L")
        .map((pair) => pair.split(" ").map(Number) as Point),
    }));

const between = (min: number, max: number): number => min + Math.random() * (max - min);
const jitter = (amount: number): number => between(-amount, amount);

/**
 * Chooses the daisy that will fly up to the frame. In order of preference:
 *  1. one in the footer strip whose head is fully on screen
 *  2. one in the strip just below the bottom of the window - on phones the
 *     strip can't show at the top of the page (the hero fills the window), so
 *     the daisy comes up over the bottom edge instead
 *  3. if the strip has no daisy in reach, or isn't drawn yet, a stand-in that
 *     starts below the bottom edge
 * Within 1 and 2 it takes the one most nearly below the frame.
 */
export function findCollageDaisy(frame: HTMLElement): CollageDaisy {
  const frameRect = frame.getBoundingClientRect();
  const frameX = frameRect.left + frameRect.width / 2;
  let best: (CollageDaisy & { onScreen: boolean }) | undefined;

  document.querySelectorAll<SVGGElement>(".footer-grass g[data-daisy]").forEach((group) => {
    if (group.dataset.picked) return;
    // The first head path is the petals; its box is the head as actually
    // drawn, sway and strip position included
    const head = group.querySelector<SVGPathElement>("path[data-head]");
    if (!head || !group.dataset.daisy) return;
    const box = head.getBoundingClientRect();
    if (box.width === 0 || box.left < 0 || box.right > window.innerWidth) return;

    const onScreen = box.bottom < window.innerHeight - 2;
    const justBelow = box.top < window.innerHeight + 260;
    if (!onScreen && !justBelow) return;

    const x = box.left + box.width / 2;
    if (best) {
      if (best.onScreen && !onScreen) return;
      if (best.onScreen === onScreen && Math.abs(x - frameX) >= Math.abs(best.x - frameX)) return;
    }
    best = {
      ...(JSON.parse(group.dataset.daisy) as DaisyShape & { headFrom?: number }),
      x,
      y: box.top + box.height / 2,
      onScreen,
      group,
      pick(keepStem) {
        group.dataset.picked = "true";
        if (!keepStem) group.style.visibility = "hidden";
        else group.querySelectorAll<SVGPathElement>("path[data-head]").forEach((part) => (part.style.visibility = "hidden"));
      },
    };
  });

  if (best) return best;

  const margin = 40;
  const x = frameX + between(-0.3, 0.3) * window.innerWidth;
  return {
    radius: 21,
    squash: 0.9,
    turn: -0.2,
    petals: 19,
    centre: "mid",
    x: Math.min(window.innerWidth - margin, Math.max(margin, x)),
    y: window.innerHeight + 44,
    pick() {},
  };
}

function shape(points: Point[], fill: string, strokeWidth: number): SVGPolygonElement {
  const polygon = document.createElementNS(SVG_NS, "polygon");
  polygon.setAttribute("points", points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "));
  polygon.setAttribute("fill", fill);
  polygon.setAttribute("stroke", INK);
  polygon.setAttribute("stroke-width", String(strokeWidth));
  polygon.setAttribute("stroke-linejoin", "round");
  return polygon;
}

/**
 * @param frame The profile picture's frame; the daisy ends up beside her mouth.
 * @param from The footer daisy to pick. The flying copy is redrawn to the same
 *   proportions (with separate petals, so they can scatter) and starts exactly
 *   over the original's head.
 */
export function createBlowDaisy(frame: HTMLElement, from: CollageDaisy): BlowDaisy {
  const start = frame.getBoundingClientRect();
  const { width, height } = start;
  const animations: Animation[] = [];
  let removed = false;
  let resting: Animation[] = [];
  // Which way it was drifting as it arrived: -1 left, 1 right
  let arrivedFrom = 1;

  // Full-window layer above the page; clipped to the window so flying petals
  // never add scrollbars
  const overlay = document.createElement("div");
  overlay.setAttribute("aria-hidden", "true");
  overlay.style.cssText = "position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:40";

  // Tracks the frame's position, so everything stays aligned if the page scrolls
  const stage = document.createElement("div");
  stage.style.cssText = `position:absolute;left:0;top:0;width:${width}px;height:${height}px`;
  const place = (): void => {
    const rect = frame.getBoundingClientRect();
    stage.style.transform = `translate(${rect.left}px, ${rect.top}px)`;
  };

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.style.overflow = "visible";

  // Where it comes to rest: just right of her mouth, which is at about
  // 64% / 73% of the frame. It grows a little on the way up.
  const cx = width * 0.83;
  const cy = height * 0.7;
  const radius = width * 0.16;
  // Its size in the strip, as a share of its size at rest
  const scale = from.radius / radius;
  // The stem runs from the head to just past the frame's bottom edge, so at
  // rest it disappears under the border instead of ending in mid-air.
  const baseY = height + 5;
  // Flower space (polar) to the frame: squash, then turn
  const at = (r: number, angle: number): Point => {
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r * from.squash;
    return [
      cx + px * Math.cos(from.turn) - py * Math.sin(from.turn),
      cy + px * Math.sin(from.turn) + py * Math.cos(from.turn),
    ];
  };

  // The strip's own daisy. Its shapes are copied into the frame's space at
  // their size at rest, so the flight's first step (which shrinks the flower
  // to `scale` and puts it over the original) shows them exactly where and as
  // big as they are in the strip. Undefined if the drawing is not what
  // footerPlants.ts makes: then a daisy is drawn instead.
  const lifted = (group: SVGGElement, headFrom: number): Parts | undefined => {
    const paths = Array.from(group.querySelectorAll("path"));
    // In painting order, each a fill and then its outline: the stem, the
    // petals, the centre, the eye in the centre (`daisy` in footerPlants.ts)
    const [stemFill, stemInk] = paths.slice(0, headFrom);
    const [petalFill, petalInk, centreFill, centreInk, eyeFill, eyeInk] = paths.slice(headFrom);
    if (!stemFill || !stemInk || !petalFill || !petalInk || !centreFill || !centreInk || !eyeFill || !eyeInk) return undefined;
    const fills = outlines(petalFill);
    const band = outlines(stemFill)[0]?.points ?? [];
    if (fills.length === 0 || band.length < 4 || band.length % 2) return undefined;

    // The head's middle in the strip goes to (cx, cy): the same point the
    // flight lines up with the original (`from.x`, `from.y` are its middle
    // in the window). The plant is swaying, so it is also turned a little.
    const box = petalFill.getBBox();
    const mid: Point = [box.x + box.width / 2, box.y + box.height / 2];
    const sway = new DOMMatrix(getComputedStyle(group).transform);
    const turned = Math.atan2(sway.b, sway.a);
    const grow = 1 / scale;
    const place = `translate(${cx} ${cy}) rotate(${(turned * 180) / Math.PI}) scale(${grow}) translate(${-mid[0]} ${-mid[1]})`;
    const toFrame = ([x, y]: Point): Point => {
      const px = (x - mid[0]) * grow;
      const py = (y - mid[1]) * grow;
      return [cx + px * Math.cos(turned) - py * Math.sin(turned), cy + px * Math.sin(turned) + py * Math.cos(turned)];
    };
    // The strip prints each plant's colours a little off its outlines (`shift`
    // in footerPlants.ts). The copy keeps that: by how much, is the distance
    // between the middles of a fill and its outline.
    const inkBox = petalInk.getBBox();
    const off = `translate(${(inkBox.x + inkBox.width / 2 - mid[0]).toFixed(2)} ${(inkBox.y + inkBox.height / 2 - mid[1]).toFixed(2)})`;
    // The colours as they are now: the palette is variables on the strip,
    // and the marker may have coloured this one in
    const colour = (like: SVGPathElement): string => getComputedStyle(like).fill;

    const line = (d: string, stroke: string, weight: number): SVGPathElement => {
      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("d", d);
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", stroke);
      path.setAttribute("stroke-width", weight.toFixed(2));
      // The weight is the pen's, however much the flower grows (see the top).
      // Where it shrinks instead (a phone's frame is smaller than a strip
      // daisy) the line thins with it, or it would be all line.
      if (scale < 1) path.setAttribute("vector-effect", "non-scaling-stroke");
      return path;
    };
    // Two groups: the inner one places the shapes, the outer one is free to animate
    const placed = (...shapes: SVGElement[]): SVGGElement => {
      const inner = document.createElementNS(SVG_NS, "g");
      inner.setAttribute("transform", place);
      inner.append(...shapes);
      const node = document.createElementNS(SVG_NS, "g");
      node.appendChild(inner);
      return node;
    };
    // A strip shape with its outline: the fill, and the pen round it
    const inked = (d: string, fill: SVGPathElement, ink: SVGPathElement, weight: number): SVGGElement => {
      const filled = document.createElementNS(SVG_NS, "path");
      filled.setAttribute("d", d);
      filled.setAttribute("fill", colour(fill));
      const pen = line(d, colour(ink), weight);
      pen.setAttribute("transform", off);
      return placed(filled, pen);
    };

    const petals: Petal[] = fills.map((fill) => {
      const middle = toFrame([
        fill.points.reduce((sum, point) => sum + point[0], 0) / fill.points.length,
        fill.points.reduce((sum, point) => sum + point[1], 0) / fill.points.length,
      ]);
      const node = inked(fill.d, petalFill, petalInk, DAISY_INK.petals);
      // Spin around the petal's own middle when it flies
      node.style.transformOrigin = `${middle[0]}px ${middle[1]}px`;
      return { node, middle, angle: Math.atan2(middle[1] - cy, middle[0] - cx) };
    });

    // The stem is a band: one side from the root up, then the other back
    // down (`band` in footerPlants.ts). Its middle line, from the head down.
    const sides = band.length / 2;
    const spine = Array.from({ length: sides }, (_, i): { at: Point; wide: number } => {
      const [l, r] = [band[sides - 1 - i], band[sides + i]];
      return { at: [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2], wide: Math.hypot(l[0] - r[0], l[1] - r[1]) };
    });
    // It is cut where it will meet the frame's bottom border at rest. The
    // flying piece runs a few px past the cut, over the stub: the first
    // thing it does is pull up a little, and that must not open a gap.
    const OVERLAP = 4;
    const breakAt = mid[1] + (baseY - cy) * scale;
    const rootAt = spine[sides - 1].at[1];
    const whole = rootAt < breakAt + 12; // a stem too short to leave a stub
    const endAt = whole ? rootAt : breakAt + OVERLAP;
    const kept: Point[] = [];
    let wide = 0;
    for (let i = 0; i < sides; i++) {
      const { at: here } = spine[i];
      if (here[1] <= endAt) {
        kept.push(here);
        wide += spine[i].wide;
        continue;
      }
      // The last point is on the cut itself, between this one and the one above
      const above = spine[i - 1]?.at ?? here;
      const part = here[1] === above[1] ? 0 : (endAt - above[1]) / (here[1] - above[1]);
      kept.push([above[0] + (here[0] - above[0]) * part, endAt]);
      break;
    }
    if (kept.length < 2) return undefined;
    wide /= Math.max(1, kept.length - 1);
    const stemLine = "M" + kept.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L");
    // As the strip prints it: the band in its colour, the pen half on it and half off
    const stemPen = line(stemLine, colour(stemInk), wide + DAISY_INK.stem);
    stemPen.setAttribute("transform", off);
    const stem = [placed(stemPen, line(stemLine, colour(stemFill), Math.max(0.8, wide - DAISY_INK.stem)))];
    const end = kept[kept.length - 1];
    const foot = toFrame([end[0], whole ? rootAt : breakAt]);

    return {
      stem,
      petals,
      centre: [
        inked(centreFill.getAttribute("d") ?? "", centreFill, centreInk, DAISY_INK.centre),
        inked(eyeFill.getAttribute("d") ?? "", eyeFill, eyeInk, DAISY_INK.eye),
      ],
      foot,
      cut(after) {
        const stems = [stemFill, stemInk];
        if (whole) {
          stems.forEach((path) => (path.style.visibility = "hidden"));
          return [];
        }
        // Let go, the stub whips over and rocks to a stop, from its root
        const all = stemFill.getBBox();
        const root = group.style.transformOrigin || `${all.x + all.width / 2}px ${all.y + all.height}px`;
        const side = Math.random() < 0.5 ? -1 : 1;
        return stems.map((path) => {
          // Everything above the cut goes (the box is the path's own)
          path.style.clipPath = `inset(${(breakAt - path.getBBox().y).toFixed(1)}px -20px -20px -20px)`;
          path.style.transformOrigin = root;
          return path.animate(
            [
              { transform: "rotate(0deg)", easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" },
              { transform: `rotate(${side * 5}deg)`, offset: 0.16, easing: "ease-in-out" },
              { transform: `rotate(${side * -3}deg)`, offset: 0.42, easing: "ease-in-out" },
              { transform: `rotate(${side * 1.4}deg)`, offset: 0.68, easing: "ease-in-out" },
              { transform: "rotate(0deg)" },
            ],
            { duration: 1100, delay: after }
          );
        });
      },
    };
  };

  // A daisy made up to the same proportions, for when the strip has none.
  const drawn = (): Parts => {
    // A coloured line over a wider ink line reads as an outlined band.
    const baseX = cx + radius * 0.3;
    const stemPath = `M${cx} ${cy}Q${cx + radius * 0.05} ${cy + (baseY - cy) * 0.6} ${baseX} ${baseY}`;
    const stem = [
      [INK, radius * 0.24],
      [BLUE, radius * 0.11],
    ].map(([colour, strokeWidth]) => {
      const line = document.createElementNS(SVG_NS, "path");
      line.setAttribute("d", stemPath);
      line.setAttribute("fill", "none");
      line.setAttribute("stroke", String(colour));
      line.setAttribute("stroke-width", String(strokeWidth));
      line.setAttribute("stroke-linecap", "round");
      return line;
    });

    // Petals: narrow, blunt-ended, each cut a little differently
    const petals: Petal[] = [];
    const core = radius * 0.34;
    const step = Math.PI / from.petals;
    for (let i = 0; i < from.petals; i++) {
      const angle = (i / from.petals) * Math.PI * 2 + jitter(0.05);
      const reach = radius * between(0.84, 1.1);
      const spread = step * between(0.72, 0.9);
      const node = shape(
        [
          at(core * 0.8, angle - step * 0.75),
          at(reach * between(0.94, 1), angle - spread),
          at(reach * between(0.9, 1.04), angle + jitter(spread * 0.35)),
          at(reach * between(0.94, 1), angle + spread),
          at(core * 0.8, angle + step * 0.75),
        ],
        CREAM,
        1.5
      );
      // Spin around the petal's own middle when it flies
      const middle = at((core + reach) / 2, angle);
      node.style.transformOrigin = `${middle[0]}px ${middle[1]}px`;
      petals.push({ node, middle, angle: Math.atan2(middle[1] - cy, middle[0] - cx) });
    }

    const ring = (r: number): Point[] => {
      const points: Point[] = [];
      for (let k = 0; k < 10; k++) points.push(at(r * between(0.94, 1.07), (k / 10) * Math.PI * 2));
      return points;
    };
    return {
      stem,
      petals,
      centre: [shape(ring(core), from.centre === "olive" ? TAN : BLUE, 1.9), shape(ring(core * 0.48), CREAM, 1.1)],
      foot: [baseX, baseY],
    };
  };

  const parts = (from.group && lifted(from.group, from.headFrom ?? 2)) || drawn();
  const { petals, foot } = parts;

  // Everything that flies together. Scales and turns around the head's centre.
  const flower = document.createElementNS(SVG_NS, "g");
  flower.style.transformOrigin = `${cx}px ${cy}px`;
  // The stem hangs from the head, and swings behind it in flight
  const stemGroup = document.createElementNS(SVG_NS, "g");
  stemGroup.style.transformOrigin = `${cx}px ${cy}px`;
  stemGroup.append(...parts.stem);
  const petalGroup = document.createElementNS(SVG_NS, "g");
  petalGroup.append(...petals.map((petal) => petal.node));
  flower.append(stemGroup, petalGroup, ...parts.centre);
  // What the pluck moves (rise), apart from the flight
  const carry = document.createElementNS(SVG_NS, "g");
  carry.appendChild(flower);

  // The flower goes behind the frame's bottom border, never over it. While
  // it flies, a hole is cut out of the drawing area exactly where that border
  // is: the band between the picture's bottom edge and the outer edge of the
  // striped frame around it. Rising into the picture, the flower is visible
  // below the frame, hidden as it passes the band, and visible again inside.
  const clip = document.createElement("div");
  const outer = (frame.closest(".group") ?? frame).getBoundingClientRect();
  const band = {
    left: outer.left - start.left - 1,
    // A few px extra to cover the frame's offset shadow
    right: outer.right - start.left + 7,
    top: height,
    bottom: outer.bottom - start.top + 7,
  };
  // One polygon: the whole area, then the band. With evenodd the band, being
  // inside the first shape, becomes the hole.
  const holeAtBorder =
    "polygon(evenodd, -4000px -3000px, 4000px -3000px, 4000px 4000px, -4000px 4000px, -4000px -3000px, " +
    `${band.left}px ${band.top}px, ${band.right}px ${band.top}px, ${band.right}px ${band.bottom}px, ` +
    `${band.left}px ${band.bottom}px, ${band.left}px ${band.top}px)`;
  clip.style.cssText = `position:absolute;inset:0;clip-path:${holeAtBorder}`;

  svg.appendChild(carry);
  clip.appendChild(svg);
  stage.appendChild(clip);
  overlay.appendChild(stage);

  const track = <T extends Animation>(animation: T): T => {
    animations.push(animation);
    return animation;
  };

  return {
    async rise() {
      place();
      window.addEventListener("scroll", place, { passive: true });
      window.addEventListener("resize", place);

      // Offset that puts the copy exactly over the footer daisy's head (with
      // `scale`, its size there)
      const dx = from.x - (start.left + cx);
      const dy = from.y - (start.top + cy);

      // The flight is computed up front and sampled into many small steps.
      // Nothing in it repeats on a fixed beat, because that is what makes
      // motion look machine-made:
      //  - sideways drift is a wandering curve, not a regular swing
      //  - the climb speeds up and stalls, as if on gusts
      //  - it leans the way it is travelling, and turns slowly as it goes
      const wander = (): ((t: number) => number) => {
        // Three waves at unrelated rates; the sum never settles into a rhythm
        const waves = [1.3, 2.9, 5.3].map((rate, i) => ({
          rate: rate * between(0.78, 1.25),
          phase: between(0, Math.PI * 2),
          size: [1, 0.5, 0.22][i],
        }));
        return (t) => waves.reduce((sum, w) => sum + w.size * Math.sin(t * w.rate * Math.PI * 2 + w.phase), 0) / 1.72;
      };
      const drift = wander();
      const gusts = wander();
      const dips = wander();
      const twist = wander();

      const STEPS = 110;
      // Climb: add up an uneven speed, then normalise so it ends at the top.
      // The window makes it slow to lift off and slower still to arrive: it
      // runs out of speed as it comes in, where before it was stopped while
      // still drifting at a third of its pace.
      const climbed: number[] = [0];
      for (let i = 1; i <= STEPS; i++) {
        const t = (i - 0.5) / STEPS;
        const window = 0.06 * (1 - t) + Math.pow(Math.sin(Math.PI * t), t < 0.5 ? 0.7 : 1.15);
        climbed.push(climbed[i - 1] + Math.max(0.12, 1 + 0.8 * gusts(t)) * window);
      }
      const total = climbed[STEPS];

      const reach = Math.min(70, Math.max(30, Math.abs(dy) * 0.11));
      const xs: number[] = [];
      const ys: number[] = [];
      for (let i = 0; i <= STEPS; i++) {
        const t = i / STEPS;
        const left = 1 - climbed[i] / total;
        // No wandering at either end. Coming in, it dies away gently (a power
        // over 1 flattens out at the end): at 0.8 the last of the drift was
        // taken up in the final few steps, a lurch just before it stopped.
        const fade = Math.pow(Math.sin(Math.PI * t), t < 0.5 ? 0.8 : 1.6);
        xs.push(dx * left + reach * fade * drift(t));
        ys.push(dy * left + reach * 0.22 * fade * dips(t));
      }

      const path: Keyframe[] = [];
      const leans: number[] = [];
      for (let i = 0; i <= STEPS; i++) {
        const t = i / STEPS;
        const fade = Math.sin(Math.PI * t);
        // Lean follows sideways speed, measured a few steps back so it lags
        const from3 = Math.max(0, i - 4);
        const sideways = i > from3 ? (xs[i] - xs[from3]) / (i - from3) : 0;
        const lean = Math.max(-20, Math.min(20, sideways * 5)) * fade + 16 * fade * twist(t);
        leans.push(lean);
        const size = scale + (1 - scale) * (climbed[i] / total);
        path.push({
          transform: `translate(${xs[i].toFixed(1)}px, ${ys[i].toFixed(1)}px) rotate(${lean.toFixed(1)}deg) scale(${size.toFixed(3)})`,
        });
      }
      // The stem is not a stick on the head: it hangs from it. It still points
      // where the head pointed a moment ago (3 steps, about 175ms), so it
      // swings behind every turn and catches up. Nothing at either end.
      const trail: Keyframe[] = leans.map((lean, i) => {
        const behind = (leans[Math.max(0, i - 3)] - lean) * 0.8 * Math.pow(Math.sin((Math.PI * i) / STEPS), 0.5);
        return { transform: `rotate(${Math.max(-12, Math.min(12, behind)).toFixed(1)}deg)` };
      });
      arrivedFrom = xs[STEPS] < xs[STEPS - 8] ? -1 : 1;

      flower.style.transform = String(path[0].transform);
      document.body.appendChild(overlay);
      from.pick(parts.cut !== undefined);

      // A strip daisy is plucked before it flies. It pulls up against its
      // stem for a moment (the flying piece overlaps the stub, so this reads
      // as the stem stretching), the stem gives, and the head jumps free
      // while the stub whips back. The jump is given back slowly, under the
      // climb, so the flight still ends exactly at rest.
      const PLUCK = parts.cut ? 240 : 0;
      if (parts.cut) {
        parts.cut(PLUCK).forEach(track);
        track(
          carry.animate(
            [
              { transform: "translateY(0px)", easing: "ease-out" },
              { transform: "translateY(-3px)", offset: 0.1, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" },
              { transform: "translateY(-15px)", offset: 0.17, easing: "ease-in-out" },
              { transform: "translateY(0px)" },
            ],
            { duration: PLUCK * 10 }
          )
        );
      }
      track(stemGroup.animate(trail, { duration: 6400, delay: PLUCK, easing: "linear", fill: "both" }));
      await track(flower.animate(path, { duration: 6400, delay: PLUCK, easing: "linear", fill: "both" })).finished;
    },

    hover() {
      // From here on it behaves as if planted in the frame: it pivots at the
      // foot of the stem, with the stem's end under the bottom border.
      // The flight left it exactly at rest, so changing the pivot moves nothing.
      flower.style.transformOrigin = `${foot[0]}px ${height}px`;
      // Now cut off everything below the picture's bottom edge, so when it
      // sinks later it doesn't reappear under the frame. The stem ends inside
      // the border band, so nothing visible changes at this moment.
      clip.style.clipPath = "inset(-2000px -4000px 0 -4000px)";
      // It arrives with a little way still on it: the head carries on the way
      // it was going, swings back past upright and comes to rest, as a thing
      // with weight does. Then barely moving, until she blows.
      const SETTLE = 1500;
      resting = [
        track(
          flower.animate(
            [
              { transform: "rotate(0deg)", easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" },
              { transform: `rotate(${arrivedFrom * 2.8}deg)`, offset: 0.2, easing: "ease-in-out" },
              { transform: `rotate(${arrivedFrom * -1.5}deg)`, offset: 0.48, easing: "ease-in-out" },
              { transform: `rotate(${arrivedFrom * 0.6}deg)`, offset: 0.76, easing: "ease-in-out" },
              { transform: "rotate(0deg)" },
            ],
            { duration: SETTLE }
          )
        ),
        track(
          flower.animate(
            [
              { transform: "rotate(0deg)" },
              { transform: "rotate(1.3deg)" },
              { transform: "rotate(-0.7deg)" },
              { transform: "rotate(0deg)" },
            ],
            { duration: 3600, delay: SETTLE, easing: "ease-in-out", iterations: Infinity }
          )
        ),
      ];
    },

    async scatter() {
      // The rest (hover) moves it by under 3px, so nothing visibly jumps.
      resting.forEach((animation) => animation.cancel());
      // Where the flower turns from now on (hover set it): its foot
      const pivot: Point = [foot[0], height];

      // Bent right over by the breath, then it springs back and wobbles to a
      // stop like a plucked reed
      track(
        flower.animate(
          [
            { transform: "rotate(0deg)", easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" },
            { transform: "rotate(14deg)", offset: 0.13, easing: "ease-in-out" },
            { transform: "rotate(-6deg)", offset: 0.34, easing: "ease-in-out" },
            { transform: "rotate(4deg)", offset: 0.54, easing: "ease-in-out" },
            { transform: "rotate(-2deg)", offset: 0.72, easing: "ease-in-out" },
            { transform: "rotate(1deg)", offset: 0.87, easing: "ease-in-out" },
            { transform: "rotate(0deg)" },
          ],
          { duration: 2400, fill: "forwards" }
        )
      );

      // Wind streaks: a few inked lines that shoot out past the flower and
      // are gone. They move on a handful of held frames (steps), the way
      // hand-drawn effects animation does.
      const streaks = [-0.55, 0.05, 0.6].map((offset, i) => {
        const y = cy + radius * offset;
        const x0 = cx + radius * between(0.7, 1);
        const length = radius * between(2.4, 3.6);
        const lift = radius * between(0.15, 0.5) * (offset < 0 ? -1 : offset > 0.3 ? 0.6 : -0.3);
        const d = `M${x0} ${y}Q${x0 + length * 0.5} ${y + lift * 0.4} ${x0 + length} ${y + lift}`;
        const group = document.createElementNS(SVG_NS, "g");
        [
          [INK, 4.6],
          [CREAM, 2.2],
        ].forEach(([colour, strokeWidth]) => {
          const line = document.createElementNS(SVG_NS, "path");
          line.setAttribute("d", d);
          line.setAttribute("fill", "none");
          line.setAttribute("stroke", String(colour));
          line.setAttribute("stroke-width", String(strokeWidth));
          line.setAttribute("stroke-linecap", "round");
          // pathLength 1 lets the dash offsets below be fractions of the line.
          // The gap is longer than the line: at exactly its length the next
          // dash began on the line's far end, and its round cap was a dot
          // in the air there until the streak set off.
          line.setAttribute("pathLength", "1");
          line.setAttribute("stroke-dasharray", "0.45 1.2");
          group.appendChild(line);
        });
        svg.insertBefore(group, carry);
        return track(
          group.animate(
            [
              { strokeDashoffset: 0.45, opacity: 1 },
              { strokeDashoffset: -0.3, opacity: 1, offset: 0.6 },
              { strokeDashoffset: -1, opacity: 0 },
            ],
            { duration: 520, delay: 40 + i * 70, easing: "steps(6, end)", fill: "both" }
          )
        ).finished;
      });

      // A couple of petals hold on after the rest have gone
      const late = new Set([0, 1].map(() => Math.floor(Math.random() * petals.length)));
      const flights = petals.map(async ({ node, angle, middle }, index) => {
        const dx = between(width * 0.7, width * 2.6);
        const spin = between(180, 620) * (Math.random() < 0.5 ? -1 : 1);
        // Blown out fast and level, then the breath is spent and it sinks
        const sag = between(height * 0.08, height * 0.3);
        const dy = between(-height * 0.95, height * 0.25) + sag;
        const lift = between(8, 34);
        // A petal is flat: turning over in the air it shows its edge, then its
        // face again. Twice on the way, each petal by its own amount.
        const edge = (): string => `scale(1, ${between(0.12, 0.4).toFixed(2)})`;
        const flight: Keyframe[] = [
          { transform: "translate(0, 0) rotate(0deg) scale(1, 1)", opacity: 1 },
          { transform: `translate(${dx * 0.24}px, ${dy * 0.18 - lift * 0.7}px) rotate(${spin * 0.25}deg) ${edge()}`, opacity: 1, offset: 0.24 },
          // Lifted mid-flight so the path arcs instead of running straight
          { transform: `translate(${dx * 0.48}px, ${dy * 0.36 - lift}px) rotate(${spin * 0.5}deg) scale(1, 1)`, opacity: 1, offset: 0.5 },
          { transform: `translate(${dx * 0.74}px, ${dy * 0.62 - lift * 0.4}px) rotate(${spin * 0.75}deg) ${edge()}`, opacity: 1, offset: 0.73 },
          // Stays solid almost to the end; the star takes over from there
          { transform: `translate(${dx * 0.94}px, ${dy * 0.93}px) rotate(${spin * 0.94}deg) scale(1, 1)`, opacity: 1, offset: 0.9 },
          { transform: `translate(${dx}px, ${dy}px) rotate(${spin}deg) scale(1, 1)`, opacity: 0 },
        ];
        // Her mouth is to the left: the left-hand petals (cos = -1) go first
        const delay = ((Math.cos(angle) + 1) / 2) * 420 + between(0, 140) + (late.has(index) ? between(320, 520) : 0);
        // Until its turn a petal is still on the head, and bends over with it.
        // (They used to be taken off all at once, and the late ones hung in
        // the air where the head had been, 10px from it by then.)
        await track(node.animate([], { duration: delay })).finished;
        // Now it comes off: into a group of its own, turned as the flower is
        // at this moment, so it starts from exactly where it is.
        const now = new DOMMatrix(getComputedStyle(flower).transform);
        const loose = document.createElementNS(SVG_NS, "g");
        loose.setAttribute(
          "transform",
          `translate(${pivot[0]} ${pivot[1]}) matrix(${now.a} ${now.b} ${now.c} ${now.d} ${now.e} ${now.f}) translate(${-pivot[0]} ${-pivot[1]})`
        );
        loose.appendChild(node);
        svg.appendChild(loose);
        await track(
          node.animate(flight, {
            duration: between(1400, late.has(index) ? 1800 : 2300),
            easing: "cubic-bezier(0.2, 0.6, 0.35, 1)",
            fill: "forwards",
          })
        ).finished;

        // Most petals end in a small four-point star that pops and winks out,
        // again on held frames
        if (Math.random() < 0.3) return;
        const sx = middle[0] + dx;
        const sy = middle[1] + dy;
        const size = between(4.5, 9.5);
        const points: Point[] = [];
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const r = k % 2 ? size * 0.28 : size * between(0.85, 1.15);
          points.push([sx + Math.cos(a) * r, sy + Math.sin(a) * r]);
        }
        const star = shape(points, CREAM, 1.2);
        star.style.transformOrigin = `${sx}px ${sy}px`;
        loose.appendChild(star);
        await track(
          star.animate(
            [
              { transform: "scale(0) rotate(0deg)" },
              { transform: "scale(1.25) rotate(20deg)", offset: 0.35 },
              { transform: "scale(0.8) rotate(45deg)", offset: 0.7 },
              { transform: "scale(0) rotate(70deg)" },
            ],
            { duration: between(420, 620), easing: "steps(6, end)", fill: "both" }
          )
        ).finished;
      });
      await Promise.all([...flights, ...streaks]);
    },

    async leave() {
      // Sags a little, as if giving up, then sinks slowly behind the bottom
      // edge, rocking as it goes
      await track(
        flower.animate(
          [
            { transform: "translateY(0px) rotate(0deg)", easing: "ease-in-out" },
            { transform: `translateY(${height * 0.03}px) rotate(5deg)`, offset: 0.18, easing: "cubic-bezier(0.45, 0, 0.6, 1)" },
            { transform: `translateY(${height * 0.3}px) rotate(-3deg)`, offset: 0.55, easing: "ease-in-out" },
            { transform: `translateY(${height * 0.56}px) rotate(3deg)`, offset: 0.8, easing: "ease-in" },
            { transform: `translateY(${height * 0.78}px) rotate(0deg)` },
          ],
          { duration: 3400, fill: "forwards" }
        )
      ).finished;
    },

    remove() {
      if (removed) return;
      removed = true;
      // Cancelling rejects the pending `finished` promises; callers catch that
      animations.forEach((animation) => animation.cancel());
      window.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
      overlay.remove();
    },
  };
}
