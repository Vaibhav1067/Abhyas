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
- phosphor-react-native (weight "bold") — the only icon family
- Fonts: Bricolage Grotesque, Doto, Permanent Marker, Rubik Mono One (+ Noto Serif Devanagari for "अभ्यास"); see docs/DESIGN.md
- expo-blur, @gorhom/bottom-sheet, expo-notifications, expo-haptics, date-fns (local `YYYY-MM-DD` day keys; no date-fns-tz)
- react-hook-form + zod; Jest + @testing-library/react-native; ESLint + Prettier
- react-native-android-widget (dev build) — widgets drawn as **SVG strings**, not Skia
- IDs: text UUIDs (expo-crypto). Timestamps in ms. `day` column wherever grouped by day.

## Data model deltas vs spec §8 (agreed)
- `daily_targets` (day PK, protein_goal_g, water_goal_ml, dsa_target) snapshotted daily → past "goal hit" never rewritten
- Supersets: `superset_group` int on template/workout exercises instead of `exercise_groups` table
- No `templates.split_day` (`program_days.template_id` links them)
- "Solved" = distinct problems with a solved status (problem_logs may have many rows per problem)

## Design rules — "Bento · Dots · Lava · Summit · Stickers" (full system: `docs/DESIGN.md`)
Spec §5 ("Obsidian & Champagne") is **superseded**: the user rejected it as a generic AI/Claude look. Read `docs/DESIGN.md`
before any UI work. Summary:
- Two separate looks, user picks in Settings (Paper / Night / System): **Paper** = cream `#F3F0E8`, colourful bento tiles
  (protein `#FF5A1F`, DSA `#C8F169`, session `#B9A7FF`, water `#3BA8FF`, sticker `#FFE14D`), ink `#111`.
  **Night** = black `#0A0A0A`, grey tiles `#161616`, ink `#EDEDED`, one red signal `#FF2D2D`; colour only in liquids and stickers.
- Type: Bricolage Grotesque (UI, 500/800) · Doto dot-matrix for numbers (never < 22 px) · Permanent Marker / Rubik Mono One for stickers only.
- Layout: 2-column bento grid, gap 8, tile radius 22; one idea per tile; hero tiles span 2 rows.
- Signature components: BentoTile, LavaFill (Skia metaballs, tilts with phone), DotNumber, DotGrid, SummitMap, Sticker (slap-on reward), LiveDot.
- Motion: springs (damping ~14, stiffness ~160), subtle idle motion, generous action motion; respect reduce-motion.
- Banned: purple/blue gradients, glassmorphism, neon, the old champagne/serif look, identical icon+number card grids, emoji in chrome.
- Copy: short, calm, sentence case; stickers may be cheeky and lower-case.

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

**pstack** (vetted subset, Markdown only, in `.claude/skills/`; version in `.claude/skills/PSTACK-VERSION`): poteto-mode + principle-*,
interrogate (+ arena, in-your-own-words), tdd, typescript-best-practices, unslop, technical-writing, no-comments. Every agent
kickoff starts with `Read C:/abhyas/.claude/skills/poteto-mode/worker.md before anything else.` Model pins live in
`~/.claude/rules/pstack-models.md` (opus/sonnet only, one-entry panels). Ignore pstack's fable/gemini defaults and its
"two failures → fable" rule: escalate to `abhyas-debugger` instead. Its scripts (watch-pr, bootstrap) were not installed.
This PC has 15 GB RAM shared with the emulator: run **one agent at a time**, tests with `--maxWorkers=1`.

Workflow per milestone: main session briefs the agent → agent implements + runs checks → reviewer reviews → original agent
fixes → main session commits, ticks the checklist, tells the user what to test. Then: "Milestone N done — good moment to run `/clear`."

## Build environment (Windows)
- Repo lives at **`C:\abhyas`** (short path: Windows MAX_PATH breaks the CMake/prefab build in long paths). `C:\ab` was a temporary build copy — ignore it.
- Android SDK at `%LOCALAPPDATA%\Android\Sdk` (cmdline-tools/latest, platform-tools, emulator). Java 21. Node 25 (non-LTS; switch to 24 if tooling misbehaves).
- Local Gradle builds for development (`npx expo run:android`); EAS `preview` profile for the final APK.
- Emulator AVD `abhyas_pixel` for screenshots (`adb exec-out screencap -p > shot.png`).

## Milestone checklist
- [x] 0. Plan, SPEC.md, CLAUDE.md, agents
- [x] 1. Foundation & design system (STOP for screenshots after gallery + Today mock), then DB client/schema/migrations/seed runner, lint/jest
- [x] 2. Onboarding + Settings + profile/goals + backup export/import
- [x] 3. Fuel
- [x] 4. Train (incl. My Split)
- [x] 5. Code (+ placement prep, optional LeetCode sync)
- [x] 6. Plan (habits, tasks/deadlines, focus)
- [x] 7. Today dashboard + Insights + notifications service
- [x] 8a. Polish + widgets batch 1 (Protein Dial, Chronograph, Rituals, The Climb, Glass, Quick Pad) + EAS preview APK
- [x] 8b. Widgets batch 2 (Brief, Ember, Gym Week, Next Up, Moon, Heatmap, Mochi) + Widget Gallery
- [x] 9. README (portfolio quality; no blue in diagrams)
