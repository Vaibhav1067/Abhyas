# Abhyās design system — "Bento · Dots · Lava · Summit · Stickers"

Replaces spec §5 ("Obsidian & Champagne"), which the user rejected on 16 Dec 2026 as looking like a generic
Claude/AI theme. Spec §5.7 (springs, haptics) and §5.8 (short, calm copy) still apply unless this file says otherwise.

The app is playful, tactile and bold: chunky colour tiles you want to poke, numbers made of dots, liquid that
fills as you eat and drink, a mountain you climb with every problem, and stickers you earn. Every screen has one
physical metaphor, and things move: subtly at rest, generously when you act.

## Two themes, two distinct looks (the user picks in Settings: Paper / Night / System)
They are separate designs with their own palettes, not one palette inverted.

### Paper (light) — colourful, printed, scrapbook
| Token | Value | Use |
|---|---|---|
| `bg` | `#F3F0E8` | Screen background (cream paper) |
| `map` | `#ECE6D6` | Summit / topo backgrounds; contour lines `#C4B594` |
| `ink` | `#111111` | Primary text, dark tiles, CTA circles |
| `ink-2` | `#4A463E` | Secondary text |
| `tile` | `#FFFFFF` | Neutral tile |
| `protein` | `#FF5A1F` (lava) on `#FFE1D3` (tile) | Fuel / protein |
| `dsa` | `#C8F169` | Code / DSA |
| `session` | `#B9A7FF` | Train / workout |
| `water` | `#3BA8FF` (liquid) on `#DDF0FF` (tile) | Water |
| `habit` | `#FFB4C8` | Rituals |
| `sticker` | `#FFE14D` | Sticker paper, highlights |
| `alert` | `#FF2D2D` | Live dot, climber dot, overdue |

### Night (dark) — black, dot-matrix, one red signal
| Token | Value | Use |
|---|---|---|
| `bg` | `#0A0A0A` | Screen background |
| `tile` | `#161616` | Tiles; `tile-hi` `#1F1F1F` pressed |
| `ink` | `#EDEDED` | Primary text; the one light "hero" tile (e.g. session) uses it as fill with `#0A0A0A` text |
| `ink-2` | `#8A8A8A` | Secondary text, labels |
| `dot-off` | `#2A2A2A` | Unlit dots |
| `alert` | `#FF2D2D` | THE accent: live dot, streak number, CTA circle, climber |
| `lava` | `#FF3B1F` | Protein liquid |
| `water` | `#3A3A3A` liquid with `#6FC3FF` surface line | Water (monochrome liquid, coloured meniscus) |
| `map` | `#0F0F0F`, contour lines `#262626`, trail `#EDEDED` | Summit |
Night uses colour sparingly: tiles stay grey, colour lives in liquids, the red signal and stickers.

All text/background pairs meet WCAG AA (4.5:1 body, 3:1 for ≥ 22 px); the contrast test covers both themes.

## Type
- **Bricolage Grotesque** — all UI and headlines. 500 for labels/body, 800 for headlines ("Today.", "28 g to go.").
- **Doto** (dot-matrix) — numbers only, 800/900. **Never below 22 px** (illegible smaller); smaller numbers use Bricolage 500 with `tabular-nums`.
- **Permanent Marker** — sticker text only. **Rubik Mono One** — cut-out sticker caps only.
- Headlines end with a full stop in the theme's accent colour ("Today." with the `.` in protein orange / alert red).
- Scale: 11 labels · 13 · 15 body · 17 · 24 · 30 headline · 40–64 Doto hero numbers. Font scaling up to 1.3×.

## Layout — bento
- Screens are a **2-column bento grid**: gap 8, tile radius 22, tile padding 11–14, side padding 14. Row unit ~84 px; hero tiles span 2 rows, action tiles span 2 columns.
- Every tile: a small label (11, 500) top-left, a big number or one verb below. One idea per tile.
- Lists (meals, sets, tasks) use dashed 2 px separators in Paper and hairline `#222` in Night.
- No shadows in Night. Paper tiles are flat; only stickers get a hard 2 px offset shadow (`2 2 0 rgba(0,0,0,.15)`).

