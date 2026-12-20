// Settings service: validated user preferences over the storage service.
//
// Owns preference defaults and every validation rule for its domain; the UI
// never validates values itself, it only forwards them. A single record holds
// the whole preference set, so readers always get a complete object.
const STORAGE_SERVICE = 'pey.storage.service';
const SERVICE_NAME = 'parsinegar.settings.service';
const COLLECTION = 'settings';
const RECORD_ID = 'preferences';
const CHANGED_EVENT = 'settings:changed';

const THEMES = ['light', 'dark', 'device', 'sepia'];
const DIRECTIONS = ['auto', 'rtl', 'ltr'];
// Mindmap layouts. Named by visual behavior (rtl = children flow left from a
// root on the right), mapped to library constants at the view layer.
const MINDMAP_LAYOUTS = ['rtl', 'ltr', 'side', 'down'];
const FONT_SIZE_MIN = 12;
const FONT_SIZE_MAX = 24;
// Document sort orders. Mirrored (not imported) from the files view
// (`FILES_SORT_MODES`): plugins must not import UI code, and a contract
// test pins both lists together.
const FILES_SORTS = ['name', 'name-desc', 'updated-desc', 'updated-asc', 'created-desc', 'created-asc'];
// Sync ignore patterns (gitignore-style, matched extension-free downstream):
// capped so one wild paste cannot bloat every settings read.
const SYNC_IGNORE_MAX = 50;
const SYNC_IGNORE_PATTERN_MAX = 200;
// Collapsed folder ids remembered across sessions: capped to keep the single
// preferences record compact even after long-lived workspaces.
const COLLAPSED_FOLDERS_MAX = 500;
const COLLAPSED_FOLDER_ID_MAX = 200;

const DEFAULT_SETTINGS = { theme: 'device', direction: 'auto', fontSize: 16, filesSort: 'updated-desc', mindmapLayout: 'rtl', syncIgnore: [], syncCommitAuto: true, collapsedFolders: [] };

/**
 * Builds a standard Bonyan boundary error.
 * @param {string} code Stable error code.
 * @param {string} message Log-safe message.
 * @param {object} [detail] Extra machine-readable detail.
 * @returns {Error} Structured error.
 */
function settingsError(code, message, detail = {}) {
  return Object.assign(new Error(message), {
    code,
    source: SERVICE_NAME,
    type: 'operational',
    timestamp: new Date().toISOString(),
    detail,
  });
}

/**
 * Returns the bound storage service or fails with a structured error.
 * @param {object} state Activation-bound references.
 * @returns {object} Bound pey.storage.service.
 * @throws {Error} Structured error when called before local activation.
 */
function requireStorage(state) {
  if (!state.storage) {
    throw settingsError(
      'SETTINGS_STORAGE_UNAVAILABLE',
      `Required service is unavailable: ${STORAGE_SERVICE}`,
      { service: STORAGE_SERVICE },
    );
  }
  return state.storage;
}

/**
 * Sanitizes stored or incoming ignore patterns: keeps valid strings within
 * caps, drops the rest (the UI cleans before saving; this guards old junk).
 * @param {unknown} value Raw value.
 * @returns {Array<string>} Valid patterns.
 */
function sanitizeSyncIgnore(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((pattern) => typeof pattern === 'string')
    .map((pattern) => pattern.trim())
    .filter((pattern) => pattern.length > 0 && pattern.length <= SYNC_IGNORE_PATTERN_MAX)
    .slice(0, SYNC_IGNORE_MAX);
}

/**
 * Sanitizes stored or incoming collapsed folder ids: keeps unique non-empty
 * strings within caps, drops invalid entries.
 * @param {unknown} value Raw value.
 * @returns {Array<string>} Valid unique folder ids.
 */
function sanitizeCollapsedFolders(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  const unique = new Set();
  for (const id of value) {
    if (typeof id !== 'string') {
      continue;
    }
    const trimmed = id.trim();
    if (trimmed.length === 0 || trimmed.length > COLLAPSED_FOLDER_ID_MAX) {
      continue;
    }
    unique.add(trimmed);
    if (unique.size >= COLLAPSED_FOLDERS_MAX) {
      break;
    }
  }
  return [...unique];
}

/**
 * Sanitizes one stored or incoming value per field, falling back per field.
 * @param {object} input Raw values.
 * @returns {object} Complete valid settings.
 */
function sanitizeSettings(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  const fontSize = Number(source.fontSize);
  return {
    theme: THEMES.includes(source.theme) ? source.theme : DEFAULT_SETTINGS.theme,
    direction: DIRECTIONS.includes(source.direction) ? source.direction : DEFAULT_SETTINGS.direction,
    fontSize: Number.isInteger(fontSize) && fontSize >= FONT_SIZE_MIN && fontSize <= FONT_SIZE_MAX
      ? fontSize
      : DEFAULT_SETTINGS.fontSize,
    filesSort: FILES_SORTS.includes(source.filesSort) ? source.filesSort : DEFAULT_SETTINGS.filesSort,
    mindmapLayout: MINDMAP_LAYOUTS.includes(source.mindmapLayout) ? source.mindmapLayout : DEFAULT_SETTINGS.mindmapLayout,
    syncIgnore: sanitizeSyncIgnore(source.syncIgnore),
    syncCommitAuto: source.syncCommitAuto === false ? false : DEFAULT_SETTINGS.syncCommitAuto,
    collapsedFolders: sanitizeCollapsedFolders(source.collapsedFolders),
  };
}

