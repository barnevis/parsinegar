// Verifies the menu bar element (mounts directly, no page needed).
import '../../setup-dom.js';
import '../../setup-styles.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { TAG } from '../../../components/menu-bar/menu-bar.js';

function createEvents() {
  return {
    subscribe: () => () => {},
    publish: () => ({ success: true }),
  };
}

function flush() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function mount(refs = {}) {
  const element = document.createElement(TAG);
  element.connect({
    infrastructure: { events: createEvents() },
    refs: { t: (key) => key, hasDocument: true, assetBaseUrl: 'http://localhost/assets/', ...refs },
  });
  document.body.append(element);
  return element;
}

function openSearch(element) {
  element.shadowRoot.querySelector('[data-search-toggle]').click();
  return flush();
}

test('should_render_menus_without_brand_when_mounted', async () => {
  const element = mount();
  try {
    await flush();
    const buttons = [...element.shadowRoot.querySelectorAll('[data-menu]')];
    assert.deepEqual(buttons.map((button) => button.getAttribute('data-menu')), ['file', 'edit', 'insert', 'view', 'help']);
    assert.equal(element.shadowRoot.querySelector('[part="brand"]'), null);
    assert.equal(element.shadowRoot.querySelectorAll('[part="menu-dropdown"]:not([hidden])').length, 0);
  } finally {
    element.remove();
  }
});

test('should_toggle_dropdown_when_menu_button_is_clicked', async () => {
  const element = mount();
  try {
    await flush();
    const openButton = () => element.shadowRoot.querySelector('[data-menu="file"]');
    openButton().click();
    await flush();
    assert.equal(element.shadowRoot.querySelector('[data-menu="file"]').getAttribute('aria-expanded'), 'true');
    assert.equal(element.shadowRoot.querySelectorAll('[part="menu-dropdown"]:not([hidden])').length, 1);
    openButton().click();
    await flush();
    assert.equal(element.shadowRoot.querySelector('[data-menu="file"]').getAttribute('aria-expanded'), 'false');
  } finally {
    element.remove();
  }
});

test('should_emit_action_and_close_when_menu_item_is_clicked', async () => {
  const element = mount();
  try {
    await flush();
    const seen = [];
    element.addEventListener('menu-action', (event) => seen.push(event.detail));
    element.shadowRoot.querySelector('[data-menu="edit"]').click();
    await flush();
    element.shadowRoot.querySelector('[data-action="undo"]').click();
    await flush();
    assert.deepEqual(seen, [{ action: 'undo' }]);
    assert.equal(element.shadowRoot.querySelectorAll('[part="menu-dropdown"]:not([hidden])').length, 0);
  } finally {
    element.remove();
  }
});

test('should_disable_delete_without_document_when_configured', async () => {
  const element = mount({ hasDocument: false });
  try {
    await flush();
    const item = element.shadowRoot.querySelector('[data-action="delete-document"]');
    assert.ok(item.disabled);
  } finally {
    element.remove();
  }
});

test('should_close_dropdown_when_escape_is_pressed', async () => {
  const element = mount();
  try {
    await flush();
    element.shadowRoot.querySelector('[data-menu="view"]').click();
    await flush();
    assert.equal(element.shadowRoot.querySelectorAll('[part="menu-dropdown"]:not([hidden])').length, 1);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await flush();
    assert.equal(element.shadowRoot.querySelectorAll('[part="menu-dropdown"]:not([hidden])').length, 0);
  } finally {
    element.remove();
  }
});

test('should_close_dropdown_when_outside_is_clicked', async () => {
  const element = mount();
  try {
    await flush();
    element.shadowRoot.querySelector('[data-menu="view"]').click();
    await flush();
    document.body.click();
    await flush();
    assert.equal(element.shadowRoot.querySelectorAll('[part="menu-dropdown"]:not([hidden])').length, 0);
  } finally {
    element.remove();
  }
});

test('should_paint_chrome_surface_when_mounted', async () => {
  const element = mount();
  try {
    await flush();
    const styles = element.shadowRoot.querySelector('style')?.textContent ?? '';
    assert.ok(styles.includes('background-color: var(--pey-color-surface'));
    assert.ok(styles.includes('border-block-end: 1px solid var(--pey-color-border'));
  } finally {
    element.remove();
  }
});

