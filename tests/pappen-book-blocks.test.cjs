'use strict';
/* Revision book of one / some session blocks (Block review: _draft_pappen_book -> revision-book.js). Synthetic data only.
   Shared by both apps: byte-identical in the Local tests/ and the iPad tests/ folder. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const find = (...c) => c.map((p) => path.join(__dirname, p)).find((p) => fs.existsSync(p));
const part = (f) => find('../_draft_pappen_book/' + f, '../../_draft_pappen_book/' + f);
const P = require(part('pbook-prep.js'));
const S = require(part('pbook-sim.js'));
const norm = (x) => JSON.parse(JSON.stringify(x));

// 3 blocks of 4 questions; every text of block b carries the marker ZZB<b>
const M = (b) => 'ZZB' + b;
const q = (b, i) => ({ qid: `id-${b}-${i}`, stem: `${M(b)} stem ${i}`, choices: [`${M(b)} a`, `${M(b)} b`], correct: 0,
  topic: `${M(b)} topic`, subject: b === 2 ? 'Pulmonology' : b === 3 ? 'Nephrology' : 'Cardiology',
  explanationPanel: { whyCorrect: `${M(b)} why`, educationalObjective: `${M(b)} objective`, rapidRule: `${M(b)} rule` } });
function fixture(done = 3) {
  const form = { title: 'Synthetic', blocks: [1, 2, 3].map((b) => ({ questions: [1, 2, 3, 4].map((i) => q(b, i)) })) };
  const session = { attemptId: 'a1', libraryFormId: 'N-99', completedAt: done === 3 ? '2026-12-05T10:00:00Z' : null,
    blocks: [1, 2, 3].map((b) => ({ questionQids: [1, 2, 3, 4].map((i) => `id-${b}-${i}`), blockCompleted: b <= done,
      result: b <= done ? { completedAt: `2026-12-0${b}T12:00:00Z` } : null,
      answers: [0, 1, 0, b === 2 ? null : 1], firstAnswers: [0, 1, 1, 1], questionTime: [10 * b, 20, 30, 40], flagged: [true, false, false, false],
      struck: {}, stemHighlightAnchors: { 0: [{ quote: `${M(b)} stem` }] }, rapidHighlights: {}, explanationHighlightAnchors: { 1: [{ quote: `${M(b)} why` }] } })) };
  const rr = {}, entries = {};
  [1, 2, 3].forEach((b) => {
    rr[`id-${b}-2`] = { boardCall: `${M(b)} call`, hinge: `${M(b)} hinge` };
    entries['e' + b] = { qid: `id-${b}-2`, errorCode: '2', note: `${M(b)} note`, updatedAt: '2026-01-01' };
    entries['k' + b] = { qid: `id-${b}-1`, keep: true, keepNote: `${M(b)} kept`, updatedAt: '2026-01-01' };
  });
  const shadowLog = { buckets: { 'N-99::a1': { formId: 'N-99', entries } } };
  return { slot: 'N-99', form, session, rr, shadowLog, attemptId: 'a1', savedAt: '2026-12-06T00:00:00Z', now: '2026-12-07T00:00:00Z' };
}

test('no scope: same output as before the change, no new keys', () => {
  const old = find('../_draft_block_review/_backup_pre/pbook-prep.js', '../../_draft_block_review/_backup_pre/pbook-prep.js');
  for (const done of [3, 1]) {
    const got = P.snap(fixture(done));
    assert.ok(!('blocks' in got) && !('blockLabel' in got));
    assert.equal(got.items.length, 12); assert.equal(got.prettyTitle, 'NBME 99');
    if (old) assert.deepEqual(norm(got), norm(require(old).snap(fixture(done))));
    assert.deepEqual(norm(P.snap(Object.assign(fixture(done), { blocks: null }))), norm(got));
  }
});

test('one block, mid-form: only its questions, form numbers, its summary; nothing of the other blocks', () => {
  const d = P.snap(Object.assign(fixture(2), { blocks: [1], blockLabel: 'Block 2' }));
  assert.deepEqual(d.items.map((i) => i.n).sort((a, b) => a - b), [5, 6, 7, 8]);
  assert.deepEqual(d.items.map((i) => i.qid).sort(), ['id-2-1', 'id-2-2', 'id-2-3', 'id-2-4']);
  assert.ok(!/ZZB[13]|id-[13]-/.test(JSON.stringify(d)), 'no text of blocks 1 and 3');
  const s = d.summary;
  assert.deepEqual([s.n, s.answered, s.correct, s.time, s.timed, s.flagged], [4, 3, 2, 70, 3, 1]);
  assert.deepEqual(s.subjects, [['Respiratory', 2, 3]]);
  assert.equal(s.disciplines.reduce((a, r) => a + r[2], 0), 3);
  assert.deepEqual([s.shadow.linked, s.shadow.total, s.shadow.codes], [1, 1, { 2: 1 }]);
  assert.deepEqual([s.book.questions, s.book.kept, s.book.pages], [4, 1, 4]);
  assert.deepEqual(d.toc.rows.map((r) => r[0]).sort((a, b) => a - b), [5, 6, 7, 8]);
  assert.equal(d.prettyTitle, 'NBME 99 · Block 2'); assert.equal(d.formTitle, 'Synthetic');
  assert.equal(d.blockLabel, 'Block 2'); assert.deepEqual(d.blocks, [1]);
  assert.equal(d.completedAt, '2026-12-02T12:00:00Z'); assert.ok(d.completedLocal.startsWith('2026-12-02'));
});

test('two blocks: latest completion, both and nothing from the third', () => {
  const d = P.snap(Object.assign(fixture(2), { blocks: [0, 1], blockLabel: 'Blocks 1–2' }));
  assert.deepEqual(d.items.map((i) => i.n).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.ok(!/ZZB3|id-3-/.test(JSON.stringify(d)));
  assert.deepEqual([d.summary.n, d.summary.answered, d.summary.shadow.total], [8, 7, 2]);
  assert.equal(d.prettyTitle, 'NBME 99 · Blocks 1–2');
  assert.equal(d.completedAt, '2026-12-02T12:00:00Z');
  // a finished form keeps its own completion time
  assert.equal(P.snap(Object.assign(fixture(3), { blocks: [0], blockLabel: 'Block 1' })).completedAt, '2026-12-05T10:00:00Z');
});

test('a scope that cannot be resolved gives no book, never the whole form', () => {
  assert.throws(() => P.snap(Object.assign(fixture(2), { blocks: [] })));
  assert.throws(() => P.snap(Object.assign(fixture(2), { blocks: [7] })));
  const f = fixture(2); delete f.session.blocks[1].questionQids;
  assert.throws(() => P.snap(Object.assign(f, { blocks: [0, 1] })));
  assert.equal(S.scopeOk(f.session, { blocks: [1] }), false);
  assert.equal(S.scopeOk(f.session, { blocks: [0] }), true);
  assert.equal(S.scopeOk(f.session, { blocks: [] }), false);
  assert.equal(S.scopeOk(f.session, null), true);
});

test('scopeNow and keyOf: no module / null = today’s key; every scope its own key', () => {
  const s = fixture(2).session, plain = S.keyOf('N-99', s);
  assert.equal(plain, 'N-99::a1::');
  assert.equal(S.scopeNow(), null);
  try {
    global.window = { BlockReview: { blocks: () => null, label: () => '' } };
    assert.equal(S.scopeNow(), null);
    global.window.BlockReview = { blocks: () => [1], label: () => 'Block 2' };
    assert.deepEqual(S.scopeNow(), { blocks: [1], label: 'Block 2' });
    global.window.BlockReview = { blocks: () => { throw new Error('x'); } };
    assert.deepEqual(S.scopeNow().blocks, []);
  } finally { delete global.window; }
  const keys = [null, { blocks: [0], label: 'Block 1' }, { blocks: [1], label: 'Block 2' }, { blocks: [0, 1], label: 'Blocks 1–2' }].map((x) => S.keyOf('N-99', s, x));
  assert.equal(keys[0], plain); assert.equal(new Set(keys).size, 4);
});

function coverOf(d) {
  const ctx = { window: {}, performance, setTimeout };
  vm.runInNewContext(fs.readFileSync(part('pbook-engine.js'), 'utf8'), ctx);
  vm.runInNewContext(fs.readFileSync(part('pbook-cover.js'), 'utf8'), ctx);
  const o = { set: 'all', view: 'rr', hl: true }, data = ctx.window.PBook.bookData(d, o, ctx.window.PBook.select(d, o));
  const cover = {}, toc = {};
  ctx.window.PBookCover.cover(cover, data); ctx.window.PBookCover.toc(toc, data);
  return { cover: cover.innerHTML, toc: toc.innerHTML };
}

test('cover and contents of a block book; the whole-form heading is unchanged', () => {
  const one = coverOf(P.snap(Object.assign(fixture(2), { blocks: [1], blockLabel: 'Block 2' })));
  assert.ok(one.cover.includes('NBME 99 · Block 2') && one.cover.includes('Completed 2 Dec 2026') && one.cover.includes('4 questions'));
  assert.ok(one.cover.includes('class="ring') && one.cover.includes('2 / 3 correct') && one.cover.includes('class="tile'));
  assert.ok(one.toc.includes('This block by subject') && !one.toc.includes('Whole form'));
  assert.ok(!/ZZB[13]/.test(one.cover + one.toc));
  assert.ok(coverOf(P.snap(Object.assign(fixture(2), { blocks: [0, 1] }))).toc.includes('These blocks by subject'));
  assert.ok(coverOf(P.snap(fixture(3))).toc.includes('Whole form by subject'));
});

// ---------------- the adapter in a page: fake DOM, real bundle parts, fake PBookUI
function page() {
  const f = fixture(2), mounts = [], listeners = {};
  let observe = null, cur = null, host = null;
  const hero = { insertAdjacentElement: (_, el) => { host = el; el.isConnected = true; } };
  const card = { querySelector: (sel) => (sel === '#revisionBookHost' ? host : sel === '.tu-rep-hero' ? hero : null), getClientRects: () => [1] };
  const ws = { querySelector: () => card };
  const win = {
    PBookPrep: P, addEventListener: (ev, fn) => { listeners[ev] = fn; },
    PBookUI: { current: () => cur, mount: (h, cfg) => { const m = { h, cfg, result: cfg.data.then((d) => ({ d }), (e) => ({ e })) }; mounts.push(m);
      cur = { host: h, isOpen: () => false, rehost: () => {}, destroy: () => { cur = null; } }; } },
  };
  const ctx = { window: win, importedBank: Object.assign({ librarySlotId: 'N-99' }, f.form), activeSession: f.session,
    document: { readyState: 'complete', getElementById: () => ws, createElement: () => ({ remove: () => { host = null; } }) },
    MutationObserver: class { constructor(fn) { observe = fn; } observe() {} }, setInterval: () => 0, setTimeout, console };
  vm.runInNewContext(fs.readFileSync(part('pbook-sim.js'), 'utf8'), ctx);
  return { ctx, win, mounts, draw: () => { host = null; observe(); }, fire: () => new Promise((r) => { listeners.blockreview(); setTimeout(r, 5); }),
    host: () => host };
}
const scopeAs = (p, blocks, label) => { p.win.BlockReview = { blocks: () => blocks, label: () => label }; };

test('adapter: the book follows the block chips, a late snap for another scope is dropped, no ids = no row', async () => {
  const p = page();
  const start = p.mounts.length;                        // the adapter looks once when it loads
  scopeAs(p, [1], 'Block 2'); p.draw();
  let r = await p.mounts.at(-1).result;
  assert.equal(p.mounts.at(-1).cfg.label, 'Block 2');
  assert.deepEqual(Array.from(r.d.blocks), [1]); assert.equal(r.d.items.length, 4);
  scopeAs(p, [0], 'Block 1'); await p.fire();
  r = await p.mounts.at(-1).result;
  assert.equal(p.mounts.length, start + 2); assert.equal(r.d.prettyTitle, 'NBME 99 · Block 1'); assert.ok(!/ZZB[23]/.test(JSON.stringify(r.d)));
  scopeAs(p, [1], 'Block 2'); p.draw();                  // mounted for block 2 ...
  scopeAs(p, null, '');                                  // ... and block 3 starts before the snap is made
  r = await p.mounts.at(-1).result;
  assert.ok(r.e && !r.d, 'no book');
  delete p.ctx.activeSession.blocks[1].questionQids;
  scopeAs(p, [1], 'Block 2'); const n = p.mounts.length; p.draw();
  assert.equal(p.mounts.length, n); assert.equal(p.host(), null); assert.equal(p.win.PBookUI.current(), null);
});

test('adapter without Block review: whole form, as before', async () => {
  const p = page(); p.draw();
  const r = await p.mounts.at(-1).result;
  assert.equal(r.d.items.length, 12); assert.ok(!('blocks' in r.d)); assert.equal(p.mounts.at(-1).cfg.label, '');
});

test('shipping: the built bundle carries the block book and both copies match', () => {
  const rootDir = path.dirname(find('../revision-book.js', '../../revision-book.js'));
  const a = fs.readFileSync(path.join(rootDir, 'revision-book.js'), 'utf8');
  for (const f of ['pbook-prep.js', 'pbook-sim.js', 'pbook-ui.js', 'pbook-cover.js']) assert.ok(a.includes(fs.readFileSync(part(f), 'utf8').replace(/\n+$/, '')), f + ' is built in');
  const ipad = find('../Step Simulator IPAD/revision-book.js', '../revision-book.js');
  assert.equal(a, fs.readFileSync(ipad, 'utf8'));
});
