// Creates a CodeMirror Markdown view inside a host element.
//
// This is a plain controller factory, not a custom element: a PeyElement child
// cannot be nested declaratively (connect-before-insertion plus the
// render-cycle rule forbid it), so the owning page renders the host node in
// its template and mounts the third-party view here. CodeMirror owns its own
// listeners until destroy() releases them.
import { EditorView, minimalSetup } from 'codemirror';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { cursorLineEnd, indentWithTab, redo, selectAll, selectLineEnd, selectLineStart, undo } from '@codemirror/commands';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { SearchQuery, search, setSearchQuery } from '@codemirror/search';
import { keymap } from '@codemirror/view';
import { Compartment, EditorSelection, EditorState, Prec } from '@codemirror/state';
import { editorColorScheme } from './editor-theme.js';
import { codeCopyExtensions } from './code-copy.js';
import { codeFenceExtensions } from './code-fence.js';
import { codeHighlightExtensions, codeLanguageDescriptions } from './code-highlight.js';
import { lineDirectionExtensions } from './line-direction.js';
import { listFoldExtensions } from './list-fold.js';
import { listHangExtensions } from './list-hang.js';
import { listHomeCursor } from './list-home.js';
import { livePreviewExtensions } from './live-preview.js';
import { continueList, indentListItem, listResequenceExtension } from './list-continue.js';
import { indentNormalizeExtensions } from './indent-normalize.js';
import { deletePair, pairInput } from './quote-pairs.js';
import { hrViewExtensions } from './hr-view.js';
import { admonitionViewExtensions } from './admonition-view.js';
import { poemViewExtensions } from './poem-view.js';
import { imageViewExtensions } from './image-view.js';
import { linkFollowExtensions } from './link-follow.js';
import { tableViewExtensions } from './table-view.js';
import { collectSearchMatches, createSearchQuery, indexOfMatchAt, normalizeSearchSpec, resolveSearchScope } from './search-ops.js';
import { taskListExtensions } from './task-list.js';
import { textHighlightExtensions } from './text-highlight.js';
import { shortcutCommand, toggleBold, toggleCode, toggleHeading, toggleItalic, toggleOrderedList, toggleQuote, toggleStrikethrough, toggleUnorderedList, insertLink, toggleTaskList, toggleHighlight, insertImage, insertHorizontalRule, insertTable, insertAdmonition, insertPoem, insertCodeBlock, ADMONITION_KINDS } from './toggle-mark.js';

const PERSIAN_FONT = "'Vazirmatn', Tahoma, sans-serif";
const DEFAULT_FONT_SIZE = 16;
const FONT_SIZE_MIN = 12;
const FONT_SIZE_MAX = 24;
const INSERT_COMMANDS = {
  heading: toggleHeading,
  bold: toggleBold,
  italic: toggleItalic,
  strikethrough: toggleStrikethrough,
  quote: toggleQuote,
  link: insertLink,
  code: toggleCode,
  'unordered-list': toggleUnorderedList,
  'ordered-list': toggleOrderedList,
  'task-list': toggleTaskList,
  highlight: toggleHighlight,
  image: insertImage,
  'horizontal-rule': insertHorizontalRule,
  table: insertTable,
  ...Object.fromEntries(
    ADMONITION_KINDS.map(({ id, word }) => [`admonition-${id}`, (view) => insertAdmonition(view, word)]),
  ),
  poem: insertPoem,
  'code-block': insertCodeBlock,
};

/**
 * Matches the select-all gesture on any keyboard layout. Shortcut matching in
 * CodeMirror and in browsers is based on `event.key`, which follows the active
 * layout (e.g. `ش` instead of `a` on a Persian layout), so the physical key
 * position (`event.code`) is checked instead.
 * @param {KeyboardEvent} event Keydown event.
 * @returns {boolean} True for Ctrl/⌘+A without other modifiers.
 */