test('should_keep_button_plain_when_menu_is_open', async () => {
  const element = mount();
  try {
    await flush();
    const openButton = () => element.shadowRoot.querySelector('[data-menu="file"]');
    openButton().click();
    await flush();
    assert.equal(openButton().getAttribute('aria-expanded'), 'true');
    const styles = element.shadowRoot.querySelector('style')?.textContent ?? '';
    assert.ok(!styles.includes('aria-expanded'), 'expected no expanded-state styling');
  } finally {
    element.remove();
  }
});

test('should_show_shortcuts_when_insert_menu_is_open', async () => {  const element = mount();
  try {
    await flush();
    element.shadowRoot.querySelector('[data-menu="insert"]').click();
    await flush();
    const hints = [...element.shadowRoot.querySelectorAll('[part="menu-shortcut"]')].map((node) => node.textContent);
    assert.deepEqual(hints, [
      'Ctrl+H',
      'Ctrl+B',
      'Ctrl+I',
      'Ctrl+Shift+S',
      'Ctrl+Alt+Q',
      'Ctrl+K',
      'Ctrl+`',
      'Ctrl+Shift+U',
      'Ctrl+Shift+L',
      'Ctrl+Shift+T',
      'Ctrl+Shift+H',
      'Ctrl+Shift+M',
      'Ctrl+Shift+Y',
      'Ctrl+Shift+G',
      'Ctrl+Shift+X',
      'Ctrl+E',
    ]);
  } finally {
    element.remove();
  }
});

test('should_render_search_toggle_with_icon_when_mounted', async () => {
  const element = mount();
  try {
    await flush();
    const toggle = element.shadowRoot.querySelector('[data-search-toggle]');
    assert.ok(toggle);
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
    assert.ok(toggle.innerHTML.includes('#search'));
    assert.equal(element.shadowRoot.querySelector('[part="search-dropdown"]').hasAttribute('hidden'), true);
    assert.ok(element.shadowRoot.querySelector('[data-search-form]'));
  } finally {
    element.remove();
  }
});

test('should_disable_search_toggle_without_document_when_configured', async () => {
  const element = mount({ hasDocument: false });
  try {
    await flush();
    assert.ok(element.shadowRoot.querySelector('[data-search-toggle]').disabled);
  } finally {
    element.remove();
  }
});

test('should_open_search_and_focus_query_when_toggled', async () => {
  const element = mount();
  try {
    await flush();
    await openSearch(element);
    const toggle = element.shadowRoot.querySelector('[data-search-toggle]');
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
    assert.equal(element.shadowRoot.querySelector('[part="search-dropdown"]').hasAttribute('hidden'), false);
    assert.equal(element.shadowRoot.activeElement?.getAttribute('data-search-query'), '');
  } finally {
    element.remove();
  }
});

test('should_emit_search_query_when_typing', async () => {
  const element = mount();
  try {
    await flush();
    await openSearch(element);
    const seen = [];
    element.addEventListener('search-query', (event) => seen.push(event.detail));
    const input = element.shadowRoot.querySelector('[data-search-query]');
    input.value = 'سلام';
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await flush();
    assert.deepEqual(seen, [{
      query: 'سلام', replace: '', caseSensitive: false, wholeWord: false, regexp: false, inSelection: false,
    }]);
    assert.equal(element.shadowRoot.querySelector('[part="search-dropdown"]').hasAttribute('hidden'), false);
  } finally {
    element.remove();
  }
});

test('should_emit_search_flag_when_flag_is_changed', async () => {
  const element = mount();
  try {
    await flush();
    await openSearch(element);
    const seen = [];
    element.addEventListener('search-query', (event) => seen.push(event.detail));
    const flag = element.shadowRoot.querySelector('[data-search-flag="regexp"]');
    flag.checked = true;
    flag.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    await flush();
    assert.equal(seen.length, 1);
    assert.equal(seen[0].regexp, true);
  } finally {
    element.remove();
  }
});

test('should_emit_search_action_when_action_is_clicked', async () => {
  const element = mount();
  try {
    await flush();
    await openSearch(element);
    const seen = [];
    element.addEventListener('search-next', (event) => seen.push(event.detail));
    element.shadowRoot.querySelector('[data-search-action="next"]').click();
    await flush();
    assert.equal(seen.length, 1);
    assert.deepEqual(seen[0].query, '');
    assert.equal(element.shadowRoot.querySelector('[part="search-dropdown"]').hasAttribute('hidden'), false);
  } finally {
    element.remove();
  }
});

