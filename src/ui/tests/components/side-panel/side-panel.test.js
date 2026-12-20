// Verifies the side panel element.
import '../../setup-dom.js';
import '../../setup-styles.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { RENAME_ERROR_TIMEOUT_MS, TAG } from '../../../components/side-panel/side-panel.js';

function createEvents() {
  return {
    subscribe: () => () => {},
    publish: () => ({ success: true }),
  };
}

function flush() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function flushMicrotasks() {
  return new Promise((resolve) => queueMicrotask(() => queueMicrotask(() => queueMicrotask(resolve))));
}

function mount(refs = {}) {
  const element = document.createElement(TAG);
  element.connect({
    infrastructure: { events: createEvents() },
    refs: {
      t: (key) => key,
      assetBaseUrl: 'http://localhost/assets/',
      activeView: 'files',
      items: [],
      currentId: null,
      documentText: '',
      ...refs,
    },
  });
  document.body.append(element);
  return element;
}

test('should_render_files_view_when_mounted', async () => {
  const element = mount({
    items: [{ id: 'a', title: 'اول' }],
    currentId: 'a',
  });
  try {
    await flush();
    assert.ok(element.shadowRoot.querySelector('[part="side"]'));
    assert.ok(element.shadowRoot.querySelector('[data-doc-id="a"]'));
  } finally {
    element.remove();
  }
});

test('should_emit_sync_configure_when_save_is_clicked', async () => {
  const element = mount({ activeView: 'sync', sync: null });
  try {
    await flush();
    const seen = [];
    element.addEventListener('sync-configure', (event) => seen.push(event.detail));
    element.shadowRoot.querySelector('[data-sync-field="repo"]').value = 'u/r';
    element.shadowRoot.querySelector('[data-sync-field="branch"]').value = 'main';
    element.shadowRoot.querySelector('[data-sync-field="token"]').value = 'tok';
    element.shadowRoot.querySelector('[data-sync-save]').click();
    await flush();
    assert.deepEqual(seen, [{ kind: 'git', repo: 'u/r', branch: 'main', token: 'tok', baseUrl: '' }]);
  } finally {
    element.remove();
  }
});

test('should_emit_gitlab_kind_and_base_url_when_save_is_clicked', async () => {
  const element = mount({ activeView: 'sync', sync: null });
  try {
    await flush();
    const seen = [];
    element.addEventListener('sync-configure', (event) => seen.push(event.detail));
    element.shadowRoot.querySelector('input[data-sync-field="git-kind"][value="gitlab"]').checked = true;
    element.shadowRoot.querySelector('[data-sync-field="repo"]').value = 'u/r';
    element.shadowRoot.querySelector('[data-sync-field="token"]').value = 'tok';
    element.shadowRoot.querySelector('[data-sync-field="baseUrl"]').value = 'https://git.self.test';
    element.shadowRoot.querySelector('[data-sync-save]').click();
    await flush();
    assert.deepEqual(seen, [{ kind: 'gitlab', repo: 'u/r', branch: 'main', token: 'tok', baseUrl: 'https://git.self.test' }]);
  } finally {
    element.remove();
  }
});

test('should_emit_help_open_full_when_help_action_is_clicked', async () => {
  const element = mount({ activeView: 'help' });
  try {
    await flush();
    const seen = [];
    element.addEventListener('help-open-full', (event) => seen.push(event.detail));
    element.shadowRoot.querySelector('[data-help-full]').click();
    await flush();
    assert.deepEqual(seen, [{}]);
  } finally {
    element.remove();
  }
});

test('should_emit_sync_ignore_save_with_cleaned_patterns_when_clicked', async () => {
  const element = mount({ activeView: 'sync', sync: null });
  try {
    await flush();
    const seen = [];
    element.addEventListener('sync-ignore-save', (event) => seen.push(event.detail));
    element.shadowRoot.querySelector('[data-sync-field="ignore"]').value = '  پیش‌نویس  \n\n# نظر\nکار/';
    // Real flow: the input event enables the button, then the click saves.
    element.shadowRoot.querySelector('[data-sync-field="ignore"]').dispatchEvent(new Event('input', { bubbles: true }));
    element.shadowRoot.querySelector('[data-sync-ignore-save]').click();
    await flush();
    assert.deepEqual(seen, [{ patterns: ['پیش‌نویس', 'کار/'] }]);
  } finally {
    element.remove();
  }
});

