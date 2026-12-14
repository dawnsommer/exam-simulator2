/* ThunderUSMLE "Hide scores" — shared by Local (../score-privacy.js) and iPad (score-privacy.js); keep the two copies byte-identical.
   Settings > Appearance > Privacy. Off by default, remembered on this device only (localStorage, never synced).
   Rule: with the switch on, a screen must look the same whatever the score is. A CSS blur does not do that (digit shapes, width,
   colour and ring fill survive it), so the value is taken out of view and a fixed-size grey smudge is drawn in its place.
   Loaded in <head> before anything paints, so no score flashes on open.
   Renderers tag score elements: data-sp="v" value · "big" large value · "ring" · "bar" · "gone" (not shown at all).
   Order, labels, tooltips and charts are handled in the renderers through ScorePrivacy.on(). Design: _draft_score_privacy/DESIGN.md */
(function () {
  'use strict';
  if (typeof document === 'undefined' || window.ScorePrivacy) return;
  const KEY = 'ThunderUSMLE.hideScores', root = document.documentElement;
  const read = () => { try { return localStorage.getItem(KEY) === 'on'; } catch (e) { return false; } };
  let hidden = read();
  let sheet = null;
  // switched off, the stylesheet itself is disabled: the browser skips its rules completely
  function paint() { if (hidden) root.setAttribute('data-hide-scores', ''); else root.removeAttribute('data-hide-scores'); if (sheet) sheet.disabled = !hidden; }
  function apply(v) {
    if (v === hidden) return;
    hidden = v; paint();
    window.dispatchEvent(new CustomEvent('scoreprivacy', { detail: { hidden } }));
  }
  function set(v) { v = !!v; try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch (e) {} apply(v); }
  window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) apply(read()); });

  // the :not(#…) part only lifts the specificity above the app's own "#menu … !important" rules
  const H = ':root[data-hide-scores] ', X = ':not(#sp1#sp2#sp3)';
  const rule = (list, pseudo, css) => list.map((s) => H + s + X + pseudo).join(',') + '{' + css + '}';
  // elements the renderers do not tag: legacy report / review markup
  const VALUES = ['[data-sp="v"]',
    '.modern-report .status-dot', '.modern-report .answer-change-box>b', '.report-ring b', '.report-ring span', '.modern-report:not(.tu-report) .report-tab', '.tu-qtscore',
    '#pbEntrySum']; // the "N questions" line on the score report; the Revision book itself is left alone (user, 2026-12-14)
  const BIG = ['[data-sp="big"]'];
  const RINGS = ['[data-sp="ring"]', '.report-ring'];
  const GONE = ['[data-sp="gone"]'];
  const KEEP_SPACE = ['#statusRows .v2111-review-symbol', '#statusRows .v10-review-symbol', '#statusRows .v9-x'];
  const BARS = ['[data-sp="bar"]'];
  // a painted soft smudge, not filter:blur(): a filter makes a compositing layer per value (hundreds on the Library)
  const smudge = (s) => `rgba(139,147,165,.42)!important;box-shadow:0 0 ${s}px ${s / 2}px rgba(139,147,165,.42)!important`;
  const all = VALUES.concat(BIG);
  const css = [
    rule(all, '', 'font-size:0!important;line-height:0!important;letter-spacing:0!important;color:transparent!important;background:none!important;border-color:transparent!important;box-shadow:none!important;text-shadow:none!important;user-select:none!important;-webkit-user-select:none!important;vertical-align:middle!important'),
    rule(all, '>*', 'display:none!important'),
    rule(all, '::after', 'content:none!important;display:none!important'),
    rule(VALUES, '::before', 'content:""!important;display:inline-block!important;position:static!important;inset:auto!important;transform:none!important;width:26px!important;height:7px!important;margin:5px 3px!important;padding:0!important;border:0!important;border-radius:4px!important;opacity:1!important;filter:none!important;background:' + smudge(4) + ';vertical-align:middle!important;visibility:visible!important'),
    rule(BIG, '::before', 'content:""!important;display:inline-block!important;position:static!important;width:52px!important;height:14px!important;margin:9px 5px!important;border-radius:7px!important;opacity:1!important;filter:none!important;background:' + smudge(6) + ';vertical-align:middle!important'),
    rule(RINGS, '', '--v:0!important;--p:0!important;--c:transparent!important'),
    rule(BARS, '>*', 'display:none!important'),
    rule(GONE, '', 'display:none!important'),
    rule(KEEP_SPACE, '', 'visibility:hidden!important'),
    // report: the changed-answer letters stay, their right/wrong colour does not
    H + '.tu-report .tu-chg' + X + '{color:var(--tu-on3)!important}',
    '.sp-panel{display:flex;align-items:center;justify-content:center;gap:8px;min-height:140px;border-radius:14px;border:1px dashed rgba(128,136,155,.45);background:rgba(128,136,155,.08);color:#7a8296;font-size:13px;font-weight:600}',
    '.sp-panel svg{flex:none}'
  ].join('\n');
  const st = document.createElement('style'); st.id = 'score-privacy-css'; st.textContent = css; (document.head || root).appendChild(st); sheet = st;
  paint();

  const EYE_OFF = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10.5 10.5 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.3 4.1M6.5 6.6A16.700 16.700 0 0 0 2 12s3.500 7 10 7a10 10 0 0 0 5.200-1.500M9.900 9.900a3 3 0 0 0 4.200 4.200"/></svg>';
  window.ScorePrivacy = { version: 1, on: () => hidden, set, panel: () => `<div class="sp-panel">${EYE_OFF}<span>Scores hidden</span></div>` };
})();