function isSelectAllEvent(event) {
  return event.code === 'KeyA'
    && (event.ctrlKey || event.metaKey)
    && !event.altKey
    && !event.shiftKey;
}

/**
 * Wraps a cursor command so it always consumes its key, even when the
 * cursor is already there. Without this, a no-change run reports false
 * and the event falls through to the stock binding behind it.
 * @param {Function} command CodeMirror cursor command.
 * @returns {Function} Command that always returns true.
 */
function alwaysConsume(command) {
  return (view) => {
    command(view);
    return true;
  };
}

/**
 * Counts matches for the form counter: the 1-based index of the match at
 * the cursor, or how many matches sit before the cursor when it is on no
 * match (0 when before all of them).
 * @param {Array} matches Collected matches, ascending.
 * @param {number} head Cursor position.
 * @returns {object} `{ current, total }`.
 */
function countSearchMatches(matches, head) {
  const at = indexOfMatchAt(matches, head);
  if (at >= 0) {
    return { current: at + 1, total: matches.length };
  }
  let before = 0;
  for (const match of matches) {
    if (match.from < head) {
      before += 1;
    } else {
      break;
    }
  }
  return { current: before, total: matches.length };
}

/**
 * Creates a right-to-left Markdown editing view in the given host element.
 * @param {HTMLElement} host Container rendered by the owning component.
 * @param {object} [options] View options.
 * @param {string} [options.document] Initial Markdown text.
 * @param {string} [options.label] Accessible label for the editor.
 * @param {string} [options.direction] Writing direction: 'rtl' locks every line right (fenced code resolves per line instead: LTR unless the line starts with an RTL letter), 'ltr' locks every line left, 'auto' detects per line from the first strong letter (default 'rtl'; letter-less lines take the rtl base so the caret stays right).
 * @param {number} [options.fontSize] Editor font size in pixels (12-24, default 16).
 * @param {string} [options.colorScheme] Editor colors: 'light' (default), 'dark' or 'sepia'.
 * @param {boolean} [options.readOnly] Starts locked for reading: typing,
 *   marks, tasks and replacements refuse while selection, scrolling, copy,
 *   find and stepping keep working (default false).
 * @param {Function} [options.t] Translation function for widget labels (falls back to identity).
 * @param {string|null} [options.assetBaseUrl] Resolved asset directory URL for widget icons.
 * @param {Function} [options.onChange] Called with the new text on every edit.
 * @returns {object} Controller with getValue(), setDocument(text),
 *   focus(), undo(), redo(), gotoLine(line), visibleLine(),
 *   insertMark(kind), setSearch(spec), searchStep(spec, direction),
 *   searchReplaceOne(spec), searchReplaceAll(spec), setReadOnly(locked),
 *   isReadOnly(), destroy().
 * @throws {Error} When host is not an element.
 */
