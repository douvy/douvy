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
// plants to cover, so there they grow this much taller
const SIDE_BOOST = 1.7;
// ...easing up to that over this many px out from the column's edge
const SIDE_RAMP = 120;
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

// Phones (narrow and touch). Sized like any narrow window, to the room under
// the hero's buttons, but the strip always shows there, however little room
// there is, and sinks away as the page scrolls.
const PHONE = {
  // Shown when the buttons are below the fold, with nothing to stay clear of
  peekPastFold: 60,
  // ...and at least this when they are on screen. Most of the planting is
  // then to the right of the buttons, where it can stand taller.
  minPeek: 12,
  minHeight: 84,
  // Fully sunk after scrolling this fraction of the screen height
  sinkOver: 0.9,
  // The butterfly's usual place is low on the left, which is under the
  // buttons or below the screen here, so it sits to their right instead
  butterflyLeft: "72vw",
};

/** Room for the strip on a phone, from the measured room under the buttons. */
function phoneRoom(measured: number): number {
  // A button is about 44px tall, so past this they are off the screen
  return measured < -44 ? PHONE.peekPastFold : Math.max(PHONE.minPeek, measured);
}

// Less room than this would show only a sliver of leaf tips, so show nothing
const MIN_ROOM = 28;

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
    const phone = narrow && window.matchMedia("(pointer: coarse)").matches;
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

    // Narrow windows have no side margins, but the space to the right of the
    // hero's buttons is empty up to the bio above them, so the plants there
    // can stand that much taller
    let besideButtonsFrom = Infinity;
    let besideButtonsExtra = 0;
    const buttonRow = document.querySelector(".intro > p:last-child");
    const lastButton = buttonRow?.querySelector("a:last-of-type");
    const bio = buttonRow?.previousElementSibling;
    if (narrow && (phone || initialRoom >= MIN_ROOM) && buttonRow && lastButton && bio) {
      besideButtonsFrom = lastButton.getBoundingClientRect().right + 16;
      besideButtonsExtra = Math.max(0, buttonRow.getBoundingClientRect().bottom - bio.getBoundingClientRect().bottom - 4);
    }

    // The canvas is taller than the planting in the middle, to hold the
    // taller plants at the sides or beside the buttons
    const canvas = Math.round(Math.max(height * SIDE_BOOST, height + besideButtonsExtra));
    // The drawing is wider than the window and centered on it
    const overhang = (width - window.innerWidth) / 2;
    const ramp = (t: number): number => {
      const c = Math.min(1, Math.max(0, t));
      return c * c * (3 - 2 * c);
    };
    const plantHeightAt = (x: number): number => {
      const windowX = x - overhang;
      const outside = Math.max(columnLeft - windowX, windowX - columnRight, 0);
      const inMargin = height * (1 + (SIDE_BOOST - 1) * ramp(outside / SIDE_RAMP));
      const besideButtons = height + besideButtonsExtra * ramp((windowX - besideButtonsFrom) / 50);
      return Math.max(inMargin, besideButtons);
    };
    return {
      width,
      height,
      canvas,
      below,
      phone,
      layers: buildPlants(width, canvas, plantHeightAt, narrow ? NARROW.options : {}),
    };
  }, []);

  // How much of the planting shows at the top of the page. The lowest part
  // always stays below the window there, even when there's room to spare.
  const peek = phone
    ? Math.min(height - below, phoneRoom(room))
    : room < MIN_ROOM
      ? 0
      : Math.min(height - below, room);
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
                data-arch={plant.arch ? `${n(plant.arch.x)},${n(plant.arch.y)}` : undefined}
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
    // Sinking has to clear the whole canvas, not just the part that peeks:
    // the taller plants beside the buttons stand above it.
    "--peek-offset": `${height - peek + sunk * (canvas - height + peek + 12)}px`,
    ...PALETTES[theme],
  };
  // Its usual place near the ground is below the screen on a phone until the
  // strip is fully up
  if (phone && phase !== "end") {
    style["--butterfly-bottom"] = `${height - peek + 6}px`;
    style["--butterfly-left"] = PHONE.butterflyLeft;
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