test('should_hold_ignore_save_disabled_until_patterns_change', async () => {
  const element = mount({
    activeView: 'sync',
    sync: { configured: false, repo: null, branch: null, lastSyncText: null, errorText: null, busy: false, ignoreText: 'پیش‌نویس' },
  });
  try {
    await flush();
    const button = element.shadowRoot.querySelector('[data-sync-ignore-save]');
    const area = element.shadowRoot.querySelector('[data-sync-field="ignore"]');
    assert.equal(button.disabled, true, 'expected the saved state to disable the button');
    area.value = '  پیش‌نویس  \n# یادداشت\n';
    area.dispatchEvent(new Event('input', { bubbles: true }));
    await flush();
    assert.equal(button.disabled, true, 'comment-only edits are not patterns');
    area.value = 'پیش‌نویس\nکار/';
    area.dispatchEvent(new Event('input', { bubbles: true }));
    await flush();
    assert.equal(button.disabled, false, 'expected a new pattern to enable the button');
    area.value = 'پیش‌نویس';
    area.dispatchEvent(new Event('input', { bubbles: true }));
    await flush();
    assert.equal(button.disabled, true, 'expected reverting to the stored patterns to disable it again');
  } finally {
    element.remove();
  }
});

test('should_emit_sync_actions_when_configured_buttons_are_clicked', async () => {
  const element = mount({
    activeView: 'sync',
    sync: { configured: true, repo: 'u/r', branch: 'main', lastSyncText: null, errorText: null },
  });
  try {
    await flush();
    const seen = [];
    element.addEventListener('sync-now', () => seen.push('now'));
    element.addEventListener('sync-remove', () => seen.push('remove'));
    element.shadowRoot.querySelector('[data-sync-now]').click();
    await flush();
    element.shadowRoot.querySelector('[data-sync-remove]').click();
    await flush();
    assert.deepEqual(seen, ['now', 'remove']);
  } finally {
    element.remove();
  }
});

test('should_render_auto_commit_checkbox_from_snapshot_when_configured', async () => {
  const element = mount({
    activeView: 'sync',
    sync: { configured: true, repo: 'u/r', branch: 'main', lastSyncText: null, errorText: null, autoCommit: false },
  });
  try {
    await flush();
    const checkbox = element.shadowRoot.querySelector('[data-sync-field="autoCommit"]');
    assert.ok(checkbox, 'expected the checkbox in the sync view');
    assert.equal(checkbox.checked, false);
    assert.ok(element.shadowRoot.textContent.includes('parsinegar.sync.auto-commit'));
  } finally {
    element.remove();
  }
});

test('should_emit_sync_auto_commit_when_checkbox_is_toggled', async () => {
  const element = mount({
    activeView: 'sync',
    sync: { configured: true, repo: 'u/r', branch: 'main', lastSyncText: null, errorText: null, autoCommit: true },
  });
  try {
    await flush();
    const seen = [];
    element.addEventListener('sync-auto-commit', (event) => seen.push(event.detail));
    const checkbox = element.shadowRoot.querySelector('[data-sync-field="autoCommit"]');
    checkbox.checked = false;
    checkbox.dispatchEvent(new Event('change', { bubbles: true }));
    await flush();
    assert.deepEqual(seen, [{ enabled: false }]);
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change', { bubbles: true }));
    await flush();
    assert.deepEqual(seen, [{ enabled: false }, { enabled: true }]);
  } finally {
    element.remove();
  }
});

test('should_emit_open_when_document_button_is_clicked', async () => {
  const element = mount({
    items: [{ id: 'a', title: 'اول' }],
    currentId: null,
  });
  try {
    await flush();
    const seen = [];
    element.addEventListener('document-open', (event) => seen.push(event.detail));
    element.shadowRoot.querySelector('[data-doc-id="a"]').click();
    await flush();
    assert.deepEqual(seen, [{ id: 'a' }]);
  } finally {
    element.remove();
  }
});

test('should_emit_create_when_new_button_is_clicked', async () => {
  const element = mount({ items: [], currentId: null });
  try {
    await flush();
    const seen = [];
    element.addEventListener('document-create', () => seen.push('created'));
    element.shadowRoot.querySelector('[part="docs-new"]').click();
    await flush();
    assert.deepEqual(seen, ['created']);
  } finally {
    element.remove();
  }
});

test('should_emit_import_when_import_button_is_clicked', async () => {
  const element = mount({ items: [], currentId: null });
  try {
    await flush();
    const seen = [];
    element.addEventListener('document-import', () => seen.push('import'));
    element.shadowRoot.querySelector('[part="docs-import"]').click();
    await flush();
    assert.deepEqual(seen, ['import']);
  } finally {
    element.remove();
  }
});

test('should_toggle_file_menu_when_menu_button_is_clicked', async () => {
  const element = mount({ items: [{ id: 'a', title: 'اول' }], currentId: null });
  try {
    await flush();
    assert.equal(element.shadowRoot.querySelector('[part="file-menu"]'), null);
    element.shadowRoot.querySelector('[data-doc-menu="a"]').click();
    await flush();
    assert.ok(element.shadowRoot.querySelector('[part="file-menu"]'));
    assert.equal(
      element.shadowRoot.querySelector('[data-doc-menu="a"]').getAttribute('aria-expanded'),
      'true',
    );
    element.shadowRoot.querySelector('[data-doc-menu="a"]').click();
    await flush();
    assert.equal(element.shadowRoot.querySelector('[part="file-menu"]'), null);
  } finally {
    element.remove();
  }
});

