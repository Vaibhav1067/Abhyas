# Workout flow and liquid motion: implementation plan

**Goal:** A guided workout (preview → one exercise at a time → draining rest → hold to finish → printed receipt), a livelier Today and Train home, and a liquid swipe on tasks.

**Architecture:** Shared pieces land first (Task 0, main session): strings, tokens, settings key, effort rules, `HoldButton`. Then five agents work at once on separate files. The main session joins the parts, runs the heavy checks and gets one review.

**Tech stack:** what is installed (Expo 58, Skia 2.14, Reanimated 4.7, Gesture Handler 3.3). No new dependency, no DB migration.

**Spec:** `docs/DESIGN.md`, and the ideas the user approved on 22 Dec 2026 (listed per task below).

## Global constraints

- Every rule in `CLAUDE.md`: TS strict, no `any`, pure logic in `src/domain/` with tests, SQL only behind `features/*/repo.ts`, strings in `src/strings.ts`, colours only from theme tokens, components never branch on the theme name.
- Doto never below 22 px. Phosphor icons, weight bold. No glass, gradients, emoji, confetti or photos.
- Reduce motion: no idle motion; state changes are instant or a short fade.
- TalkBack: every control has a label; anything held or swiped also has a plain accessible action.
- Agents: edit only the files in your task. If you need a change elsewhere, say so in your report. Do not commit. Do not run the full test suite, `tsc`, lint over the whole repo, Gradle or the emulator. Run only your own test files with `npx jest <file> --runInBand`, and `npx eslint` / `npx prettier --check` on your own files.
- `src/strings.ts`, `src/theme/tokens.ts`, `src/domain/settings.ts`, `src/features/train/ops.ts` and `repo.ts` are finished in Task 0. Read them; don't edit them.

## Decisions

- **Light / Normal / Hard change the number of sets, never the weight.** The next session copies the last one, so a lighter weight today would quietly become the new normal. Light: a third fewer sets (at least 1) and no overload step. Hard: one more set per exercise, overload as usual. Normal: exactly today's behaviour.
- When the last session was shorter than the plan (a Light day), the missing sets come back from the session before it, as long as the weights they share are the same.
- In a deload week the picker is hidden and the existing deload rule applies alone.
- An empty workout skips the preview: there is nothing to show.
- Focus view is the default; the list stays one tap away and the choice is remembered (`workoutView`).
- Hold replaces the finish and discard pop-ups for touch. TalkBack's double-tap still opens the old confirm dialog.

## Review focus

1. A Light day followed by a Normal one: sets and weights are back to normal (Task 0 test).
2. Supersets in focus view: after A1 comes B1, not A2 (Task 1 test).
3. Every exercise removed, or the current one removed, while in focus view: moves on or shows the empty state (Task 1 test).
4. A workout with timed or bodyweight sets, or no volume at all: the receipt reads sensibly, with no "0 kg" lines (Task 3 test).
5. App killed during a workout or a rest: reopens on the next undone set with the right time left (Task 1: derived from data, no stored index).

---

### Task 0: shared pieces (main session)

**Files:** `src/strings.ts`, `src/theme/tokens.ts`, `src/theme/contrast.test.ts`, `src/domain/settings.ts`, create `src/domain/effort.ts` + test, `src/features/train/ops.ts` + `ops.test.ts`, `src/features/train/repo.ts`, create `src/ui/HoldButton.tsx` + test.

**Produces:**
- `type Effort = 'light' | 'normal' | 'hard'`, `EFFORTS`, `effortSets(sets: number, e: Effort): number` in `domain/effort`.
- `StartPrefs` gains `effort?: Effort`.
- `ops.previewWorkout(d, { programDayId, now, prefs }): PreviewExercise[]`, `PreviewExercise = { exerciseId: string; name: string; type: string; supersetGroup: number | null; restSec: number | null; sets: PlannedSet[] }`, `PlannedSet = { weightKg, reps, perSide, addedOrAssistKg, durationSec }`. Uses the same row builder as `startWorkout`, so the preview cannot disagree with the workout.
- `repo.previewWorkout(programDayId, prefs)`.
- Settings key `workoutView: 'focus' | 'list'`, default `'focus'`.
- Tokens `receipt`, `onReceipt`, `onReceipt2` (Paper white/ink, Night light/near-black).
- `<HoldButton label holdingLabel onHold onAccessiblePress holdMs? tone? onTone? fill? onFill? style? />`: fills left to right while held, springs back on release, success haptic and `onHold` at the end; `onAccessiblePress` runs on TalkBack's activate.

