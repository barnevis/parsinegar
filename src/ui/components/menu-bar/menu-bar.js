// Menu bar element: dropdown menus (file, edit, insert, view).
//
// Owns its open-menu state and renders itself, so menu interaction never
// re-renders the parent page (which would drop editor focus and undo
// history). Menu actions leave the element as `menu-action` CustomEvents
// for the parent to map to behavior.
import { PeyElement } from 'pey.webui/base/pey-element';
import { escapeHtml, iconMarkup } from '../workbench/html.js';
import { buildMenuModel } from '../workbench/menu-model.js';
import { renderSearchForm } from '../workbench/search-form.js';

const TAG = 'parsi-menu-bar';
const STYLE_URL = new URL('./menu-bar.css', import.meta.url).href;
const SEARCH_DEFAULTS = {
  query: '',
  replace: '',
  caseSensitive: false,
  wholeWord: false,
  regexp: false,
  inSelection: false,
  count: null,
  invalidRegexp: false,
  replaced: null,
};
const SEARCH_ACTIONS = new Set(['next', 'previous', 'replace-one', 'replace-all']);
const SEARCH_FLAGS = new Set(['caseSensitive', 'wholeWord', 'regexp', 'inSelection']);

class ParsiMenuBar extends PeyElement {
  #t = (key) => key;
  #hasDocument = false;
  #readOnly = false;
  #sourceMode = false;
  #builtInOpen = false;
  #openMenu = null;
  #modeOpen = false;
  #searchOpen = false;
  #downloadOpen = false;
  #fullscreen = false;
  #openSubmenu = null;
  #submenuFlip = false;
  #search = { ...SEARCH_DEFAULTS };
  #formatNumber = String;
  #assetBaseUrl = null;
    #onDocumentClick = (event) => {
    if (this.#openMenu === null && !this.#modeOpen && !this.#searchOpen && !this.#downloadOpen) {
      return;
    }
    if (event.composedPath().includes(this)) {
      return;
    }
    // Outside click only hides the dropdowns; the search highlight stays
    // until an explicit close (toggle or Escape) emits `search-close`.
    this.#openMenu = null;
    this.#modeOpen = false;
    this.#searchOpen = false;
    this.#downloadOpen = false;
    this.#openSubmenu = null;
    this.#submenuFlip = false;
    this.requestRender();
  };
  #onDocumentKeydown = (event) => {
    if (event.key === 'Escape' && this.#openSubmenu !== null) {
      this.#openSubmenu = null;
      this.#submenuFlip = false;
      this.requestRender();
      return;
    }
    if (event.key === 'Escape' && this.#openMenu !== null) {
      this.#openMenu = null;
      this.requestRender();
    }
    if (event.key === 'Escape' && this.#modeOpen) {
      this.#modeOpen = false;
      this.requestRender();
    }
    if (event.key === 'Escape' && this.#downloadOpen) {
      this.#downloadOpen = false;
      this.requestRender();
    }
    if (event.key === 'Escape' && this.#searchOpen) {
      this.#closeSearch(true);
    }
  };

  onConnect(refs = {}) {
    if (typeof refs.t === 'function') {
      this.#t = refs.t;
    }
    if (typeof refs.hasDocument === 'boolean') {
      this.#hasDocument = refs.hasDocument;
    }
    if (typeof refs.formatNumber === 'function') {
      this.#formatNumber = refs.formatNumber;
    }
    if (typeof refs.assetBaseUrl === 'string') {
      this.#assetBaseUrl = refs.assetBaseUrl;
    }
  }

  /**
   * Declares the external stylesheet attached by the base class before the
   * first contentful render (preload-and-cache contract of the kit).
   * @returns {string} Absolute stylesheet URL.
   */
  stylesheetHref() {
    return STYLE_URL;
  }

  /**
   * Updates menu capabilities (e.g. after a document opens or closes) and
   * the search form state (open flag plus the last result echoed back by
   * the parent after each search event). Passing `search: null` resets the
   * form to its defaults.
   * @param {object} data New data.
   * @param {boolean} [data.hasDocument] Whether a document is open.
   * @param {boolean} [data.fullscreen] Whether the page is in fullscreen
   *   writing mode (swaps the toggle icon toward the exit affordance).
   * @param {boolean} [data.searchOpen] Whether the search dropdown is open.
   * @param {object|null} [data.search] Search form state to display, or null to reset.
   * @param {string} [data.searchFocus] When opening, 'replace' focuses the
   *   replacement input instead of the query input.
   * @param {Function} [data.formatNumber] Number formatter.
   * @returns {void}
   */
  configure({ hasDocument, searchOpen, search, searchFocus, formatNumber, readOnly, sourceMode, builtInOpen, fullscreen } = {}) {
    if (typeof hasDocument === 'boolean') {
      this.#hasDocument = hasDocument;
    }
    if (typeof fullscreen === 'boolean') {
      this.#fullscreen = fullscreen;
    }
    if (typeof readOnly === 'boolean') {
      this.#readOnly = readOnly;
    }
    if (typeof sourceMode === 'boolean') {
      this.#sourceMode = sourceMode;
    }
    if (typeof builtInOpen === 'boolean') {
      this.#builtInOpen = builtInOpen;
    }
    if (typeof searchOpen === 'boolean') {
      this.#searchOpen = searchOpen;
    }
    if (search === null) {
      this.#search = { ...SEARCH_DEFAULTS };
    } else if (search !== undefined && typeof search === 'object') {
      this.#search = {
        ...SEARCH_DEFAULTS,
        query: typeof search.query === 'string' ? search.query : '',
        replace: typeof search.replace === 'string' ? search.replace : '',
        caseSensitive: search.caseSensitive === true,
        wholeWord: search.wholeWord === true,
        regexp: search.regexp === true,
        inSelection: search.inSelection === true,
        count: search.count ?? null,
        invalidRegexp: search.invalidRegexp === true,
        replaced: Number.isInteger(search.replaced) ? search.replaced : null,
      };
    }
    if (typeof formatNumber === 'function') {
      this.#formatNumber = formatNumber;
    }
    this.requestRender();
    if (searchOpen === true) {
      const selector = searchFocus === 'replace' ? '[data-search-replace]' : '[data-search-query]';
      queueMicrotask(() => this.shadowRoot?.querySelector(selector)?.focus());
    }
  }

  /**
   * Emits a search event with the current form spec for the parent to run
   * against the editor; the result comes back through configure().
   * @param {string} name Event name (`search-query`, `search-next`,
   *   `search-previous`, `search-replace-one`, `search-replace-all`).
   * @returns {void}
   */
  #emitSearch(name) {
    const { query, replace, caseSensitive, wholeWord, regexp, inSelection } = this.#search;
    this.dispatchEvent(
      new CustomEvent(name, {
        bubbles: true,
        composed: true,
        detail: { query, replace, caseSensitive, wholeWord, regexp, inSelection },
      }),
    );
  }

  /**
   * Closes the search dropdown, optionally telling the parent to clear the
   * editor highlight.
   * @param {boolean} notify Whether to emit `search-close`.
   * @returns {void}
   */
  #closeSearch(notify) {
    if (!this.#searchOpen) {
      return;
    }
    this.#searchOpen = false;
    this.requestRender();
    if (notify) {
      this.dispatchEvent(new CustomEvent('search-close', { bubbles: true, composed: true }));
    }
  }

  eventTypes() {
    return ['click', 'input', 'change', 'keydown'];
  }

  connectedCallback() {
    super.connectedCallback();
    document.addEventListener('click', this.#onDocumentClick);
    document.addEventListener('keydown', this.#onDocumentKeydown);
  }

  disconnectedCallback() {
    document.removeEventListener('click', this.#onDocumentClick);
    document.removeEventListener('keydown', this.#onDocumentKeydown);
    super.disconnectedCallback();
  }

  handleEvent(event) {
    if (event.type === 'input') {
      const field = event.target?.closest?.('[data-search-query], [data-search-replace]');
      if (!field) {
        return;
      }
      if (field.hasAttribute('data-search-query')) {
        this.#search.query = field.value;
      } else {
        this.#search.replace = field.value;
      }
      this.#search.replaced = null;
      this.#emitSearch('search-query');
      this.requestRender();
      return;
    }
    if (event.type === 'change') {
      const flag = event.target?.closest?.('[data-search-flag]');
      if (!flag) {
        return;
      }
      if (SEARCH_FLAGS.has(flag.getAttribute('data-search-flag'))) {
        this.#search[flag.getAttribute('data-search-flag')] = flag.checked;
        this.#search.replaced = null;
        this.#emitSearch('search-query');
        this.requestRender();
      }
      return;
    }
    if (event.type === 'keydown') {
      const form = event.target?.closest?.('[data-search-form]');
      if (!form) {
        return;
      }
      if (event.key === 'Escape') {
        // Stop here so the document-level handler does not emit twice.
        event.stopPropagation();
        this.#closeSearch(true);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        this.#emitSearch('search-next');
      }
      return;
    }
    const modeToggle = event.target?.closest?.('[data-mode-toggle]');
    if (modeToggle && !modeToggle.disabled) {
      this.#modeOpen = !this.#modeOpen;
      if (this.#modeOpen) {
        this.#openMenu = null;
        this.#downloadOpen = false;
        this.#openSubmenu = null;
        this.#submenuFlip = false;
      }
      this.requestRender();
      return;
    }
    const modeOption = event.target?.closest?.('[data-mode-option]');
    if (modeOption && !modeOption.disabled) {
      const mode = modeOption.getAttribute('data-mode-option');
      const action = mode === 'read'
        ? 'read-mode'
        : mode === 'source'
          ? 'source-mode'
          : 'write-mode';
      this.#modeOpen = false;
      this.requestRender();
      this.dispatchEvent(
        new CustomEvent('menu-action', { bubbles: true, composed: true, detail: { action } }),
      );
      return;
    }
    const toggle = event.target?.closest?.('[data-search-toggle]');
    if (toggle) {      this.#searchOpen = !this.#searchOpen;
      if (this.#searchOpen) {
        this.#modeOpen = false;
        this.#downloadOpen = false;
        this.requestRender();
        // The render lands on a microtask; focus the query input after it.
        queueMicrotask(() => this.shadowRoot?.querySelector('[data-search-query]')?.focus());
      } else {
        this.#closeSearch(true);
      }
      return;
    }
    const searchAction = event.target?.closest?.('[data-search-action]');
    if (searchAction) {
      const action = searchAction.getAttribute('data-search-action');
      if (SEARCH_ACTIONS.has(action)) {
        // The dropdown stays open for repeated steps; the fresh result
        // arrives through configure() and re-renders the counter.
        this.#emitSearch(`search-${action}`);
      }
      return;
    }
    const downloadToggle = event.target?.closest?.('[data-download-toggle]');
    if (downloadToggle && !downloadToggle.disabled) {
      this.#downloadOpen = !this.#downloadOpen;
      if (this.#downloadOpen) {
        this.#openMenu = null;
        this.#modeOpen = false;
        this.#openSubmenu = null;
        this.#submenuFlip = false;
      }
      this.requestRender();
      return;
    }
    const fullscreenToggle = event.target?.closest?.('[data-fullscreen-toggle]');
    if (fullscreenToggle && !fullscreenToggle.disabled) {
      // State lives with the parent page (it owns the layout); the event
      // only asks for the flip, like the mode toggle asks for toggle-lock.
      this.dispatchEvent(
        new CustomEvent('menu-action', { bubbles: true, composed: true, detail: { action: 'toggle-fullscreen' } }),
      );
      return;
    }
    const downloadOption = event.target?.closest?.('[data-download-option]');
    if (downloadOption && !downloadOption.disabled) {
      // Same road as the per-document download items: the parent maps
      // the action to the open document and runs the matching download.
      // The library-wide zip lives in the file menu instead (menu-model),
      // since the top buttons all act on the single open document.
      const format = downloadOption.getAttribute('data-download-option');
      let action = null;
      if (format === 'markdown') {
        action = 'download-markdown';
      } else if (format === 'html') {
        action = 'download-html';
      }
      if (action) {
        this.#downloadOpen = false;
        this.requestRender();
        this.dispatchEvent(
          new CustomEvent('menu-action', { bubbles: true, composed: true, detail: { action } }),
        );
      }
      return;
    }
    const button = event.target?.closest?.('[data-menu]');
    if (button) {
      const id = button.getAttribute('data-menu');
      this.#openMenu = this.#openMenu === id ? null : id;
      this.#modeOpen = false;
      this.#downloadOpen = false;
      this.#openSubmenu = null;
      this.#submenuFlip = false;
      this.requestRender();
      return;
    }
    const submenuToggle = event.target?.closest?.('[data-submenu]');
    if (submenuToggle) {
      const id = submenuToggle.getAttribute('data-submenu');
      this.#openSubmenu = this.#openSubmenu === id ? null : id;
      if (this.#openSubmenu === null) {
        this.#submenuFlip = false;
      }
      this.requestRender();
      if (this.#openSubmenu !== null) {
        // Flip to the other side when the viewport has no room on the
        // opening side. Measured after render, like the search focus.
        queueMicrotask(() => {
          const open = this.shadowRoot?.querySelector('[part="menu-subdropdown"]:not([hidden])');
          const rect = open?.getBoundingClientRect();
          if (open && rect && rect.left < 0 && this.#submenuFlip !== true) {
            this.#submenuFlip = true;
            this.requestRender();
          }
        });
      }
      return;
    }
    const item = event.target?.closest?.('[data-action]');
    if (item && !item.disabled) {
      const action = item.getAttribute('data-action');
      this.#openMenu = null;
      this.#openSubmenu = null;
      this.#submenuFlip = false;
      this.requestRender();
      this.dispatchEvent(
        new CustomEvent('menu-action', { bubbles: true, composed: true, detail: { action } }),
      );
    }
  }

  render() {
    const menus = buildMenuModel({
      t: this.#t,
      hasDocument: this.#hasDocument,
      readOnly: this.#readOnly,
      sourceMode: this.#sourceMode,
      builtInOpen: this.#builtInOpen,
    });
    const modeDisabled = !this.#hasDocument || this.#builtInOpen;
    const activeMode = this.#sourceMode
      ? { icon: 'code', label: 'parsinegar.view.source' }
      : this.#readOnly
        ? { icon: 'visibility', label: 'parsinegar.view.read' }
        : { icon: 'edit', label: 'parsinegar.view.write' };
    const modeOptions = [
      { id: 'write', icon: 'edit', label: 'parsinegar.view.write', checked: !this.#readOnly && !this.#sourceMode },
      { id: 'read', icon: 'visibility', label: 'parsinegar.view.read', checked: this.#readOnly && !this.#sourceMode },
      { id: 'source', icon: 'code', label: 'parsinegar.view.source', checked: this.#sourceMode },
    ];
    const markup = menus.map((menu) => {
      const open = this.#openMenu === menu.id;
      return `
        <div part="menu">
          <button type="button" part="menu-button" data-menu="${menu.id}" aria-haspopup="true" aria-expanded="${open}">${escapeHtml(menu.label)}</button>
          <div part="menu-dropdown" role="menu" ${open ? '' : 'hidden'}>${menu.items.map((entry) => {
            if (Array.isArray(entry.children)) {
              const subOpen = open && this.#openSubmenu === entry.id;
              return `
            <div part="menu-item-wrap">
              <button type="button" part="menu-item" role="menuitem" data-submenu="${entry.id}" aria-haspopup="true" aria-expanded="${subOpen}" ${entry.disabled ? 'disabled' : ''}><span part="menu-item-label">${escapeHtml(entry.label)}</span><span part="menu-sub-indicator" aria-hidden="true">‹</span></button>
              <div part="menu-subdropdown" role="menu" data-flip="${this.#submenuFlip === true}" ${subOpen ? '' : 'hidden'}>${entry.children.map((child) => `
                <button type="button" part="menu-item" role="menuitem" data-action="${child.action}" ${child.disabled ? 'disabled' : ''}><span part="menu-item-label">${escapeHtml(child.label)}</span></button>`).join('')}
              </div>
            </div>`;
            }
            return `
            <button type="button" part="menu-item" role="menuitem" data-action="${entry.id}" ${entry.disabled ? 'disabled' : ''}><span part="menu-item-label">${escapeHtml(entry.label)}</span>${typeof entry.shortcut === 'string' && entry.shortcut.length > 0 ? `<span part="menu-shortcut">${escapeHtml(entry.shortcut)}</span>` : ''}</button>`;
          }).join('')}
          </div>
        </div>`;
    }).join('');
    return `
      <div part="menubar" role="menubar">${markup}
        <div part="mode">
          <button type="button" part="mode-toggle" data-mode-toggle data-pey-preserve="mode-toggle" data-pey-preserve-state="focus" aria-haspopup="true" aria-expanded="${this.#modeOpen}" aria-label="${escapeHtml(this.#t(activeMode.label))}" data-tooltip="${escapeHtml(this.#t(activeMode.label))}" ${modeDisabled ? 'disabled' : ''}>${iconMarkup(this.#assetBaseUrl, activeMode.icon)}</button>
          <div part="mode-dropdown" role="menu" ${this.#modeOpen ? '' : 'hidden'}>${modeOptions.map((option) => `
            <button type="button" part="mode-option" role="menuitemradio" aria-checked="${option.checked}" data-mode-option="${option.id}">${iconMarkup(this.#assetBaseUrl, option.icon)}<span part="mode-option-label">${escapeHtml(this.#t(option.label))}</span><span part="mode-check" aria-hidden="true">${option.checked ? iconMarkup(this.#assetBaseUrl, 'check') : ''}</span></button>`).join('')}
          </div>
        </div>
        <div part="download">
          <button type="button" part="download-toggle" data-download-toggle data-pey-preserve="download-toggle" data-pey-preserve-state="focus" aria-haspopup="true" aria-expanded="${this.#downloadOpen}" aria-label="${escapeHtml(this.#t('parsinegar.documents.downloadMenu'))}" data-tooltip="${escapeHtml(this.#t('parsinegar.documents.downloadMenu'))}" ${modeDisabled ? 'disabled' : ''}>${iconMarkup(this.#assetBaseUrl, 'download')}</button>
          <div part="download-dropdown" role="menu" ${this.#downloadOpen ? '' : 'hidden'}>
            <button type="button" part="download-option" role="menuitem" data-download-option="markdown"><span part="download-option-label">${escapeHtml(this.#t('parsinegar.documents.download'))}</span></button>
            <button type="button" part="download-option" role="menuitem" data-download-option="html"><span part="download-option-label">${escapeHtml(this.#t('parsinegar.documents.downloadHtml'))}</span></button>
          </div>
        </div>
        <div part="search">
          <button type="button" part="search-toggle" data-search-toggle data-pey-preserve="search-toggle" data-pey-preserve-state="focus" aria-expanded="${this.#searchOpen}" aria-label="${escapeHtml(this.#t('parsinegar.search.button'))}" data-tooltip="${escapeHtml(this.#t('parsinegar.search.button'))}" ${this.#hasDocument ? '' : 'disabled'}>${iconMarkup(this.#assetBaseUrl, 'search')}</button>
          <div part="search-dropdown" ${this.#searchOpen ? '' : 'hidden'}>${renderSearchForm({ t: this.#t, state: this.#search, formatNumber: this.#formatNumber })}</div>
        </div>
        <div part="fullscreen">
          <button type="button" part="fullscreen-toggle" data-fullscreen-toggle data-pey-preserve="fullscreen-toggle" data-pey-preserve-state="focus" aria-label="${escapeHtml(this.#t(this.#fullscreen ? 'parsinegar.view.exitFullscreen' : 'parsinegar.view.fullscreen'))}" data-tooltip="${escapeHtml(this.#t(this.#fullscreen ? 'parsinegar.view.exitFullscreen' : 'parsinegar.view.fullscreen'))}" ${modeDisabled ? 'disabled' : ''}>${iconMarkup(this.#assetBaseUrl, this.#fullscreen ? 'fullscreen-exit' : 'fullscreen')}</button>
        </div>
      </div>`;
  }
}

customElements.define(TAG, ParsiMenuBar);

export { ParsiMenuBar, TAG };