export function createMarkdownView(host, options = {}) {
  const isElement = host !== null && typeof host === 'object' && typeof host.appendChild === 'function';
  if (!isElement) {
    throw new Error('createMarkdownView requires an element host');
  }
  const onChange = typeof options.onChange === 'function' ? options.onChange : null;
  const direction = options.direction === 'ltr' || options.direction === 'auto' ? options.direction : 'rtl';
  const fontSize = Number.isInteger(options.fontSize) && options.fontSize >= FONT_SIZE_MIN && options.fontSize <= FONT_SIZE_MAX
    ? options.fontSize
    : DEFAULT_FONT_SIZE;
  const baseDirection = direction === 'ltr' ? 'ltr' : 'rtl';
  // An explicit direction locks every line to it (fenced code resolves per
  // line instead); `auto` keeps per-line detection from the first strong letter.
  const forcedDirection = direction === 'auto' ? null : direction;
  let current = typeof options.document === 'string' ? options.document : '';
  let destroyed = false;
  // Locking lives in a compartment so it never remounts (remounting would
  // drop undo history). Both facets matter: `editable` drops the DOM
  // `contenteditable` (no typing input reaches the view at all, while
  // setDocument keeps working), and `readOnly` makes the library commands
  // (default keymap, history, bracket pairs) refuse on their own.
  const editableCompartment = new Compartment();
  const lockExtensions = (locked) => [
    EditorView.editable.of(!locked),
    EditorState.readOnly.of(locked),
  ];
  const isLocked = () => !view.state.facet(EditorView.editable);
  // Source mode ("نمایش نشانه‌ها") detaches every live-preview mark-hider and
  // block widget inside one compartment so toggling never remounts the editor
  // and undo history, scroll, search, direction, and raw code highlighting stay
  // intact.
  let sourceMode = options.sourceMode === true;
  const previewCompartment = new Compartment();
  const previewExtensions = (rawSource) => (rawSource === true
    ? []
    : [
      ...livePreviewExtensions(),
      ...admonitionViewExtensions(),
      ...poemViewExtensions(),
      ...imageViewExtensions(),
      ...linkFollowExtensions(),
      ...tableViewExtensions({ assetBaseUrl: options.assetBaseUrl ?? null }),
      ...listFoldExtensions(),
      ...listHangExtensions(),
      ...taskListExtensions(),
      ...textHighlightExtensions(),
      ...codeCopyExtensions({ t: options.t, assetBaseUrl: options.assetBaseUrl ?? null }),
      ...codeFenceExtensions(),
      ...hrViewExtensions(),
    ]);

  const view = new EditorView({
    parent: host,
    doc: current,
    extensions: [
      minimalSetup,
      markdown({ base: markdownLanguage, codeLanguages: codeLanguageDescriptions }),
      EditorView.lineWrapping,
      // Nested list levels indent with tab stops: eight columns for both
      // rendering (inline tab-size on the content) and column math.
      EditorState.tabSize.of(8),
      editableCompartment.of(lockExtensions(options.readOnly === true)),
      // Search state plus match highlighting; the default panel and keymap
      // stay out on purpose (the menubar form owns the UI, and its
      // layout-independent shortcuts live outside the editor). The panel
      // never opens, so only the highlighter and its base theme load here —
      // our own match colors below always win over the base theme.
      search(),
      previewCompartment.of(previewExtensions(sourceMode)),
      // Resequences ordered blocks touched by user typing (adding or
      // removing lines); programmatic and undo transactions carry no
      // matching userEvent, so they never refire it.
      listResequenceExtension(),
      ...indentNormalizeExtensions(),
      ...codeHighlightExtensions(),
      ...lineDirectionExtensions(baseDirection, forcedDirection),
      // Tab indents (Shift+Tab outdents); Alt+Arrow line moving already
      // arrives through the default keymap in minimalSetup. Ordered list
      // lines go through our level-aware indent first (it resequences the
      // block), everything else falls through to the default Tab.
      keymap.of([
        { key: 'Tab', run: (target) => indentListItem(target, false) },
        { key: 'Shift-Tab', run: (target) => indentListItem(target, true) },
        indentWithTab,
      ]),
      // Home/End jump to the logical line start/end in one press. The stock
      // bindings stop at every visual wrap point and bidi edge instead, which
      // strands the cursor hopping between marks on marked lines (the lookup
      // resolves through zero-size mark spans and flips with cursor affinity,
      // so it never settles on the line start). Position-based jumps bypass
      // measurement entirely and behave the same in rtl and ltr. On list
      // lines Home cycles first to the item's text start (after the marker)
      // and only then to the absolute line start (list-home.js). Prec.high:
      // minimalSetup already carries defaultKeymap, which wins ties by
      // position, so equal precedence would never reach these bindings.
      // Always consume: CodeMirror falls through to lower-precedence bindings
      // when a command reports no change, which would revive the stock
      // hopping exactly when already parked at the line edge.
      Prec.high(keymap.of([
        { key: 'Home', run: alwaysConsume(listHomeCursor), shift: alwaysConsume(selectLineStart) },
        { key: 'End', run: alwaysConsume(cursorLineEnd), shift: alwaysConsume(selectLineEnd) },
      ])),
      // Bracket pairing (`()[]{}`) plus pair-aware Backspace from the keymap.
      // Quotes and backticks pair through `quote-pairs.js` below instead:
      // closeBrackets only pairs same-character tokens inside string
      // contexts, which Markdown does not declare.
      closeBrackets(),
      keymap.of(closeBracketsKeymap),
      // High precedence so our layout-independent shortcuts win over
      // defaultKeymap bindings for the same gesture (e.g. Mod-i, which the
      // default keymap claims for selectParentSyntax). Returning true stops
      // further handling, including the keymap.
      Prec.high(EditorView.domEventHandlers({
        keydown(event, editorView) {
          if (isSelectAllEvent(event)) {
            event.preventDefault();
            selectAll(editorView);
            return true;
          }
          // Locked for reading: selection, scrolling and copy stay alive,
          // every edit path below refuses.
          if (!editorView.state.facet(EditorView.editable)) {
            return false;
          }
          // Plain Enter continues the list, task or quote under the cursor;
          // anything unhandled (including IME composition commits) falls
          // through to the default newline.
          if ((event.code === 'Enter' || event.code === 'NumpadEnter')
            && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey
            && !event.isComposing
            && continueList(editorView)) {
            event.preventDefault();
            return true;
          }
          // Unmodified typing pairs quotes and backticks (and Backspace
          // removes an empty pair); Shift stays allowed so shifted characters
          // like `"` still pair.
          if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.isComposing) {
            if (event.key === 'Backspace' && deletePair(editorView)) {
              event.preventDefault();
              return true;
            }
            if (event.key.length === 1 && pairInput(editorView, event.key)) {
              event.preventDefault();
              return true;
            }
          }
          const command = shortcutCommand(event);
          if (command) {
            event.preventDefault();
            command(editorView);
            return true;
          }
          return false;
        },
      })),
      EditorView.editorAttributes.of({ dir: direction, 'aria-label': options.label ?? '' }),
      EditorView.theme({
        '&': {
          // Explicit base direction (never inherited). Every rendered line
          // gets its own explicit direction plus a matching explicit
          // alignment from `line-direction.js`: a forced direction locks all
          // lines (fenced code resolves per line instead), while `auto`
          // resolves per line from the first strong letter. No `unicode-bidi: plaintext`
          // remains: Firefox aligns wrapped continuation rows that break
          // inside an inline span to the wrong side under `plaintext` plus
          // `text-align: start`.
          direction: baseDirection,
          textAlign: 'start',
          fontFamily: PERSIAN_FONT,
          fontSize: `${fontSize}px`,
        },
        '& .cm-scroller': {
          fontFamily: PERSIAN_FONT,
          // No horizontal bar, ever: wrapping is on, so the only inline
          // overflow comes from internal overlays (the selection layer
          // overshoots the edge by a few pixels on select-all over hung
          // lines) and subpixel rounding. `hidden` (not `clip`) keeps
          // programmatic scrolling, so the cursor still reaches into long
          // unbreakable runs via scrollIntoView.
          overflowX: 'hidden',
        },
        '& .cm-content': {
          lineHeight: '1.8',
        },
      }),
      ...editorColorScheme(options.colorScheme),
      EditorView.updateListener.of((update) => {
        if (!update.docChanged || destroyed) {
          return;
        }
        current = update.state.doc.toString();
        onChange?.(current);
      }),
    ],
  });

  return {
    /**
     * Returns the current Markdown text.
     * @returns {string} Current document content.
     */
    getValue() {
      if (!destroyed) {
        current = view.state.doc.toString();
      }
      return current;
    },
    /**
     * Replaces the editor content.
     * @param {string} text New Markdown text.
     * @returns {void}
     */
    setDocument(text) {
      if (typeof text !== 'string' || destroyed) {
        return;
      }
      current = text;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: text },
      });
    },
    /**
     * Moves keyboard focus into the editor. No-op after destroy.
     * @returns {void}
     */
    focus() {
      if (!destroyed) {
        view.focus();
      }
    },
    /**
     * Undoes the last change. No-op after destroy, while locked, or with
     * empty history.
     * @returns {void}
     */
    undo() {
      if (!destroyed && !isLocked()) {
        undo(view);
      }
    },
    /**
     * Redoes the last undone change. No-op after destroy, while locked, or
     * with empty future.
     * @returns {void}
     */
    redo() {
      if (!destroyed && !isLocked()) {
        redo(view);
      }
    },
    /**
     * Moves the cursor to the start of the given 1-based line and focuses.
     * Out-of-range lines clamp to the document. No-op after destroy.
     * @param {number} line 1-based line number.
     * @returns {void}
     */
    gotoLine(line) {
      if (destroyed) {
        return;
      }
      const total = view.state.doc.lines;
      const safe = Math.min(Math.max(1, Math.trunc(line) || 1), total);
      view.focus();
      view.dispatch({
        selection: EditorSelection.cursor(view.state.doc.line(safe).from),
        scrollIntoView: true,
      });
    },
    /**
     * Returns the 1-based line number visible at the given viewport offset,
     * so it works no matter which ancestor scrolls. Falls back to 1.
     * @param {number} [viewportTop] Viewport Y of the visible area top.
     * @returns {number} Visible line number, 1 on failure or after destroy.
     */
    visibleLine(viewportTop = 0) {
      if (destroyed) {
        return 1;
      }
      try {
        const top = typeof viewportTop === 'number' && Number.isFinite(viewportTop) ? viewportTop : 0;
        const box = view.scrollDOM.getBoundingClientRect();
        const pos = view.posAtCoords({ x: box.left + box.width / 2, y: top + 2 });
        if (typeof pos !== 'number') {
          return 1;
        }
        return view.state.doc.lineAt(pos).number;
      } catch {
        return 1;
      }
    },
    /**
     * Applies a search form spec to the editor: sets the query (driving the
     * match highlight) and counts matches in scope. An empty query clears
     * the highlight. No-op after destroy.
     * @param {object} [spec] `{ query, replace, caseSensitive, wholeWord, regexp, inSelection }`.
     * @returns {object} `{ invalidRegexp, current, total }` with the 1-based
     *   index of the match at the cursor (0 when on no match).
     */
    setSearch(spec) {
      if (destroyed) {
        return { invalidRegexp: false, current: 0, total: 0 };
      }
      const normalized = normalizeSearchSpec(spec);
      const built = createSearchQuery(normalized);
      if (built.error) {
        return { invalidRegexp: true, current: 0, total: 0 };
      }
      view.dispatch({ effects: setSearchQuery.of(built.query ?? new SearchQuery({ search: '' })) });
      if (!built.query) {
        return { invalidRegexp: false, current: 0, total: 0 };
      }
      const matches = collectSearchMatches(view.state, built.query, resolveSearchScope(view.state, normalized));
      return { invalidRegexp: false, ...countSearchMatches(matches, view.state.selection.main.head) };
    },
    /**
     * Moves the selection to the next (`1`) or previous (`-1`) match in
     * scope, wrapping around the scope edges. Applies the spec first, so
     * the highlight always follows. No-op after destroy.
     * @param {object} [spec] Search form spec.
     * @param {number} direction `1` for next, `-1` for previous.
     * @returns {object} `{ invalidRegexp, current, total }`.
     */
    searchStep(spec, direction) {
      if (destroyed) {
        return { invalidRegexp: false, current: 0, total: 0 };
      }
      const normalized = normalizeSearchSpec(spec);
      const built = createSearchQuery(normalized);
      if (built.error) {
        return { invalidRegexp: true, current: 0, total: 0 };
      }
      view.dispatch({ effects: setSearchQuery.of(built.query ?? new SearchQuery({ search: '' })) });
      if (!built.query) {
        return { invalidRegexp: false, current: 0, total: 0 };
      }
      const matches = collectSearchMatches(view.state, built.query, resolveSearchScope(view.state, normalized));
      if (matches.length === 0) {
        return { invalidRegexp: false, current: 0, total: 0 };
      }
      const head = view.state.selection.main.head;
      const at = indexOfMatchAt(matches, head);
      let target;
      if (at >= 0) {
        target = (at + (direction === -1 ? -1 : 1) + matches.length) % matches.length;
      } else if (direction === -1) {
        target = matches.length - 1;
        for (let index = matches.length - 1; index >= 0; index -= 1) {
          if (matches[index].to <= head) {
            target = index;
            break;
          }
        }
      } else {
        target = 0;
        for (let index = 0; index < matches.length; index += 1) {
          if (matches[index].from > head) {
            target = index;
            break;
          }
        }
      }
      const landing = matches[target];
      view.dispatch({
        selection: EditorSelection.range(landing.from, landing.to),
        scrollIntoView: true,
      });
      return { invalidRegexp: false, current: target + 1, total: matches.length };
    },
    /**
     * Replaces the match under the cursor with the spec replacement and
     * recounts. When the cursor sits on no match it advances to the next
     * match instead (mirroring the classic replace-next behavior) and
     * reports `replaced: 0`. No-op after destroy.
     * @param {object} [spec] Search form spec with `replace`.
     * @returns {object} `{ invalidRegexp, current, total, replaced }`.
     */
    searchReplaceOne(spec) {
      if (destroyed) {
        return { invalidRegexp: false, current: 0, total: 0, replaced: 0 };
      }
      const normalized = normalizeSearchSpec(spec);
      const built = createSearchQuery(normalized);
      if (built.error) {
        return { invalidRegexp: true, current: 0, total: 0, replaced: 0 };
      }
      view.dispatch({ effects: setSearchQuery.of(built.query ?? new SearchQuery({ search: '' })) });
      if (!built.query) {
        return { invalidRegexp: false, current: 0, total: 0, replaced: 0 };
      }
      const scope = resolveSearchScope(view.state, normalized);
      const head = view.state.selection.main.head;
      const matches = collectSearchMatches(view.state, built.query, scope);
      if (isLocked()) {
        return { invalidRegexp: false, ...countSearchMatches(matches, head), replaced: 0 };
      }
      const at = indexOfMatchAt(matches, head);
      if (at < 0) {
        const advanced = this.searchStep(normalized, 1);
        return { ...advanced, replaced: 0 };
      }
      const target = matches[at];
      view.dispatch({
        changes: { from: target.from, to: target.to, insert: target.replacement },
        selection: EditorSelection.cursor(target.from + target.replacement.length),
        scrollIntoView: true,
      });
      const after = collectSearchMatches(view.state, built.query, resolveSearchScope(view.state, normalized));
      return { invalidRegexp: false, ...countSearchMatches(after, view.state.selection.main.head), replaced: 1 };
    },
    /**
     * Replaces every match in scope with the spec replacement in one
     * transaction (so it undoes in one step) and recounts. No-op after
     * destroy.
     * @param {object} [spec] Search form spec with `replace`.
     * @returns {object} `{ invalidRegexp, current, total, replaced }` where
     *   `current`/`total` describe the document after the replacement.
     */
    searchReplaceAll(spec) {
      if (destroyed) {
        return { invalidRegexp: false, current: 0, total: 0, replaced: 0 };
      }
      const normalized = normalizeSearchSpec(spec);
      const built = createSearchQuery(normalized);
      if (built.error) {
        return { invalidRegexp: true, current: 0, total: 0, replaced: 0 };
      }
      view.dispatch({ effects: setSearchQuery.of(built.query ?? new SearchQuery({ search: '' })) });
      if (!built.query) {
        return { invalidRegexp: false, current: 0, total: 0, replaced: 0 };
      }
      const matches = collectSearchMatches(view.state, built.query, resolveSearchScope(view.state, normalized));
      if (matches.length === 0) {
        return { invalidRegexp: false, current: 0, total: 0, replaced: 0 };
      }
      if (isLocked()) {
        return {
          invalidRegexp: false,
          ...countSearchMatches(matches, view.state.selection.main.head),
          replaced: 0,
        };
      }
      // All ranges address the pre-change document; the cursor lands at the
      // end of the last replacement by accumulating the shift of earlier
      // changes (matches arrive ascending).
      let shift = 0;
      let lastEnd = matches[0].from;
      const changes = matches.map((match) => {
        lastEnd = match.from + shift + match.replacement.length;
        shift += match.replacement.length - (match.to - match.from);
        return { from: match.from, to: match.to, insert: match.replacement };
      });
      view.dispatch({
        changes,
        selection: EditorSelection.cursor(lastEnd),
        scrollIntoView: true,
      });
      const after = collectSearchMatches(view.state, built.query, resolveSearchScope(view.state, normalized));
      return {
        invalidRegexp: false,
        ...countSearchMatches(after, view.state.selection.main.head),
        replaced: matches.length,
      };
    },
    /**
     * Inserts a Markdown mark at the cursor or wraps the selection, using
     * the same toggle commands as the keyboard shortcuts. Refuses while
     * locked for reading.
     * @param {string} kind Mark kind (heading, bold, italic, strikethrough,
     *   quote, link, code, unordered-list, ordered-list).
     * @returns {boolean} True when a mark was inserted.
     */
    insertMark(kind) {
      if (destroyed || isLocked()) {
        return false;
      }
      const command = INSERT_COMMANDS[kind] ?? null;
      if (typeof command !== 'function') {
        return false;
      }
      view.focus();
      return command(view) === true;
    },
    /**
     * Locks or unlocks the view for reading without remounting (undo
     * history survives). Programmatic setDocument keeps working while
     * locked; user edits refuse. No-op after destroy.
     * @param {boolean} locked True locks, false unlocks.
     * @returns {void}
     */
    setReadOnly(locked) {
      if (destroyed) {
        return;
      }
      view.dispatch({
        effects: editableCompartment.reconfigure(lockExtensions(locked === true)),
      });
    },
    /**
     * Reports whether the view is locked for reading (or destroyed).
     * @returns {boolean} True when locked or destroyed.
     */
    isReadOnly() {
      return destroyed || isLocked();
    },
    /**
     * Switches between live preview and raw Markdown source mode without
     * remounting (undo history and document text survive). No-op after destroy.
     * @param {boolean} enabled True reveals all Markdown marks, false restores live preview.
     * @returns {void}
     */
    setSourceMode(enabled) {
      if (destroyed) {
        return;
      }
      const next = enabled === true;
      if (next === sourceMode) {
        return;
      }
      sourceMode = next;
      view.dispatch({
        effects: previewCompartment.reconfigure(previewExtensions(sourceMode)),
      });
    },
    /**
     * Reports whether raw Markdown source mode is active (false when destroyed).
     * @returns {boolean} True when all Markdown marks are shown.
     */
    isSourceMode() {
      return !destroyed && sourceMode;
    },
    /**
     * Destroys the view and releases its listeners. Keeps the last text.
     * @returns {void}
     */
    destroy() {
      if (destroyed) {
        return;
      }
      current = view.state.doc.toString();
      destroyed = true;
      view.destroy();
    },
  };
}