test('should_step_on_enter_when_query_is_confirmed', async () => {
  const element = mount();
  try {
    await flush();
    await openSearch(element);
    const seen = [];
    element.addEventListener('search-next', (event) => seen.push(event.detail));
    const input = element.shadowRoot.querySelector('[data-search-query]');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
    await flush();
    assert.equal(seen.length, 1);
  } finally {
    element.remove();
  }
});

test('should_emit_search_close_when_escape_is_pressed_in_form', async () => {
  const element = mount();
  try {
    await flush();
    await openSearch(element);
    const seen = [];
    element.addEventListener('search-close', () => seen.push('closed'));
    const input = element.shadowRoot.querySelector('[data-search-query]');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
    await flush();
    assert.deepEqual(seen, ['closed']);
    assert.equal(element.shadowRoot.querySelector('[part="search-dropdown"]').hasAttribute('hidden'), true);
  } finally {
    element.remove();
  }
});

test('should_hide_without_notify_when_outside_is_clicked', async () => {
  const element = mount();
  try {
    await flush();
    await openSearch(element);
    const seen = [];
    element.addEventListener('search-close', () => seen.push('closed'));
    document.body.click();
    await flush();
    assert.equal(element.shadowRoot.querySelector('[part="search-dropdown"]').hasAttribute('hidden'), true);
    assert.deepEqual(seen, []);
  } finally {
    element.remove();
  }
});

test('should_show_result_when_search_is_configured', async () => {
  const element = mount();
  try {
    await flush();
    await openSearch(element);
    element.configure({
      search: { query: 'a', count: { current: 1, total: 2 }, invalidRegexp: false, replaced: null },
    });
    await flush();
    const count = element.shadowRoot.querySelector('[data-search-count]');
    assert.ok(count.textContent.includes('parsinegar.search.count'));
    element.configure({ search: { query: '([', regexp: true, invalidRegexp: true } });
    await flush();
    assert.ok(element.shadowRoot.querySelector('[data-search-message]').textContent.includes('parsinegar.search.invalid-regexp'));
    element.configure({ search: { query: 'a', replaced: 3 } });
    await flush();
    assert.ok(element.shadowRoot.querySelector('[data-search-message]').textContent.includes('parsinegar.search.replaced'));
  } finally {
    element.remove();
  }
});

test('should_paint_search_chrome_when_mounted', async () => {  const element = mount();
  try {
    await flush();
    const styles = element.shadowRoot.querySelector('style')?.textContent ?? '';
    assert.ok(styles.includes('margin-inline-start: auto'));
    assert.ok(styles.includes('inset-inline-end: 0'));
    assert.ok(styles.includes('inline-size: 17rem'));
  } finally {
    element.remove();
  }
});

function fileActions(element) {
  const open = element.shadowRoot.querySelector('[part="menu-dropdown"]:not([hidden])');
  return [...(open?.querySelectorAll('[data-action]') ?? [])].map((node) => node.getAttribute('data-action'));
}

test('should_offer_help_and_lock_when_menus_are_open', async () => {
  const element = mount();
  try {
    await flush();
    element.shadowRoot.querySelector('[data-menu="help"]').click();
    await flush();
    const actions = fileActions(element);
    for (const id of ['open-help', 'about']) {
      assert.ok(actions.includes(id), `expected item: ${id}`);
    }
    assert.ok(!actions.includes('open-changelog'), 'expected no in-app changelog');
    assert.ok(!actions.includes('back-to-documents'));
    assert.ok(!actions.includes('toggle-lock'));
    element.shadowRoot.querySelector('[data-menu="file"]').click();
    await flush();
    assert.ok(fileActions(element).includes('toggle-lock'));
  } finally {
    element.remove();
  }
});

test('should_offer_read_and_write_when_view_menu_is_open', async () => {
  const element = mount();
  try {
    await flush();
    element.shadowRoot.querySelector('[data-menu="view"]').click();
    await flush();
    // Unlocked: write-mode is the active one (disabled), read-mode switches.
    const read = element.shadowRoot.querySelector('[data-action="read-mode"]');
    const write = element.shadowRoot.querySelector('[data-action="write-mode"]');
    assert.ok(read && write);
    assert.equal(read.disabled, false);
    assert.equal(write.disabled, true);
    element.configure({ readOnly: true });
    await flush();
    element.shadowRoot.querySelector('[data-menu="view"]').click();
    await flush();
    assert.equal(element.shadowRoot.querySelector('[data-action="read-mode"]').disabled, true);
    assert.equal(element.shadowRoot.querySelector('[data-action="write-mode"]').disabled, false);
  } finally {
    element.remove();
  }
});

