// List-aware Home cursor: the first press parks the cursor at the item's
// text start (after the `- `, `۱. ` or `- [ ] ` marker), and when already
// parked there the next press goes to the absolute line start — the cycle
// repeats from anywhere. Plain (non-list) lines keep the one-press line
// start the editor always had. Position-based like the other Home/End
// bindings: no measurement, identical in rtl and ltr.
import { EditorSelection } from '@codemirror/state';
import { inFencedCode } from './list-continue.js';

// The item head: indent, marker (bullet, or ASCII/Persian ordered digits
// with `.`/`)`), the gap, and an optional task box. The match length is the
// text-start offset, so empty items (`- `, `- [x]` alone) park at the line
// end and stay toggleable.
const LIST_HEAD_PATTERN = /^[ \t]*(?:[*+-]|[0-9\u06F0-\u06F9]+[.)])[ \t]+(?:\[[ xX]\])?[ \t]*/;

/**
 * Computes where Home parks the head on one line: the item's text start when
 * the line is a list item (outside fenced code) and the head is not already
 * parked there, the absolute line start otherwise.
 * @param {object} state Editor state.
 * @param {number} head Cursor position on the line.
 * @returns {number} Target position for the head.
 */
function homeTarget(state, head) {
  const line = state.doc.lineAt(head);
  if (!inFencedCode(state, line.number)) {
    const match = LIST_HEAD_PATTERN.exec(line.text);
    if (match) {
      const contentStart = line.from + match[0].length;
      if (head !== contentStart) {
        return contentStart;
      }
    }
  }
  return line.from;
}

/**
 * The list-aware Home command. Each selection range cycles independently and
 * collapses to a single cursor at the target (item text start, or line start
 * when already there), matching stock cursorLineStart.
 * @param {object} view Active editor view.
 * @returns {boolean} True when the selection changed.
 */
export function listHomeCursor(view) {
  const { state, dispatch } = view;
  const selection = state.selection;
  const ranges = selection.ranges.map((range) => {
    const line = state.doc.lineAt(range.head);
    const target = homeTarget(state, range.head);
    const assoc = target === line.from || target === line.to ? 1 : -1;
    return EditorSelection.cursor(target, assoc);
  });
  const next = EditorSelection.create(ranges, selection.mainIndex);
  if (next.eq(selection)) {
    return false;
  }
  dispatch(state.update({ selection: next, scrollIntoView: true, userEvent: 'select' }));
  return true;
}
