# Abhyās — project guide for Claude

Abhyās (अभ्यास, "steady practice") is an offline-first personal life-OS for one user: gym logger, protein
tracker, LeetCode/DSA tracker, habits and deadlines, all on one calm "Today" dashboard. Android first,
iOS must not break. Full spec: **`docs/SPEC.md`** (read the sections for your milestone; this file is the summary).

Names: `APP_NAME = "Abhyās"` lives only in `src/config/app.ts` and `app.json`. ASCII ids: slug/scheme
`abhyas`, Android package and iOS bundle id `com.vaibhav.abhyas`.

## Stack (decided)
- Expo (current stable SDK, install with `npx expo install`), TypeScript strict, Expo Router (routes in `src/app`)
- expo-sqlite + Drizzle ORM + drizzle-kit migrations; `useLiveQuery` (DB opened with `enableChangeListener`)
- Zustand for UI/session state only; the DB is the source of truth
- Styling: **typed theme tokens + `StyleSheet`** (no NativeWind)
- Reanimated + Gesture Handler; @shopify/react-native-skia for dials/charts; victory-native (Skia) charts
- phosphor-react-native (weight "light") — the only icon family
- Fonts: Fraunces (custom static instances, SOFT≈50, high opsz, if feasible), Geist, Geist Mono; Noto Serif Devanagari for "अभ्यास"
- expo-blur, @gorhom/bottom-sheet, expo-notifications, expo-haptics, date-fns (local `YYYY-MM-DD` day keys; no date-fns-tz)
- react-hook-form + zod; Jest + @testing-library/react-native; ESLint + Prettier
- react-native-android-widget (dev build) — widgets drawn as **SVG strings**, not Skia
- IDs: text UUIDs (expo-crypto). Timestamps in ms. `day` column wherever grouped by day.

## Data model deltas vs spec §8 (agreed)
- `daily_targets` (day PK, protein_goal_g, water_goal_ml, dsa_target) snapshotted daily → past "goal hit" never rewritten
- Supersets: `superset_group` int on template/workout exercises instead of `exercise_groups` table
- No `templates.split_day` (`program_days.template_id` links them)
- "Solved" = distinct problems with a solved status (problem_logs may have many rows per problem)

## Design rules — "Obsidian & Champagne" (spec §5)
**Banned:** purple/blue/indigo gradients, neon, rainbow module colours · glassmorphism everywhere, big drop shadows,
Material ripples, system fonts · grid of equal rounded cards with icon top-left + number · emoji in UI chrome,
confetti, cartoon illustrations, stock empty-state art (only exception: line-art Mochi) · pill-shaped everything,
oversaturated green/red · hype copy ("Great job!!!"). If a screen looks like a template: fewer elements, more space, better type.

**Dark tokens:** ink-0 `#0A0908` bg · ink-1 `#121110` cards · ink-2 `#1A1816` sheets · ink-3 `#23201D` inputs/pressed ·
hairline `rgba(237,230,218,0.08)` · hairline-strong `rgba(237,230,218,0.14)` · edge-highlight `rgba(255,248,235,0.05)` (top edge only) ·
bone `#EDE6DA` · bone-2 `#A39B8E` · bone-3 `#6B645A` (large/non-essential text only) ·
champagne `#C9A86A` · champagne-hi `#E3C78D` · champagne-lo `#8C7244` · champagne-wash `rgba(201,168,106,0.10)` ·
ember `#D0694A` (Train) · sage `#93AE8A` (Fuel) · mist `#8FB3C2` (Water) · slate `#9AA6C8` (Code) · clay `#C49A8F` (Habits) ·
oxblood `#B5544C` for rings/markers, **`#C96A60` for small overdue text** (AA fix) ·
Difficulty Easy `#93AE8A` / Medium `#C9A86A` / Hard `#C2675A` (dot + label).
Module tones only as thin strokes, 2 px markers, small labels — never big fills. Done = champagne check. Destructive = oxblood text on ink-2.
Atmosphere: grain PNG 3–4 % (off with reduce-transparency), champagne radial light ~6 % over ~420 px on Today, cards ink-1 + hairline + top edge-highlight, no shadows in dark.

**Light "Bone & Ink":** paper-0 `#F4EFE6` · paper-1 `#FBF8F2` · paper-2 `#FFFFFF` · text `#1A1714` / `#5C554B` / `#8A8276` ·
accent `#8C6A2F` for rings/large text, **`#7A5C27` for small accent text** (AA fix) · hairline `rgba(26,23,20,0.10)` ·
module tones darkened ~25 % · one soft card shadow allowed · grain 2 %.
Every text/bg pair meets WCAG AA (4.5 body, 3 large/icons) — enforced by the contrast test.