test('should_open_mode_menu_and_emit_selected_mode_action', async () => {
  const element = mount();
  try {
    await flush();
    const seen = [];
    element.addEventListener('menu-action', (event) => seen.push(event.detail));
    const toggle = element.shadowRoot.querySelector('[data-mode-toggle]');
    assert.ok(toggle, 'expected the mode toggle');
    assert.ok(toggle.innerHTML.includes('#edit'));
    assert.equal(toggle.getAttribute('aria-label'), 'parsinegar.view.write');
    assert.equal(toggle.getAttribute('data-tooltip'), 'parsinegar.view.write');
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(element.shadowRoot.querySelector('[part="mode-dropdown"]').hidden, true);

    // Open mode menu and pick read mode
    toggle.click();
    await flush();
    assert.equal(element.shadowRoot.querySelector('[data-mode-toggle]').getAttribute('aria-expanded'), 'true');
    assert.equal(element.shadowRoot.querySelector('[part="mode-dropdown"]').hidden, false);
    assert.equal(element.shadowRoot.querySelector('[data-mode-option="write"]').getAttribute('aria-checked'), 'true');
    assert.equal(element.shadowRoot.querySelector('[data-mode-option="read"]').getAttribute('aria-checked'), 'false');
    assert.equal(element.shadowRoot.querySelector('[data-mode-option="source"]').getAttribute('aria-checked'), 'false');
    element.shadowRoot.querySelector('[data-mode-option="read"]').click();
    await flush();
    assert.deepEqual(seen, [{ action: 'read-mode' }]);
    assert.equal(element.shadowRoot.querySelector('[part="mode-dropdown"]').hidden, true);

    // Read state icon & tooltip
    element.configure({ readOnly: true });
    await flush();
    const readToggle = element.shadowRoot.querySelector('[data-mode-toggle]');
    assert.ok(readToggle.innerHTML.includes('#visibility'));
    assert.equal(readToggle.getAttribute('aria-label'), 'parsinegar.view.read');
    assert.equal(readToggle.getAttribute('data-tooltip'), 'parsinegar.view.read');

    // Pick source mode and verify code icon & tooltip
    readToggle.click();
    await flush();
    element.shadowRoot.querySelector('[data-mode-option="source"]').click();
    await flush();
    assert.deepEqual(seen, [{ action: 'read-mode' }, { action: 'source-mode' }]);
    element.configure({ readOnly: false, sourceMode: true });
    await flush();
    const sourceToggle = element.shadowRoot.querySelector('[data-mode-toggle]');
    assert.ok(sourceToggle.innerHTML.includes('#code'));
    assert.equal(sourceToggle.getAttribute('aria-label'), 'parsinegar.view.source');
    assert.equal(sourceToggle.getAttribute('data-tooltip'), 'parsinegar.view.source');

    // Escape closes an open mode menu
    sourceToggle.click();
    await flush();
    assert.equal(element.shadowRoot.querySelector('[part="mode-dropdown"]').hidden, false);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await flush();
    assert.equal(element.shadowRoot.querySelector('[part="mode-dropdown"]').hidden, true);
  } finally {
    element.remove();
  }
});

test('should_expose_custom_tooltips_without_native_titles_when_mounted', async () => {
  const element = mount();
  try {
    await flush();
    const buttons = [...element.shadowRoot.querySelectorAll('[data-mode-toggle], [data-download-toggle], [data-search-toggle], [data-fullscreen-toggle]')];
    assert.equal(buttons.length, 4);
    for (const button of buttons) {
      assert.equal(button.getAttribute('title'), null, 'expected no native tooltip');
      assert.equal(button.getAttribute('data-tooltip'), button.getAttribute('aria-label'));
    }
    const style = element.shadowRoot.querySelector('style[data-pey-stylesheet]');
    assert.ok(style?.textContent.includes('[data-tooltip]:not([data-tooltip=""])::after'), 'expected the tooltip rule');
    assert.ok(style?.textContent.includes('left: 50%'), 'expected direction-free centering');
  } finally {
    element.remove();
  }
});