/**
 * Rejects a patch carrying known fields with invalid values. Unknown fields
 * are ignored so older readers tolerate newer writers.
 * @param {object} patch Incoming patch.
 * @throws {Error} Structured error naming the offending field.
 */
function validatePatch(patch) {
  const source = patch && typeof patch === 'object' ? patch : {};
  if ('theme' in source && !THEMES.includes(source.theme)) {
    throw settingsError('SETTINGS_INVALID_VALUE', `Invalid theme value: ${String(source.theme)}`, { field: 'theme' });
  }
  if ('direction' in source && !DIRECTIONS.includes(source.direction)) {
    throw settingsError('SETTINGS_INVALID_VALUE', `Invalid direction value: ${String(source.direction)}`, { field: 'direction' });
  }
  if ('fontSize' in source) {
    const fontSize = Number(source.fontSize);
    if (!Number.isInteger(fontSize) || fontSize < FONT_SIZE_MIN || fontSize > FONT_SIZE_MAX) {
      throw settingsError('SETTINGS_INVALID_VALUE', `Invalid fontSize value: ${String(source.fontSize)}`, { field: 'fontSize' });
    }
  }
  if ('filesSort' in source && !FILES_SORTS.includes(source.filesSort)) {
    throw settingsError('SETTINGS_INVALID_VALUE', `Invalid filesSort value: ${String(source.filesSort)}`, { field: 'filesSort' });
  }
  if ('mindmapLayout' in source && !MINDMAP_LAYOUTS.includes(source.mindmapLayout)) {
    throw settingsError('SETTINGS_INVALID_VALUE', `Invalid mindmapLayout value: ${String(source.mindmapLayout)}`, { field: 'mindmapLayout' });
  }
  if ('syncIgnore' in source) {
    const patterns = source.syncIgnore;
    const bad = !Array.isArray(patterns)
      || patterns.length > SYNC_IGNORE_MAX
      || patterns.some((pattern) => typeof pattern !== 'string' || pattern.trim().length === 0 || pattern.trim().length > SYNC_IGNORE_PATTERN_MAX);
    if (bad) {
      throw settingsError('SETTINGS_INVALID_VALUE', 'Invalid syncIgnore value', { field: 'syncIgnore' });
    }
  }
  if ('syncCommitAuto' in source && typeof source.syncCommitAuto !== 'boolean') {
    throw settingsError('SETTINGS_INVALID_VALUE', 'Invalid syncCommitAuto value: must be boolean', { field: 'syncCommitAuto' });
  }
  if ('collapsedFolders' in source) {
    const ids = source.collapsedFolders;
    const bad = !Array.isArray(ids)
      || ids.length > COLLAPSED_FOLDERS_MAX
      || ids.some((id) => typeof id !== 'string' || id.trim().length === 0 || id.trim().length > COLLAPSED_FOLDER_ID_MAX);
    if (bad) {
      throw settingsError('SETTINGS_INVALID_VALUE', 'Invalid collapsedFolders value', { field: 'collapsedFolders' });
    }
  }
}

/**
 * Builds the settings service closing over activation-bound references.
 * @param {object} state References bound in prepare/activate ({ storage, events }).
 * @returns {object} Service implementation.
 */
function createService(state) {
  const service = {
    async getSettings() {
      const stored = await requireStorage(state).read(COLLECTION, RECORD_ID);
      return sanitizeSettings(stored ?? {});
    },
    async saveSettings(patch = {}) {
      validatePatch(patch);
      const current = await service.getSettings();
      const next = sanitizeSettings({ ...current, ...(patch && typeof patch === 'object' ? patch : {}) });
      await requireStorage(state).write(COLLECTION, { id: RECORD_ID, ...next });
      state.events?.publish(CHANGED_EVENT, { id: RECORD_ID });
      return next;
    },
  };
  return service;
}

export {
  CHANGED_EVENT,
  COLLAPSED_FOLDERS_MAX,
  COLLAPSED_FOLDER_ID_MAX,
  COLLECTION,
  DEFAULT_SETTINGS,
  DIRECTIONS,
  FILES_SORTS,
  FONT_SIZE_MAX,
  FONT_SIZE_MIN,
  MINDMAP_LAYOUTS,
  RECORD_ID,
  SERVICE_NAME,
  STORAGE_SERVICE,
  SYNC_IGNORE_MAX,
  SYNC_IGNORE_PATTERN_MAX,
  THEMES,
  createService,
};
