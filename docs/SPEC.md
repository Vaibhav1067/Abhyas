# BUILD PROMPT — "Abhyās": a personal life-OS mobile app (Gym · Protein · DSA · Habits · Deadlines)

> Paste this whole file into Claude Code inside an empty project folder.
> The app is called **Abhyās** (अभ्यास, Sanskrit for "steady practice"). Keep the name in ONE constant (`src/config/app.ts` → `APP_NAME = "Abhyās"`) and in `app.json`.
> - Display name (launcher, splash, widgets): **Abhyās** — with the macron ā. Check it renders correctly in Fraunces and Geist; if a font lacks the glyph, fall back so it never shows a box.
> - ASCII identifiers (where special characters are not allowed): slug `abhyas`, scheme `abhyas`, Android package `com.vaibhav.abhyas`, iOS bundle id `com.vaibhav.abhyas`, repo name `abhyas`.
> - Optional: show "अभ्यास" in small Devanagari under the wordmark on the splash and in Settings → About (use Noto Serif Devanagari).

---

## 0. Your role and how to work

You are a senior mobile engineer and product designer. Build a **production-quality, offline-first mobile app** for one user (me) that replaces several apps: a gym logger, a protein tracker, a LeetCode/DSA progress tracker, a habit tracker and a deadline/task planner, all shown on one beautiful "Today" dashboard.

Rules for how you work:

1. **Plan first.** Before writing code, read this whole document, then reply with a short implementation plan (folders, schema, milestones) and any open questions. Wait for my "go" before Milestone 1.
2. **Build in milestones** (Section 14). At the end of each milestone: the app must run, type-check (`tsc --noEmit`) and lint cleanly, tests must pass, and you make **one git commit** with a clear message. Then summarise what was done and what I should test on my phone.
3. **Check versions before installing.** Do not trust remembered version numbers. Use the current stable Expo SDK and run `npx expo install <pkg>` so versions match the SDK. If a library below is deprecated or unmaintained, pick the current recommended alternative and tell me why.
4. **Never invent data.** Food protein values must come from a reliable source (Indian Food Composition Tables (IFCT 2017) or USDA FoodData Central). Mark every seeded value as approximate, with its source, in the seed file.
5. **Git rules:** do **not** add yourself (Claude) as a co-author in commit messages, and **never** add Claude or any bot as a GitHub collaborator when pushing. Commits are authored by me only.
6. Keep the code readable for a student who is still learning: small files, clear names, short comments explaining *why*, not *what*.
7. If something in this spec conflicts or is technically unwise, say so and propose a better option instead of silently ignoring it.

---

## 0.5 Model & effort plan — switch automatically with subagents

You (the main session) cannot run `/model` or `/effort` on yourself. So **switch models and effort automatically by delegating each phase to a subagent** whose frontmatter fixes its model and effort. The main session only coordinates: it plans, hands each milestone to the right subagent, checks the result and talks to me.

**Before Milestone 1, create these files in `.claude/agents/`** (with exactly this frontmatter; write a short, specific system prompt for each that points it at this spec and `CLAUDE.md`):

| File | `model` | `effort` | Used for |
|---|---|---|---|
| `abhyas-architect.md` | `opus` | `high` | Milestone 0 plan details, DB schema & migrations, any change to the data model or folder structure |
| `abhyas-designer.md` | `opus` | `high` | Milestone 1 (design system, Dial, Odometer, TabBar, gallery, Today mock), and every later screen's visual polish pass |
| `abhyas-builder.md` | `opus` | `medium` | Milestones 2–7: feature work (Fuel, Train/My Split, Code, Plan, Today, Insights, Settings) |
| `abhyas-native.md` | `opus` | `high` | Milestone 8: Android widgets, Mochi, notifications edge cases, EAS/Gradle/dev-client builds, the APK |
| `abhyas-reviewer.md` | `opus` | `high` | Read-only (`tools: Read, Grep, Glob, Bash`): reviews each milestone against this spec and Section 5 design rules **before** its commit; reports problems, does not fix them |
| `abhyas-debugger.md` | `opus` | `xhigh` | Only for a bug that 2 attempts by another agent failed to fix: find the root cause first, explain it, then fix. Do **not** use any `fable` model — I don't have access to it |
| `abhyas-tweaker.md` | `sonnet` | `low` | Tiny edits: a colour, a string, a spacing value, a rename |

Example frontmatter:
```yaml
---
name: abhyas-builder
description: Builds Abhyās feature milestones 2–7 from the spec in CLAUDE.md and docs/SPEC.md.
model: opus
effort: medium
---
```