## Signature components (`src/ui/`)
- **`BentoTile`** — the base surface: colour, span, press = spring scale 0.97 + `impactLight`. Gentle idle "breathe" (scale 1 → 1.02, 2.6 s) only on the one tile that needs action next.
- **`LavaFill`** — Skia metaball liquid inside a tile or the Fuel lamp: blur + alpha-threshold colour matrix, a sloshing surface, 2–3 blobs rising and falling. Level = progress. **Tilts with the phone** (expo-sensors accelerometer, low-pass filtered). What you log **pours in** (`pours`): a stream from above meets the surface, splashes, and the level rises under it; browsing days only finds the new level. Protein comes as **powder** (`pours="powder"`): a heaped scoop slides in, tips, is shaken empty, and the heap sinks into the lava (`drawPowder`, 1.7 s). The focus timer **drips** (`drips`), one drop a second.
- **`DotNumber`** — Doto numerals that roll like an odometer when the value changes.
- **`DotGrid`** — N dots that light up one by one (DSA 47/200, focus rounds, protein 92/120 in the widget). The newest lit dot flashes `alert` once.
- **`PaperMountain`** — the climb on Code: a mountain of stacked paper sheets that turns under a finger, leans with the phone and swings home. Every sheet climbed turns green; the climber walks the bead trail past trees and tents to the flag. "Camp 47 / Summit 200".
- **`SummitMap`** — the same mountain as a small silhouette with a waving flag, for tiles.
- **`Sticker`** — reward badges (streaks, PRs, goal met, "best yet", "review due"). Earned stickers **slap on**: scale 0 → 1.25 → 1 with a −8° tilt, a spring and `notificationSuccess`. Stickers can be paper (`sticker` yellow, Marker font) or cut-out (Rubik Mono One on a circle).
- **`LiveDot`** — 6 px `alert` dot blinking once a second next to the day label.
- **`TabBar`** — floating bento bar: Paper = `ink` pill-tile with cream icons; Night = `tile` with an `alert` dot under the active icon. Phosphor icons, weight "bold" (chunkier, matches Bricolage).
- **`Button`** — primary: `ink` circle with an arrow (→) or a full-width tile in a module colour with an 800 verb. No pill-shaped text buttons.
- **`Sheet`** — bottom sheet on `bg` with big colourful quick-add tiles ("+ 10 g", "+ 2 eggs", "+ whey").
- **`EmptyState`** — a tile with a Marker-font note ("nothing yet — add your first meal →").
- **`HoldButton`** — press and hold to finish or discard a workout: it fills with lava left to right and springs back if you let go. Replaces "are you sure?" pop-ups; TalkBack's double-tap still opens the dialog.
- **`GooSwipe`** — swipe a task right: ink stretches out of the screen edge, its neck thins, it snaps off into a round tick. The canvas exists only while a row is being swiped.
- **`Receipt`** (`features/train`) — the end of a workout: a till receipt feeds out of a dark slot, dashed rules, torn edge, total in Doto, "new best" stickers slapped on. Prints once, right after finishing. Tokens `receipt`, `onReceipt`, `onReceipt2`: light paper in both themes.
- **`RestBar`** (`features/train`) — the rest between sets as a tile of lava that drains, with the next set named on it.
- **`Ruler`** — a ruler dragged under a fixed needle: one mark = one step = one tick in the hand, a flick carries on, letting go saves. The number is drawn by its owner. In the live workout every number has one beside it, and **`BarLoad`** puts the plates on the bar as you drag.
- **`Poster`** — one lower-case word as large as its tile allows, cut by the bottom edge. For the name of today's workout; at most one per screen, on a tile that clips.
- **`WorkoutTrack`** (`features/train`) — the whole workout as a lava rail to a chequered flag; Mochi hops on with every set logged.
- **`WeekTrail`** (`features/train`) — the week as stops on a trail: solid between two done days, dotted otherwise.
- **`MuscleTile`** (`features/train`) — the body in dots, turning on its stand with a beating heart. Worked muscles glow and cool over three and a half days; the words name the rested ones. Drag to turn it, tap a muscle for its week. The only glow in the app: it means heat.
- **`DotSky`** (`features/today`) — the real sky behind the header in dots: sun and moon where they are now (moon phase, sunrise and sunset of the place), clouds, rain or snow from the weather. Printed dots on Paper, lit ones on Night. Drag sideways to run through the day. The dots thin out around the words.
- **`DotFire`** (`features/today`) — the streak as a dot-matrix fire: embers at 0, a little higher every day, a blaze from 30. A tap is a gust. Flames bend away from the label.
- **`RitualMarbles`** (`features/today`) — today's habits as marbles in their tile. They roll to the side the phone leans to; one that is done fills with its colour and hops, at the last one they all do.
- **`BriefLine`** (`features/today`) — the brief as a sentence whose open items are chips in their tile's colour.

