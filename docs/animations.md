# Animations

Three pieces, all client-side, that work together on the home page.

| Piece | File | What it does |
|---|---|---|
| Profile picture | `src/components/ProfilePicture.tsx` | Blinks, opens its mouth, blows the daisy, reacts to taps |
| Footer strip | `src/components/FooterGrass.tsx` (React) + `src/components/footerPlants.ts` (drawing) | Band of illustrated plants pinned to the bottom of the window |
| Daisy | `src/components/blowDaisy.ts` | A daisy from the strip floats up to the profile picture and gets blown apart |
| Header character | `src/components/HeaderCharacter.tsx`, `src/components/headerButterfly.ts` + `.header-char` in `globals.css` | Head and hands peeking over the header border; ducks when the page scrolls |

## Profile picture

- All frames are mounted and stacked; the animation flips `opacity` on the DOM
  nodes directly. Never swap `src` - it refetches and flashes.
- The rendered `opacity` in JSX is only the initial state and must stay
  constant, or React will overwrite the animation on re-render.
- The whole thing is one sequential `async` script inside a single effect
  (`run` -> `round`). Cues run one at a time, so there are no
  overlapping timers. Don't add independent `setInterval`s.
- It pauses when the picture is off screen or the tab is hidden.
- A click/tap sets `skipRequested`, which makes every `sleep()` return
  immediately; she opens her mouth and a new round starts.
- Timings live in constants at the top of the file (`ROUND_MS`,
  `DAISY_*`).

## Footer strip

- `footerPlants.ts` is pure: `buildPlants(width)` returns layers of plants,
  each a list of filled SVG paths. Outlines are filled ribbons, not strokes
  (`ring`, `band`) - that is what gives the hand-inked line weight.
- It uses a seeded random generator, so the drawing is identical on every
  visit. Change the seed in `buildPlants` to get a different meadow.
- Colours are CSS variables set on the wrapper (`PALETTES` in
  `FooterGrass.tsx`). In dark mode the outline colour is the page background.
- The strip is loaded with `ssr: false` (see `Footer.tsx`): as markup it is
  several hundred KB, so it is drawn in the browser. It only draws as wide as
  the visitor's screen.
- The SVG is memoised. Scroll phase and theme changes only touch the wrapper.
- Scroll phases (`currentPhase`): `intro` (top of page, upper half peeking),
  `hidden` (scrolled away), `end` (past the last project, fully up).

## Daisy

The profile picture's script calls `findCollageDaisy()` and, if it gets one,
`createBlowDaisy()`. The link between the two components is the DOM:

- `FooterGrass` renders each daisy as `<g data-daisy="{...}">` with its head
  shapes marked `data-head`.
- `findCollageDaisy` picks one whose head is fully on screen. If there is
  none (strip not drawn yet, or scrolled away) the profile picture just opens
  its mouth and tries again on its next cycle.
- The flying daisy is a redrawn copy with separate petals, placed exactly over
  the original, which is then hidden. Each daisy is used once per page load.
- It lives in a fixed full-window layer on `document.body`, because the
  picture's frame clips its contents and the petals need to leave it.

## Header character

- Someone behind the header's border, peeking over it: the top of a head,
  two eyes, and two hands on the line. No body is drawn. It is also the home
  link.
- The head (`FACE`, `HAIR`, eyes, brows) is traced from a reference drawing
  of the profile picture, so it is deliberately not symmetric. Hair is drawn
  last, over the face. `HEAD_TOP` is where the butterfly lands.
- Behaviour: scrolling makes it duck (`PEEK.ducked`). When the page stops it
  rises to eye level (`PEEK.eyes`) and looks left and right for `WARY_MS`,
  then comes up (`PEEK.up`). Pointing at it stretches it up (`PEEK.hover`).
  Eyes follow a mouse pointer, otherwise rest looking down at the page.
- One rAF loop in `HeaderCharacter.tsx`, running only while the figure is
  visible, eases `peek` and the gaze and writes `--peek-y`, `--gaze-x` and
  `--gaze-y` on the link. Ducking is fast (`DUCK_RATE`), rising slow
  (`RISE_RATE`). No React state.
- Theme button: `Header` calls `rollRef.current()` on click. If the figure
  is showing and free, `rollToButton` ducks, adds `is-trick` (clip off,
  hands hidden), rolls the svg along the line with the Web Animations API,
  and calls `onBonk` (the theme toggle) when it hits the button; then
  `is-away` while it sinks, and `goHome`. If it returns false the header
  toggles the theme itself. The keyboard shortcut always toggles directly.
- Clicking the figure (home page only; elsewhere and for modified clicks it
  is a plain link): `hopToArch` smooth-scrolls to the bottom, waits for the
  footer strip to be up, picks the highest on-screen arch
  (`.footer-grass g[data-arch]`, set from `Plant.arch` in `footerPlants.ts`)
  and jumps down onto it. `is-sprawled` unfolds `Body` (torso, arms, legs)
  from under the head. The jump is a thrown arc (`jumpTo`) stepped in the
  loop; the body moves between `POSES` (crouch, air, sit) on springs
  (`SPRINGS`), with a kick to the squash and head-bob springs at take-off
  and landing, so limbs trail and settle by themselves. It sits there (`trick === 'sitting'`) until
  the page is `ARCH_LEAVE_PX` from the bottom, the window resizes, or it is
  clicked again, then `leaveArch` jumps it off the bottom of the window and `goHome` brings it
  back behind the line. Both tricks are skipped under reduced motion.
- End of the page: within `BUTTERFLY_CALL_PX` of the bottom,
  `callButterfly` (`headerButterfly.ts`) copies `.footer-grass .butterfly`
  into a fixed layer, hides the original, and flies the copy to the top of
  the head. The figure stays up and its eyes track it. After
  `BUTTERFLY_STAY_MS` on the head, or more than `BUTTERFLY_LEAVE_PX` from
  the bottom, or on a click, it flies home and the
  original is shown again. One visit per trip to the bottom. The copy holds the strip's colours by value, so
  `recolour()` runs on theme change. Skipped under reduced motion.
- The head is clipped at the line (`hc-above-line`); the hands are outside
  the clip so they stay on the line.
- The `hc-rough` filter (turbulence + displacement) gives the line a slight
  wobble; the loop cycles its seed every `BOIL_MS` so the line "boils" like
  hand-drawn animation. Lower the filter's `scale` for a steadier line.
- Drawn in a 34x34 box, line at y=30. `--u` (px per drawing unit) sets size.
- Reduced motion: stays up, no ducking, boil or blink.

## Debugging

- Nothing animates: check that every frame image loaded - the script waits for
  all of them (`handleFrameSettled`).
- Daisy never appears: confirm `.footer-grass g[data-daisy]` exists and that
  one is fully inside the window while the page is scrolled to the top.
- To watch the sequence repeatedly, lower `DAISY_STARTS_AT` and `DAISY_EVERY`
  in `ProfilePicture.tsx`.
