# AGENTS.md

Context guide for AI coding agents (and new contributors) working on the **Obsidian Spaced Repetition** plugin. Read this before starting any cleanup or feature task.

## Project Overview

An Obsidian plugin (TypeScript, desktop **and** mobile) for spaced repetition:

- **Flashcards**: notes tagged with a flashcard tag (default `#flashcards`) become _decks_; cards are written inline in the note in one of several formats:
    - single-line `Question::Answer`, reversed `Question:::Answer`
    - multi-line separated by `?` / `??`
    - cloze deletions (`==highlight==`, `**bold**`, `{{braces}}`, or custom `clozePatterns`)
- **Deck hierarchy**: derived from the tag path (`#flashcards/sub/deck`) or from folder names (`convertFoldersToDecks`).
- **Whole-note review**: notes tagged `#review` are scheduled as whole units (SM-2 ease list + PageRank over note links for "load balance").
- **Two scheduling algorithms**: SM-2 ("OSR", default) and FSRS (`ts-fsrs`), switchable in settings.
- **Scheduling data lives in the notes themselves**, in SR HTML comments (e.g. `<!--SR:!2023-09-02,4,270-->` or `<!--SR:!fsrs,...-->`) and/or YAML frontmatter. A migration to plugin/vault-level data storage is planned but not shipped — see `src/data/data-store/README.md`.

~23.6k lines of TS/TSX across ~157 files in `src/` (~32.7k lines across ~208 files including `tests/`). Tooling: pnpm, esbuild, ESLint (flat config) + Prettier, Jest (ts-jest, jsdom).

## Repository Layout

