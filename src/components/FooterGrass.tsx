import React, { useEffect, useMemo, useState } from "react";
import Butterfly from "@/components/Butterfly";
import { buildPlants, n } from "@/components/footerPlants";
import { useTheme } from "@/contexts/ThemeContext";

const MAX_WIDTH = 2600;

// Screen-print look: flat fills, bold outlines in one colour, and a strict
// short palette - black, cream, a cornflower blue (plus a deeper shade of it
// for shapes in the background) and a warm tan.
// Several slots share a colour on purpose; the slots only decide which shapes
// contrast with which.
const PRINT = {
  "--deep": "#4672b8",
  "--mid": "#74a8e6",
  "--bright": "#74a8e6",
  "--pale": "#e6e2cf",
  "--olive": "#b3ab92",
  "--gold": "#b3ab92",
  "--coral": "#74a8e6",
  "--cream": "#e6e2cf",
} as const;

const PALETTES = {
  // The outline is the page background, so the page itself is the black of
  // the print
  dark: { ...PRINT, "--ink": "#111216", "--mark": "#e6e2cf" },
  // Ink on paper
  light: { ...PRINT, "--ink": "#14161c", "--mark": "#14161c" },
} as const;

/**
 * Where the strip is in its scroll story:
 *  - "intro": top of the page, peeking along the bottom of the window as far
 *    as the hero leaves room (see measureRoom)
 *  - "hidden": scrolled away from the top, slid out of view
 *  - "end": past the last project, fully up
 */
type Phase = "intro" | "hidden" | "end";

// The strip is drawn to fit the visitor's window. At the top of the page it
// rises to just under the hero's buttons, with only its lowest part - the
// pebble bed and the foot of the arches - below the window, so the tops of the
// arches show under a full stand of flowers.
// Its full height is therefore the room under the buttons plus that part.
const BELOW_WINDOW_AT_TOP = 62;
// In the page margins, beside the text column, there is nothing for the
// plants to cover, so there they grow this much taller: the planting is a
// shallow valley with the page's content in it
const SIDE_BOOST = 1.92;
// ...easing up to that over this many px out from the column's edge
const SIDE_RAMP = 180;
const MIN_HEIGHT = 150;
// On a wide window the strip stops short of the first project's title and
// text: taller, it covered them until the first scroll
const MAX_HEIGHT = 160;
// Used when the hero leaves no room at all (most phones), where the strip
// only appears at the end of the page
const DEFAULT_HEIGHT = 250;

// Narrow windows (below Tailwind's sm breakpoint). One arch is about as wide
// as the whole window there, so the arches are lower and flatter and the
// daisies a little larger, which keeps the flowers the main thing.
const NARROW_BELOW = 640;
const NARROW = {
  options: { archBase: 14, archScale: 0.72, flowerScale: 1.18 },
  // Lower arches need less of the strip kept below the window to hide their feet
  belowWindowAtTop: 30,
  minHeight: 110,
  // The bottom third of a phone's screen: under the buttons there, not over
  // the projects
  maxHeight: 300,
  defaultHeight: 360,
};