**Workflow per milestone:**
1. Main session: re-read `CLAUDE.md`, pick the subagent from the table, and give it a focused brief (the milestone's sections of the spec, the files to touch and the definition of done).
2. The subagent implements, runs typecheck/lint/tests and reports back.
3. `abhyas-reviewer` reviews; the original subagent fixes anything it found.
4. Main session commits, updates the progress checklist in `CLAUDE.md`, and tells me what to test on my phone and which agent/effort was used.
5. Never use the `fable` model anywhere in this project (no access). Use only `opus` and `sonnet`.
6. Tell me: "Milestone N done — good moment to run `/clear`." (Clearing keeps all files, so the next session continues from `CLAUDE.md`.)

**Also in Milestone 0:**
- Save this whole prompt as `docs/SPEC.md` in the repo.
- Create `CLAUDE.md` with: a short project summary, the stack, the design rules from Section 5.0 (the banned list) and 5.2–5.4 (tokens and fonts), the git rules from Section 0, the subagent table above, and a **milestone checklist** you tick off as you go. Keep it under ~200 lines; point to `docs/SPEC.md` for details.

Note for me (the user): run the main session with `claude --model opus --effort medium`, and don't set the `CLAUDE_CODE_EFFORT_LEVEL` environment variable, because it would override the subagents' effort levels.

---

## 1. About the user (design for this person)

- Engineering student in India (SRM, Chennai). Busy with semester exams, internships, hackathons and placement prep.
- **Goal 1 — DSA:** solve **200 LeetCode problems in Java** before the 7th semester starts (~May 2027). Also prepare aptitude, SQL and core CS (OS, DBMS, CN, OOP) for campus placements.
- **Goal 2 — Fitness:** go to the gym regularly, get stronger, and hit a **daily protein target**. Mostly Indian vegetarian and non-vegetarian food (eggs, paneer, dal, chicken, soya chunks, curd, milk, whey, chana, rajma, tofu…).
- **Goal 3 — Not feeling overwhelmed:** see everything in one calm place, with small daily targets instead of huge goals.
- Uses an **Android phone** mainly (iOS support is a nice-to-have, do not break it).
- Measurement units: **kg, grams, ml, km**. Currency ₹ if ever needed. Timezone Asia/Kolkata. Date format DD MMM YYYY. Week starts Monday.

---

## 2. Product principles

1. **One glance, one tap.** The Today screen answers "what do I need to do today, and how am I doing?" in under 3 seconds. The most common actions (add protein, tick a habit, log a LeetCode problem, start a workout) take **≤ 2 taps**.
2. **Small daily targets from big goals.** Always convert long goals into today's number (for example "200 problems by 1 May → 1.6 problems/day → solve 2 today").
3. **Calm, not guilt.** Missing a day is shown neutrally. Streaks have **"freeze" days** (2 per month) so one bad day doesn't reset everything. No red shaming.
4. **Offline-first and private.** All data lives on the device in SQLite. No account, no login, no server. Export/import a backup file.
5. **Fast.** Cold start under 2 s on a mid-range Android phone. Every list is virtualised. No spinners for local data.
6. **Premium, not generic.** It must feel like a luxury object (Section 5): restrained colour, beautiful type, precise dials, spring motion and tuned haptics. Every screen is designed, not templated.

---

## 3. Tech stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | **React Native + Expo** (latest stable SDK), **TypeScript strict** | Cross-platform; runs on my phone through a development build |
| Navigation | **Expo Router** (file-based) | Bottom tabs + stacks + modals/bottom sheets |
| Local database | **expo-sqlite** + **Drizzle ORM** (with drizzle-kit migrations) | Typed schema, versioned migrations |
| State | **Zustand** for UI/session state; DB is the source of truth. Use Drizzle live queries (`useLiveQuery`) or a thin hook layer so screens update when data changes | No Redux |
| Styling | **NativeWind** (Tailwind for RN) **or** a small typed theme + `StyleSheet` — pick one and use only that | All colours, spacing and radii come from theme tokens (Section 5) |
| Animation | **react-native-reanimated** + **react-native-gesture-handler** | Rings, swipe actions, sheet gestures |
| Charts | **victory-native** (Skia-based) or **react-native-gifted-charts** — pick the better-maintained one at build time | Line, bar, heatmap and ring charts |
| Icons | **phosphor-react-native** (weight "light") | One icon family only |
| Fonts | **expo-font** + `@expo-google-fonts`: **Fraunces** (display serif), **Geist** (UI), **Geist Mono** (labels/data) | See 5.4 |
| Drawing | **@shopify/react-native-skia** | Dials, tick bezels, shimmer, charts |
| Blur | **expo-blur** | Tab bar and sheet backdrops |
| Bottom sheets | **@gorhom/bottom-sheet** | Quick-add flows |
| Notifications | **expo-notifications** (local, scheduled) | No push server |
| Haptics | **expo-haptics** | |
| Dates | **date-fns** (+ date-fns-tz) | Keep all dates as local ISO dates `YYYY-MM-DD` for "day" keys |
| Forms/validation | **react-hook-form** + **zod** | Zod schemas shared with DB inserts |
| Android home-screen widget | **react-native-android-widget** (needs a dev build, not Expo Go) | Milestone 8 |
| Backup | **expo-file-system** + **expo-sharing** + **expo-document-picker** | JSON export/import |
| Testing | **Jest** + **@testing-library/react-native** | Unit-test all calculation logic |
| Quality | ESLint + Prettier + `tsc --noEmit` scripts | |
| Builds | **EAS Build** (`development` and `preview` APK profiles) | So I can install the APK directly |

Optional/online extras (must work fine with no internet):
- **Weather** on the Today screen through **Open-Meteo** (free, no API key). Cache the last result. Turn off in Settings.
- **LeetCode auto-sync** (Section 7.4). Optional and clearly labelled "unofficial, may break".

---

## 4. Information architecture & navigation

Custom floating tab bar (5 tabs, see `TabBar` in 5.6):

1. **Today** (`home`) — the dashboard
2. **Train** (`dumbbell`) — gym
3. **Fuel** (`utensils`) — protein, food and water
4. **Code** (`code-2`) — LeetCode/DSA and placement prep
5. **Plan** (`calendar-check`) — habits, tasks, deadlines, focus timer

Global:
- A **floating "+" quick-add button** on Today (and optionally on all tabs) opens a bottom sheet with: Add protein · Log problem · Start workout · Add task · Tick habit · Add water.
- **Settings** opens from a gear icon in the Today header.
- **Insights / Weekly Review** opens from the Today header (chart icon) and from a Sunday notification.

Route sketch (Expo Router):
```
app/
  _layout.tsx                 // providers: DB, theme, gesture, bottom-sheet, fonts
  onboarding/                 // first-run flow (stack)
  (tabs)/
    _layout.tsx
    index.tsx                 // Today
    train/index.tsx, train/workout/[id].tsx, train/exercise/[id].tsx, train/history.tsx, train/templates.tsx
    fuel/index.tsx, fuel/foods.tsx, fuel/food/[id].tsx, fuel/history.tsx
    code/index.tsx, code/problem/[id].tsx, code/topics.tsx, code/revisit.tsx, code/prep.tsx
    plan/index.tsx, plan/habits.tsx, plan/habit/[id].tsx, plan/tasks.tsx, plan/focus.tsx
  insights.tsx
  settings/index.tsx, settings/goals.tsx, settings/notifications.tsx, settings/backup.tsx
```

---

## 5. Visual design system — "Obsidian & Champagne"

> **Superseded on 16 Dec 2026 by `docs/DESIGN.md`** ("Bento · Dots · Lava · Summit · Stickers"). Kept for history; follow DESIGN.md.

### 5.0 Read this first: what this app must NOT look like
This app must feel like a **premium, hand-machined object**, like a luxury watch dial or a well-printed book. It must not look like a generic AI-generated dashboard. These things are **banned**:

- Purple/blue/indigo gradients, neon glows, "cyberpunk" accents, rainbow module colours
- Glassmorphism on everything, big drop shadows, Material ripples, default system fonts
- A grid of equal-size rounded cards, each with an icon top-left and a number (the "SaaS admin template" look)
- Emoji in the UI chrome, confetti, colourful cartoon illustrations, stock empty-state art (the one allowed exception is the minimal line-art companion "Mochi", Section 10.2)
- Pill-shaped everything, oversaturated success-green and error-red
- Hype microcopy ("Great job!!! 🎉", "Let's crush it!")

If a screen starts looking like a template, stop and redesign it with fewer elements, more space and better type.

### 5.1 Mood & references
- **Chronograph watch dial:** thin precise rings with tick marks, small sub-dials, engraved-looking labels.
- **Editorial print:** large serif headlines, a calm hierarchy, generous margins (think Aesop, Kinfolk, a Leica catalogue).
- **Instrument panels / Teenage Engineering:** small uppercase monospace labels, exact alignment, nothing decorative without a job.
- **Craft of Things 3 and Linear:** perfect spacing, buttery motion, every interaction considered.

The feeling: **quiet, warm, expensive, focused.** Dark warm black, bone-white type and one metal accent: **champagne gold**.

### 5.2 Colour — dark theme "Obsidian" (default)

Use restraint: **most of every screen is ink + bone + champagne.** Module tones are muted, desaturated "material" colours. Use them only as thin ring strokes, 2 px markers and small labels, **never as big filled areas**.

| Token | Value | Use |
|---|---|---|
| `ink-0` | `#0A0908` | App background (warm black, not blue-black) |
| `ink-1` | `#121110` | Cards / grouped surfaces |
| `ink-2` | `#1A1816` | Raised surfaces, sheets |
| `ink-3` | `#23201D` | Inputs, pressed state |
| `hairline` | `rgba(237,230,218,0.08)` | 1 px borders and separators |
| `hairline-strong` | `rgba(237,230,218,0.14)` | Focused inputs, active outlines |
| `edge-highlight` | `rgba(255,248,235,0.05)` | 1 px **top** inner highlight on cards (the "machined edge") |
| `bone` | `#EDE6DA` | Primary text |
| `bone-2` | `#A39B8E` | Secondary text |
| `bone-3` | `#6B645A` | Meta text, ticks, disabled (≥ 3:1, only for large or non-essential text) |
| `champagne` | `#C9A86A` | THE accent: progress strokes, active states, key numbers, primary button |
| `champagne-hi` | `#E3C78D` | Highlights, the shimmer, pressed primary |
| `champagne-lo` | `#8C7244` | Ring tracks, subtle fills |
| `champagne-wash` | `rgba(201,168,106,0.10)` | Tinted backgrounds (selected chip, today marker) |
| `ember` (Train) | `#D0694A` | Gym tone |
| `sage` (Fuel) | `#93AE8A` | Protein/food tone |
| `mist` (Water) | `#8FB3C2` | Water tone |
| `slate` (Code) | `#9AA6C8` | DSA tone |
| `clay` (Habits) | `#C49A8F` | Habits tone |
| `oxblood` (Deadlines / overdue) | `#B5544C` | Deadlines; overdue text only, never big red blocks |
| Difficulty | Easy `#93AE8A` · Medium `#C9A86A` · Hard `#C2675A` | Muted versions, shown as a small dot + label |

"Done" is shown with a **champagne check**, not green. "Destructive" uses oxblood text on `ink-2`, not a red button.

**Atmosphere layers** (subtle, this is what makes it feel rich):
- A static **film-grain/noise texture** tile over the background at 3–4 % opacity (ship a 256×256 PNG; turn it off when reduce-transparency is on).
- A very faint warm **radial light** at the top of the Today screen: champagne at ~6 % opacity fading to transparent over ~420 px, like lamp light on a desk.
- Cards: `ink-1` fill + 1 px `hairline` border + 1 px `edge-highlight` on the top edge only. **No drop shadows** in dark mode.

### 5.3 Colour — light theme "Bone & Ink"
Like heavy cotton paper and printer's ink: `paper-0 #F4EFE6` background, `paper-1 #FBF8F2` cards, `paper-2 #FFFFFF` raised, text `#1A1714` / `#5C554B` / `#8A8276`, accent **deep gold `#8C6A2F`** (passes contrast on paper), hairline `rgba(26,23,20,0.10)`, and module tones darkened ~25 % for contrast. In light mode, cards may use one very soft shadow (`0 1 2 rgba(26,23,20,0.06)`). Keep the grain at 2 %.

Every text/background pair must meet **WCAG AA** (4.5:1 body, 3:1 large text and icons). Add a test that checks every token pair used for text.

### 5.4 Typography — the most important part of the premium feel
Three families, all from Google Fonts through `@expo-google-fonts/*`:

1. **Fraunces** (variable serif) — display: hero numbers, screen titles, the date, celebratory moments. Use a high optical size and light weight (300–400) for large sizes, with the "soft" axis around 50 if available. Use the *italic* for emotional moments ("Goal met.", "Rest day.").
2. **Geist** (Sans) — all UI text, 400/500/600.
3. **Geist Mono** — small **UPPERCASE labels** with wide tracking (letter-spacing ~1.2, size 11), units ("G", "KG", "MIN"), timestamps, chart axes. This creates the "instrument panel" detail.

Rules:
- Hero numbers are huge and calm: e.g. **"92"** in Fraunces 56–72, with the unit "/ 120 G" in Geist Mono 12 in `bone-2` next to it on the baseline.
- Numbers that change live (timers, counters, set inputs) use `fontVariant: ['tabular-nums']` so they don't jiggle.
- Scale: 11 (mono labels) / 13 / 15 (body) / 17 / 22 / 28 (screen titles, serif) / 40 / 56–72 (hero, serif).
- Never bold a serif headline above 500. Hierarchy comes from size and colour, not weight.
- Respect system font scaling up to 1.3×.

### 5.5 Layout, shape & spacing
- **Editorial, not grid.** Screens have one clear hero, then supporting content with varied sizes. Use hairline-separated **lists** for most content and save cards for groups that really belong together.
- 4-pt grid; screen side padding **20**; vertical rhythm between sections **32–40** (be generous; empty space is part of the luxury).
- Radius: hero blocks **28**, cards **20**, inputs/buttons **14**, chips **10** (not full pills). On iOS use `borderCurve: 'continuous'` for squircle corners.
- Alignment: numbers right-aligned in lists; labels and values share baselines.

### 5.6 Signature components (build these with care in `src/ui/`)
- **`Dial`** — the signature element, drawn with **@shopify/react-native-skia**. A thin 2 px track in `champagne-lo` at 25 % opacity, an outer bezel of **60 tick marks** (every 5th tick longer) in `bone-3`, and the progress arc in the module tone or champagne, with a very slight angular gradient (lighter at the leading end) and a small glowing cap dot at the tip. Centre: the value in Fraunces and the label in Geist Mono caps. Sizes: hero (200 px), sub-dial (72 px, like a watch's small seconds dial).
- **`Odometer`** — digits roll vertically when a number changes (spring).
- **`MonoLabel`** — the uppercase tracked label used everywhere above values.
- **`HairlineList` / `Row`** — 56 px rows, hairline separators inset 20 px, swipe actions revealing an ink-3 panel with a champagne icon.
- **`Stepper`** — − value + with a precise "detent" haptic tick on every step (like turning a watch crown); long-press accelerates.
- **`Sheet`** — bottom sheet on `ink-2` with a blurred, dimmed backdrop (`expo-blur`), a small grabber and a serif title.
- **`TabBar`** (custom) — floating 20 px above the bottom, `ink-1` at 85 % + blur, hairline border, 5 icons only. The active icon is bone-coloured, with a 4 px champagne dot under it and its label fading in. Others are `bone-3`.
- **`Button`** — primary: champagne fill, ink text, 14 radius, 52 px tall, a subtle top highlight. Secondary: hairline outline. Ghost: text only in champagne.
- **`Heatmap`** — 10 px squares, radius 2, gap 3, five steps of champagne opacity (0 → 100 %); today outlined in `bone`.
- **`Charts`** — 1.5 px champagne lines, hairline gridlines (horizontal only), axis labels in Geist Mono `bone-3`, no chart borders, no legends unless needed, and a scrub interaction that shows a vertical hairline + value in Fraunces.
- **`EmptyState`** — typographic only: a serif italic line ("Nothing logged yet.") + one mono-caps action ("ADD FIRST MEAL →"). No illustrations.
- **Icons:** **phosphor-react-native**, weight **"light"**, 20–22 px, `bone-2`; active `bone`. One icon family only. Habits pick from a curated set of ~40 Phosphor icons instead of emoji, so everything stays monochrome and consistent.

### 5.7 Motion & haptics (what makes it feel expensive in the hand)
- Use **springs, not linear tweens** (Reanimated, e.g. damping ~18, stiffness ~180). Nothing bounces cartoonishly.
- Dials sweep to new values; numbers roll (Odometer); list rows ease in with a 20 ms stagger on first load only.
- **Shared-element transition:** tapping a sub-dial on Today morphs it into the hero dial of that module's screen.
- **Goal met:** the ring closes, a single champagne **shimmer** travels once around the bezel ticks (~900 ms), a success haptic fires, and a serif italic "Goal met." fades in under the number. That's all — no confetti.
- Haptics vocabulary: `selection` for stepper detents and tab changes, `impactLight` for ticks, `notificationSuccess` for goals and PRs, and nothing on scroll.
- Press states: scale to 0.98 + a slightly lighter surface, 120 ms. No ripples.
- Respect **reduce motion** (cross-fades instead of movement, no shimmer).

### 5.8 Voice & microcopy
Quiet, confident, short, like a good concierge. Sentence case. No exclamation marks, no emoji.
- "Push day. 6 exercises." · "28 g to go." · "Done for today." · "Rest day." · "New best — 62.5 kg." · "2 problems due for review." · "Due Thursday, 5 pm."

### 5.9 App icon & splash
- **Icon:** an obsidian (`#0A0908`) squircle with a thin champagne dial ring that is ~80 % closed, plus one small tick mark at the gap ("abhyās" = steady daily practice). No text. Provide an Android adaptive icon and a monochrome themed icon.
- **Splash:** `ink-0` background; the ring draws itself once (on the first JS frame) and fades into the Today screen.

### 5.10 Process: design before features
In Milestone 1, build the tokens, fonts, grain, Dial, Odometer, TabBar and the other components above. Make a **Design Gallery** screen showing all of them in both themes, plus a static mock of the Today screen with fake data. **Stop and show me screenshots** (use an emulator/simulator screenshot) before building any feature. If the Today mock doesn't feel like a luxury object yet, iterate on spacing, type sizes and contrast first.

---

## 6. Onboarding (first run, ≤ 6 short screens, skippable)

1. Welcome: name, plus a "what do you want to track?" multi-select (Gym, Protein, DSA, Habits, Deadlines). Unchecked modules are hidden everywhere.
2. **Body & protein:** body weight (kg) and protein goal. Offer a helper: "suggested goal = body weight × factor" with a factor slider (default **1.6 g/kg**, range 1.2–2.2), and show where the suggestion comes from. The user can always type their own number. Daily water goal (default 3000 ml, editable).
3. **Gym — My Split:** pick a preset split or build your own (Section 7.2.1): fixed weekdays or rotation, name each day (e.g. Mon "Chest & Triceps", Tue "Back & Biceps"), mark rest days, and optionally add exercises now (or later). The plate set at your gym (for the plate calculator) and preferred workout time (for reminders).
4. **DSA goal:** target count (default **200**), target date (default **2027-05-01**), language (default **Java**), problems already solved (number, or "sync from LeetCode username" if online).
5. **Notifications:** pick which reminders to enable (Section 9) and their times.
6. Done → Today screen with friendly empty states.

All of this can be changed later in Settings → Goals.

---

## 7. Features in detail

### 7.1 Today (dashboard) — editorial layout, not a card grid
Top to bottom (the user can hide/reorder the sections below the hero in Settings):

1. **Masthead:** the date in Fraunces 28 ("Wednesday, 16 December"), a MonoLabel line above it ("GOOD EVENING, VAIBHAV · 27° CHENNAI" — weather from Open-Meteo, optional), and a small **Day Score** sub-dial on the right. Faint warm radial light behind it.
2. **The brief:** one calm serif sentence that summarises today, generated from the data: *"Push day. 28 g of protein to go. Two problems, one review."* This is the emotional centre of the app.
3. **Vitals row:** three **sub-dials** side by side, like a chronograph: **Protein** (sage), **DSA today** (slate), **Water** (mist). Each has a value in Fraunces and a mono label. Tap → shared-element transition into that module. Long-press protein → quick-add sheet.
4. **Session:** today's workout as a single wide block: "PUSH · 6 EXERCISES · ~55 MIN" with a champagne **Begin** button. On rest days: serif italic "Rest day." and a ghost "Log a walk". If done: duration, volume and any new best in champagne.
5. **Rituals (habits):** a hairline list of today's habits with Phosphor icons and quiet tick circles; completed ones collapse into "5 done" at the bottom. The habit of the week is pinned first with a 7-tick week marker.
6. **Ahead (deadlines/tasks):** the next 3 items as rows with right-aligned mono countdowns ("2D", "TODAY 17:00"); overdue shown with oxblood text only.
7. **Practice (DSA):** "47 / 200" in Fraunces, pace line in mono ("1.6 / DAY · ON TRACK"), a thin Easy/Medium/Hard bar, and "2 due for review".
8. **Focus:** a small ghost "Begin focus" row with today's focused minutes in mono.
9. **Streaks:** a single understated mono line at the bottom, e.g. "GYM 12 · PROTEIN 9 · DSA 21 · RITUALS 6".

A floating champagne **+** (circular, 56 px, above the tab bar on the right) opens the quick-add sheet.

### 7.2 Train (gym)
**Home:** this week's calendar strip with workout days marked; a **Start workout** CTA (from template or empty); recent workouts; a "PRs this month" tile.

**Exercise library** (seeded, ~80 common exercises, editable, custom ones allowed). Fields: name, primary muscle, secondary muscles, equipment (barbell, dumbbell, machine, cable, bodyweight, band, kettlebell), type (`weight_reps`, `bodyweight_reps`, `duration`, `distance_duration`), and short notes. Searchable and filterable by muscle and equipment.

**Templates (routines):** created automatically from the chosen split (sensible default exercises, editable) plus custom templates. Each template exercise has target sets, a rep range (e.g. 8–12) and rest seconds.

**Live workout screen** (the most important screen in this tab):
- A timer for the whole session at the top.
- Exercise cards; each set is one row: set # · **previous** (last time's weight × reps shown in faint text) · weight input · reps input · ✓.
- Ticking a set starts a **rest timer** (default from the template; ±15 s buttons; local notification when rest ends, even if the app is in the background).
- Set types: warm-up, working, drop set, failure. Optional RPE (6–10).
- Add/remove/reorder exercises during the workout; add a note per exercise.
- **Progressive overload hint:** if all working sets hit the top of the rep range last time, suggest "+2.5 kg" (for upper body) or "+5 kg" (for lower body) — make the increments configurable.
- **PR detection:** heaviest weight, best estimated 1RM (Epley: `w × (1 + reps/30)`) and most reps at a given weight. Show "New best" in champagne with a success haptic when a PR happens.
- Finish → a summary (duration, total volume = Σ weight×reps, sets, PRs, muscles hit), with optional notes and a mood/energy rating (1–5).
- The workout survives the app being killed (the in-progress state is saved to the DB on every change).

**History & progress:** a list of past workouts; per-exercise charts (e1RM over time, best set, volume); a weekly volume per muscle group bar chart; a gym attendance heatmap; a **body weight log** with a 7-day moving-average line; optional body measurements (waist, chest, arm).

**Cardio/steps:** a simple manual log (type, minutes, distance). No step-counter sensor integration needed in v1. Make the code easy to add Health Connect later.

### 7.2.1 My Split — weekly split builder & day-wise logging (core gym feature)

The user decides their own weekly split. The app then knows that **"today is Back day"** and opens straight into logging that day's sets, reps and weights.

**A. Split builder (Train → My Split)**
- Start from a preset (**Push/Pull/Legs ×2, Upper/Lower, Bro split (Chest · Back · Shoulders · Arms · Legs), Arnold split, Full body ×3**) or **build from scratch**.
- Two schedule modes:
  - **Fixed weekdays** — e.g. Mon Chest & Triceps · Tue Back & Biceps · Wed Legs · Thu Shoulders · Fri Arms · Sat Legs · Sun Rest.
  - **Rotation** — a cycle that ignores weekdays (e.g. Push → Pull → Legs → Rest → repeat); the app moves to the next day only after the current one is logged or skipped. Good for people whose gym days vary.
- Each split day has: a **custom name** (e.g. "Back & Biceps"; plain text, no emoji, per the design rules), target muscle groups (shown as a small muscle map), an ordered list of exercises, and per exercise: number of sets, rep range, rest time, set type and optional notes (e.g. "slow eccentric", "seat height 4").
- Drag to reorder days and exercises. Mark any day as **Rest** or **Active recovery** (walk, stretch, cardio).
- **Supersets/circuits:** group 2–3 exercises; they alternate during logging and share one rest timer.
- **Multiple programs** (e.g. "Hypertrophy block", "Exam-week minimal 3-day") with one active at a time; switching keeps all history.
- Optional **deload week** every N weeks (auto-suggests −10 % weight and fewer sets).
- A weekly overview card shows the split as 7 small tiles (MON–SUN mono labels, day name in serif, rest days dimmed), plus the total weekly sets per muscle so the user can spot an unbalanced split ("Back 14 sets · Chest 18 · Legs 9 — legs are low").

**B. "Today is Back day" flow**
- Today screen and Train home show: **"BACK & BICEPS · 6 EXERCISES · ~60 MIN"** with **Begin**.
- Quick controls: **Swap day** (do Legs today instead; the plan adjusts), **Skip / move to tomorrow**, **Mark rest day**, **Do a different workout** (pick any day or empty session).
- Missed a fixed-weekday session? Offer once, calmly: "Missed Back on Tuesday. Do it today?"

**C. Logging sets, reps and weights (the live workout)**
- Every exercise card lists its planned sets as rows: **SET · PREVIOUS · KG · REPS · RPE (optional) · ✓**.
  - **PREVIOUS** shows exactly what was done last time on this exercise ("60 × 10"), in faint mono.
  - Weight and reps are **pre-filled from last time** (or from the overload suggestion); the user just adjusts with steppers or the number keyboard and taps ✓.
  - Weight steps default to 2.5 kg (dumbbells: 1 kg / 2 kg — configurable per exercise); support **per-side** weights for dumbbells and unilateral moves.
  - Bodyweight exercises: reps only, with optional **added weight** (+10 kg belt) or **assisted** (−20 kg).
  - Timed exercises (plank, dead hang): a stopwatch per set; cardio: minutes + distance.
- Set types: warm-up (W), working, drop set (D), failure (F), shown as a small mono letter in the set column; warm-ups are excluded from volume and PRs.
- **Add set / remove set / duplicate last set** with one tap; **add exercise** mid-workout (search the library); replace an exercise (e.g. machine taken → swap to dumbbell variant, keeping it on the same muscle).
- **Rest timer** starts on ✓, with ±15 s, skip, and a background notification.
- **Plate calculator** (tap the weight on barbell moves): shows plates per side for a 20 kg bar, using the plates the user says their gym has.
- **Warm-up generator** for the first heavy compound lift (e.g. bar × 10, 40 % × 8, 60 % × 5, 80 % × 2).
- Notes per exercise and per workout; mood/energy 1–5 at the end.
- **Quick log mode** for busy days: just the exercise and "4 × 10 @ 50 kg" typed in one line, parsed into sets.
- **Edit past workouts** and **log a workout after the fact** (forgot to log yesterday).
- **Copy last session** of this split day as the starting point.

**D. After the workout**
- A summary card in serif: duration, total sets, total volume, muscles hit, and any **New best** lifts.
- That day's tile on the weekly split overview fills champagne; the gym streak and Gym Week widget update.
- Progress per exercise and per split day: "Back day volume, last 8 sessions" chart.

### 7.3 Fuel (protein, food, water)
Protein is the hero metric. Calories, carbs and fat are **optional** — they are hidden unless enabled in Settings.

**Home:** the protein ring, the day's meals (Breakfast, Lunch, Snacks, Dinner, Post-workout) with their entries, the water tracker, and a date switcher (‹ today ›) to view/edit past days.

**Food database:**
- Seed ~60 common Indian and gym foods with **protein per serving** and per 100 g (plus optional kcal/carbs/fat), each with a **source note** (IFCT 2017 / USDA) and an "approx." flag. Include: whole egg, egg white, paneer, curd/dahi, milk (toned/full), whey scoop, soya chunks, chicken breast, chicken curry (home), fish, moong dal, toor dal, masoor dal, chana, rajma, chole, tofu, peanuts, peanut butter, almonds, oats, roti, rice, dosa, idli, sambar, upma, poha, sprouts salad, Greek yogurt, cheese slice, mutton curry, egg bhurji, paneer bhurji, etc.
- Serving units: grams, ml, pieces, bowl (katori), cup, scoop, slice — each food defines its own serving options.
- **Custom foods** and **saved meals/combos** (e.g. "Post-workout shake = whey + milk + banana").
- **Quick add:** recent and favourite foods at the top; typing "2 eggs" or "150 g paneer" parses into an entry (a simple parser is fine).
- A "**Quick protein**" option: just type grams with no food name, for when I'm eating out.

**Water:** +250/+500/custom buttons, a daily goal, and an optional reminder every N hours during waking hours.

**History:** protein per day (bar chart against a goal line), a weekly average, days the goal was hit, and the top protein sources this week.

### 7.4 Code (LeetCode / DSA + placement prep)
**Home:**
- A big progress ring `solved / target` with an Easy/Medium/Hard breakdown.
- **Pace engine:** `required/day = (target − solved) / days_left`. Show "on track / ahead by N / behind by N" compared to a linear plan line, and a burn-up chart (actual against planned).
- Today's target (`ceil(required/day)`), and a DSA streak heatmap.
- A **Revisit queue** count.

**Log a problem** (bottom sheet, fast): LeetCode number + title (optional autocomplete from a bundled list of popular problems, e.g. the Blind 75 / NeetCode 150 / Striver SDE sheet titles, with numbers and difficulty only, no problem statements), difficulty, topic tags (Array, String, Hashing, Two Pointers, Sliding Window, Stack, Binary Search, Linked List, Trees, BST, Heap, Graphs, BFS/DFS, Union-Find, Greedy, Backtracking, DP 1D, DP 2D, Tries, Intervals, Bit Manipulation, Math), **pattern used** (free text), language (default Java), status (**Solved alone / Solved with hint / Saw solution / Attempted**), time taken (minutes, or use the built-in stopwatch), a confidence 1–5, notes/key idea (Markdown), and a link (auto-built from the slug).

**Spaced repetition revisit:** problems not "solved alone", or with confidence ≤ 3, enter a revisit queue on a simple schedule (1 → 3 → 7 → 14 → 30 days). On revisit, mark "nailed it" (moves to the next interval) or "struggled" (resets). This is key for placements.

**Topic coverage:** a grid/radar of topics showing count and average confidence, highlighting weak topics ("Graphs: 2 problems, avg confidence 2.0 → practise").

**Curated sheet mode (optional):** pick a list (e.g. NeetCode 150) and see a checklist progress per topic.

**LeetCode sync (optional, online):** enter a username and fetch the public solved counts (and recent accepted submissions, if available) from LeetCode's public GraphQL endpoint. Use it only to fill counts/suggest problems to log, never overwrite manual logs. Handle failures quietly with "Couldn't sync — LeetCode may have changed their site." Put all of this behind a single `leetcodeService.ts` so it's easy to fix or remove.

**Placement prep tab** (`code/prep.tsx`): checklists with progress bars for **Aptitude** (quant, logical, verbal topics), **SQL** (joins, group by, subqueries, window functions…, with a link to practise), **Core CS** (OS, DBMS, CN, OOP topic lists), and **Java fundamentals** (collections, OOP, exceptions, streams…). Each item: not started / learning / done, plus notes. Seed sensible topic lists; all editable.

### 7.5 Plan: Habits
- Create habits with: name, icon (from the curated Phosphor set), tone, type (**yes/no** or **count**, e.g. "8 glasses", or **duration**), schedule (every day, specific weekdays, X times per week), an optional reminder time, and a "habit of the week" flag (only one at a time).
- Seed a few suggestions the user can add in one tap: "No caffeine after 2 pm", "Same wake-up time", "Sleep before 12", "Read 20 min", "No phone first 30 min", "Stretch 10 min".
- Streak logic with **freeze days** (2 per calendar month, used automatically, shown with a small Phosphor snowflake icon).
- Per-habit detail: a calendar heatmap, current/best streak, completion % (last 30 days).
- Archive instead of delete (history is kept).

### 7.6 Plan: Tasks & deadlines
- Tasks with: title, notes, category (**Academics, Internship, Hackathon, Placement, Personal**, plus custom ones with a tone from the palette), due date and optional time, priority (low/med/high), subtasks (checklist), and an optional link.
- Views: **Today**, **Upcoming** (grouped by day), **By category**, **Done**.
- **Deadlines** are tasks flagged "deadline": they show a countdown everywhere and get reminders (e.g. 3 days before, 1 day before, and on the morning of).
- Exam mode: an "exam" category with a countdown card on Today when an exam is within 14 days.

### 7.7 Plan: Focus timer
- Pomodoro (default 25/5, long break 15 after 4; all editable), with optional linking to a task or a DSA problem.
- Keeps running in the background with a notification; logs focus sessions; shows daily/weekly focus minutes in Insights.

### 7.8 Insights & weekly review
- **Day Score (0–100):** a weighted mix of protein % of goal (capped at 100), workout done on a planned day, DSA target met, habits completed % and tasks completed. Weights are editable in Settings. Rest days don't penalise the gym part. Show how the score is calculated in a small info sheet.
- **Weekly review** (Sunday evening notification → screen): this week against last week for protein average, workouts, volume, problems solved, habit completion and focus minutes. Then 3 short journal prompts ("What went well? What got in the way? One thing to change next week?"), saved as a weekly note.
- Charts: 30/90-day trends for every key metric.

### 7.9 Settings
Profile (name, body weight), goals (protein, water, DSA target/date, training days), modules on/off, dashboard card order, units, theme (Dark/Light/System), notification times, macros on/off, streak freeze count, overload increments, Day Score weights, weather on/off + city (manual city or approximate location with permission), LeetCode username, **Backup & restore** (export a JSON file through the share sheet, import with validation and a preview, optional automatic weekly backup to the app's documents folder), "Reset all data" (double confirmation), and about/version.

---

## 8. Data model (SQLite via Drizzle)

Use `TEXT` UUIDs (or integer autoincrement, your choice — be consistent), `created_at`/`updated_at` timestamps (ms), and a `day` column (`YYYY-MM-DD`, local) wherever data is grouped by day. Add indexes on every `day` and foreign key column. Soft-delete with `deleted_at` where Undo is needed.

Suggested tables (adjust if you have a better design, but explain the change):

- `settings` (key TEXT PK, value JSON)
- `profile` (single row: name, body_weight_kg, protein_goal_g, water_goal_ml, dsa_target, dsa_target_date, dsa_language, training_days_per_week, split, week_start)
- `body_weight_log` (id, day, weight_kg, note)
- `body_measurements` (id, day, waist_cm, chest_cm, arm_cm, …)
- **Gym:** `programs` (id, name, mode fixed_weekdays/rotation, is_active, deload_every_weeks, started_day) · `program_days` (id, program_id, order, weekday 1–7 NULL, name, is_rest, kind workout/rest/active_recovery, template_id) · `rotation_state` (program_id, current_day_order, updated_day) · `exercise_groups` for supersets (id, template_id or workout_id, label) · `gym_plates` (kg, count) · `exercises` (id, name, primary_muscle, secondary_muscles JSON, equipment, type, notes, is_custom, archived) · `templates` (id, name, split_day, order) · `template_exercises` (id, template_id, exercise_id, order, target_sets, rep_min, rep_max, rest_sec) · `workouts` (id, day, program_day_id NULL, template_id NULL, started_at, ended_at, notes, energy 1–5, status in_progress/done) · `workout_exercises` (id, workout_id, exercise_id, order, note) · `sets` (id, workout_exercise_id, order, set_type, weight_kg, per_side, added_or_assist_kg, reps, duration_sec, distance_m, rpe, completed, is_pr_weight, is_pr_e1rm, is_pr_reps) · `cardio_log` (id, day, type, minutes, distance_km)
- **Fuel:** `foods` (id, name, protein_per_100g, kcal_per_100g, carbs_per_100g, fat_per_100g, default_serving_id, source, is_approx, is_custom, is_favorite, archived) · `food_servings` (id, food_id, label e.g. "1 egg", grams) · `meals_saved` (id, name) · `meal_saved_items` (id, meal_id, food_id, serving_id, quantity) · `food_entries` (id, day, meal_slot, food_id NULL, serving_id NULL, quantity, grams, protein_g, kcal, carbs_g, fat_g, quick_label) — **store the computed nutrients on the entry** so later edits to a food don't rewrite history · `water_entries` (id, day, ml, at)
- **Code:** `problems` (id, lc_number, title, slug, difficulty, url) · `problem_logs` (id, problem_id, day, status, language, time_min, confidence, pattern, notes_md) · `problem_tags` (problem_id, tag) · `revisit_queue` (id, problem_id, due_day, interval_days, last_result) · `prep_items` (id, track: aptitude/sql/core_cs/java, section, title, status, notes, order) · `sheets` / `sheet_items` (optional curated lists)
- **Plan:** `habits` (id, name, icon, tone, type, target_count, schedule JSON, reminder_time, is_habit_of_week, archived, order) · `habit_logs` (id, habit_id, day, value, is_freeze) · `categories` (id, name, tone) · `tasks` (id, title, notes, category_id, due_day, due_time, priority, is_deadline, link, completed_at, order) · `subtasks` (id, task_id, title, done, order) · `focus_sessions` (id, started_at, ended_at, minutes, task_id NULL, problem_id NULL)
- **Review:** `weekly_reviews` (id, week_start_day, went_well, got_in_way, change_next, metrics_snapshot JSON)
- `seed_meta` (version) — so the seed data can be upgraded without duplicates

Business logic lives in **pure functions** in `src/domain/` (no React, no DB), so it is easy to unit-test: streaks with freezes, pace engine, Day Score, PR detection, e1RM, overload suggestion, spaced-repetition scheduling, protein totals, the food-quantity parser and week boundaries.

---

## 9. Notifications (all local, all optional, all editable)

- Morning plan (default 08:00): "Today: Push day · 120 g protein · 2 problems · 3 deadlines this week".
- Protein nudge (default 19:00), only if under 60% of goal: "64 g so far. Paneer bhurji would bring you to 90."
- Water reminders every N hours between wake/sleep times.
- Workout reminder on training days at the preferred time.
- DSA reminder (default 21:00), only if today's target isn't met.
- Habit reminders, per habit.
- Deadline reminders (3 days, 1 day, morning of).
- Rest-timer end and focus-timer end.
- Weekly review (Sunday 20:00).
- **Quiet hours** (default 23:30–07:00): nothing fires during them except timers.

Scheduling must be idempotent: on app start and on any settings change, cancel and reschedule from the current data.

---

## 10. Home-screen widgets (Milestone 8) — cool, cute, still premium

Widgets are a big reason to open this app less and still stay on track. They must look like **watch complications and little desk objects**, not generic Android widgets. Build them with **react-native-android-widget** (needs a dev build, not Expo Go). Make each widget **interactive** where it says so: tapping a button writes to the DB and refreshes the widget without opening the app.

### 10.1 Widget catalogue (build all; sizes are Android grid cells)

| # | Widget | Size | What it shows / does |
|---|---|---|---|
| 1 | **Protein Dial** | 2×2 | One champagne dial with tick bezel, "92" in Fraunces, "/ 120 G" in mono. Buttons around the bottom: **+10 g**, **+ fave food** (interactive). |
| 2 | **Chronograph** | 4×2 | Three sub-dials like a watch: Protein · Water · DSA today, plus the date in serif on the left. The "hero" widget. |
| 3 | **The Brief** | 4×2 | Today's serif sentence ("Push day. 28 g to go. Two problems.") over a mono date line. Pure typography; feels like a printed card. |
| 4 | **Rituals** | 4×2 / 4×3 | Today's habits as tick circles (interactive tick). A small "5/7" in the corner. |
| 5 | **The Climb** (DSA countdown) | 2×2 | "153" big serif + "TO GO · 136 DAYS" mono + a thin progress arc. Tap → Log problem sheet. |
| 6 | **Ember** (streak) | 1×1 / 2×1 | A line-drawn flame that literally **grows** with the streak (5 stages: spark → small → steady → tall → blaze at 30+ days). Streak number below. Choose which streak it tracks. |
| 7 | **Glass** (water) | 1×2 | A slim line-art glass that fills with mist-blue as you drink. Tap the glass → **+250 ml**. |
| 8 | **Gym Week** | 4×1 | Seven ticks Mon–Sun, filled champagne on gym days, today ringed; split day label ("PULL TODAY"). |
| 9 | **Next Up** | 2×1 / 4×1 | The next deadline with a big mono countdown ("2D 4H"), oxblood when under 24 h. |
| 10 | **Moon** (Day Score) | 2×2 | The Day Score as a **moon phase** that fills from new moon to full moon through the day. Score in tiny mono underneath. Cute and calm. |
| 11 | **Heatmap** | 4×2 | Last 16 weeks of DSA (or gym/habits — selectable) as a champagne heatmap. Very satisfying to watch fill up. |
| 12 | **Quick Pad** | 2×2 | Four small tiles: +Protein · +Water · +Problem · Start workout. The fastest way to log anything. |
| 13 | **Mochi** (companion) | 2×2 / 2×1 | The cute one — see 10.2. |

### 10.2 "Mochi", the tiny companion (the cute part, done tastefully)
An optional, tiny round creature drawn in **thin champagne line-art** on ink (think a minimalist doodle, not a cartoon), with ~10 hand-drawn SVG poses. Its pose reflects your real day:

- Morning, nothing logged → sleepy, one eye open, "Morning."
- Protein goal met → holding a tiny bowl, content.
- Workout done → small flex, "Strong day."
- DSA target met → sitting with a tiny laptop, "Two solved."
- All habits done → little sparkle above its head.
- Rest day → snoozing under a blanket, "Rest day."
- Nothing done by 9 pm → gently waiting with a cup of chai, "Still time." (never sad, never guilt).
- 30-day streak → wearing a tiny crown, once.

Rules: monochrome line-art only (champagne on ink, or ink on bone in light theme), no colour fills, no googly eyes, at most one short caption in Geist. It also appears very small on the Today screen footer (can be turned off). Store the poses as SVG assets in `assets/mochi/`; the logic picking the pose is a pure, unit-tested function in `src/domain/mochi.ts`.

### 10.3 Widget styles & settings
- **Finish** options for every widget: **Obsidian** (default), **Bone** (light), **Smoked** (ink at 70 % so a bit of the wallpaper shows through).
- **Accent metal**: Champagne (default), **Silver** `#C8C8C4`, **Rose gold** `#D4A190`. Applies to dials and ticks.
- A **Widget Gallery** screen in Settings shows live previews of all widgets in each finish, with instructions to add them to the home screen.
- Same fonts as the app (Fraunces numbers, Geist Mono labels). Radius matches the launcher's widget radius; inner padding 14.

### 10.4 Technical rules
- Refresh widgets **immediately after any relevant DB write** (one `refreshWidgets()` call from the repo layer) and periodically (Android minimum ~30 min) for the time-based ones (Moon, Next Up countdown, Mochi pose).
- Widgets read from the same SQLite DB through a small read-only query module, so there is no duplicate state.
- Handle "app never opened today" and empty data gracefully (show a calm placeholder, never "null" or 0/0).
- Keep each widget render light; pre-render Skia dials to bitmaps if the widget library needs images.
- **iOS (later, optional):** design every widget so it can later be ported to iOS Home Screen and Lock Screen widgets (WidgetKit via an Expo config plugin such as `@bacons/apple-targets`). Don't build iOS widgets in v1 — just keep the layouts and data functions portable, and note the steps in the README.

---

## 11. Project structure

```
src/
  app/                  // expo-router routes (or root /app — follow the current Expo convention)
  ui/                   // design-system components (Section 5.5)
  theme/                // tokens.ts (colours, spacing, radii, typography), ThemeProvider
  db/
    schema/             // one file per domain: gym.ts, fuel.ts, code.ts, plan.ts, core.ts
    migrations/         // drizzle-kit output
    client.ts           // open DB, run migrations, WAL mode
    seed/               // exercises.ts, foods.ts (with sources), problems.ts, prep.ts, habits.ts
  features/
    today/ train/ fuel/ code/ plan/ insights/ settings/ onboarding/
      components/  hooks/  repo.ts   // repo = DB queries for that feature
  domain/               // pure logic + tests (streaks, pace, score, pr, srs, parser…)
  services/             // notifications.ts, weather.ts, leetcode.ts, backup.ts, haptics.ts, widget.ts
  store/                // zustand stores (UI state, active workout, timers)
  utils/                // dates.ts, format.ts, ids.ts
__tests__/ or *.test.ts next to the code
```

Conventions: TypeScript strict, no `any`; feature folders own their screens; screens never call SQL directly (only through `repo.ts` hooks); all user-facing strings in one `strings.ts` (ready for i18n later).

---

## 12. Edge cases you must handle

- Day boundaries at midnight in Asia/Kolkata. A workout started at 11:50 pm belongs to the day it **started**.
- Editing past days (food, habits, problems) must update streaks and charts correctly.
- Changing the protein goal does not rewrite past "goal hit" history (store the goal that was active on each day, or snapshot it daily).
- A deleted food or exercise that is used in history → archive it, don't break the old entries.
- Timers keep working through backgrounding/app kill (store start timestamps, not countdown state).
- Import of a backup from an older schema version → migrate it, or reject it with a clear message.
- Empty states for every list, each with a helpful action.
- Very long names, large numbers, 1000+ logs: the UI stays smooth (FlashList/FlatList virtualisation, memoised rows).
- No internet → weather and LeetCode sync just hide; nothing else changes.

---

## 13. Testing & quality bar

- Unit tests for **every function in `src/domain/`**, with tricky cases (freeze days crossing a month, leap years, a 0-days-left pace, PR ties, parser inputs such as "2 eggs", "150g paneer", "1.5 scoop whey").
- Component tests for: the quick-add protein sheet, the set row in the live workout, habit tick → streak update.
- A seed-data validation test (no duplicate names, every food has a source, protein values > 0 and plausible).
- A contrast test for the theme token pairs.
- Scripts: `npm run typecheck`, `npm run lint`, `npm test`, `npm run db:generate`.
- Before each milestone commit: all of these pass.

---

## 14. Milestones (build in this order; commit after each)

1. **Foundation & design system:** Expo + TS strict + Expo Router + custom tab bar; Obsidian & Champagne tokens, fonts, grain, Skia Dial, Odometer and all `ui/` components; the Design Gallery and a static Today mock in both themes — **stop here and show me screenshots before continuing** (5.10); then the DB client, schema, migrations, seed runner and ESLint/Prettier/Jest.
2. **Onboarding + Settings + profile/goals** (including backup export/import).
3. **Fuel:** food DB seed, quick add, meals, quick protein, water, history chart.
4. **Train:** exercise library, split → templates, live workout with rest timer, PRs, overload hints, history, body weight.
5. **Code:** problem logging, pace engine, revisit queue (SRS), topic coverage, placement prep checklists, optional LeetCode sync.
6. **Plan:** habits (with freezes, habit of the week), tasks/deadlines, focus timer.
7. **Today dashboard + Insights:** all cards, reordering/hiding, Day Score, weekly review, notifications service.
8. **Polish + widgets:** animations, haptics, the goal-met shimmer, empty states, accessibility pass, performance pass; all 13 home-screen widgets with finishes and accent metals, the Widget Gallery screen and Mochi (Section 10); EAS `preview` APK profile.
9. **README:** what the app does, screenshots, how to run (`npx expo start`), how to build an APK with EAS, the folder structure, the data model diagram (Mermaid) and how to add a new food/exercise. Write it like a portfolio project, because I'll show it in interviews.

---

## 15. Definition of done

- I can install a preview APK on my Android phone, finish onboarding in under 1 minute, and then, without internet:
  - add today's protein in 2 taps from the Today screen,
  - log a full Push-day workout with rest timers and see a PR badge,
  - log a LeetCode problem and see my pace update ("need 1.6/day"),
  - tick habits and see streaks,
  - see my next deadlines with countdowns,
  - get the reminders I enabled,
  - export a backup file and restore it on a fresh install.
- No crashes, no type errors, all tests green, and a clean README.

Start by replying with your plan and questions (Step 0.1). Do not write code until I say "go".