| Path                        | Purpose                                                                                                                                                                                                                                                                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/main.ts`               | Plugin entry (`SRPlugin`). Owns the manager singletons; `onload` → `onLayoutReady` bootstrap order matters.                                                                                                                                                                                                              |
| `src/command-manager.ts`    | Obsidian commands (review/cram decks & notes, settings, hotkeys).                                                                                                                                                                                                                                                        |
| `src/parser.ts`             | `Parser`: extracts questions (cards) from note text. Pure-ish, heavily tested.                                                                                                                                                                                                                                           |
| `src/data/`                 | Core data layer. `core.ts` (`OsrCore`) orchestrates vault processing; `data-manager.ts` is the facade used by the plugin; `settings.ts` (+`settings-manager.ts`) holds the `SRSettings` schema & defaults; `plugin-data*.ts` persists bury list & misc state to plugin data.json.                                        |
| `src/data/data-structures/` | `deck/` (Deck tree, topic paths, stats), `card/` (Question, postponement/bury list), `file/` (`SRNoteTFile` — note + schedule read/write).                                                                                                                                                                               |
| `src/data/data-store/`      | Storage abstraction (`DataStore` base + `NotesDataStore`). **WIP**: `WIP_DataStores.zip` is unreferenced work-in-progress, not part of the build.                                                                                                                                                                        |
| `src/scheduling/`           | `flashcard-review-sequencer.ts` (review session state machine: Review/Cram/Edit modes), `due-date-histogram.ts`, `reminder-manager.ts`, `algorithms/` (`base/`, `osr/` SM-2, `fsrs/`).                                                                                                                                   |
| `src/note/`                 | Whole-note side: `note-parser`, `note-question-parser` (frontmatter + SR comments), `note-review-queue`, `note-ease-list`, `next-note-review-handler`.                                                                                                                                                                   |
| `src/ui/`                   | All UI. **Not React** — despite `.tsx` extensions, no JSX/vhtml is used; components build real DOM imperatively with Obsidian helpers (`createDiv`, `createEl`, `Setting`, `activeDocument.createElement`). `ui-manager.tsx` coordinates tab views, sidebar (note review queue), status bar, modals, and settings pages. |
| `src/lang/`                 | i18n. `base-locale.ts` defines `IBaseLocale` (all string keys), `locale/*.ts` are translations, `helpers.ts` provides `t()` / `tHTML()`. English (`en.ts`) is the fallback.                                                                                                                                              |
| `src/utils/`                | `dates.ts` (`globalDateProvider` — **use this for all date math**, it applies the `startOfDay` day boundary), `strings.ts` (incl. `TextDirection`), `renderers.ts` (markdown rendering for cards), `platform-detector.ts`, `escape-html.ts`.                                                                             |
| `tests/unit/`               | Jest unit tests. `__mocks__/obsidian.js` mocks the `obsidian` module.                                                                                                                                                                                                                                                    |
| `tests/vaults/`             | Sample vault fixtures for manual testing.                                                                                                                                                                                                                                                                                |
| `docs/`                     | MkDocs user documentation (separate site, `mkdocs.yml` + `requirements.txt`). `docs/docs/changelog.md` is **auto-generated** by `pnpm changelog` — never edit by hand.                                                                                                                                                   |

## Architecture & Data Flow

```
Plugin onload
  └─ PluginDataManager.loadData()          (data.json: bury list, etc.)
  └─ SettingsManager                        (settings; upgradeSettings() migrates old schemas)
  └─ DataManager, UIManager, CommandManager (constructed)
  └─ onLayoutReady:
        DataManager.loadData() → setupDataStoreAndAlgorithmInstances(settings)
          └─ sets globals: DataStore.instance, DataStoreAlgorithm.instance, SRAlgorithm.instance
        DataManager.initOSRCore() → OsrCore (per-vault state: deck trees, histograms, note queue)
        UIManager.onLayoutReady() → DataManager.sync():
          for each .md file → OsrCore.processFile() → finalizeLoad()
           finalizeLoad: fullDeckTree → reviewableDeckTree (clone) → remainingDeckTree
                         (filtered by QuestionPostponementList = "bury" list), stats + due-date histograms
        CommandManager.onLayoutReady(), ReminderManager
        isInitialized = true
```

- **Review flow**: command → `UIManager` (deck list → card container) → `FlashcardReviewSequencer` → `SRAlgorithm` (singleton; picks FSRS or OSR) computes the new schedule → `DataStore` writes it back into the note file → `dataChangedHandler` updates status bar / review queue.
- **Whole-note review flow**: `NoteReviewQueue` sidebar → rating command → `DataManager.saveNoteReviewResponse` → `OsrCore.saveNoteReviewResponse` → ease list + note graph (PageRank).

### Global singletons (be careful)

These module-level singletons are set during bootstrap and read from many places — tests must set/tear them down, and code must not assume one "owner":

- `SRAlgorithm.instance` (`src/scheduling/algorithms/base/sr-algorithm.ts`)
- `DataStore.instance`, `DataStoreAlgorithm.instance` (`src/data/data-store/base/`)
- `globalDateProvider` (`src/utils/dates.ts`) — day boundary comes from the `startOfDay` setting (`OsrCore` constructor sets it).
- `LocaleManagerInstance` (`src/lang/locale-manager.ts`)
- `SRPlugin` getters (`dataManager`, `uiManager`, `commandManager`, `reminderManager`, `nextNoteReviewHandler`) **throw** if accessed before initialization — guard with `isUiManagerLoaded()` / `isDataManagerLoaded()` or `onLayoutReady` ordering.

### Scheduling data formats (do not change casually)

Constants live in `src/data/constants.ts`. The same format is read **and** written by `src/utils/comment-parser.ts`, `notes-data-store.ts`, `note-question-parser.ts`, `rep-item-schedule-info-*.ts` (both algorithms), `parser.ts`, and the tests — change them in lockstep only:

- SM-2: `<!--SR:!YYYY-MM-DD,interval,ease-->` (sibling cards append additional `!YYYY-MM-DD,interval,ease` segments inside the same comment)
- FSRS: `<!--SR:!fsrs,due,interval,stability,difficulty,state,reps,lapses,learningSteps,lastReview-->` (9 fields after `!fsrs`)
- Card identity / block ids: `^sr-data-id-<uuid>` suffix (see `SR_DATA_ID_TAG`).

## Development Workflow

**Requirements**: pnpm **>= 11.6.0** (`engineStrict` in `package.json`).

```bash
pnpm install          # install dependencies
pnpm dev              # esbuild watch mode (builds to build/main.js, CSS → styles.css)
pnpm build            # typecheck (tsc -noEmit) + production bundle
pnpm test             # jest (with coverage)
pnpm lint             # prettier --check + eslint
pnpm format           # prettier --write + eslint --fix
pnpm validate         # format + lint + test (run locally before committing)
```

- **Single test**: `pnpm jest tests/unit/parser.test.ts -t "test name pattern"`
- **Validation**: always run `pnpm validate` locally before committing — it includes Prettier, ESLint, and the full Jest suite with coverage thresholds (92% statements / 88% branches). (Automated `pre-commit` hooks and GitHub Actions workflows have been removed from this personal fork.)
- **Manual testing**: build (`pnpm build`), then drop `build/main.js` (as `main.js`) + `manifest.json` + `styles.css` into a test vault's `.obsidian/plugins/obsidian-spaced-repetition/`. Ready-made vaults are in `tests/vaults/`.
- **Versioning**: `package.json` `version` and `manifest.json` `version` must stay in sync; `versions.json` maps plugin versions to minimum Obsidian versions.

## Code Conventions

Follow these so `pnpm validate` passes without a fix-up round:

- **Imports**: use the `src/...` path alias (`"paths": {"src/*": ["./src/*"]}` in tsconfig). **Relative imports inside `src/` are an ESLint error.** Import order is enforced by `simple-import-sort`: bare modules, then `src/...`, then relative (allowed in `tests/`).
- **Formatting** (Prettier): 4-space indent, double quotes, semicolons, 100-char width.
- **Naming**: kebab-case filenames (`unicorn/filename-case` is an error), camelCase identifiers.
- **ESLint bans in `src/`** (errors): `innerHTML` assignment, `insertAdjacent*` DOM methods, `new Function()`, bare `document` (use Obsidian's `activeDocument`), and direct `element.style.*` mutation (use CSS classes, or `setCssProps` for dynamic props).
- **i18n**: every user-facing string goes through `t("KEY")` / `tHTML("KEY")` from `src/lang/helpers`. When adding a key: add it to `IBaseLocale` in `src/lang/base-locale.ts` and `src/lang/locale/en.ts` (all other locales spread `...en` and fall back to English automatically). When removing a key, remove it from `IBaseLocale` and any `src/lang/locale/*.ts` that defines it (`tsc` enforces excess-property checks).
- **Dates**: use `globalDateProvider` from `src/utils/dates.ts` instead of raw `Date`/`moment` arithmetic, so the `startOfDay` day boundary is respected. Jest runs with `TZ=UTC` (set in `jest.config.js`) — keep tests timezone-independent. Note that several files currently import directly from `"moment"` (bundled via `devDependencies`; there is a TODO in `dates.ts` to switch to Obsidian's `moment`).
- **UI (TSX)**: there is no React runtime or JSX (`vhtml` has been removed); `.tsx` files build DOM imperatively using Obsidian helpers (`createDiv`, `createEl`, `Setting`, `activeDocument.createElement`) and observe Obsidian workspace events.
- **Types**: `noImplicitAny` is on; prefer interfaces for public contracts; most managers are constructor-injected except the singletons above.

## Testing Notes

- Jest + ts-jest, `jsdom` environment, `TZ=UTC`, `moduleNameMapper` maps `src/*` → `<rootDir>/src/*`.
- `obsidian` is mocked in `tests/unit/__mocks__/obsidian.js` (extend the mock there when a test needs more Obsidian surface).
- `jest-expect-message` is enabled: pass a message as the second argument `expect(actual, "message")`.
- Coverage excludes Obsidian-coupled files (list in `jest.config.js` → `coveragePathIgnorePatterns`): e.g. `src/ui/`, `src/data/data-manager.ts`, `src/main.ts`. Pure logic (`parser`, `deck`, `topic-path`, `strings`, `dates`, sequencer, algorithms) is where coverage is expected and enforced.
- Big, good-coverage test files to mirror when adding tests: `tests/unit/scheduling/flashcard-review-sequencer.test.ts`, `tests/unit/note-question-parser.test.ts`, `tests/unit/parser.test.ts`, `tests/unit/data/deck-tree-iterator.test.ts`.

## Gotchas for Cleanup Work

Known debts and landmines (each marked with a `TODO` in the code, or documented here):

1. **Fast-review race**: reviewing cards very quickly can leave the deck list empty (explicitly acknowledged in the `NO_DECKS_TO_REVIEW` locale string). Likely lives in the `DataManager.sync` / `_syncLock` + `OsrCore.finalizeLoad` path. Reproduce before "fixing".
2. **`OsrCore.initUnitTestCore`** (`src/data/core.ts`) duplicates the constructor body verbatim — any change must be made twice until it's removed.
3. **Data-store layer is mid-migration**: only `StorageType.NOTES` is implemented (`DataManager.setupDataStoreAndAlgorithmInstances`); `NoteDataFileModifier.migrateDataStore` is a stub; FSRS cards fall back to an SM-2-shaped default schedule (`note-data-store-algorithm-osr.ts` TODO).
4. **`sr-file.ts`**: `getAllTagsFromText` has a TODO — tags aren't read from an empty cache there.
5. **`note-question-parser.ts`**: TODO to replace the question hash with a block id (`^sr-id-...`) for stable card identity across edits.
6. **`DataManager`** is a god-object holding `pluginDataManager` + `settingsManager` (marked TODO for refactoring) and exposes a deprecated `data` getter.
7. **`WIP_DataStores.zip`** inside `src/data/data-store/` is git-tracked but unreferenced work-in-progress, not build input. Don't delete casually, don't build from it.
8. **`DEBUG_MODE_ENABLED`** in `src/data/constants.ts` flips the platform-emulation / error-hiding workaround in dev.
9. **Unused locale keys**: `IBaseLocale` and translations still contain some keys for unshipped/removed settings; keep all locales in sync with `IBaseLocale`.
10. **Regex constants are the contract**: `src/data/constants.ts` (`ALL_SR_COMMENT_FINDER`, `SM2_SCHEDULE_INFO_EXTRACTOR`, `MULTI_SCHEDULING_EXTRACTOR`, ...) and `src/utils/comment-parser.ts` are shared between readers, writers, and tests. Update all sides together.

## Suggested Approach for Cleanup Tasks

- One focused change per task; keep `pnpm validate` green at every step.
- Prefer fixing root causes in pure logic modules (`src/data/data-structures/`, `src/scheduling/`, `src/parser.ts`, `src/utils/`) over patching UI glue; the pure modules are where tests actually bite.
- When touching date math, reason in UTC + `globalDateProvider` (tests are `TZ=UTC`); when touching schedules, verify both SM-2 and FSRS paths.
- When touching settings, update `SRSettings`, `DEFAULT_SETTINGS`, `upgradeSettings()` (migration), and the settings page UI together.
- When touching user-facing strings, update `IBaseLocale`, `en.ts`, and any affected locale files.
- Add/extend tests in the matching `tests/unit/` file for any behavior change; don't lower coverage thresholds.