test('should_disable_mode_toggle_without_document_or_for_builtin', async () => {
  const bare = mount({ hasDocument: false });
  try {
    await flush();
    assert.ok(bare.shadowRoot.querySelector('[data-mode-toggle]').disabled);
  } finally {
    bare.remove();
  }
  const element = mount();
  try {
    await flush();
    element.configure({ readOnly: true, builtInOpen: true });
    await flush();
    assert.ok(element.shadowRoot.querySelector('[data-mode-toggle]').disabled);
  } finally {
    element.remove();
  }
});

test('should_show_back_and_freeze_lock_when_builtin_is_configured', async () => {
  const element = mount();
  try {
    await flush();
    element.configure({ readOnly: true, builtInOpen: true });
    await flush();
    element.shadowRoot.querySelector('[data-menu="help"]').click();
    await flush();
    const actions = fileActions(element);
    assert.ok(actions.includes('back-to-documents'));
    element.shadowRoot.querySelector('[data-menu="file"]').click();
    await flush();
    assert.ok(element.shadowRoot.querySelector('[data-action="toggle-lock"]').disabled);
    element.shadowRoot.querySelector('[data-menu="view"]').click();
    await flush();
    assert.ok(element.shadowRoot.querySelector('[data-action="read-mode"]').disabled);
    assert.ok(element.shadowRoot.querySelector('[data-action="write-mode"]').disabled);
  } finally {
    element.remove();
  }
});

test('should_render_download_toggle_with_icon_when_mounted', async () => {
  const element = mount();
  try {
    await flush();
    const toggle = element.shadowRoot.querySelector('[data-download-toggle]');
    assert.ok(toggle, 'expected the download toggle');
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
    assert.ok(toggle.innerHTML.includes('#download'));
    assert.equal(element.shadowRoot.querySelector('[part="download-dropdown"]').hasAttribute('hidden'), true);
    const options = [...element.shadowRoot.querySelectorAll('[data-download-option]')];
    assert.deepEqual(options.map((option) => option.getAttribute('data-download-option')), ['markdown', 'html']);
  } finally {
    element.remove();
  }
});

test('should_disable_download_toggle_without_document_when_configured', async () => {
  const element = mount({ hasDocument: false });
  try {
    await flush();
    assert.ok(element.shadowRoot.querySelector('[data-download-toggle]').disabled);
  } finally {
    element.remove();
  }
});

test('should_render_fullscreen_toggle_beside_search_when_mounted', async () => {
  const element = mount();
  try {
    await flush();
    const toggle = element.shadowRoot.querySelector('[data-fullscreen-toggle]');
    assert.ok(toggle, 'expected the fullscreen toggle');
    assert.equal(toggle.getAttribute('aria-label'), 'parsinegar.view.fullscreen');
    assert.ok(toggle.innerHTML.includes('#fullscreen'));
    assert.ok(!toggle.innerHTML.includes('#fullscreen-exit'));
    // Sits beside the search toggle, at the end of the button cluster.
    const cluster = [...element.shadowRoot.querySelectorAll('[data-mode-toggle], [data-download-toggle], [data-search-toggle], [data-fullscreen-toggle]')];
    assert.deepEqual(cluster.map((button) => button.hasAttribute('data-fullscreen-toggle')), [false, false, false, true]);
  } finally {
    element.remove();
  }
});

test('should_emit_toggle_fullscreen_when_fullscreen_toggle_is_clicked', async () => {
  const element = mount();
  try {
    await flush();
    const seen = [];
    element.addEventListener('menu-action', (event) => seen.push(event.detail));
    element.shadowRoot.querySelector('[data-fullscreen-toggle]').click();
    await flush();
    assert.deepEqual(seen, [{ action: 'toggle-fullscreen' }]);
  } finally {
    element.remove();
  }
});

test('should_swap_fullscreen_icon_when_fullscreen_is_configured', async () => {
  const element = mount();
  try {
    await flush();
    element.configure({ fullscreen: true });
    await flush();
    const toggle = element.shadowRoot.querySelector('[data-fullscreen-toggle]');
    assert.equal(toggle.getAttribute('aria-label'), 'parsinegar.view.exitFullscreen');
    assert.ok(toggle.innerHTML.includes('#fullscreen-exit'));
    element.configure({ fullscreen: false });
    await flush();
    assert.equal(element.shadowRoot.querySelector('[data-fullscreen-toggle]').getAttribute('aria-label'), 'parsinegar.view.fullscreen');
  } finally {
    element.remove();
  }
});