test('should_emit_file_actions_when_menu_items_are_clicked', async () => {
  const cases = [
    ['[data-file-download="a"]', 'document-download'],
    ['[data-file-download-html="a"]', 'document-download-html'],
    ['[data-file-properties="a"]', 'document-properties'],
    ['[data-file-delete="a"]', 'document-delete'],
  ];
  for (const [selector, type] of cases) {
    const element = mount({ items: [{ id: 'a', title: 'اول' }], currentId: null });
    try {
      await flush();
      const seen = [];
      element.addEventListener(type, (event) => seen.push(event.detail));
      element.shadowRoot.querySelector('[data-doc-menu="a"]').click();
      await flush();
      element.shadowRoot.querySelector(selector).click();
      await flush();
      assert.deepEqual(seen, [{ id: 'a' }]);
      assert.equal(element.shadowRoot.querySelector('[part="file-menu"]'), null);
    } finally {
      element.remove();
    }
  }
});

test('should_start_inline_rename_when_rename_is_chosen', async () => {
  const element = mount({ items: [{ id: 'a', title: 'اول' }], currentId: null });
  try {
    await flush();
    element.shadowRoot.querySelector('[data-doc-menu="a"]').click();
    await flush();
    element.shadowRoot.querySelector('[data-file-rename="a"]').click();
    await flush();
    const input = element.shadowRoot.querySelector('[data-rename-input="a"]');
    assert.ok(input);
    assert.equal(input.value, 'اول');
  } finally {
    element.remove();
  }
});

test('should_emit_rename_when_enter_is_pressed', async () => {
  const element = mount({ items: [{ id: 'a', title: 'اول' }], currentId: null });
  try {
    await flush();
    element.shadowRoot.querySelector('[data-doc-menu="a"]').click();
    await flush();
    element.shadowRoot.querySelector('[data-file-rename="a"]').click();
    await flush();
    const seen = [];
    element.addEventListener('document-rename', (event) => seen.push(event.detail));
    const input = element.shadowRoot.querySelector('[data-rename-input="a"]');
    input.value = 'تازه';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await flush();
    assert.deepEqual(seen, [{ id: 'a', title: 'تازه' }]);
  } finally {
    element.remove();
  }
});

test('should_cancel_rename_when_escape_is_pressed', async () => {
  const element = mount({ items: [{ id: 'a', title: 'اول' }], currentId: null });
  try {
    await flush();
    element.shadowRoot.querySelector('[data-doc-menu="a"]').click();
    await flush();
    element.shadowRoot.querySelector('[data-file-rename="a"]').click();
    await flush();
    assert.ok(element.shadowRoot.querySelector('[data-rename-input="a"]'));
    const seen = [];
    element.addEventListener('document-rename', (event) => seen.push(event.detail));
    element.shadowRoot.querySelector('[data-rename-input="a"]').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await flush();
    assert.deepEqual(seen, []);
    assert.equal(element.shadowRoot.querySelector('[data-rename-input="a"]'), null);
  } finally {
    element.remove();
  }
});

test('should_auto_dismiss_rename_error_and_preserve_draft_input', async (t) => {
  const element = mount({ items: [{ id: 'a', title: 'اول' }], currentId: null });
  try {
    await flush();
    element.shadowRoot.querySelector('[data-doc-menu="a"]').click();
    await flush();
    element.shadowRoot.querySelector('[data-file-rename="a"]').click();
    await flush();
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const input = element.shadowRoot.querySelector('[data-rename-input="a"]');
    input.value = 'دوم';
    element.configure({ renameError: 'parsinegar.documents.duplicate' });
    await flushMicrotasks();
    const banner = element.shadowRoot.querySelector('[part="docs-error"]');
    assert.ok(banner, 'expected the warning banner rendered');
    assert.equal(banner.getAttribute('role'), 'alert');
    assert.equal(element.shadowRoot.querySelector('[data-rename-input="a"]').value, 'دوم', 'expected typed draft preserved');
    t.mock.timers.tick(RENAME_ERROR_TIMEOUT_MS - 1);
    assert.ok(element.shadowRoot.querySelector('[part="docs-error"]'), 'expected banner still visible before timeout');
    t.mock.timers.tick(1);
    assert.equal(element.shadowRoot.querySelector('[part="docs-error"]'), null, 'expected banner auto-dismissed');
    assert.equal(element.shadowRoot.querySelector('[data-rename-input="a"]').value, 'دوم', 'expected draft preserved after dismissal');
    element.configure({ renameError: 'parsinegar.documents.duplicate' });
    await flushMicrotasks();
    assert.ok(element.shadowRoot.querySelector('[part="docs-error"]'), 'expected banner able to reappear after dismissal');
  } finally {
    t.mock.timers.reset();
    element.remove();
  }
});