**Tests:** `effortSets`: light 4→3, 3→2, 1→1; hard 3→4; normal unchanged. Light then Normal: second workout has the template's set count and the same weight. Hard: +1 set. Preview equals the started workout's sets. HoldButton: a short press does nothing; a full hold fires once; the accessible action calls `onAccessiblePress`.

### Task 1: focus view, rest, hold to finish (abhyas-builder)

**Files:** create `src/domain/workoutFlow.ts` + test, `src/features/train/components/FocusView.tsx` + test; modify `WorkoutScreen.tsx`, `components/RestBar.tsx`.

**Produces:** `nextSet(exercises: readonly FlowExercise[], after?: string): { exerciseId: string; setId: string } | null`, `FlowExercise = { id: string; supersetGroup: number | null; sets: readonly { id: string; completed: boolean }[] }`. `after` is the workout-exercise id just ticked. Order: the first undone round of its superset, then the rest of its own sets, then later exercises, then earlier ones; `null` when all is done.

- [x] Tests first for `nextSet`: plain order; superset A1→B1→A2→B2 with uneven set counts; skips finished exercises; wraps to an earlier unfinished one; `after` no longer in the list; empty list → null.
- [x] `FocusView`: one exercise at a time on a session-coloured tile. "Exercise 2 of 6", name, rep range, superset label; "Set 2 of 4" (warm-ups say so); weight and reps in big Doto (≥ 56), tap opens the existing `SetSheet`; "last time 60 × 8"; one progress segment per set; a big "Log set" action; previous / next exercise; quick actions the list has (add set, note) stay reachable through the list. A running set stopwatch shows its time. When all sets are done, say so and offer Finish.
- [x] Ticking uses the screen's existing `onTick`, so rest and records behave as today; a new best slaps the existing sticker. After a tick, move to `nextSet`. Browsing with previous / next must not jump back on its own.
- [x] List/focus toggle in the header, stored in `workoutView`. Editing a past workout always uses the list.
- [x] `RestBar` takes the whole `restTimer` value and the next set's text. It becomes a taller tile whose lava drains with the time left (`LavaFill`), Doto countdown, "Next: Bench press · set 3 · 60 × 8", −15 / +15 / skip. Text stays readable at every level: follow the threshold colour switch in `today/components/tiles.tsx`. It must not cover the log action in focus view.
- [x] Finish and Discard use `HoldButton`; when sets are unticked, a caption says how many are left out. `onAccessiblePress` opens the existing `Alert`.

### Task 2: preview and Train home (abhyas-builder)

**Files:** create `src/features/train/StartScreen.tsx` + test, `src/app/train/start.tsx`, `src/domain/weekTrail.ts` + test, `src/features/train/components/WeekTrail.tsx`; modify `TrainScreen.tsx`, `src/features/today/components/SessionTile.tsx`.

- [x] `/train/start?dayId=…`: day name as headline, exercises · minutes, Light / Normal / Hard (radio, Normal chosen; hidden in a deload week, which shows its note), the exercise list with "4 × 8 · 60 kg" lines, and a Begin action. Changing effort updates sets, lines and minutes (`estimateMinutes`) at once. Begin calls `startWorkout` and **replaces** the preview with `/train/workout`, so Back goes home.
- [x] If a workout is already running, or the day has no exercises or no longer exists, handle it: go to the running workout; offer to start it empty; go back.
- [x] `TrainScreen` and `SessionTile` open the preview for a split day; an empty workout still starts at once.
- [x] `WeekTrail` replaces the seven tiles: a node per day joined by a dotted line. Done: filled with a tick, solid link between consecutive done days. Today: ringed, with the live dot. Planned: open ring. Rest: small dot. Weekday above, day name below. Keeps the per-day spoken label. Pure state per day in `weekTrail.ts`, tested: done beats rest; today done; nothing planned; link only between neighbours that are both done.