test('should_disable_fullscreen_toggle_without_document_when_configured', async () => {
  const element = mount({ hasDocument: false });
  try {
    await flush();
    assert.ok(element.shadowRoot.querySelector('[data-fullscreen-toggle]').disabled);
  } finally {
    element.remove();
  }
});

test('should_toggle_download_dropdown_when_clicked', async () => {
  const element = mount();
  try {
    await flush();
    const query = () => element.shadowRoot.querySelector('[data-download-toggle]');
    query().click();
    await flush();
    assert.equal(element.shadowRoot.querySelector('[part="download-dropdown"]').hasAttribute('hidden'), false);
    query().click();
    await flush();
    assert.equal(element.shadowRoot.querySelector('[part="download-dropdown"]').hasAttribute('hidden'), true);
  } finally {
    element.remove();
  }
});

test('should_emit_download_markdown_and_close_when_option_is_clicked', async () => {
  const element = mount();
  try {
    await flush();
    const seen = [];
    element.addEventListener('menu-action', (event) => seen.push(event.detail));
    element.shadowRoot.querySelector('[data-download-toggle]').click();
    await flush();
    element.shadowRoot.querySelector('[data-download-option="markdown"]').click();
    await flush();
    assert.deepEqual(seen, [{ action: 'download-markdown' }]);
    assert.equal(element.shadowRoot.querySelector('[part="download-dropdown"]').hasAttribute('hidden'), true);
  } finally {
    element.remove();
  }
});

test('should_emit_download_html_when_option_is_clicked', async () => {
  const element = mount();
  try {
    await flush();
    const seen = [];
    element.addEventListener('menu-action', (event) => seen.push(event.detail));
    element.shadowRoot.querySelector('[data-download-toggle]').click();
    await flush();
    element.shadowRoot.querySelector('[data-download-option="html"]').click();
    await flush();
    assert.deepEqual(seen, [{ action: 'download-html' }]);
  } finally {
    element.remove();
  }
});

test('should_emit_download_zip_when_file_menu_item_is_clicked', async () => {
  const element = mount();
  try {
    await flush();
    const seen = [];
    element.addEventListener('menu-action', (event) => seen.push(event.detail));
    element.shadowRoot.querySelector('[data-menu="file"]').click();
    await flush();
    element.shadowRoot.querySelector('[data-action="download-zip"]').click();
    await flush();
    assert.deepEqual(seen, [{ action: 'download-zip' }]);
    assert.equal(element.shadowRoot.querySelectorAll('[part="menu-dropdown"]:not([hidden])').length, 0);
  } finally {
    element.remove();
  }
});

test('should_close_download_dropdown_when_escape_is_pressed', async () => {
  const element = mount();
  try {
    await flush();
    element.shadowRoot.querySelector('[data-download-toggle]').click();
    await flush();
    assert.equal(element.shadowRoot.querySelector('[part="download-dropdown"]').hasAttribute('hidden'), false);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await flush();
    assert.equal(element.shadowRoot.querySelector('[part="download-dropdown"]').hasAttribute('hidden'), true);
  } finally {
    element.remove();
  }
});

test('should_close_download_dropdown_when_outside_is_clicked', async () => {
  const element = mount();
  try {
    await flush();
    element.shadowRoot.querySelector('[data-download-toggle]').click();
    await flush();
    document.body.click();
    await flush();
    assert.equal(element.shadowRoot.querySelector('[part="download-dropdown"]').hasAttribute('hidden'), true);
  } finally {
    element.remove();
  }
});

test('should_render_admonition_parent_with_indicator_when_insert_is_open', async () => {
  const element = mount();
  try {
    await flush();
    element.shadowRoot.querySelector('[data-menu="insert"]').click();
    await flush();
    const parent = element.shadowRoot.querySelector('[data-submenu="insert-admonition"]');
    assert.ok(parent, 'expected the submenu parent');
    assert.equal(parent.getAttribute('aria-expanded'), 'false');
    assert.equal(element.shadowRoot.querySelector('[part="menu-subdropdown"]').hasAttribute('hidden'), true);
    const kinds = [...element.shadowRoot.querySelectorAll('[part="menu-subdropdown"] [data-action]')]
      .map((node) => node.getAttribute('data-action'));
    assert.deepEqual(kinds, [
      'insert-admonition-warning',
      'insert-admonition-caution',
      'insert-admonition-important',
      'insert-admonition-tip',
      'insert-admonition-note',
    ]);
  } finally {
    element.remove();
  }
});