## Logo — "Raise the bar" (app icon, start of the app)
The user found Mochi childish as a logo (23 Dec 2026). The mark is the **ā** of Abhyās: a heavy round a under the bar
you keep raising. Lava a (`#FF5A1F`), cream bar on Night black; on cream the bar is ink; one colour when themed.
Two shapes, no face, no gradient, no outline. Geometry: `src/ui/logo.ts` (256 grid), `scripts/make-assets.py` draws the icons.
**Start (`LaunchIntro`, 1.7 s, cold start from the launcher only):** the a falls in and squashes, the bar lands on it and
is raised, then the camera flies through the hole of the a into the app. A widget or link skips it; reduce motion too.
The native splash is an empty plate in the same colour.

## Mascot — Mochi (companion inside the app)
Picked by the user on 16 Dec 2026 (replaces spec §10.2's line-art Mochi). A round protein-lava blob (`#FF5A1F`)
with two rounded-rectangle pixel eyes (ink), pink blush (`#FFB4C8`), a small smile, a short fat drip and one
falling droplet at the lower right. Geometry: `src/domain/mochiArt.ts` (120-unit box).
Companion poses (Today footer, widget) keep the same body and only change the face/props: sleepy (one eye),
content with a tiny bowl, flexing, tiny laptop, sparkle, blanket on rest days, chai cup at 9 pm, crown at 30 days.
Mochi also floats in the two-row water tile (`LavaFill`'s `float`), behind the liquid so the surface cuts through.
Mochi is never sad or guilt-tripping.

## Motion & haptics
- Springs everywhere (damping ~14, stiffness ~160 — a touch bouncier than before). Liquids and the climber use their own slower springs.
- Idle motion is subtle and continuous (lava blobs, contour drift, live dot). Action motion is generous (pour, climb, slap).
- Haptics (`services/haptics.ts`; on Android the phone's own crisp effects, not Expo's 50 ms buzz): `selection` for stepper, ruler and tabs · `tap` for tile presses · `thud` for a set logged or a hold completed · `pour` · `success` for a sticker or goal · `record` (knock, knock, cheer) for a new best · `go` (ready, steady, go) when rest is over · `charge` winds up over a press and hold and stops if you let go.
- **Reduce motion**: freeze idle motion, keep state changes as quick cross-fades, no tilt.

### Live visuals stay cheap
- One accelerometer for the whole app: `useTilt` (−1…1, sprung) for things that lean, `useGravity` for things that roll.
- Idle motion runs only on the screen in front, on a quantised clock (`useIdleClock` → 12–30 fps). Slow things look the same at half the frames.
- Android draws without multisampling: big smooth outlines are rasterised on the CPU. Per frame use a shader (dots over a whole area), points, circles, triangles or prebuilt shapes that only move.
- `src/ui/skia.test.ts` draws them with real Skia. A new shader or shape gets a line there.

## Voice
Short and friendly, sentence case, no hype and no emoji in the UI. Stickers may be a little cheeky and lower-case
("on fire", "best yet", "3 week club"). Everything else follows spec §5.8 ("28 g to go.", "Rest day.").

## Calm (23 Dec 2026)
The user found the app cluttered. One hero and one main action per screen; nothing is said twice; numbers that ask for
nothing move into a sheet; what is used once a week sits in a plain list or behind three dots. Remove or merge before adding.

## Banned
- Generic AI looks: purple/blue gradient washes, glassmorphism, neon glow, the old warm-black + champagne + serif look.
- A grid of identical cards each with an icon and a number (bento tiles differ in size, colour and content).
- Default system fonts, emoji in UI chrome, confetti, stock illustrations.
- Doto below 22 px; more than one breathing tile per screen.

## Per-module metaphors
- **Today** — the sky with the one thing to do next, then the bento board: protein lava tile (hero), DSA mini-summit tile, streak tile with its fire, session action tile, water lava tile, ritual marbles. A section with nothing to say gives up its place.
- **Fuel** — the day as the headline, two tall containers (protein, water) that open their own sheet, four one-tap adds, one Add food button, the meals eaten.
- **Code** — the paper mountain with a "review due" sticker, one line for the pace, Log a problem; the rest is a plain list, the statistics open in a sheet.
- **Train** — one session tile (Change opens swap, move, rest, skip), the week as a trail, the muscle body, then a plain list. In a workout only the current set is coloured; what an exercise can do is behind its three dots. PRs earn stickers.
- **Plan** — a month on a spiral binding: every past day is a 2 × 2 mini bento of what it was made of (workout, protein, DSA, habits, always in the same corner), exams and deadlines are tilted ink stickers. A sideways swipe rolls the page up over the wire (`features/calendar`). Under it the picked day, today's habits as dot rows, focus.
- **Widgets** — the same tiles at home-screen size (lava protein, dot grid, summit, sticker streak).