test('should_dismiss_rename_error_immediately_when_input_changes', async (t) => {
  const element = mount({ items: [{ id: 'a', title: 'اول' }], currentId: null });
  try {
    await flush();
    element.shadowRoot.querySelector('[data-doc-menu="a"]').click();
    await flush();
    element.shadowRoot.querySelector('[data-file-rename="a"]').click();
    await flush();
    t.mock.timers.enable({ apis: ['setTimeout'] });
    element.configure({ renameError: 'parsinegar.documents.duplicate' });
    await flushMicrotasks();
    assert.ok(element.shadowRoot.querySelector('[part="docs-error"]'));
    const input = element.shadowRoot.querySelector('[data-rename-input="a"]');
    input.value = 'سوم';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    assert.equal(element.shadowRoot.querySelector('[part="docs-error"]'), null, 'expected banner cleared on input');
    assert.equal(element.shadowRoot.querySelector('[data-rename-input="a"]'), input, 'expected input node kept intact');
    t.mock.timers.tick(RENAME_ERROR_TIMEOUT_MS);
    assert.equal(element.shadowRoot.querySelector('[part="docs-error"]'), null);
  } finally {
    t.mock.timers.reset();
    element.remove();
  }
});

test('should_clear_rename_error_timer_when_disconnected', async (t) => {
  const element = mount({ items: [{ id: 'a', title: 'اول' }], currentId: null });
  try {
    await flush();
    element.beginRename('a');
    await flush();
    t.mock.timers.enable({ apis: ['setTimeout'] });
    element.configure({ renameError: 'parsinegar.documents.duplicate' });
    await flushMicrotasks();
    assert.ok(element.shadowRoot.querySelector('[part="docs-error"]'));
    element.remove();
    t.mock.timers.tick(RENAME_ERROR_TIMEOUT_MS);
  } finally {
    t.mock.timers.reset();
    element.remove();
  }
});

test('should_emit_jump_when_outline_item_is_clicked', async () => {
  const element = mount({ activeView: 'outline', documentText: '# الف\nمتن' });
  try {
    await flush();
    const seen = [];
    element.addEventListener('outline-jump', (event) => seen.push(event.detail));
    element.shadowRoot.querySelector('[data-line="1"]').click();
    await flush();
    assert.deepEqual(seen, [{ line: 1 }]);
  } finally {
    element.remove();
  }
});

test('should_emit_close_when_close_button_is_clicked', async () => {
  const element = mount();
  try {
    await flush();
    const seen = [];
    element.addEventListener('side-close', () => seen.push('closed'));
    element.shadowRoot.querySelector('[part="side-close"]').click();
    await flush();
    assert.deepEqual(seen, ['closed']);
  } finally {
    element.remove();
  }
});

test('should_update_content_when_configured', async () => {
  const element = mount({ activeView: 'files', items: [], currentId: null });
  try {
    await flush();
    assert.equal(element.shadowRoot.querySelector('[data-doc-id="a"]'), null);
    element.configure({
      activeView: 'files',
      items: [{ id: 'a', title: 'اول' }],
      currentId: null,
      documentText: '',
    });
    await flush();
    assert.ok(element.shadowRoot.querySelector('[data-doc-id="a"]'));
  } finally {
    element.remove();
  }
});

test('should_skip_render_when_outline_is_unchanged', async () => {
  const items = [];
  const element = mount({ activeView: 'outline', items, documentText: '# الف' });
  try {
    await flush();
    const first = element.shadowRoot.querySelector('[data-line="1"]');
    assert.ok(first);
    element.configure({ activeView: 'outline', items, currentId: null, documentText: '# الف' });
    await flush();
    assert.equal(element.shadowRoot.querySelector('[data-line="1"]'), first);
  } finally {
    element.remove();
  }
});

test('should_render_settings_when_settings_view_is_active', async () => {
  const element = mount({
    activeView: 'settings',
    settings: { theme: 'dark', direction: 'rtl', fontSize: 18 },
    formatNumber: (value) => `【${value}】`,
  });
  try {
    await flush();
    const checked = element.shadowRoot.querySelector('input[data-setting="theme"]:checked');
    assert.equal(checked?.value, 'dark');
    assert.equal(
      element.shadowRoot.querySelector('input[data-setting="direction"]:checked')?.value,
      'rtl',
    );
    assert.equal(element.shadowRoot.querySelector('[part="settings-value"]')?.textContent, '【18】');
  } finally {
    element.remove();
  }
});