### Task 3: printed receipt (abhyas-designer)

**Files:** create `src/domain/receipt.ts` + test, `src/features/train/components/Receipt.tsx` + test; modify `SummaryScreen.tsx`.

- [x] `receiptLines(exercises)`: one line per exercise with a completed set: name, detail, `volumeKg | null`, `isPr`. Detail: "4 × 8 · 60 kg" when all working sets match, else "4 sets · top 60 × 8"; bodyweight and timed sets read in their own units. Lines without volume show no kg. Tests for each case, plus a warm-up-only exercise and an empty workout.
- [x] `Receipt`: a dark printer slot; the paper feeds out from under it once on arrival with small line-by-line steps and light haptics, then settles. Header with the wordmark, day name, date and start–end time; dashed rules; the lines; the total in Doto; minutes, sets, muscles; a short lower-case sign-off; a torn zigzag edge. A "new best" sticker slaps on beside each record. Reduce motion: the paper is simply there. Reopening an old summary must not replay it as new if that is cheap to know.
- [x] `SummaryScreen` shows the receipt in place of the four stat tiles; energy, notes and the back action stay and work as before. TalkBack reads the receipt as ordered text.

### Task 4: brief chips and floating Mochi (abhyas-builder)

**Files:** `src/domain/today.ts` + `today.test.ts`, create `src/features/today/components/BriefLine.tsx` + test; modify `Header.tsx`, `useTodayBoard.ts`, `TodayScreen.tsx`, `components/tiles.tsx`, `src/ui/LavaFill.tsx`, `src/ui/Mochi.tsx`.

- [x] `briefParts(v: BriefInput): BriefPart[]`, `BriefPart = { text: string; tone?: 'session' | 'protein' | 'dsa' | 'task' | 'habit' }`. `brief(v)` is the parts joined, and every existing `brief` test passes unchanged (the widget uses it).
- [x] `BriefLine` wraps like a sentence with rounded chips for toned parts; punctuation never starts a line. One spoken label: the plain brief. Tones → tokens: session `sessionTile`/`onSession`, protein `lava`/`onLava`, dsa `dsaTile`/`onTile`, task `inkTile`/`onInkTile`, habit `habitTile`/`onTile`.
- [x] `LavaFill` gains an optional floating child that rides the surface (height, slope, tilt), drawn behind the liquid so it sits in it; nothing changes for callers that don't pass one. Kept inside the tile at 0 % and over 100 %.
- [x] `WaterTile` floats Mochi on the right when the tile has two rows and `mochiOnToday` is on; it must never cover the number, goal or label at any level.

### Task 5: liquid swipe (abhyas-designer)

**Files:** `src/ui/HairlineList.tsx`, create `src/ui/GooSwipe.tsx`, `src/features/tasks/components/TaskLine.tsx`, plus a test beside `HairlineList`.

- [x] `Row` gains `complete?: { label: string; onComplete: () => void }`. Swiping right stretches an ink blob from the edge (blur + alpha threshold, as in `LavaFill`), it pinches off into a circle with a tick, a light haptic marks the point of no return, and releasing past it completes. Releasing early lets it flow back. Swiping left still shows the actions.
- [x] No Skia canvas exists for a row that is not being swiped: lists are long.
- [x] `TaskLine` passes it for unfinished tasks only and calls the existing `onTick`, so Undo works. The row's accessibility actions include it.
- [x] Rows without `complete` behave exactly as before.

### Task 6: join, check, review (main session)

- [x] `npm run typecheck`, `npm run lint`, `npm test -- --maxWorkers=1`, one at a time.
- [x] One read-only review (abhyas-reviewer) of the whole diff; each finding goes back to the agent that wrote the code.
- [x] One emulator pass: preview → focus → rest → hold → receipt, Today, a task swipe, both themes, clean logcat.
- [x] `docs/DESIGN.md` lists the new components.