// Phones, and any window as narrow as one (a desktop window dragged narrow
// has the same single column and no margins). Sized to the room under the
// hero's buttons; the strip always shows there, however little room there
// is, and sinks away as the page scrolls.
const PHONE = {
  // Shown when the buttons are below the fold, with nothing to stay clear of
  peekPastFold: 60,
  // ...and at least this when they are on screen
  minPeek: 12,
  minHeight: 84,
  // Fully sunk after scrolling this fraction of the screen height
  sinkOver: 0.9,
  // At the top of the page the planting is wholly below the window. What
  // shows is planted for the purpose, in the two bottom corners: a small
  // cluster of flowers on the right and a little foliage on the left.
  // `fromEdge` is px in from that side of the window; `shows` is how far
  // the plant's top stands above the bottom of the window, as a fraction of
  // the window's height (for a daisy, the top of its head).
  // The first daisy has its head wholly on screen, which makes it the one
  // the profile picture blows (see blowDaisy.ts).
  right: [
    { kind: "daisy", fromEdge: 40, shows: 0.095 },
    { kind: "daisy", fromEdge: 92, shows: 0.058 },
    { kind: "daisy", fromEdge: 4, shows: 0.072 },
    { kind: "leaf", fromEdge: 64, shows: 0.066 },
    { kind: "leaf", fromEdge: 20, shows: 0.084 },
    { kind: "leaf", fromEdge: 118, shows: 0.03 },
  ],
  left: [
    { kind: "leaf", fromEdge: 12, shows: 0.036 },
    { kind: "leaf", fromEdge: 42, shows: 0.024 },
    { kind: "leaf", fromEdge: 74, shows: 0.012 },
  ],
  // A daisy's head stands about this far above the top of its stem
  daisyHead: 22,
  // How far below the window the tops of the rest are
  clearBy: 12,
  // The butterfly's usual place is low on the left, which is below the
  // screen here and under the project titles, so it sits among the flowers
  // on the right instead: this far in from the edge and above the bottom
  butterflyLeft: "calc(100vw - 96px)",
  butterflyUp: 18,
} as const;

/** Room for the strip on a phone, from the measured room under the buttons. */
function phoneRoom(measured: number): number {
  // A button is about 44px tall, so past this they are off the screen
  return measured < -44 ? PHONE.peekPastFold : Math.max(PHONE.minPeek, measured);
}

// Less room than this would show only a sliver of leaf tips, so show nothing
const MIN_ROOM = 28;

// At the top of the page the strip is a fringe along the bottom edge, not a
// feature: however much room the hero leaves, only this much of the planting
// under the text column shows - the heads of its tallest flowers. The taller
// plants in the side margins stand above that by their extra height.
const INTRO_PEEK = 36;
// ...except under the project descriptions (the left half of the column on
// a wide window), where the plants are this much shorter: their tops are
// then just below the window at the top of the page, so none of the fringe
// is ever over text. Eases back to full height over TEXT_RAMP px either side.
const TEXT_DROP = INTRO_PEEK + 6;
const TEXT_RAMP = 40;
// Phones have no margins, so everything is over the page; a little more
// shows there, as the flowers are drawn larger
const PHONE_INTRO_PEEK = 60;
// The butterfly's usual place, low by the arches, is below the window while
// the strip is only a fringe. Until the strip is fully up it sits this far
// above the bottom of the window instead: on a wide window that is among
// the tall flowers of the left margin.
const INTRO_BUTTERFLY_UP = 46; // (phones: PHONE.butterflyUp)

/**
 * Space, in px, between the bottom of the hero and the bottom of the window
 * when the page is at the top. The lowest thing in the hero is the row of
 * Twitter/GitHub buttons. On a phone the hero is usually taller than the
 * window and this is negative.
 */
function measureRoom(): number {
  const buttons = document.querySelector(".intro > p:last-child");
  if (!buttons) return DEFAULT_HEIGHT;
  // Position in the page, not the window, so the answer doesn't depend on scroll
  const bottom = buttons.getBoundingClientRect().bottom + window.scrollY;
  return Math.round(window.innerHeight - bottom - 10);
}

function currentPhase(): Phase {
  const { scrollY, innerHeight } = window;
  // Rises once the last project has cleared most of the strip's height, or
  // failing that (no project list on the page) near the very bottom
  const projects = document.getElementById("portfolio");
  const pastProjects = projects ? projects.getBoundingClientRect().bottom < innerHeight - 90 : false;
  if (pastProjects || scrollY + innerHeight > document.documentElement.scrollHeight - 240) return "end";
  // Stays for the first stretch of scroll (one mouse-wheel notch is ~100px)
  return scrollY < 140 ? "intro" : "hidden";
}

/**
 * Decorative strip of hand-drawn plants along the bottom edge of the page.
 * Client-only (loaded with ssr: false in Footer), so it can size itself to
 * the screen instead of drawing plants nobody will see.
 */