test('should_emit_setting_change_when_radio_changes', async () => {
  const element = mount({
    activeView: 'settings',
    settings: { theme: 'dark', direction: 'rtl', fontSize: 18 },
  });
  try {
    await flush();
    const seen = [];
    element.addEventListener('settings-change', (event) => seen.push(event.detail));
    const input = element.shadowRoot.querySelector('input[data-setting="theme"][value="light"]');
    input.checked = true;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await flush();
    assert.deepEqual(seen, [{ key: 'theme', value: 'light' }]);
  } finally {
    element.remove();
  }
});

test('should_emit_settings_wipe_when_wipe_button_is_clicked', async () => {
  const element = mount({
    activeView: 'settings',
    settings: { theme: 'dark', direction: 'rtl', fontSize: 18 },
  });
  try {
    await flush();
    const seen = [];
    element.addEventListener('settings-wipe', (event) => seen.push(event.detail));
    element.shadowRoot.querySelector('[data-settings-wipe]').click();
    await flush();
    assert.equal(seen.length, 1, 'expected exactly one wipe request');
  } finally {
    element.remove();
  }
});

test('should_emit_setting_step_when_stepper_is_clicked', async () => {
  const element = mount({
    activeView: 'settings',
    settings: { theme: 'dark', direction: 'rtl', fontSize: 18 },
  });
  try {
    await flush();
    const seen = [];
    element.addEventListener('settings-step', (event) => seen.push(event.detail));
    element.shadowRoot.querySelector('[part="settings-more"]').click();
    await flush();
    assert.deepEqual(seen, [{ key: 'fontSize', delta: 1 }]);
  } finally {
    element.remove();
  }
});

test('should_highlight_outline_heading_when_active_line_is_configured', async () => {
  const element = mount({ activeView: 'outline', documentText: '# الف\nمتن\n## ب' });
  try {
    await flush();
    assert.equal(element.shadowRoot.querySelector('[aria-current="true"]'), null);
    element.configure({ activeLine: 3 });
    await flush();
    const current = element.shadowRoot.querySelector('[aria-current="true"]');
    assert.equal(current?.getAttribute('data-line'), '3');
  } finally {
    element.remove();
  }
});

test('should_skip_render_when_active_line_is_unchanged', async () => {
  const element = mount({ activeView: 'outline', documentText: '# الف\nمتن' });
  try {
    await flush();
    element.configure({ activeLine: 1 });
    await flush();
    const first = element.shadowRoot.querySelector('[data-line="1"]');
    assert.ok(first);
    element.configure({ activeLine: 1 });
    await flush();
    assert.equal(element.shadowRoot.querySelector('[data-line="1"]'), first);
  } finally {
    element.remove();
  }
});

test('should_collapse_children_when_toggle_is_clicked', async () => {
  const element = mount({ activeView: 'outline', documentText: '# الف\n## ب\n# ج' });
  try {
    await flush();
    assert.ok(element.shadowRoot.querySelector('[data-line="2"]'));
    element.shadowRoot.querySelector('[data-outline-toggle="1"]').click();
    await flush();
    assert.equal(element.shadowRoot.querySelector('[data-line="2"]'), null);
    assert.equal(element.shadowRoot.querySelector('[data-outline-toggle="1"]').getAttribute('aria-expanded'), 'false');
    assert.ok(element.shadowRoot.querySelector('[data-line="3"]'));
    element.shadowRoot.querySelector('[data-outline-toggle="1"]').click();
    await flush();
    assert.ok(element.shadowRoot.querySelector('[data-line="2"]'));
  } finally {
    element.remove();
  }
});

test('should_reset_collapse_when_document_changes', async () => {
  const element = mount({ activeView: 'outline', documentText: '# الف\n## ب' });
  try {
    await flush();
    element.shadowRoot.querySelector('[data-outline-toggle="1"]').click();
    await flush();
    assert.equal(element.shadowRoot.querySelector('[data-line="2"]'), null);
    element.configure({ documentText: '# تازه\n## نو' });
    await flush();
    assert.ok(element.shadowRoot.querySelector('[data-line="2"]'));
  } finally {
    element.remove();
  }
});

test('should_render_toggle_without_parent_event_when_clicked', async () => {
  const element = mount({ activeView: 'outline', documentText: '# الف\n## ب' });
  try {
    await flush();
    const seen = [];
    element.addEventListener('outline-jump', (event) => seen.push(event.detail));
    element.shadowRoot.querySelector('[data-outline-toggle="1"]').click();
    await flush();
    assert.deepEqual(seen, []);
  } finally {
    element.remove();
  }
});

function rowOrder(element) {
  return [...element.shadowRoot.querySelectorAll('[data-doc-id]')]
    .map((button) => button.getAttribute('data-doc-id'));
}

