/* ThunderUSMLE "Results after each block" — shared by Local (../block-review.js) and iPad (block-review.js); keep the two copies byte-identical.
   Optional, off by default, remembered on this device only (localStorage, never synced). Library forms with 2+ blocks, never Qbank or Quick import.
   No new screen and no new saved field: ending a block shows the Score Report limited to ("scoped to") that block, a Start button
   opens the next one, and an unfinished block is never shown in review. Everything is derived from blockCompleted per block.
   Loaded last: it wraps finishBlock / startBlock; switched off, both are a straight pass-through.
   Block index = position in activeSession.blocks (0-based). Design: _draft_block_review/CONTRACT.md */
(function () {
  'use strict';
  if (typeof document === 'undefined' || window.BlockReview) return;
  const KEY = 'ThunderUSMLE.blockReview';
  const read = () => { try { return localStorage.getItem(KEY) === 'on'; } catch (e) { return false; } };
  let enabled = read();
  const run = { sid: null, session: null, scope: null, dayRem: null, seen: new WeakSet(), busy: false };

  function sync() {
    const s = (typeof activeSession !== 'undefined' && activeSession) || null;
    const sid = s ? (s.sessionId || s.attemptId || null) : null;
    if (sid !== run.sid) { run.sid = sid; run.scope = null; run.dayRem = null; run.busy = false; }
    else if (s !== run.session) run.scope = null; // the same sitting opened again: start from "all"
    run.session = s;
    return s;
  }
  const library = (s) => !!(s && !s.qbankMode && s.libraryFormId && s.libraryFormId !== 'QBANK_MODE');
  const done = (s, i) => !!(s && s.blocks && s.blocks[i] && s.blocks[i].blockCompleted);
  const completed = (s) => ((s && s.blocks) || []).map((b, i) => (b && b.blockCompleted ? i : -1)).filter((i) => i >= 0);
  const firstOpen = (s) => { for (let i = 0; i < activeBlocks.length; i++) if (!done(s, i)) return i; return -1; };
  const answered = (s, i) => !!((s.blocks[i] && s.blocks[i].answers) || []).some((a) => a !== null && a !== undefined);
  // a sitting that is still being taken block by block
  const eligible = (s) => enabled && library(s) && mode === 'full' && activeBlocks.length > 1 && !s.completedAt;

  function between() {
    const s = sync();
    return !!(enabled && library(s) && mode === 'full' && completed(s).length && firstOpen(s) >= 0 && (reviewMode || state.blockCompleted));
  }
  function scope() {
    const s = sync();
    return enabled && library(s) && run.scope !== null && done(s, run.scope) ? run.scope : null;
  }
  function blocks() {
    const k = scope();
    if (k !== null) return [k];
    return between() ? completed(run.session) : null;
  }
  function label() {
    const b = blocks();
    if (!b) return '';
    if (b.length === 1) return 'Block ' + (b[0] + 1);
    const inRow = b.every((v, i) => !i || v === b[i - 1] + 1);
    return 'Blocks ' + (inRow ? (b[0] + 1) + '–' + (b[b.length - 1] + 1) : b.map((v) => v + 1).join(', '));
  }
  const locked = (p) => between() && p >= 0 && p < activeBlocks.length && !done(run.session, p);

  function duration(sec) {
    const min = Math.round(sec / 60), h = Math.floor(min / 60), m = min % 60;
    return h ? h + ' h' + (m ? ' ' + m + ' min' : '') : m + ' min';
  }
  const ARROW = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  function topHtml() {
    if (!between()) return '';
    const s = run.session, p = firstOpen(s), n = activeBlocks[p].questions.length;
    const name = (answered(s, p) ? 'Continue block ' : 'Start block ') + (p + 1);
    const info = n + ' questions' + (s.timerEnabled ? ' · ' + duration(blockSeconds(n)) : '');
    return '<button type="button" class="br-start" data-br-start aria-label="' + name + ', ' + info + '">' + name + ' <span>' + info + '</span>' + ARROW + '</button>';
  }
  function chipsHtml() {
    const s = sync();
    if (!enabled || !library(s)) return '';
    const list = completed(s);
    if (list.length < 2) return '';
    const k = scope();
    const chip = (v, text) => '<button type="button" class="tu-chip" data-br-scope="' + v + '" aria-pressed="' + (String(k === null ? 'all' : k) === String(v)) + '">' + text + '</button>';
    return '<div class="br-scope" role="group" aria-label="Show results for">' + chip('all', between() ? 'All so far' : 'Whole form') + list.map((i) => chip(i, 'Block ' + (i + 1))).join('') + '</div>';
  }
  function setReview(v) { reviewMode = v; state.reviewMode = v; }

  function startNext() {
    if (!between() || run.busy) return;
    const s = run.session, p = firstOpen(s);
    run.busy = true;
    const slow = setTimeout(() => { run.busy = false; }, 5000);
    const free = () => { clearTimeout(slow); run.busy = false; };
    timer.enabled = !!s.timerEnabled;
    if (timer.enabled) { // the day clock goes on from where it stopped when the last block ended
      timer.dayDuration = timer.dayDuration || totalBlockSeconds();
      const left = run.dayRem !== null ? run.dayRem : activeBlocks.reduce((sum, b, i) => sum + (done(s, i) ? 0 : blockSeconds(b.questions.length)), 0);
      timer.dayDeadline = Date.now() + left * 1000;
    }
    const br = typeof getBreakState === 'function' ? getBreakState() : null;
    if (br && br.enabled && br.totalSeconds > 0 && currentBreakRemaining() > 0 && !answered(s, p) && done(s, p - 1)) {
      // the break screen leads to blockPointer + 1, and whatever is saved from here goes into blockPointer:
      // so load the block just before the next one (locked, in review) first
      setReview(true);
      startBlock(p - 1);
      setReview(false);
      updateTopChrome();
      renderBreakScreen();
      free();
      return;
    }
    setReview(false);
    const r = startBlock(p); // the global one: on iPad the sync wrapper takes its lease first
    if (r && typeof r.then === 'function') {
      const after = () => { free(); if (run.session === activeSession && blockPointer !== p) setReview(true); }; // declined: still on the report
      r.then(after, after);
    } else free();
  }

  if (typeof finishBlock === 'function') {
    const baseFinish = finishBlock;
    finishBlock = function () {
      const s = sync();
      if (!s || !eligible(s) || state.blockCompleted) return baseFinish.apply(this, arguments);
      let open = false;
      for (let i = blockPointer + 1; i < activeBlocks.length; i++) if (!done(s, i)) open = true;
      if (!open) { run.scope = null; return baseFinish.apply(this, arguments); }
      // end this block as the break screen does; all saving happens while reviewMode is still false (iPad write guard)
      run.dayRem = timer.enabled && timer.dayDeadline ? Math.max(0, (timer.dayDeadline - examClockNow()) / 1000) : null;
      s.suspended = false; s.resumeAvailable = false; s.resumeState = null;
      commitQuestionTime();
      state.blockCompleted = true;
      questions.forEach((_, i) => { state.revealed[i] = true; });
      const result = buildBlockResult();
      const bp = hydrateBlockProgress(blockPointer);
      if (bp) { bp.blockCompleted = true; bp.locked = true; bp.result = result; }
      s.currentBlockPointer = blockPointer;
      s.results = (s.blocks || []).map((b) => (b && b.result ? b.result : null));
      state.results = getCompletedResults();
      persistBlockProgress();
      if (typeof saveSessionToStorage === 'function') saveSessionToStorage();
      if (timer.interval) clearInterval(timer.interval);
      closeOverview(); closeLabPanel(); closeModal(); closeImagePreview();
      const calc = document.getElementById('floatingCalc'); if (calc) calc.classList.add('hidden');
      run.busy = false;
      sync();
      run.scope = blockPointer;
      renderFinalReport();
      if (typeof updateTime === 'function') updateTime(); // locked: the clock reads --:--:-- instead of the time the block ended on
    };
  }

  if (typeof startBlock === 'function') {
    const baseStart = startBlock;
    startBlock = function (ptr) {
      const s = sync();
      const first = !!s && !run.seen.has(s); // first block opened for this session object = Resume
      if (s) run.seen.add(s);
      if (!s || !eligible(s) || firstOpen(s) < 0) return baseStart.apply(this, arguments);
      const p = Number(ptr) || 0, list = completed(s);
      const report = (self, k) => {
        baseStart.call(self, k); // load a finished block so the page state belongs to this session
        sync();
        run.scope = k;
        run.busy = false;
        renderFinalReport();
      };
      if (list.length && done(s, p) && !reviewMode) { // Resume landing on an ended block, or an untimed look back
        if (!first && !state.blockCompleted && !done(s, blockPointer)) { commitQuestionTime(); persistBlockProgress(); if (typeof saveSessionToStorage === 'function') saveSessionToStorage(); }
        setReview(true);
        return report(this, first ? list[list.length - 1] : p);
      }
      if (list.length && !done(s, p) && reviewMode) { // would reveal an unfinished block
        report(this, list[list.length - 1]);
        state.current = 0; // callers that jump to the first item after startBlock must not redraw over the report
        return;
      }
      run.busy = false;
      const bp = s.blocks && s.blocks[p];
      // an untouched block still carries the time the session was made: count its elapsed time from now
      if (list.length && !reviewMode && bp && !bp.blockCompleted && !answered(s, p) && !(bp.questionTime || []).some((t) => Number(t) > 0)) bp.blockStartedAt = Date.now();
      return baseStart.apply(this, arguments);
    };
  }

  window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) apply(read()); });
  function apply(v) {
    if (v === enabled) return;
    enabled = v;
    window.dispatchEvent(new CustomEvent('blockreview', { detail: { on: enabled } }));
  }
  function set(v) { v = !!v; try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch (e) {} apply(v); }

  document.addEventListener('click', (e) => {
    const el = e.target && e.target.closest && e.target.closest('[data-br-start],[data-br-scope]');
    if (!el) return;
    if (el.hasAttribute('data-br-start')) { startNext(); return; }
    const v = el.getAttribute('data-br-scope');
    sync();
    run.scope = v === 'all' ? null : Number(v);
    renderFinalReport();
  });

  const style = document.createElement('style');
  style.id = 'block-review-css';
  style.textContent = [
    '.br-start,.tu-report .br-start{margin:0 0 0 auto;display:inline-flex;align-items:center;gap:10px;min-height:42px;padding:0 18px 0 20px;border:0;border-radius:999px;background:var(--tu-p);color:var(--tu-onp);font:700 15px/1.2 var(--tu-font);letter-spacing:.01em;cursor:pointer;box-shadow:0 1px 2px rgba(0,0,0,.12),0 4px 12px rgba(0,0,0,.08);transition:transform .12s ease,box-shadow .12s ease}',
    '.br-start:hover{transform:translateY(-1px);box-shadow:0 2px 4px rgba(0,0,0,.14),0 8px 18px rgba(0,0,0,.12)}',
    '.br-start:focus-visible{outline:3px solid var(--tu-p);outline-offset:3px}',
    '.br-start span{font-weight:600;font-size:13px;opacity:.82}',
    '.br-start svg{flex:none}',
    '.br-scope{display:flex;flex-wrap:wrap;gap:8px}',
    '@media (max-width:560px){.br-start span{display:none}}'
  ].join('\n');
  (document.head || document.documentElement).appendChild(style);

  window.BlockReview = { version: 1, on: () => enabled, set, scope, blocks, label, between, locked, startNext, topHtml, chipsHtml };
})();
