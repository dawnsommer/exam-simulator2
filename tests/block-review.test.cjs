/* Results after each block (block-review.js): default, storage, the two wrappers with fake app globals, and the wiring in both apps.
   The screens themselves are checked by tools/headless/v3-probe-blockreview.js. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const up = path.join(__dirname, '..'), isIpad = fs.existsSync(path.join(up, 'sw.js'));
const local = isIpad ? path.join(up, '..') : up, ipad = isIpad ? up : path.join(up, 'Step Simulator IPAD');
const src = fs.readFileSync(path.join(up, 'block-review.js'), 'utf8');

// a library form of three 2-item blocks, block 1 open
function load({ saved = 'on', blocked = false, session = {}, breaks = false, asyncStart = null } = {}) {
  const calls = [], events = [], handlers = {}, clicks = {}, store = new Map(saved ? [['ThunderUSMLE.blockReview', saved]] : []);
  const block = () => ({ answers: [null, null], questionTime: [0, 0], blockCompleted: false, blockStartedAt: 1 });
  const env = {
    console, setTimeout: () => 0, clearTimeout: () => {}, clearInterval: () => {},
    CustomEvent: function (t, o) { this.type = t; this.detail = o.detail; },
    localStorage: { getItem: (k) => { if (blocked) throw new Error('blocked'); return store.has(k) ? store.get(k) : null; }, setItem: (k, v) => { if (blocked) throw new Error('blocked'); store.set(k, v); } },
    document: { createElement: () => ({}), head: { appendChild: () => {} }, getElementById: () => null, addEventListener: (k, f) => { clicks[k] = f; } },
    activeSession: Object.assign({ sessionId: 's1', libraryFormId: 'form', timerEnabled: true, completedAt: null, blocks: [block(), block(), block()] }, session),
    activeBlocks: [{ questions: [{}, {}] }, { questions: [{}, {}] }, { questions: [{}, {}] }],
    blockPointer: 0, mode: 'full', reviewMode: false, questions: [{}, {}],
    state: { current: 0, revealed: {}, results: [], blockCompleted: false, reviewMode: false },
    timer: { enabled: true, dayDuration: 540, dayDeadline: Date.now() + 500000, interval: 1 },
    examClockNow: () => Date.now(), blockSeconds: (n) => n * 90, totalBlockSeconds: () => 540,
    commitQuestionTime: () => calls.push('commit'),
    buildBlockResult: () => ({ total: 2, correct: 1 }),
    getCompletedResults: () => env.activeSession.blocks.filter((b) => b.result).map((b) => b.result),
    hydrateBlockProgress: (i) => env.activeSession.blocks[i],
    persistBlockProgress: () => calls.push(['persist', env.reviewMode]),
    saveSessionToStorage: () => calls.push(['save', env.reviewMode]),
    closeOverview: () => {}, closeLabPanel: () => {}, closeModal: () => {}, closeImagePreview: () => {}, updateTopChrome: () => {},
    getBreakState: () => ({ enabled: breaks, totalSeconds: breaks ? 600 : 0 }), currentBreakRemaining: () => (breaks ? 600 : 0),
    renderBreakScreen: () => calls.push(['break', env.blockPointer, env.reviewMode]),
    renderFinalReport: () => { env.reviewMode = true; env.state.reviewMode = true; calls.push(['report', env.BlockReview.scope()]); },
    finishBlock: () => calls.push('baseFinish'),
    startBlock: (p) => {
      calls.push(['start', p, env.reviewMode]);
      env.blockPointer = p; env.state.blockCompleted = !!env.activeSession.blocks[p].blockCompleted; env.state.reviewMode = env.reviewMode; env.state.current = 1;
    }
  };
  env.window = env; env.addEventListener = (k, f) => { handlers[k] = f; }; env.dispatchEvent = (e) => events.push(e.detail.on);
  vm.createContext(env);
  vm.runInContext(src, env);
  if (asyncStart) { const inner = env.startBlock; env.startBlock = (p) => asyncStart(env, inner, p); }
  const names = () => calls.map((c) => (Array.isArray(c) ? c[0] : c));
  return { env, BR: env.BlockReview, calls, events, handlers, clicks, store, names };
}
const starts = (t) => t.calls.filter((c) => c[0] === 'start');
// sit block 1 and end it
function endFirst(t) { t.env.startBlock(0); t.calls.length = 0; t.env.finishBlock(true); }

test('off by default, also when storage is blocked; set() saves and fires once per change', () => {
  assert.equal(load({ saved: null }).BR.on(), false);
  const b = load({ blocked: true }); assert.equal(b.BR.on(), false); b.BR.set(true); assert.equal(b.BR.on(), true);
  const t = load({ saved: null }); t.BR.set(true); t.BR.set(true); t.BR.set(false);
  assert.deepEqual(t.events, [true, false]); assert.equal(t.store.get('ThunderUSMLE.blockReview'), 'off');
  t.store.set('ThunderUSMLE.blockReview', 'on'); t.handlers.storage({ key: 'ThunderUSMLE.blockReview' }); assert.equal(t.BR.on(), true, 'another tab');
});

test('off: finishBlock and startBlock pass straight through', () => {
  const t = load({ saved: null });
  t.env.startBlock(0); t.env.finishBlock(true);
  t.env.reviewMode = true; t.env.startBlock(2);
  assert.deepEqual(t.calls, [['start', 0, false], 'baseFinish', ['start', 2, true]]);
  assert.equal(t.BR.scope(), null); assert.equal(t.BR.blocks(), null); assert.equal(t.BR.label(), ''); assert.equal(t.BR.topHtml(), ''); assert.equal(t.BR.chipsHtml(), '');
});

test('ending block 1 of 3 saves while reviewMode is false, then shows the report of that block only', () => {
  const t = load();
  endFirst(t);
  assert.deepEqual(t.names(), ['commit', 'persist', 'save', 'report']);
  assert.ok(t.calls.filter((c) => c[0] === 'persist' || c[0] === 'save').every((c) => c[1] === false));
  assert.deepEqual(t.calls.at(-1), ['report', 0]);
  assert.equal(t.env.activeSession.blocks[0].blockCompleted, true); assert.equal(t.env.activeSession.completedAt, null);
  assert.deepEqual(Array.from(t.BR.blocks()), [0]); assert.equal(t.BR.label(), 'Block 1'); assert.equal(t.BR.between(), true);
  assert.equal(t.BR.locked(1), true); assert.equal(t.BR.locked(0), false);
  assert.match(t.BR.topHtml(), /data-br-start[^>]*>Start block 2 <span>2 questions · 3 min</);
  assert.equal(t.BR.chipsHtml(), '', 'one finished block: nothing to choose');
});

test('an unfinished block is never loaded in review', () => {
  const t = load();
  endFirst(t); t.calls.length = 0;
  t.env.startBlock(1); // Next on the last item
  assert.deepEqual(starts(t), [['start', 0, true]], 'only the finished block reaches the app');
  assert.deepEqual(t.calls.at(-1), ['report', 0]);
  assert.equal(t.env.state.current, 0);
});

test('Resume on an ended block shows its report; a later look back keeps the block asked for', () => {
  const t = load();
  t.env.activeSession.blocks[0].blockCompleted = t.env.activeSession.blocks[1].blockCompleted = true;
  t.env.startBlock(0);
  assert.deepEqual(t.calls, [['start', 1, true], ['report', 1]], 'first open of the session: the last finished block');
  t.env.reviewMode = false; t.env.state.blockCompleted = false; t.env.blockPointer = 2; t.calls.length = 0;
  t.env.startBlock(0);
  assert.deepEqual(t.names(), ['commit', 'persist', 'save', 'start', 'report']);
  assert.deepEqual(t.calls.at(-1), ['report', 0]);
});

test('Start next: full block clock, day clock from where it stopped', () => {
  const t = load();
  endFirst(t); t.calls.length = 0;
  t.env.timer.dayDeadline = 0; t.env.activeSession.blocks[1].blockStartedAt = 1;
  t.BR.startNext();
  assert.deepEqual(t.calls, [['start', 1, false]]);
  assert.equal(t.env.reviewMode, false); assert.equal(t.env.state.reviewMode, false); assert.equal(t.env.timer.enabled, true);
  const left = (t.env.timer.dayDeadline - Date.now()) / 1000;
  assert.ok(left > 490 && left <= 500, String(left));
  assert.ok(t.env.activeSession.blocks[1].blockStartedAt > 1, 'review time is not counted in the next block');
});

test('after a new page load the day clock is the time of the blocks left', () => {
  const t = load();
  t.env.activeSession.blocks[0].blockCompleted = true;
  t.env.startBlock(0); t.BR.startNext();
  const left = (t.env.timer.dayDeadline - Date.now()) / 1000;
  assert.ok(left > 355 && left <= 360, String(left));
});

test('with a break set, Start next goes through the break screen from the finished block', () => {
  const t = load({ breaks: true });
  endFirst(t); t.calls.length = 0;
  t.BR.startNext();
  assert.deepEqual(t.calls, [['start', 0, true], ['break', 0, false]]);
  t.calls.length = 0; t.env.startBlock(1); // "Start Next Block"
  assert.deepEqual(t.calls, [['start', 1, false]]);
});

test('a declined lease leaves the report in review mode', async () => {
  const t = load({ asyncStart: (env, inner, p) => (env.reviewMode ? inner(p) : Promise.resolve()) });
  t.env.activeSession.blocks[0].blockCompleted = true;
  t.env.reviewMode = true; t.env.startBlock(0); t.BR.startNext();
  await new Promise((r) => setImmediate(r));
  assert.equal(t.env.reviewMode, true);
});

test('the last block goes to the app with no scope; chips then offer the whole form', () => {
  const t = load();
  endFirst(t);
  t.env.activeSession.blocks[1].blockCompleted = true; t.env.blockPointer = 2; t.env.state.blockCompleted = false; t.env.reviewMode = false; t.calls.length = 0;
  t.env.finishBlock(true);
  assert.deepEqual(t.calls, ['baseFinish']); assert.equal(t.BR.scope(), null);
  t.env.activeSession.blocks[2].blockCompleted = true; t.env.activeSession.completedAt = 'x';
  assert.equal(t.BR.blocks(), null); assert.match(t.BR.chipsHtml(), /Whole form.*Block 1.*Block 3/); assert.equal(t.BR.topHtml(), '');
  const chip = (v) => t.clicks.click({ target: { closest: () => ({ hasAttribute: () => false, getAttribute: () => v }) } });
  chip('1'); assert.deepEqual(t.calls.at(-1), ['report', 1]); assert.equal(t.BR.label(), 'Block 2');
  chip('all'); assert.deepEqual(t.calls.at(-1), ['report', null]);
});

test('all so far is labelled as a range', () => {
  const t = load();
  t.env.activeSession.blocks[0].blockCompleted = t.env.activeSession.blocks[1].blockCompleted = true; t.env.reviewMode = true;
  assert.equal(t.BR.label(), 'Blocks 1–2'); assert.match(t.BR.chipsHtml(), /data-br-scope="all" aria-pressed="true">All so far/);
});

test('Qbank and Quick import sessions are left alone', () => {
  for (const session of [{ qbankMode: true }, { libraryFormId: 'QBANK_MODE' }, { libraryFormId: '' }]) {
    const t = load({ session });
    t.env.startBlock(0); t.env.finishBlock(true);
    assert.deepEqual(t.calls, [['start', 0, false], 'baseFinish']);
    assert.equal(t.BR.blocks(), null); assert.equal(t.BR.topHtml(), '');
  }
});

test('both apps load it last; the publisher ships it; copies are byte-identical', { skip: !fs.existsSync(path.join(local, 'Step_Exam_Simulator_v22.14.html')) }, () => {
  for (const f of [path.join(local, 'Step_Exam_Simulator_v22.14.html'), path.join(ipad, 'index.html')]) {
    const h = fs.readFileSync(f, 'utf8'), tags = h.match(/<script src="[^"]+"><\/script>/g);
    assert.match(tags.at(-1), /\.\/block-review\.js(\?v=\d+)?"/, f);
    assert.match(h, /window\.BlockReview\?window\.BlockReview\.scope\(\):null/, f);
  }
  assert.ok(fs.readFileSync(path.join(ipad, 'tools/publish.mjs'), 'utf8').includes("'block-review.js'"));
  assert.equal(fs.readFileSync(path.join(local, 'block-review.js'), 'utf8'), fs.readFileSync(path.join(ipad, 'block-review.js'), 'utf8'));
});
