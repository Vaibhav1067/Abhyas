# Abhyās

**अभ्यास: steady practice.** One calm Android app for the things worth doing every day: lifting, eating enough
protein, solving DSA problems, keeping habits and meeting deadlines. It works offline, needs no account, and keeps its data on the phone.

![Abhyās in the Paper theme: Today, Train, Fuel, Code, Plan and two home screens full of widgets](docs/screenshots/overview-paper.jpg)

<details>
<summary>The same screens in the Night theme</summary>

![Abhyās in the Night theme](docs/screenshots/overview-night.jpg)

</details>

## The idea

Gym logs, protein, LeetCode, habits and deadlines usually live in separate apps, and none of them can answer a simple
question: *what is left today?* Abhyās puts all of it on one screen, and puts the most common logging on the home
screen, where it takes a single tap.

## What it does

| Area | Highlights |
| --- | --- |
| **Today** | One bento dashboard for the whole day, a day score with weights you choose, quick add |
| **Train** | Set logger with rest timer, personal records, supersets, weekly or rotating splits, deload weeks, 90 exercises built in |
| **Fuel** | Protein and water in a tap or two, 60 everyday foods built in, measured the way you eat them (a katori, a roti, a scoop), saved meals |
| **Code** | A DSA target with a deadline, the pace you need per day, spaced revisits, Blind 75, placement prep checklists |
| **Plan** | Habits with streaks, tasks and deadlines, exam countdowns, a focus timer |
| **Insights** | Trends, week against week, and a weekly review |
| **Widgets** | 13 home screen widgets, several of which log straight from the home screen |

It also has local reminders, backup and restore to a file, and two separate looks: **Paper** (cream and colourful) and
**Night** (black with one red signal).

## Engineering notes

**The database is the only source of truth.** Screens subscribe to SQLite through Drizzle live queries, so a set logged
in Train updates Today without any sync code. Zustand holds UI state only.

**Logic is kept apart from React.** Pace, streaks, records, schedules and scores are pure functions in `src/domain`,
tested without a device. Screens never contain SQL; each feature keeps its queries in
`repo.ts` and its writes in `ops.ts`.

**Widgets work while the app is closed.** A tap wakes a small headless task that writes to the same database and redraws
every widget. Android widgets cannot run Skia, so each one is a plain function from data to an SVG string. The gallery
in Settings uses the same functions, so previews always match the real thing.

**History is not rewritten.** Goals are copied into `daily_targets` each day. Raising the protein goal today does not
turn last month's good days into failures.

**Days are local dates.** Everything grouped by day stores a `YYYY-MM-DD` key, which avoids the usual bugs around
midnight and time zones.

**Seed data is versioned.** Foods, exercises and problems have fixed ids and are inserted in numbered steps, so an
update or a restored backup never creates duplicates.

```mermaid
%%{init: {"theme": "base", "themeVariables": {"primaryColor": "#F3F0E8", "primaryTextColor": "#111111", "primaryBorderColor": "#111111", "lineColor": "#8A8478", "edgeLabelBackground": "#F3F0E8", "fontFamily": "sans-serif"}}}%%
flowchart LR
  S["Screens<br/>src/app, src/features"] --> R["Queries and writes<br/>repo.ts<br/>ops.ts"]
  S --> D["Pure logic<br/>src/domain"]
  R <--> DB[("SQLite<br/>Drizzle")]
  W["Home screen widgets"] -- tap --> T["Headless task<br/>src/widgets"]
  T --> D
  T <--> DB
  T -- redraw --> W

  classDef store fill:#FFE14D,stroke:#111111,color:#111111
  classDef logic fill:#C8F169,stroke:#111111,color:#111111
  classDef widget fill:#FF5A1F,stroke:#111111,color:#111111
  class DB store
  class D logic
  class W,T widget
```

### Built with

Expo SDK 58, React Native, TypeScript (strict), Expo Router, expo-sqlite with Drizzle ORM, Reanimated, Skia, Zustand,
Zod, react-native-android-widget, Jest and Testing Library.

## Run it

You need Node, Java and the Android SDK. The app has native code (widgets, Skia), so it does not run in Expo Go.

```sh
git clone https://github.com/Vaibhav1067/Abhyas.git
cd Abhyas
npm install
npx expo run:android   # builds, installs and starts the app
```

After the first build, `npx expo start` is enough unless native code changes.