export default function FooterGrass(): React.ReactElement {
  const { theme } = useTheme();
  const [phase, setPhase] = useState<Phase>(currentPhase);
  const [room, setRoom] = useState<number>(measureRoom);

  // Drawn once, for the window as it was on load
  const { width, height, canvas, below, phone, layers } = useMemo(() => {
    // Screen width, not window width, so widening the window never runs out
    const width = Math.min(MAX_WIDTH, Math.max(window.innerWidth, window.screen.width) + 80);
    const narrow = window.innerWidth < NARROW_BELOW;
    const phone = narrow;
    const initialRoom = phone ? phoneRoom(measureRoom()) : measureRoom();
    const below = narrow ? NARROW.belowWindowAtTop : BELOW_WINDOW_AT_TOP;
    const height =
      !phone && initialRoom < MIN_ROOM
        ? narrow
          ? NARROW.defaultHeight
          : DEFAULT_HEIGHT
        : Math.min(narrow ? NARROW.maxHeight : MAX_HEIGHT, Math.max(phone ? PHONE.minHeight : narrow ? NARROW.minHeight : MIN_HEIGHT, initialRoom + below));

    const column = document.querySelector(".hero > div > div")?.getBoundingClientRect();
    const columnLeft = column ? column.left : 0;
    const columnRight = column ? column.right : window.innerWidth;

    // Where the project descriptions are, if they are a column of their own
    // beside the pictures (on a narrow window they are the full width, and
    // the strip sinks as the page scrolls instead)
    const text = document.querySelector("#portfolio .project-description")?.getBoundingClientRect();
    const textColumn = text && column && text.width < column.width * 0.7 ? text : null;

    // Phones: how much of the planting shows at the top of the page, and the
    // plant heights that put everything but the right edge below the window
    const phonePeek = Math.min(height - below, initialRoom, PHONE_INTRO_PEEK);
    const phoneClear = height - phonePeek - PHONE.clearBy;
    // ...and the plants that stand in the corners instead, each as tall as
    // puts its top where PHONE asks for it
    const overhangNow = (width - window.innerWidth) / 2;
    const phoneExtras = [
      ...PHONE.right.map((plant) => ({ ...plant, x: overhangNow + window.innerWidth - plant.fromEdge })),
      ...PHONE.left.map((plant) => ({ ...plant, x: overhangNow + plant.fromEdge })),
    ].map(({ kind, x, shows }) => ({
      kind,
      x,
      height: height - phonePeek + shows * window.innerHeight - (kind === "daisy" ? PHONE.daisyHead : 0),
    }));
    const phoneTall = Math.max(...phoneExtras.map((plant) => plant.height));

    // The canvas is taller than the planting in the middle, to hold the
    // taller plants at the sides
    const canvas = Math.round(Math.max(height * SIDE_BOOST, phone ? phoneTall + 60 : 0));
    // The drawing is wider than the window and centered on it
    const overhang = (width - window.innerWidth) / 2;
    const ramp = (t: number): number => {
      const c = Math.min(1, Math.max(0, t));
      return c * c * (3 - 2 * c);
    };
    const plantHeightAt = (x: number): number => {
      const windowX = x - overhang;
      if (phone) return phoneClear;
      const outside = Math.max(columnLeft - windowX, windowX - columnRight, 0);
      const overText = textColumn
        ? ramp(1 - Math.max(textColumn.left - windowX, windowX - textColumn.right, 0) / TEXT_RAMP)
        : 0;
      return height * (1 + (SIDE_BOOST - 1) * ramp(outside / SIDE_RAMP)) - TEXT_DROP * overText;
    };
    return {
      width,
      height,
      canvas,
      below,
      phone,
      layers: buildPlants(width, canvas, plantHeightAt, {
        ...(narrow ? NARROW.options : {}),
        ...(phone ? { extras: phoneExtras } : {}),
        // Wide windows: in the side margins, which are what shows at the top
        // of the page, the air holds only the stars, not the dust
        ...(phone
          ? {}
          : { dustAt: (x: number) => x - overhang >= columnLeft && x - overhang <= columnRight }),
      }),
    };
  }, []);

  // How much of the planting shows at the top of the page. The lowest part
  // always stays below the window there, even when there's room to spare.
  const peek = phone
    ? Math.min(height - below, phoneRoom(room), PHONE_INTRO_PEEK)
    : room < MIN_ROOM
      ? 0
      : Math.min(height - below, room, INTRO_PEEK);
  // Phones only: 0 at the top of the page, 1 once the strip has sunk away
  const [sunk, setSunk] = useState(0);

  // ~1,000 paths that never change. Memoised so a phase or theme change only
  // touches the wrapper (the colours are CSS variables set on it).
  const drawing = useMemo(
    () => (
      <svg
        width={width}
        height={canvas}
        viewBox={`0 0 ${width} ${canvas}`}
        className="absolute bottom-0 left-1/2 max-w-none"
        style={{ marginLeft: -width / 2 }}
      >
        {layers.map((plants, layer) => (
          <g key={layer}>
            {plants.map((plant) => (
              <g
                key={plant.x}
                className={plant.still ? undefined : "sway"}
                data-daisy={plant.daisy ? JSON.stringify(plant.daisy) : undefined}
                data-arch={plant.arch ? `${n(plant.arch.x)},${n(plant.arch.y)},${n(plant.arch.span)},${n(plant.arch.rise)}` : undefined}
                style={
                  plant.still
                    ? undefined
                    : {
                        // Each plant sways from its own root, out of phase with its neighbours
                        transformOrigin: `${n(plant.x)}px ${canvas}px`,
                        animationDuration: `${n(plant.duration)}s`,
                        animationDelay: `-${n(plant.delay)}s`,
                      }
                }
              >
                {plant.shapes.map((shape, index) => (
                  <path
                    key={index}
                    d={shape.d}
                    fill={`var(--${shape.colour})`}
                    data-head={plant.daisy && index >= plant.daisy.headFrom ? "" : undefined}
                  />
                ))}
              </g>
            ))}
          </g>
        ))}
      </svg>
    ),
    [layers, width, canvas]
  );

  useEffect(() => {
    let frame = 0;
    // At most one check per frame; React skips the render if the phase is unchanged
    const onScroll = (): void => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setPhase(currentPhase());
        if (phone) setSunk(Math.min(1, window.scrollY / (window.innerHeight * PHONE.sinkOver)));
      });
    };
    // The room under the hero changes with the window, and once more when the
    // web fonts load and the text reflows
    const onResize = (): void => {
      setRoom(measureRoom());
      onScroll();
    };
    document.fonts.ready.then(() => setRoom(measureRoom()));
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, [phone]);

  // React's style type doesn't know about CSS variables, hence the wider type
  const style: React.CSSProperties & Record<`--${string}`, string> = {
    height: canvas,
    // Height of the planting itself, which the butterfly flies relative to
    "--planting": `${height}px`,
    // How far down the strip sits while peeking (see globals.css). The extra
    // canvas above the planting doesn't change this: it is bottom-anchored.
    // Sinking has to clear the whole canvas, not just the part that peeks.
    "--peek-offset": `${height - peek + sunk * (canvas - height + peek + 12)}px`,
    ...PALETTES[theme],
  };
  if (phase !== "end") {
    style["--butterfly-bottom"] = `${height - peek + (phone ? PHONE.butterflyUp : INTRO_BUTTERFLY_UP)}px`;
    if (phone) style["--butterfly-left"] = PHONE.butterflyLeft;
  }

  return (
    // The outer div reserves the strip's place at the end of the page; the
    // strip itself is pinned to the bottom of the window so it can also show
    // at the top of the page. At the very bottom the two line up.
    <div aria-hidden="true" style={{ height }}>
      <div
        className={`footer-grass fixed bottom-0 left-0 right-0 z-10 overflow-hidden pointer-events-none ${
          phase === "end" ? "" : phone ? "is-peeking is-scroll-linked" : phase === "hidden" ? "is-hidden" : "is-peeking"
        }`}
        style={style}
      >
        {drawing}
        <Butterfly />
      </div>
    </div>
  );
}
