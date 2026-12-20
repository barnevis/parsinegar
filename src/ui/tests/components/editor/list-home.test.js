// Verifies the list-aware Home cycle (real CodeMirror in jsdom): first
// press parks at the item's text start, the next goes to the line start.
import '../../setup-dom.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { EditorView } from 'codemirror';
import { EditorSelection, EditorState } from '@codemirror/state';
import { listHomeCursor } from '../../../components/editor/list-home.js';
import { createMarkdownView } from '../../../components/editor/markdown-view.js';

function createEditor(documentText) {
  const host = document.createElement('div');
  document.body.append(host);
  const editor = createMarkdownView(host, { document: documentText });
  const content = host.querySelector('.cm-content');
  const view = () => EditorView.findFromDOM(content);
  const main = () => view().state.selection.main;
  const head = () => main().head;
  const anchor = () => main().anchor;
  // Park the cursor (head) somewhere, keeping the anchor where asked.
  const park = (position, anchorPosition = position) => view().dispatch({
    selection: EditorSelection.range(anchorPosition, position),
  });
  const pressHome = () => content.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Home', code: 'Home', bubbles: true, cancelable: true }),
  );
  const assertCollapsed = (expected, message) => {
    assert.equal(head(), expected, message);
    assert.equal(anchor(), expected, `${message} (anchor must collapse to head)`);
    assert.equal(main().empty, true, `${message} (selection must stay empty)`);
  };
  return { editor, view, main, head, anchor, park, pressHome, assertCollapsed, destroy: () => { editor.destroy(); host.remove(); } };
}

test('should_park_home_after_marker_when_pressed_on_list_line', () => {
  const mounted = createEditor('- کار اول');
  try {
    mounted.park(6);
    mounted.pressHome();
    mounted.assertCollapsed(2, 'expected the cursor right after the `- ` marker');
    mounted.pressHome();
    mounted.assertCollapsed(0, 'expected the cursor at the line start when already parked');
    mounted.pressHome();
    mounted.assertCollapsed(2, 'expected the cycle back to the text start');
  } finally {
    mounted.destroy();
  }
});

test('should_park_home_after_ordered_markers_with_both_digit_runs', () => {
  for (const [text, contentStart] of [['1) کار', 3], ['۱. کار', 3]]) {
    const mounted = createEditor(text);
    try {
      mounted.park(text.length);
      mounted.pressHome();
      mounted.assertCollapsed(contentStart, `expected the cursor after the marker of ${text}`);
    } finally {
      mounted.destroy();
    }
  }
});

test('should_park_home_after_task_box_when_pressed_on_task_line', () => {
  for (const text of ['- [ ] کار', '- [x] کار', '1. [X] کار']) {
    const mounted = createEditor(text);
    try {
      mounted.park(text.length);
      mounted.pressHome();
      mounted.assertCollapsed(text.indexOf('کار'), `expected the cursor after the task box of ${text}`);
    } finally {
      mounted.destroy();
    }
  }
});

test('should_keep_indent_when_parking_inside_nested_list', () => {
  const mounted = createEditor('متن\n\n\t- کار تودرتو');
  try {
    const lineStart = mounted.editor.getValue().indexOf('\t- کار تودرتو');
    mounted.park(lineStart + 8);
    mounted.pressHome();
    mounted.assertCollapsed(lineStart + '\t- '.length, 'expected the cursor after the marker, indent kept');
    mounted.pressHome();
    mounted.assertCollapsed(lineStart, 'expected the absolute line start on the second press');
  } finally {
    mounted.destroy();
  }
});

test('should_park_at_line_end_on_empty_item_and_still_cycle', () => {
  const mounted = createEditor('- ');
  try {
    mounted.park(0);
    mounted.pressHome();
    mounted.assertCollapsed(2, 'expected the cursor parked at the line end (no text after the marker)');
    mounted.pressHome();
    mounted.assertCollapsed(0, 'expected the line start when already parked there');
  } finally {
    mounted.destroy();
  }
});

test('should_fall_back_to_line_start_when_line_is_not_a_list_item', () => {
  for (const text of ['متن ساده', '**bold** rest', '۱ کار بدون نقطه']) {
    const mounted = createEditor(text);
    try {
      mounted.park(Math.max(1, Math.floor(text.length / 2)));
      mounted.pressHome();
      mounted.assertCollapsed(0, `expected the plain line start on ${JSON.stringify(text)}`);
    } finally {
      mounted.destroy();
    }
  }
});

test('should_not_treat_list_lookalike_inside_fenced_code_as_list', () => {
  const mounted = createEditor('پاراگراف\n\n```\n- کار کد\n```');
  try {
    const lineStart = mounted.editor.getValue().indexOf('- کار کد');
    mounted.park(lineStart + 4);
    mounted.pressHome();
    mounted.assertCollapsed(lineStart, 'expected the plain line start inside the fence');
  } finally {
    mounted.destroy();
  }
});

test('should_collapse_active_selection_to_cursor_on_list_line', () => {
  const mounted = createEditor('- کار اول');
  try {
    mounted.park(6, 9);
    mounted.pressHome();
    mounted.assertCollapsed(2, 'expected Home to collapse an active selection to the text start');
    mounted.park(2, 6);
    mounted.pressHome();
    mounted.assertCollapsed(0, 'expected Home to collapse even when head is already at the text start');
  } finally {
    mounted.destroy();
  }
});

test('should_collapse_active_selection_on_plain_line_even_when_head_at_start', () => {
  const mounted = createEditor('متن ساده');
  try {
    mounted.park(0, 5);
    mounted.pressHome();
    mounted.assertCollapsed(0, 'expected Home to collapse a selection whose head is already at line start');
  } finally {
    mounted.destroy();
  }
});

test('should_collapse_multiple_cursors_independently_keeping_main_index', () => {
  let state = EditorState.create({
    doc: '- کار اول\nمتن ساده',
    extensions: [EditorState.allowMultipleSelections.of(true)],
  });
  const secondLine = state.doc.toString().indexOf('متن ساده');
  state = state.update({
    selection: EditorSelection.create([
      EditorSelection.cursor(6),
      EditorSelection.cursor(secondLine + 5),
    ], 1),
  }).state;
  const view = {
    get state() { return state; },
    dispatch(spec) { state = state.update(spec).state; },
  };
  assert.equal(listHomeCursor(view), true);
  let selection = state.selection;
  assert.equal(selection.ranges.length, 2);
  assert.equal(selection.mainIndex, 1);
  assert.equal(selection.ranges[0].empty, true);
  assert.equal(selection.ranges[0].head, 2);
  assert.equal(selection.ranges[1].empty, true);
  assert.equal(selection.ranges[1].head, secondLine);
  assert.equal(listHomeCursor(view), true, 'expected second press on list line to cycle to line start');
  assert.equal(state.selection.ranges[0].head, 0);
  assert.equal(state.selection.mainIndex, 1);
  assert.equal(listHomeCursor(view), true, 'expected third press on list line to cycle back to text start');
  assert.equal(state.selection.ranges[0].head, 2);

  let plainState = EditorState.create({
    doc: 'متن اول\nمتن دوم',
    selection: EditorSelection.create([EditorSelection.cursor(0), EditorSelection.cursor(8)], 1),
    extensions: [EditorState.allowMultipleSelections.of(true)],
  });
  const plainView = {
    get state() { return plainState; },
    dispatch(spec) { plainState = plainState.update(spec).state; },
  };
  assert.equal(listHomeCursor(plainView), false, 'expected no-op when all cursors are collapsed at plain line starts');
});
