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
- **`LavaFill`** — Skia metaball liquid inside a tile or the Fuel lamp: blur + alpha-threshold colour matrix, a sloshing surface, 2–3 blobs rising and falling. Level = progress. **Tilts with the phone** (expo-sensors accelerometer, low-pass filtered). Pours up with a spring when you log food/water.
- **`DotNumber`** — Doto numerals that roll like an odometer when the value changes.
- **`DotGrid`** — N dots that light up one by one (rituals 4/8, DSA 47/200, protein 92/120 in the widget). The newest lit dot flashes `alert` once.
- **`SummitMap`** — Skia topo contours that drift slowly, a dotted trail from base to summit, and a red climber dot that springs to the current camp when a problem is logged. "Camp 47 / Summit 200".
- **`Sticker`** — reward badges (streaks, PRs, goal met, "best yet", "review due"). Earned stickers **slap on**: scale 0 → 1.25 → 1 with a −8° tilt, a spring and `notificationSuccess`. Stickers can be paper (`sticker` yellow, Marker font) or cut-out (Rubik Mono One on a circle).
- **`LiveDot`** — 6 px `alert` dot blinking once a second next to the day label.
- **`TabBar`** — floating bento bar: Paper = `ink` pill-tile with cream icons; Night = `tile` with an `alert` dot under the active icon. Phosphor icons, weight "bold" (chunkier, matches Bricolage).
- **`Button`** — primary: `ink` circle with an arrow (→) or a full-width tile in a module colour with an 800 verb. No pill-shaped text buttons.
- **`Sheet`** — bottom sheet on `bg` with big colourful quick-add tiles ("+ 10 g", "+ 2 eggs", "+ whey").
- **`EmptyState`** — a tile with a Marker-font note ("nothing yet — add your first meal →").

## Mascot — Mochi (app icon, splash, companion)
Picked by the user on 16 Dec 2026 (replaces spec §10.2's line-art Mochi). A round protein-lava blob (`#FF5A1F`)
with two rounded-rectangle pixel eyes (ink), pink blush (`#FFB4C8`), a small smile, a short fat drip and one
falling droplet at the lower right. Geometry lives in `scripts/make-assets.py` (120-unit box); the app icon is
Mochi on Night black, the themed icon is its silhouette with the face cut out.
Companion poses (Today footer, widget) keep the same body and only change the face/props: sleepy (one eye),
content with a tiny bowl, flexing, tiny laptop, sparkle, blanket on rest days, chai cup at 9 pm, crown at 30 days.
Mochi is never sad or guilt-tripping.

## Motion & haptics
- Springs everywhere (damping ~14, stiffness ~160 — a touch bouncier than before). Liquids and the climber use their own slower springs.
- Idle motion is subtle and continuous (lava blobs, contour drift, live dot). Action motion is generous (pour, climb, slap).
- Haptics: `selection` for stepper/tabs, `impactLight` for tile presses, `impactMedium` for a pour, `notificationSuccess` for a sticker/goal/PR.
- **Reduce motion**: freeze idle motion, keep state changes as quick cross-fades, no tilt.

## Voice
Short and friendly, sentence case, no hype and no emoji in the UI. Stickers may be a little cheeky and lower-case
("on fire", "best yet", "3 week club"). Everything else follows spec §5.8 ("28 g to go.", "Rest day.").

## Banned
- Generic AI looks: purple/blue gradient washes, glassmorphism, neon glow, the old warm-black + champagne + serif look.
- A grid of identical cards each with an icon and a number (bento tiles differ in size, colour and content).
- Default system fonts, emoji in UI chrome, confetti, stock illustrations.
- Doto below 22 px; more than one breathing tile per screen.

## Per-module metaphors
- **Today** — the bento board: protein lava tile (hero), DSA mini-summit tile, streak tile with sticker, session action tile, water lava tile, rituals dot tile.
- **Fuel** — a full lava lamp as the hero, quick-add tiles beside it, meals below.
- **Code** — the full Summit map; pace / today / days-left tiles at the bottom; "review due" sticker.
- **Train** — the session tile becomes the live workout; PRs earn stickers; the week as 7 bento tiles.
- **Plan** — habits as dot rows; deadlines as tiles that count down in Doto.
- **Widgets** — the same tiles at home-screen size (lava protein, dot grid, summit, sticker streak).
