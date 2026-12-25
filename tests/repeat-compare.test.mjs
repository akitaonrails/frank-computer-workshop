import assert from 'node:assert/strict';
import test from 'node:test';
import { setLanguage } from '../i18n.js';
import { labs } from '../labs.js';

function mountRepeat(draft, previousDrawings = new Map()) {
  const buttons = new Map();
  let onInput;
  const textarea = {
    value: '',
    dataset: {},
    attrs: new Map(),
    setAttribute(k, v) { this.attrs.set(k, v); },
    removeAttribute(k) { this.attrs.delete(k); },
    hasAttribute(k) { return this.attrs.has(k); },
    addEventListener(name, fn) { if (name === 'input') onInput = fn; },
    focus() {}
  };
  const sourceView = { innerHTML: '' };
  const draftStatus = { hidden: true, textContent: '' };
  const restoreText = { hidden: true };
  const loadButton = { classList: { toggle() {} } };
  const screen = { innerHTML: '', insertAdjacentHTML(_, html) { this.innerHTML += html; } };
  const position = { innerHTML: '' };
  const stage = {
    innerHTML: '',
    querySelector(selector) {
      if (selector === 'textarea') return textarea;
      if (selector === '.source-view') return sourceView;
      if (selector === '#program-draft-status') return draftStatus;
      if (selector === '[data-action="restore-text"]') return restoreText;
      if (selector === '[data-action="load"]') return loadButton;
      if (selector === '.turtle-screen') return screen;
      if (selector === '.position') return position;
      return null;
    }
  };
  const controls = {
    _html: '',
    set innerHTML(html) {
      this._html = html;
      buttons.clear();
      for (const [, cls, id, label] of html.matchAll(/class="([^"]*)"\s+data-action="([^"]+)">([^<]*)</g)) {
        buttons.set(id, {
          id,
          className: cls,
          textContent: label,
          disabled: false,
          hidden: false,
          attrs: new Map(),
          setAttribute(k, v) { this.attrs.set(k, v); },
          classList: { toggle() {} }
        });
      }
    },
    get innerHTML() { return this._html; },
    querySelector(selector) {
      const id = selector.match(/data-action="([^"]+)"/)?.[1];
      return buttons.get(id) ?? null;
    }
  };
  const live = { textContent: '' };
  let onClick;
  const root = {
    querySelector(selector) {
      if (selector === '.stage') return stage;
      if (selector === '.controls') return controls;
      if (selector === '.live') return live;
      return null;
    },
    addEventListener(name, fn) { if (name === 'click') onClick = fn; },
    contains: () => true
  };
  const cleanup = labs.repeat.mount(root, draft, previousDrawings);
  const press = id => onClick({ target: { closest: () => ({ dataset: { action: id } }) } });
  const edit = text => { textarea.value = text; onInput(); };
  const gridLabel = () => screen.innerHTML.match(/aria-label="([^"]+)"/)?.[1];
  return { textarea, screen, live, buttons, press, edit, gridLabel, cleanup, previousDrawings };
}

for (const lang of ['pt-BR', 'en']) {
  const pt = lang === 'pt-BR';
  const square = n => pt
    ? `REPITA 4 [\n  AVANCE ${n}\n  DIREITA 90\n]`
    : `REPEAT 4 [\n  FORWARD ${n}\n  RIGHT 90\n]`;

  test(`${lang}: an interrupted drawing does not overwrite the previous completed square`, () => {
    setLanguage(lang);
    const ui = mountRepeat();

    // 1. Complete the starter 4x4 square (9 steps reaches HALT; 16 marked cells).
    for (let i = 0; i < 9; i++) ui.press('command');
    assert.equal(ui.buttons.get('command').disabled, true);

    // 2. Load 2x2 square (saves 16-cell reference), step only 1 command (3 cells), turn compare on.
    ui.edit(square(2));
    assert.equal(ui.buttons.get('command').disabled, true);
    ui.press('load');
    assert.equal(ui.buttons.get('compare').hidden, false);
    ui.press('command');
    ui.press('compare');
    assert.match(ui.gridLabel(), pt ? /Casas marcadas: 3\..*Desenho anterior: 16 casas marcadas/
      : /Marked cells: 3\..*Previous drawing: 16 marked cells/);

    // 3. Without completing the 2x2 attempt, edit to 3x3, load, and finish it (12 cells).
    ui.edit(square(3));
    ui.press('load');
    for (let i = 0; i < 9; i++) ui.press('command');

    // 4. The completed 16-cell square must still be the comparison reference, not the 3-cell fragment.
    assert.match(ui.gridLabel(), pt ? /Casas marcadas: 12\..*Desenho anterior: 16 casas marcadas/
      : /Marked cells: 12\..*Previous drawing: 16 marked cells/);
    ui.cleanup();
  });

  test(`${lang}: finishing all 8 drawing commands before HALT still saves the completed square`, () => {
    setLanguage(lang);
    const ui = mountRepeat();

    // 8 Step command clicks close the 4x4 square; the 9th would only execute HALT.
    for (let i = 0; i < 8; i++) ui.press('command');
    assert.equal(ui.buttons.get('command').disabled, false);

    ui.edit(square(2));
    ui.press('load');
    assert.equal(ui.buttons.get('compare').hidden, false);
    for (let i = 0; i < 8; i++) ui.press('command');
    ui.press('compare');
    assert.match(ui.gridLabel(), pt ? /Casas marcadas: 8\..*Desenho anterior: 16 casas marcadas/
      : /Marked cells: 8\..*Previous drawing: 16 marked cells/);

    // Completing the 2x2 square DOES update the reference for a third attempt (3x3).
    ui.edit(square(3));
    ui.press('load');
    for (let i = 0; i < 8; i++) ui.press('command');
    assert.match(ui.gridLabel(), pt ? /Casas marcadas: 12\..*Desenho anterior: 8 casas marcadas/
      : /Marked cells: 12\..*Previous drawing: 8 marked cells/);
    ui.cleanup();
  });

  test(`${lang}: an interrupted first attempt does not create a partial comparison reference`, () => {
    setLanguage(lang);
    const ui = mountRepeat();

    ui.press('command'); // Only 1 side drawn (5 cells), incomplete.
    ui.edit(square(2));
    ui.press('load');
    assert.equal(ui.buttons.get('compare').hidden, true);
    assert.equal(ui.previousDrawings.has('repeat'), false);
    ui.cleanup();
  });
}
