// Menu bar model for the workbench: pure data, no rendering.
//
// Builds the menu structure from the translation function and the current
// capabilities; actions are string ids the owning page maps to behavior, so
// this module stays free of services and DOM.

/**
 * Builds the menu bar model.
 * @param {object} options Model options.
 * @param {Function} options.t Translation function.
 * @param {boolean} options.hasDocument Whether a document is open.
 * @param {boolean} [options.readOnly] Whether the open view is locked for reading.
 * @param {boolean} [options.sourceMode] Whether raw Markdown source mode is active.
 * @param {boolean} [options.builtInOpen] Whether a built-in doc is showing.
 * @returns {Array<object>} Menus with `{ id, label, items: [{ id, label, action, disabled, shortcut }] }`.
 * Insert items carry their keyboard shortcut display (`shortcut` is absent elsewhere).
 * The admonition item carries `children` (one per kind) instead of an action:
 * the first submenu of the project.
 */
export function buildMenuModel({ t, hasDocument, readOnly = false, sourceMode = false, builtInOpen = false } = {}) {
  const translate = typeof t === 'function' ? t : (key) => key;
  const locked = readOnly === true;
  const rawSource = sourceMode === true;
  const builtIn = builtInOpen === true;
  const fileItems = [
    { id: 'new-document', label: translate('parsinegar.documents.new'), action: 'new-document', disabled: false },
    { id: 'new-folder', label: translate('parsinegar.folders.new'), action: 'new-folder', disabled: false },
    { id: 'import-document', label: translate('parsinegar.documents.import'), action: 'import-document', disabled: false },
    { id: 'open-folder', label: translate('parsinegar.disk.openFolder'), action: 'open-folder', disabled: false },
    { id: 'download-zip', label: translate('parsinegar.documents.downloadZip'), action: 'download-zip', disabled: builtIn },
    { id: 'delete-document', label: translate('parsinegar.documents.delete'), action: 'delete-document', disabled: !hasDocument },
  ];
  if (builtIn) {
    fileItems.push({ id: 'back-to-documents', label: translate('parsinegar.builtin.back'), action: 'back-to-documents', disabled: false });
  }
  fileItems.push({
    id: 'toggle-lock',
    label: translate(locked ? 'parsinegar.view.write' : 'parsinegar.view.read'),
    action: 'toggle-lock',
    disabled: !hasDocument || builtIn,
  });
  const helpItems = [
    { id: 'open-help', label: translate('parsinegar.builtin.help'), action: 'open-help', disabled: false },
    { id: 'about', label: translate('parsinegar.menu.about'), action: 'about', disabled: false },
  ];
  if (builtIn) {
    helpItems.push({ id: 'back-to-documents', label: translate('parsinegar.builtin.back'), action: 'back-to-documents', disabled: false });
  }
  const modeDisabled = !hasDocument || builtIn;
  const inRead = locked && !rawSource;
  const inWrite = !locked && !rawSource;
  return [
    {
      id: 'file',
      label: translate('parsinegar.menu.file'),
      items: fileItems,
    },
    {
      id: 'edit',
      label: translate('parsinegar.menu.edit'),
      items: [
        { id: 'undo', label: translate('parsinegar.action.undo'), action: 'undo', disabled: false },
        { id: 'redo', label: translate('parsinegar.action.redo'), action: 'redo', disabled: false },
      ],
    },
    {
      id: 'insert',
      label: translate('parsinegar.menu.insert'),
      items: [
        { id: 'insert-heading', label: translate('parsinegar.insert.heading'), action: 'insert-heading', shortcut: 'Ctrl+H', disabled: false },
        { id: 'insert-bold', label: translate('parsinegar.insert.bold'), action: 'insert-bold', shortcut: 'Ctrl+B', disabled: false },
        { id: 'insert-italic', label: translate('parsinegar.insert.italic'), action: 'insert-italic', shortcut: 'Ctrl+I', disabled: false },
        { id: 'insert-strikethrough', label: translate('parsinegar.insert.strikethrough'), action: 'insert-strikethrough', shortcut: 'Ctrl+Shift+S', disabled: false },
        { id: 'insert-quote', label: translate('parsinegar.insert.quote'), action: 'insert-quote', shortcut: 'Ctrl+Alt+Q', disabled: false },
        { id: 'insert-link', label: translate('parsinegar.insert.link'), action: 'insert-link', shortcut: 'Ctrl+K', disabled: false },
        { id: 'insert-code', label: translate('parsinegar.insert.code'), action: 'insert-code', shortcut: 'Ctrl+`', disabled: false },
        { id: 'insert-unordered-list', label: translate('parsinegar.insert.unordered-list'), action: 'insert-unordered-list', shortcut: 'Ctrl+Shift+U', disabled: false },
        { id: 'insert-ordered-list', label: translate('parsinegar.insert.ordered-list'), action: 'insert-ordered-list', shortcut: 'Ctrl+Shift+L', disabled: false },
        { id: 'insert-task-list', label: translate('parsinegar.insert.task-list'), action: 'insert-task-list', shortcut: 'Ctrl+Shift+T', disabled: false },
        { id: 'insert-highlight', label: translate('parsinegar.insert.highlight'), action: 'insert-highlight', shortcut: 'Ctrl+Shift+H', disabled: false },
        { id: 'insert-image', label: translate('parsinegar.insert.image'), action: 'insert-image', shortcut: 'Ctrl+Shift+M', disabled: false },
        { id: 'insert-horizontal-rule', label: translate('parsinegar.insert.horizontal-rule'), action: 'insert-horizontal-rule', shortcut: 'Ctrl+Shift+Y', disabled: false },
        { id: 'insert-table', label: translate('parsinegar.insert.table'), action: 'insert-table', shortcut: 'Ctrl+Shift+G', disabled: false },
        {
          id: 'insert-admonition',
          label: translate('parsinegar.insert.admonition'),
          children: [
            { id: 'insert-admonition-warning', label: translate('parsinegar.insert.admonition-warning'), action: 'insert-admonition-warning', disabled: false },
            { id: 'insert-admonition-caution', label: translate('parsinegar.insert.admonition-caution'), action: 'insert-admonition-caution', disabled: false },
            { id: 'insert-admonition-important', label: translate('parsinegar.insert.admonition-important'), action: 'insert-admonition-important', disabled: false },
            { id: 'insert-admonition-tip', label: translate('parsinegar.insert.admonition-tip'), action: 'insert-admonition-tip', disabled: false },
            { id: 'insert-admonition-note', label: translate('parsinegar.insert.admonition-note'), action: 'insert-admonition-note', disabled: false },
          ],
        },
        { id: 'insert-poem', label: translate('parsinegar.insert.poem'), action: 'insert-poem', shortcut: 'Ctrl+Shift+X', disabled: false },
        { id: 'insert-code-block', label: translate('parsinegar.insert.code-block'), action: 'insert-code-block', shortcut: 'Ctrl+E', disabled: false },
      ],
    },
    {
      id: 'view',
      label: translate('parsinegar.menu.view'),
      items: [
        { id: 'toggle-side', label: translate('parsinegar.view.side'), action: 'toggle-side', disabled: false },
        { id: 'toggle-status', label: translate('parsinegar.view.status'), action: 'toggle-status', disabled: false },
        { id: 'read-mode', label: translate('parsinegar.view.read'), action: 'read-mode', disabled: modeDisabled || inRead },
        { id: 'write-mode', label: translate('parsinegar.view.write'), action: 'write-mode', disabled: modeDisabled || inWrite },
        { id: 'source-mode', label: translate('parsinegar.view.source'), action: 'source-mode', disabled: modeDisabled || rawSource },
      ],
    },
    {
      id: 'help',
      label: translate('parsinegar.menu.help'),
      items: helpItems,
    },
  ];
}