test('should_open_submenu_and_emit_kind_when_option_is_clicked', async () => {
  const element = mount();
  try {
    await flush();
    const seen = [];
    element.addEventListener('menu-action', (event) => seen.push(event.detail));
    element.shadowRoot.querySelector('[data-menu="insert"]').click();
    await flush();
    element.shadowRoot.querySelector('[data-submenu="insert-admonition"]').click();
    await flush();
    assert.equal(element.shadowRoot.querySelector('[part="menu-subdropdown"]').hasAttribute('hidden'), false);
    element.shadowRoot.querySelector('[data-action="insert-admonition-tip"]').click();
    await flush();
    assert.deepEqual(seen, [{ action: 'insert-admonition-tip' }]);
    assert.equal(element.shadowRoot.querySelector('[part="menu-subdropdown"]').hasAttribute('hidden'), true);
    assert.equal(element.shadowRoot.querySelectorAll('[part="menu-dropdown"]:not([hidden])').length, 0);
  } finally {
    element.remove();
  }
});

test('should_close_submenu_first_when_escape_is_pressed', async () => {
  const element = mount();
  try {
    await flush();
    element.shadowRoot.querySelector('[data-menu="insert"]').click();
    await flush();
    element.shadowRoot.querySelector('[data-submenu="insert-admonition"]').click();
    await flush();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await flush();
    assert.equal(element.shadowRoot.querySelector('[part="menu-subdropdown"]').hasAttribute('hidden'), true);
    assert.equal(element.shadowRoot.querySelectorAll('[part="menu-dropdown"]:not([hidden])').length, 1);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await flush();
    assert.equal(element.shadowRoot.querySelectorAll('[part="menu-dropdown"]:not([hidden])').length, 0);
  } finally {
    element.remove();
  }
});

test('should_close_submenu_when_outside_is_clicked', async () => {
  const element = mount();
  try {
    await flush();
    element.shadowRoot.querySelector('[data-menu="insert"]').click();
    await flush();
    element.shadowRoot.querySelector('[data-submenu="insert-admonition"]').click();
    await flush();
    document.body.click();
    await flush();
    assert.equal(element.shadowRoot.querySelector('[part="menu-subdropdown"]').hasAttribute('hidden'), true);
    assert.equal(element.shadowRoot.querySelectorAll('[part="menu-dropdown"]:not([hidden])').length, 0);
  } finally {
    element.remove();
  }
});

test('should_open_submenu_toward_center_when_insert_is_open', async () => {
  const element = mount();
  try {
    await flush();
    const style = [...element.shadowRoot.querySelectorAll('style')].map((node) => node.textContent).join('\n');
    assert.ok(style.includes('[part="menu-subdropdown"]'), 'expected the submenu rule');
    assert.ok(style.includes('inset-inline-start'), 'expected the center-ward opening side');
  } finally {
    element.remove();
  }
});

test('should_keep_submenu_unflipped_by_default_when_opened', async () => {
  const element = mount();
  try {
    await flush();
    element.shadowRoot.querySelector('[data-menu="insert"]').click();
    await flush();
    element.shadowRoot.querySelector('[data-submenu="insert-admonition"]').click();
    await flush();
    const open = element.shadowRoot.querySelector('[part="menu-subdropdown"]:not([hidden])');
    assert.ok(open, 'expected the open submenu');
    assert.equal(open.getAttribute('data-flip'), 'false');
  } finally {
    element.remove();
  }
});

test('should_pin_submenu_indicator_direction_when_rendered', async () => {
  const element = mount();
  try {
    await flush();
    const style = [...element.shadowRoot.querySelectorAll('style')].map((node) => node.textContent).join('\n');
    assert.ok(style.includes('[part="menu-sub-indicator"]'), 'expected the indicator rule');
    assert.ok(style.includes('direction: ltr'), 'expected the unmirrored indicator direction');
  } finally {
    element.remove();
  }
});

test('should_fill_row_width_when_submenu_parent_is_rendered', async () => {
  const element = mount();
  try {
    await flush();
    const style = [...element.shadowRoot.querySelectorAll('style')].map((node) => node.textContent).join('\n');
    assert.ok(style.includes('[part="menu-item-wrap"] > [part="menu-item"]'), 'expected the fill rule');
    assert.ok(style.includes('inline-size: 100%'), 'expected the full-row width');
  } finally {
    element.remove();
  }
});
