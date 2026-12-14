/* Hide scores (score-privacy.js): default, storage, event, and the wiring in both apps.
   The leak test (LOW and HIGH results look identical on every screen) is tools/headless/v3-probe-score-privacy.js. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const up = path.join(__dirname, '..'), isIpad = fs.existsSync(path.join(up, 'sw.js'));
const local = isIpad ? path.join(up, '..') : up, ipad = isIpad ? up : path.join(up, 'Step Simulator IPAD');
const src = fs.readFileSync(path.join(up, 'score-privacy.js'), 'utf8');

function load(saved, broken) {
  const attrs = new Set(), events = [], handlers = {}, store = new Map(saved ? [['ThunderUSMLE.hideScores', saved]] : []);
  let css = '', el = null;
  const window = { addEventListener: (k, f) => { handlers[k] = f; }, dispatchEvent: (e) => events.push(e.detail.hidden) };
  const document = { documentElement: { setAttribute: (k) => attrs.add(k), removeAttribute: (k) => attrs.delete(k) }, createElement: () => ({}), head: { appendChild: (e) => { css = e.textContent; el = e; } } };
  const localStorage = { getItem: (k) => { if (broken) throw new Error('blocked'); return store.has(k) ? store.get(k) : null; }, setItem: (k, v) => { if (broken) throw new Error('blocked'); store.set(k, v); } };
  vm.runInNewContext(src, { window, document, localStorage, CustomEvent: function (t, o) { this.type = t; this.detail = o.detail; } });
  return { SP: window.ScorePrivacy, on: () => attrs.has('data-hide-scores'), events, handlers, store, css, sheet: () => el };
}

test('off by default, also when storage is blocked', () => {
  assert.equal(load().on(), false); assert.equal(load().SP.on(), false); assert.equal(load('off').on(), false);
  const b = load(null, true); assert.equal(b.SP.on(), false); b.SP.set(true); assert.equal(b.on(), true);
});
test('the saved choice is applied at load; set() saves, switches and fires once per change', () => {
  assert.equal(load('on').on(), true);
  assert.equal(load('on').sheet().disabled, false); assert.equal(load().sheet().disabled, true, 'no style cost while off');
  const a = load(); a.SP.set(true); a.SP.set(true); a.SP.set(false);
  assert.deepEqual(a.events, [true, false]); assert.equal(a.store.get('ThunderUSMLE.hideScores'), 'off'); assert.equal(a.on(), false);
  a.store.set('ThunderUSMLE.hideScores', 'on'); a.handlers.storage({ key: 'ThunderUSMLE.hideScores' }); assert.equal(a.on(), true, 'another tab');
});
test('the cover removes the value instead of blurring it, and only while on', () => {
  const { css } = load();
  assert.match(css, /font-size:0!important/); assert.match(css, /--v:0!important;--p:0!important/);
  for (const r of css.split('\n')) assert.ok(/^:root\[data-hide-scores\] /.test(r) || /^\.sp-panel/.test(r), r.slice(0, 80));
  assert.doesNotMatch(css, /blur\(/, 'no filters: they cost a layer per value');
  assert.doesNotMatch(css, /\.pb-/, 'the Revision book is left alone');
});
test('both apps load it in <head> before the title; shells and publisher ship it; copies are byte-identical', { skip: !fs.existsSync(path.join(local, 'Step_Exam_Simulator_v22.14.html')) }, () => {
  for (const f of [path.join(local, 'Step_Exam_Simulator_v22.14.html'), path.join(ipad, 'index.html')]) {
    const h = fs.readFileSync(f, 'utf8'), at = h.search(/<script src="\.\/score-privacy\.js(\?v=\d+)?"><\/script>/);
    assert.ok(at > 0 && at < h.indexOf('<title>'), f);
  }
  for (const f of ['sw.js', 'app-update.js', 'tools/publish.mjs']) assert.ok(fs.readFileSync(path.join(ipad, f), 'utf8').includes('score-privacy.js'), f);
  assert.equal(fs.readFileSync(path.join(local, 'score-privacy.js'), 'utf8'), fs.readFileSync(path.join(ipad, 'score-privacy.js'), 'utf8'));
});