test('should_render_sort_button_without_menu_when_mounted', async () => {
  const element = mount({ items: [{ id: 'a', title: 'اول' }], currentId: null });
  try {
    await flush();
    assert.ok(element.shadowRoot.querySelector('[data-doc-sort]'), 'expected the sort button');
    assert.ok(element.shadowRoot.querySelector('[part="docs-new"] svg use, [part="docs-new"] svg'), 'expected the new icon');
    assert.equal(element.shadowRoot.querySelector('[data-files-sort]'), null);
  } finally {
    element.remove();
  }
});

test('should_toggle_sort_menu_when_sort_button_is_clicked', async () => {
  const element = mount({ items: [{ id: 'a', title: 'اول' }], currentId: null });
  try {
    await flush();
    element.shadowRoot.querySelector('[data-doc-sort]').click();
    await flush();
    assert.ok(element.shadowRoot.querySelector('[data-files-sort="name"]'), 'expected the menu open');
    assert.equal(element.shadowRoot.querySelector('[data-doc-sort]').getAttribute('aria-expanded'), 'true');
    element.shadowRoot.querySelector('[data-doc-sort]').click();
    await flush();
    assert.equal(element.shadowRoot.querySelector('[data-files-sort]'), null);
  } finally {
    element.remove();
  }
});

test('should_emit_sort_when_menu_option_is_clicked', async () => {
  const element = mount({
    items: [
      { id: 'a', title: 'یادداشت', createdAt: 300, updatedAt: 300 },
      { id: 'b', title: 'اول', createdAt: 100, updatedAt: 100 },
    ],
    currentId: null,
  });
  try {
    await flush();
    assert.deepEqual(rowOrder(element), ['a', 'b']);
    const seen = [];
    element.addEventListener('files-sort', (event) => seen.push(event.detail));
    element.shadowRoot.querySelector('[data-doc-sort]').click();
    await flush();
    element.shadowRoot.querySelector('[data-files-sort="name-desc"]').click();
    await flush();
    assert.deepEqual(seen, [{ mode: 'name-desc' }]);
    // The parent owns the mode: the menu closes, rows stay until configure.
    assert.equal(element.shadowRoot.querySelector('[data-files-sort]'), null);
    assert.deepEqual(rowOrder(element), ['a', 'b']);
  } finally {
    element.remove();
  }
});

test('should_apply_configured_sort_when_received', async () => {
  const element = mount({
    items: [
      { id: 'a', title: 'یادداشت', createdAt: 300, updatedAt: 300 },
      { id: 'b', title: 'اول', createdAt: 100, updatedAt: 100 },
    ],
    currentId: null,
  });
  try {
    await flush();
    assert.deepEqual(rowOrder(element), ['a', 'b']);
    element.configure({ sortMode: 'name' });
    await flush();
    assert.deepEqual(rowOrder(element), ['b', 'a']);
    element.shadowRoot.querySelector('[data-doc-sort]').click();
    await flush();
    assert.equal(element.shadowRoot.querySelector('[data-files-sort="name"]').getAttribute('aria-checked'), 'true');
    element.configure({ sortMode: 'nope' });
    await flush();
    assert.deepEqual(rowOrder(element), ['b', 'a'], 'expected the last valid mode kept');
  } finally {
    element.remove();
  }
});

test('should_distinguish_checked_option_when_sort_menu_renders', async () => {
  const element = mount({ items: [{ id: 'a', title: 'اول' }], currentId: null });
  try {
    await flush();
    const style = element.shadowRoot.querySelector('style[data-pey-stylesheet]');
    assert.ok(style, 'expected the attached kit stylesheet');
    assert.ok(
      style.textContent.includes('[part="docs-sort-wrap"] [part="file-menu-item"][aria-checked="true"]'),
      'expected the checked-option rule',
    );
    assert.ok(
      style.textContent.includes('color-mix(in srgb, var(--pey-color-accent, #5eead4) 18%, transparent)'),
      'expected the accent wash for the checked option',
    );
  } finally {
    element.remove();
  }
});

test('should_lock_ignore_box_width_with_vertical_growth_when_rendered', async () => {
  const element = mount({ items: [{ id: 'a', title: 'اول' }], currentId: null });
  try {
    await flush();
    const style = element.shadowRoot.querySelector('style[data-pey-stylesheet]');
    assert.ok(style, 'expected the attached kit stylesheet');
    const text = style.textContent;
    const rule = text.slice(text.indexOf('[data-sync-field="ignore"]'));
    assert.ok(rule.includes('max-inline-size: 100%'), 'expected the width locked to the panel');
    assert.ok(rule.includes('resize: vertical'), 'expected vertical-only resizing');
    assert.ok(rule.includes('max-block-size'), 'expected a capped growth');
  } finally {
    element.remove();
  }
});