```sh
npm run typecheck
npm run lint
npm test
```

On Windows, clone into a short path such as `C:\abhyas`. The native build fails when paths pass 260 characters.

iOS shares the same code, apart from the widgets, but I have not built or tested it there yet.

### Build an APK

With EAS, in the cloud (needs an Expo account):

```sh
npx eas-cli build --platform android --profile preview
```

Or on your own machine:

```sh
npx expo prebuild --platform android
cd android
./gradlew app:assembleRelease
```

The local APK lands in `android/app/build/outputs/apk/release/`. It is signed with the key in `~/abhyas-keys` if there is one
(`plugins/with-release-signing.js`), else with the public debug key, which is for testing only. The two builds are signed with different keys, so Android will
not install one over the other. Export a backup before switching.

## Project structure

```
src/
  app/         routes (Expo Router)
  features/    one folder per area: screens, components, repo.ts and ops.ts
  domain/      pure logic, with tests beside it
  db/          schema, migrations and seed data
  widgets/     home screen widgets: data, drawing and tap handling
  services/    notifications, backup, LeetCode, weather
  ui/          design system components
  theme/       colour, type and motion tokens
  strings.ts   all user-facing text
docs/          product spec and design system
```

## Data model

The main tables. Settings, water, body weight, cardio, saved meals and weekly reviews are left out to keep it readable.

```mermaid
%%{init: {"theme": "base", "themeVariables": {"primaryColor": "#F3F0E8", "primaryTextColor": "#111111", "primaryBorderColor": "#111111", "lineColor": "#8A8478", "edgeLabelBackground": "#F3F0E8", "tertiaryColor": "#FFFFFF", "attributeBackgroundColorOdd": "#FFFFFF", "attributeBackgroundColorEven": "#F3F0E8", "fontFamily": "sans-serif"}}}%%
erDiagram
  direction LR
  programs ||--o{ program_days : has
  templates |o--o{ program_days : "used by"
  templates ||--o{ template_exercises : lists
  exercises ||--o{ template_exercises : "planned in"
  program_days |o--o{ workouts : "logged as"
  workouts ||--o{ workout_exercises : contains
  exercises ||--o{ workout_exercises : "done in"
  workout_exercises ||--o{ sets : has

  foods ||--o{ food_servings : "measured in"
  foods |o--o{ food_entries : "eaten as"

  problems ||--o{ problem_logs : "attempted in"
  problems ||--o{ problem_tags : has
  problems ||--o{ revisit_queue : "due again in"
  sheets ||--o{ sheet_items : lists
  problems ||--o{ sheet_items : "appears in"

  habits ||--o{ habit_logs : "ticked in"
  categories |o--o{ tasks : groups
  tasks ||--o{ subtasks : has
  tasks |o--o{ focus_sessions : "worked on in"
```

## Add a food or an exercise

You can add your own inside the app. To add one to the built-in library:

1. **Add a row** with a new, permanent slug.

   In `src/db/seed/foods.ts`, with values per 100 g and servings in grams:

   ```ts
   { slug: 'paneer', name: 'Paneer', p: 18.3, kcal: 265, c: 1.2, f: 20.8, source: 'NIN ICMR', approx: true, servings: [['1 piece', 25], ['1 katori', 100]] },
   ```

   In `src/db/seed/exercises.ts`, as slug, name, main muscle, other muscles and equipment:

   ```ts
   ['barbell-bench-press', 'Barbell bench press', 'chest', ['triceps', 'shoulders'], 'barbell'],
   ```

2. **Add a seed step** at the end of `seedSteps` in `src/db/seed/runner.ts` with the next version number, inserting the
   same list again. Phones that already have the app then receive only the new rows. Never edit a step that has shipped.

3. Run `npm test`, which checks the seed data for duplicates and bad values.

## Privacy

There is no account, server or analytics. Two optional features use the internet: LeetCode sync, which reads the public
stats for a username, and the weather line, which asks Open-Meteo about a city. Everything else works in flight mode.

## What is next

- iOS build, then widgets there. The data and drawing functions are already separate from Android; the remaining work is
  a WidgetKit extension (for example with `@bacons/apple-targets`), a shared app group for the database, and SwiftUI
  views for each layout.
- Testing on more phones and launchers.

More detail: [product spec](docs/SPEC.md) and [design system](docs/DESIGN.md).
