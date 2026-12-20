# Changelog — parsinegar.settings

## [0.7.0]

### Added

- Accepted `collapsedFolders` preference (unique non-empty folder id strings,
  up to 500 ids of 200 characters, defaulting to `[]`): remembers collapsed
  folders across sessions; malformed values reject, old records backfill.

## [0.6.0]

### Added

- Accepted `mindmapLayout` preference (`'rtl' | 'ltr' | 'side' | 'down'`,
  defaulting to `'rtl'`): the mindmap toolbar reports the chosen layout and
  the page persists it; unknown values reject, old records backfill.

## [0.5.0]

### Added

- Accepted `syncCommitAuto` preference (strict boolean, defaulting to
  `true`): false puts the host in custom-commit-message mode; non-boolean
  values reject, old records backfill.

## [0.4.0]

### Added

- Accepted `syncIgnore` preference (up to 50 gitignore-style sync-exclude
  patterns of 200 characters, defaulting to `[]`); malformed values reject,
  old records backfill.

## [0.3.0]

### Added

- Accepted `filesSort` preference (one of the six files-view sort orders,
  defaulting to `updated-desc`); unknown values reject, old records backfill.

## [0.2.0]

### Added

- Accepted `sepia` theme value (validated like the other themes).

## [0.1.0]

### Added

- Validated user preferences over `pey.storage.service`: `getSettings`,
  `saveSettings` with defaults (`device` theme, `auto` direction, `16`px)
  and per-field validation.
- `settings:changed` event published on save.
- Runtime loss of `pey.storage.service` is reported as a critical error.
- Service implementation lives in `lib/settings-service.js`; `index.js`
  only wires `prepare`/`activate`.