test('should_tint_experimental_notice_when_rendered', async () => {
  const element = mount({ items: [{ id: 'a', title: 'اول' }], currentId: null });
  try {
    await flush();
    const style = element.shadowRoot.querySelector('style[data-pey-stylesheet]');
    assert.ok(style, 'expected the attached kit stylesheet');
    const text = style.textContent;
    const rule = text.slice(text.indexOf('[part="settings-notice"]'));
    assert.ok(rule.includes('background-color'), 'expected the soft tint');
    assert.ok(rule.includes('border'), 'expected the matching edge');
  } finally {
    element.remove();
  }
});

test('should_anchor_files_bar_tooltips_below_buttons_when_rendered', async () => {
  const element = mount({ items: [{ id: 'a', title: 'اول' }], currentId: null });
  try {
    await flush();
    const style = element.shadowRoot.querySelector('style[data-pey-stylesheet]');
    assert.ok(style, 'expected the attached kit stylesheet');
    assert.ok(
      style.textContent.includes('[part="files-bar"] [data-tooltip]:not([data-tooltip=""])::after'),
      'expected the files-bar tooltip rule',
    );
    assert.ok(style.textContent.includes('left: 50%'), 'expected direction-free centering');
  } finally {
    element.remove();
  }
});

test('should_outline_primary_actions_when_rendered', async () => {
  const element = mount({ items: [{ id: 'a', title: 'اول' }], currentId: null });
  try {
    await flush();
    const style = element.shadowRoot.querySelector('style[data-pey-stylesheet]');
    assert.ok(style, 'expected the attached kit stylesheet');
    assert.ok(
      style.textContent.includes('[part="settings-button"][data-primary]'),
      'expected the primary settings rule',
    );
    const buttonRule = style.textContent.slice(style.textContent.indexOf('[part="settings-button"] {'));
    assert.ok(buttonRule.includes('font-size: 0.8rem'), 'expected text-sized action buttons');
  } finally {
    element.remove();
  }
});
test('should_shrink_sort_menu_when_rendered', async () => {
  const element = mount({ items: [{ id: 'a', title: 'اول' }], currentId: null });
  try {
    await flush();
    const style = element.shadowRoot.querySelector('style[data-pey-stylesheet]');
    assert.ok(style, 'expected the attached kit stylesheet');
    assert.ok(
      style.textContent.includes('[part="docs-sort-wrap"] [part="file-menu"]'),
      'expected the sort-menu rule',
    );
    assert.ok(style.textContent.includes('font-size: 0.85rem'), 'expected the smaller menu type');
  } finally {
    element.remove();
  }
});

test('should_match_menubar_type_size_when_file_menu_is_rendered', async () => {
  const element = mount({ items: [{ id: 'a', title: 'اول' }], currentId: null });
  try {
    await flush();
    const style = element.shadowRoot.querySelector('style[data-pey-stylesheet]');
    assert.ok(style, 'expected the attached kit stylesheet');
    const text = style.textContent;
    const rule = text.slice(text.indexOf('[part="file-menu"]'));
    assert.ok(rule.includes('font-size: 12px'), 'expected the menubar dropdown type size');
  } finally {
    element.remove();
  }
});

test('should_report_folder_toggle_upward_when_clicked', async () => {
  const element = mount({
    items: [{ id: 'd', title: 'سند', folderId: 'f1' }],
    folders: [{ id: 'f1', name: 'کار', parentId: null }],
    currentId: null,
  });
  try {
    await flush();
    assert.ok(element.shadowRoot.querySelector('[data-doc-id="d"]'), 'expected the nested document');
    const seen = [];
    element.addEventListener('folder-toggle', (event) => seen.push(event.detail));
    element.shadowRoot.querySelector('[data-folder-toggle="f1"]').click();
    await flush();
    assert.deepEqual(seen, [{ id: 'f1' }]);
    assert.ok(element.shadowRoot.querySelector('[data-doc-id="d"]'), 'expected the panel to wait for the parent word');
    element.configure({ folderCollapsed: ['f1'] });
    await flush();
    assert.equal(element.shadowRoot.querySelector('[data-doc-id="d"]'), null, 'expected the parent-owned collapse to hide the document');
  } finally {
    element.remove();
  }
});

test('should_emit_folder_events_when_folder_menu_is_used', async () => {
  const element = mount({
    items: [],
    folders: [{ id: 'f1', name: 'کار', parentId: null }],
    currentId: null,
  });
  try {
    await flush();
    const seen = [];
    element.addEventListener('folder-create-document', (event) => seen.push(['create-doc', event.detail]));
    element.addEventListener('folder-delete', (event) => seen.push(['delete', event.detail]));
    element.shadowRoot.querySelector('[data-doc-menu="folder:f1"]').click();
    await flush();
    element.shadowRoot.querySelector('[data-folder-new-doc="f1"]').click();
    await flush();
    element.shadowRoot.querySelector('[data-doc-menu="folder:f1"]').click();
    await flush();
    element.shadowRoot.querySelector('[data-folder-delete="f1"]').click();
    await flush();
    assert.deepEqual(seen, [
      ['create-doc', { folderId: 'f1' }],
      ['delete', { id: 'f1' }],
    ]);
  } finally {
    element.remove();
  }
});