**Type:** Fraunces = display (hero numbers, titles, date; light 300–400; italic for "Goal met." / "Rest day."; never >500).
Geist = UI 400/500/600. Geist Mono = UPPERCASE labels, size 11, letter-spacing ~1.2, units, axes.
Scale 11/13/15/17/22/28/40/56–72. Live numbers use `fontVariant: ['tabular-nums']`. Font scaling up to 1.3×.

**Layout:** editorial, one hero per screen, hairline lists over cards. 4-pt grid, side padding 20, section gap 32–40.
Radius hero 28 / card 20 / input+button 14 / chip 10 (`borderCurve: 'continuous'` on iOS).
**Motion:** springs (damping ~18, stiffness ~180), no cartoon bounce, press = scale 0.98 for 120 ms, no ripples, respect reduce-motion.
Haptics: selection (stepper/tabs), impactLight (ticks), notificationSuccess (goals/PRs), nothing on scroll.
**Voice:** quiet, short, sentence case, no "!" and no emoji: "28 g to go." · "Rest day." · "New best — 62.5 kg."

## Code conventions
- TS strict, no `any`. Small files, clear names, comments explain *why*.
- Business logic = pure functions in `src/domain/` with unit tests. Screens never call SQL — only `features/*/repo.ts` hooks.
- All user-facing strings in `src/strings.ts`. Every list virtualised. Empty state for every list.
- Before each milestone commit: `npm run typecheck`, `npm run lint`, `npm test` all pass.

## Git rules
- Commits are authored by the user only. **Never** add Claude as co-author (no `Co-Authored-By` trailer).
- **Never** add Claude or any bot as a GitHub collaborator. Remote: `https://github.com/Vaibhav1067/Abhyas`.
- One commit per milestone, clear message.

## Subagents (`.claude/agents/`) — never use `fable`; only `opus` and `sonnet`
| Agent | model | effort | Used for |
|---|---|---|---|
| abhyas-architect | opus | high | Schema, migrations, data model / folder-structure changes |
| abhyas-designer | opus | high | M1 design system + gallery + Today mock; visual polish passes |
| abhyas-builder | opus | medium | M2–M7 feature work |
| abhyas-native | opus | high | M8 widgets, Mochi, notification edge cases, Gradle/EAS, APK |
| abhyas-reviewer | opus | high | Read-only review before each commit; reports, does not fix |
| abhyas-debugger | opus | xhigh | Only after 2 failed fix attempts: root cause first |
| abhyas-tweaker | sonnet | low | Tiny edits (colour, string, spacing, rename) |

Workflow per milestone: main session briefs the agent → agent implements + runs checks → reviewer reviews → original agent
fixes → main session commits, ticks the checklist, tells the user what to test. Then: "Milestone N done — good moment to run `/clear`."

## Build environment (Windows)
- Android SDK at `%LOCALAPPDATA%\Android\Sdk` (cmdline-tools/latest, platform-tools, emulator). Java 21. Node 25 (non-LTS; switch to 24 if tooling misbehaves).
- Local Gradle builds for development (`npx expo run:android`); EAS `preview` profile for the final APK.
- Emulator AVD `abhyas_pixel` for screenshots (`adb exec-out screencap -p > shot.png`).

## Milestone checklist
- [x] 0. Plan, SPEC.md, CLAUDE.md, agents
- [ ] 1. Foundation & design system (STOP for screenshots after gallery + Today mock), then DB client/schema/migrations/seed runner, lint/jest
- [ ] 2. Onboarding + Settings + profile/goals + backup export/import
- [ ] 3. Fuel
- [ ] 4. Train (incl. My Split)
- [ ] 5. Code (+ placement prep, optional LeetCode sync)
- [ ] 6. Plan (habits, tasks/deadlines, focus)
- [ ] 7. Today dashboard + Insights + notifications service
- [ ] 8a. Polish + widgets batch 1 (Protein Dial, Chronograph, Rituals, The Climb, Glass, Quick Pad) + EAS preview APK
- [ ] 8b. Widgets batch 2 (Brief, Ember, Gym Week, Next Up, Moon, Heatmap, Mochi) + Widget Gallery
- [ ] 9. README (portfolio quality; no blue in diagrams)