test('should_emit_move_when_move_target_is_clicked', async () => {
  const element = mount({
    items: [{ id: 'd', title: 'سند' }],
    folders: [{ id: 'f1', name: 'کار', parentId: null }],
    currentId: null,
  });
  try {
    await flush();
    const seen = [];
    element.addEventListener('document-move', (event) => seen.push(event.detail));
    element.shadowRoot.querySelector('[data-doc-menu="d"]').click();
    await flush();
    element.shadowRoot.querySelector('[data-move-toggle="d"]').click();
    await flush();
    element.shadowRoot.querySelector('[data-move-to="d|f1"]').click();
    await flush();
    assert.deepEqual(seen, [{ id: 'd', folderId: 'f1' }]);
  } finally {
    element.remove();
  }
});

test('should_render_plain_files_view_when_mindmap_is_active_view', async () => {
  const element = mount({
    activeView: 'mindmap',
    items: [
      { id: 'm', title: 'نقشه', folderId: null, content: '- الف\n  - ب' },
      { id: 'p', title: 'متن', folderId: null, content: 'متن ساده' },
    ],
    currentId: 'm',
    documentText: '- الف\n  - ب',
  });
  try {
    await flush();
    // The flag is beside the map: without it (another rail pick, like the
    // outline) the full plain files list shows.
    assert.equal(
      element.shadowRoot.querySelector('[part="side-title"]').textContent,
      'parsinegar.views.files',
    );
    assert.ok(element.shadowRoot.querySelector('[data-doc-id="m"]'), 'expected the map document');
    assert.ok(element.shadowRoot.querySelector('[data-doc-id="p"]'), 'expected the plain document');
    assert.equal(element.shadowRoot.querySelector('[data-mindmap-new]'), null, 'expected no mindmap button');
    assert.ok(element.shadowRoot.querySelector('[part="docs-new"]'), 'expected the plain create button');
  } finally {
    element.remove();
  }
});

test('should_narrow_picker_to_maps_but_keep_plain_buttons_when_mindmap_mode', async () => {
  const element = mount({
    mindmapMode: true,
    activeView: 'files',
    items: [
      { id: 'm', title: 'نقشه', folderId: null, content: '- الف\n  - ب' },
      { id: 'p', title: 'متن', folderId: null, content: 'متن ساده' },
    ],
    currentId: 'm',
    documentText: '- الف\n  - ب',
  });
  try {
    await flush();
    // The content narrows, the buttons stay the files view's own.
    assert.ok(element.shadowRoot.querySelector('[data-doc-id="m"]'), 'expected the map document');
    assert.equal(element.shadowRoot.querySelector('[data-doc-id="p"]'), null, 'expected the plain document hidden');
    assert.equal(element.shadowRoot.querySelector('[data-mindmap-new]'), null, 'expected no mindmap button');
    assert.ok(element.shadowRoot.querySelector('[part="docs-new"]'), 'expected the plain create button');
    assert.ok(element.shadowRoot.querySelector('[part="docs-folder-new"]'), 'expected the plain folder button');
    assert.ok(element.shadowRoot.querySelector('[part="docs-import"]'), 'expected the plain import button');
    const seen = [];
    element.addEventListener('document-create', () => seen.push(true));
    element.shadowRoot.querySelector('[part="docs-new"]').click();
    await flush();
    assert.deepEqual(seen, [true], 'expected the plain create event');
  } finally {
    element.remove();
  }
});

test('should_hide_folders_without_maps_when_mindmap_mode_is_on', async () => {
  const element = mount({
    mindmapMode: true,
    items: [
      { id: 'm', title: 'نقشه', folderId: 'f1', content: '- الف' },
      { id: 'p', title: 'متن', folderId: 'f2', content: 'متن' },
    ],
    folders: [
      { id: 'f1', name: 'کار', parentId: null },
      { id: 'f2', name: 'بایگانی', parentId: null },
    ],
    currentId: 'm',
    documentText: '- الف',
  });
  try {
    await flush();
    assert.ok(element.shadowRoot.querySelector('[data-doc-id="m"]'), 'expected the map document');
    assert.equal(element.shadowRoot.querySelector('[data-folder-toggle="f2"]'), null);
    assert.ok(element.shadowRoot.querySelector('[data-folder-toggle="f1"]'), 'expected the map folder');
  } finally {
    element.remove();
  }
});
