/* Screens and interactions. */
(function (root) {
  'use strict';
  const MT = root.MT;
  const { engine: E, data: D, share: S, store: Store, anatomy: A, art: Art, plates: PL } = MT;
  const esc = S.esc;
  const doc = root.document;
  const $ = (s) => doc.querySelector(s);

  let db = D.blank();
  let videos = [];
  const view = { tab: 'today', open: null, details: new Set(), filter: 'all', scope: 'day', withVideos: true, prepared: null, planBlock: null, planWeek: null, lib: 'exercises', q: '', muscle: 'all', mine: true, pick: {}, set: null, rate: null, panel: null, unsaved: false, unreadable: false };
  let catalogue = null, byName = new Map(), downloading = null;
  let idx = null;

  /* ---------- icons ---------- */
  const P = {
    today: '<path d="M6.5 6.5v11M3.5 9v6M17.5 6.5v11M20.5 9v6M6.5 12h11"/>',
    plan: '<rect x="3" y="4.5" width="18" height="16" rx="3"/><path d="M8 2.5v4M16 2.5v4M3 10h18"/>',
    progress: '<path d="M3 17l6-6 4 4 8-9M15 6h6v6"/>',
    library: '<path d="M4 4.5h6a2.5 2.5 0 012.500 2.500v13a2 2 0 00-2-2H4zM20 4.500h-6a2.500 2.500 0 00-2.500 2.500v13a2 2 0 012-2H20z"/>',
    videos: '<rect x="2.5" y="6" width="13" height="12" rx="3"/><path d="M15.5 10.5l6-3.5v10l-6-3.5"/>',
    coach: '<path d="M21 3L10.5 13.5M21 3l-7 18-3.5-7.5L3 10z"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    more: '<circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/>',
    plates: '<path d="M2.5 12h19M6 5.5v13M9 7.5v9M15 7.5v9M18 5.5v13"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
    check: '<path d="M5 13l4.5 4.5L19 7"/>',
    camera: '<path d="M3 8.5A2.5 2.5 0 015.500 6H7l1.500-2h7L17 6h1.5A2.5 2.5 0 0121 8.500v9a2.500 2.500 0 01-2.500 2.500h-13A2.500 2.500 0 013 17.500z"/><circle cx="12" cy="13" r="3.500"/>',
    photo: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 17l5-5 4 4 3-3 6 6"/><circle cx="15.500" cy="9" r="1.500"/>',
    play: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>'
  };
  const icon = (n, size) => `<svg width="${size || 22}" height="${size || 22}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;

  /* ---------- small helpers ---------- */
  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg; el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2800);
  }
  let saveTimer = null, warned = false;
  function flush() {
    clearTimeout(saveTimer); saveTimer = null;
    return Store.save(db).catch(() => { if (!warned) { warned = true; view.unsaved = true; toast('This browser is not keeping data. Back up before closing.'); } });
  }
  function save() { clearTimeout(saveTimer); saveTimer = setTimeout(flush, 250); }
  const clock = (sec) => {
    const s = Math.max(0, Math.round(sec)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0');
  };
  const dateShort = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '');
  const size = (b) => (b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b > 1e6 ? Math.round(b / 1e6) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB');
  const curBlock = () => db.blocks.find((b) => b.id === db.currentBlockId) || db.blocks[db.blocks.length - 1];
  const curWeek = () => { const b = curBlock(); db.ui.week = Math.min(db.ui.week, b.weeks.length - 1) || 0; return b.weeks[db.ui.week]; };
  const curDay = () => { const w = curWeek(); if (!w) return null; db.ui.day = Math.min(db.ui.day, w.days.length - 1) || 0; return w.days[db.ui.day]; };
  const rowOf = (id) => idx.byId.get(id);
  const logOf = (id) => db.logs[id] || (db.logs[id] = {});
  const shortDay = (name) => { const m = name.match(/(mon|tue|wed|thu|fri|sat|sun)/i); if (m) return m[1][0].toUpperCase() + m[1].slice(1).toLowerCase(); const n = name.match(/day\s*(\d+)/i); return n ? 'D' + n[1] : name.slice(0, 4); };
  const dayProgress = (day) => ({ done: day.items.filter(isFinished).length, total: day.items.length });
  const prescription = (it) => `${it.sets} × ${it.reps}${it.rpe ? ' @ RPE ' + it.rpe.replace(/\s*\(.*\)/, '') : ''}`;
  const titleCase = (s) => s[0].toUpperCase() + s.slice(1);

  /* ---------- weights in the unit on screen ---------- */
  const su = () => E.showUnit(db);
  const dw = (w) => E.disp(db, w); // plan units -> screen
  const planText = (text) => E.convertText(text, db.profile.units, su());
  // Which numbers in the shorthand are weights is E.convertText's call; fit says how each is rounded.
  function refit(text, from, fit) {
    const orig = String(text === null || text === undefined ? '' : text);
    const out = E.convertText(orig, from, su());
    if (from === su() || /kg|lb/i.test(orig)) return out;
    const before = orig.match(/\d+(\.\d+)?/g) || [];
    let i = 0;
    return out.replace(/\d+(\.\d+)?/g, (m) => { const o = before[i++]; return o !== undefined && Number(o) !== Number(m) ? String(fit(Number(o))) : m; });
  }
  // A lifted weight is stored to a hundredth when its line changes unit, so switching back gives
  // the number that was lifted; on screen it reads to a tenth of a kilo or half a pound.
  const tidy = (w) => (su() === 'kg' ? Math.round(w * 10) / 10 : Math.round(w * 2) / 2);
  const stored = (text, from) => (from === su() ? text : refit(text, from, (w) => Math.round(E.conv(w, from, su()) * 100) / 100));
  const lifted = (text, from) => (from === su()
    ? String(text).replace(/\d+\.\d+/g, (m) => (Math.abs(m * 4 - Math.round(m * 4)) > 1e-6 ? String(tidy(Number(m))) : m))
    : refit(text, from, (w) => tidy(E.conv(w, from, su()))));
  const logText = (l) => lifted((l && l.load) || '', (l && l.unit) || db.profile.units);
  const setText = (l, s) => lifted((l.w && l.w[s]) || '', l.unit || db.profile.units);
  // A weight still to be lifted, held in the plan's units. Shown in the other unit it
  // becomes the nearest the plates and bar in use can make. In the plan's unit it is
  // the plan's own number.
  function onBar(w, cap) {
    if (su() === db.profile.units) return w;
    const o = loaderSet(), goal = E.conv(w, db.profile.units, o.sys);
    if (goal < o.bar - 0.3) return dw(w);
    return Math.round(E.conv(PL.nearest(goal, o, cap), o.sys, su()) * 2) / 2;
  }
  const capped = (it) => /cap/i.test(it.load || '');
  // The coach's numbers for a lift, as the lifter would load them.
  const coachText = (it) => (barbell(it) ? refit(it.load, db.profile.units, (w) => onBar(w, capped(it))) : planText(it.load));
  const numberOnly = (text) => /^\s*\d+(\.\d+)?\s*$/.test(text);
  const topOf = (text) => E.parseActual(text, su()).top;
  const round2 = (v) => Math.round(v * 100) / 100;
  const inSteps = (cur, dir, step) => round2(Math.max(0, (dir > 0 ? Math.floor(cur / step + 1e-9) + 1 : Math.ceil(cur / step - 1e-9) - 1) * step));
  const weightStep = () => db.settings.step[su()];
  // Before a weight is changed, bring what the line already holds into the screen's unit.
  function adopt(l) {
    const own = db.profile.units, from = l.unit || own, to = su();
    if (from !== to) {
      if (l.load) l.load = stored(l.load, from);
      if (l.w) l.w = l.w.map((x) => stored(x, from));
    }
    if (to === own) delete l.unit; else l.unit = to;
    return l;
  }

  function jumpToNext() {
    const b = curBlock();
    if (!b) return;
    const n = E.nextSession(db, b.id);
    if (n) { db.ui.week = n.wi; db.ui.day = n.di; }
    view.open = null; view.set = null; view.rate = null;
  }

  /* ---------- render ---------- */
  const TABS = [['today', 'Today'], ['plan', 'Plan'], ['progress', 'Progress'], ['more', 'More']];
  const UNDER_MORE = ['plates', 'library', 'coach'];
  const wide = () => !!(root.matchMedia && root.matchMedia('(min-width: 900px)').matches);

  const unitSwitch = () => `<button class="units" data-a="units" aria-label="Weights are in ${su()}. Switch to ${su() === 'kg' ? 'lb' : 'kg'}">${['lb', 'kg'].map((u) => `<span class="${su() === u ? 'on' : ''}">${u.toUpperCase()}</span>`).join('')}</button>`;
  function header(title, sub) {
    const back = UNDER_MORE.includes(view.tab) ? `<button class="iconbtn" data-a="tab" data-tab="more" aria-label="Back">${icon('back')}</button>` : '';
    return `<header class="top">${back}<div class="t"><h1>${esc(title)}</h1><p>${esc(sub || '')}</p></div>${unitSwitch()}</header>`;
  }

  // Redrawing shouldn't move the keyboard focus off the control just used.
  function keepFocus(draw) {
    const el = doc.activeElement;
    const mark = el && el.dataset && (el.dataset.a || el.dataset.f)
      ? el.tagName.toLowerCase() + Object.entries(el.dataset).map(([k, v]) => `[data-${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}="${String(v).replace(/["\\]/g, '\\$&')}"]`).join('')
      : null;
    draw();
    if (!mark || (el.isConnected && doc.activeElement === el)) return;
    const next = doc.querySelector(mark);
    if (next) next.focus({ preventScroll: true });
  }

  function render() {
    keepFocus(() => {
      const app = $('#app');
      idx = E.index(db);
      const has = db.blocks.length && curBlock() && curBlock().weeks.length;
      $('#tabs').hidden = !has;
      $('#act').innerHTML = '';
      doc.body.dataset.tab = has ? view.tab : 'welcome';
      if (!has) { app.innerHTML = welcome(); dockState(); return; }
      const at = UNDER_MORE.includes(view.tab) ? 'more' : view.tab;
      $('#tabs div').innerHTML = `<b class="brand">Momentum</b>` + TABS.map(([id, label]) => `<button data-a="tab" data-tab="${id}" class="${at === id ? 'on' : ''}" ${at === id ? 'aria-current="page"' : ''}>${icon(id)}<span>${label}</span></button>`).join('');
      const screens = { today: todayView, plan: planView, progress: progressView, more: moreView, plates: platesView, library: libraryView, coach: coachView };
      app.innerHTML = (screens[view.tab] || todayView)();
      dockState();
      hydrate(app);
      drawPanel();
    });
  }

  /* ---------- first open ---------- */
  const isIos = () => /iphone|ipad|ipod/i.test(root.navigator.userAgent);
  const standalone = () => root.navigator.standalone || (root.matchMedia && root.matchMedia('(display-mode: standalone)').matches);
  function welcome() {
    return `<div class="hello">
      <h1>Momentum</h1>
      <p class="lead">Open your coach's plan and log each set. It all stays on this phone.</p>
      ${view.unreadable ? '<p class="banner warn" role="alert">What was saved on this phone couldn\'t be read. Load your latest backup file.</p>' : ''}
      ${isIos() && !standalone() ? '<p class="banner warn">First tap <b>Share</b>, then <b>Add to Home Screen</b>, and open Momentum from there. Safari keeps its data apart.</p>' : ''}
      <button class="btn primary" data-a="restore">Load my data or backup file</button>
      <button class="btn" data-a="open-plan">Open a plan from my coach</button>
      <div class="links"><button class="link" data-a="paste-sheet">Paste a spreadsheet</button><button class="link" data-a="starter">Start a basic block</button></div>
    </div>`;
  }

  /* ---------- today ---------- */
  function setInfo(it) {
    const n = E.parseSets(it.sets), l = db.logs[it.id] || {};
    const count = Math.max(n.min, (l.sets || []).length, l.extra ? n.max : n.min);
    const done = Array.from({ length: count }, (_, i) => (l.sets ? !!l.sets[i] : !!l.done));
    return { n, l, count, done };
  }
  const isFinished = (it) => setInfo(it).done.every(Boolean);
  const goalFor = (t, s, it) => { const w = t.sets[s] !== undefined && t.sets[s] !== null ? t.sets[s] : t.weight; return w === null ? null : it && barbell(it) ? onBar(w, capped(it)) : dw(w); };
  // The target as one entry: a range for ascending sets.
  function targetText(it, t) {
    if (t.weight === null) return t.label || '';
    if (su() === db.profile.units || !barbell(it)) return t.label || String(dw(t.weight));
    if (!t.label) return String(onBar(t.weight, capped(it)));
    const from = goalFor(t, 0, it), to = goalFor(t, t.sets.length - 1, it);
    return from === to ? String(from) : `${from}-${to}`;
  }
  // The weight the next tap will log, in the screen's unit. '' when there is nothing to go on.
  function shownWeight(it, t, s) {
    const l = db.logs[it.id] || {};
    const unit = l.unit || db.profile.units, ticked = setInfo(it).done[s];
    // a weight entered in the other unit but not lifted yet is rounded to the bar too
    const toBar = (raw) => (unit !== su() && su() !== db.profile.units && barbell(it) && numberOnly(raw) ? String(onBar(E.conv(Number(raw), unit, db.profile.units))) : null);
    if (l.w && l.w[s]) return (!ticked && toBar(l.w[s])) || setText(l, s);
    if (l.load && !l.auto && !l.w) { const text = logText(l); return (!ticked && toBar(l.load)) || (numberOnly(text) ? text.trim() : ''); }
    const mine = l.w && !l.auto ? l.w.slice(0, s).filter(Boolean).pop() : '';
    if (mine) return toBar(mine) || setText({ w: [mine], unit: l.unit }, 0);
    const goal = goalFor(t, s, it);
    return goal === null ? '' : String(goal);
  }
  const repsFor = (it, s) => { const r = E.parseReps(it.reps); return r[Math.min(s, r.length - 1)] || { min: null }; };
  const repsText = (r) => (r.seconds ? `${r.seconds} seconds` : r.min === null || r.min === undefined ? '' : r.min === r.max ? `${r.min} rep${r.min === 1 ? '' : 's'}` : `${r.min}-${r.max} reps`);
  const currentSet = (it) => {
    const { count, done } = setInfo(it);
    if (view.set !== null && view.set < count) return view.set;
    const open = done.indexOf(false);
    return open < 0 ? count - 1 : open;
  };
  // The exercise on screen: the one picked, else the first unfinished, else none (all done).
  function focused(day) {
    const picked = day.items.find((i) => i.id === view.open);
    if (picked) return picked;
    return day.items.find((i) => !isFinished(i)) || null;
  }
  // Barbell lifts get a shortcut to the plate loader.
  const barbell = (it) => {
    const row = rowOf(it.id), n = it.name.toLowerCase();
    return !!(row && row.lift) || (/barbell|\brdl\b|romanian/.test(n) && !/\bdb\b|dbell|dumbbell|machine|cable|smith/.test(n));
  };

  // What a list row says about a line: what was lifted, what was typed ahead, or the target.
  function lineNumber(it, t) {
    const l = db.logs[it.id] || {};
    if (l.load) {
      const text = logText(l);
      const top = l.w ? topOf(text) : null;
      const shown = top ? String(top) : text;
      return { shown: shown.length <= 8 ? shown : 'logged', logged: E.isDone(l) };
    }
    return { shown: targetText(it, t), logged: false };
  }

  function todayView() {
    const block = curBlock(), week = curWeek(), day = curDay();
    if (!day) return header('Today', block.name) + '<p class="empty">This week has no days yet. Add one in Plan.</p>';
    const s = db.sessions[day.id] || {};
    const live = !!(s.start && !s.end);
    const prog = dayProgress(day);
    const it = focused(day);
    const resting = !live && E.isRestDay(db, new Date());
    const watch = D.healthFor(db, s.start);
    const title = `<header class="top day-top">
        <button class="t daypick" data-a="panel" data-p="sessions" aria-label="${esc(day.name)}, ${esc(week.name)}. Choose another day">
          <p>${esc(week.name)} of ${block.weeks.length} · ${esc(block.name)}${live ? ` · <span class="num" id="liveClock">${clock((Date.now() - Date.parse(s.start)) / 1000)}</span>` : ''}</p>
          <h1>${esc(day.name)} <span aria-hidden="true">▾</span></h1></button>
        ${unitSwitch()}</header>
      <div class="prog" role="img" aria-label="${prog.done} of ${prog.total} exercises done">${day.items.map((x) => `<i class="${isFinished(x) ? 'done' : it && x.id === it.id ? 'now' : ''}"></i>`).join('')}</div>`;
    const banners = (view.unsaved ? '<p class="banner warn">This browser isn\'t keeping your data. <button class="link" data-a="backup">Back up now</button></p>' : '') +
      (resting ? '<p class="banner">Rest day today. This is your next session.</p>' : '') +
      (watch.length ? `<p class="banner">⌚ ${watch.map(watchText).join(' · ')}</p>` : '');
    const list = `<section class="session" aria-label="Today's exercises">
        <div class="cap"><h2>Session</h2><span>${prog.done} of ${prog.total} done</span></div>
        <ol>${day.items.map((x, i) => {
          const t = E.target(db, x.id, idx);
          const { done } = setInfo(x);
          const n = lineNumber(x, t);
          const fin = done.every(Boolean);
          return `<li><button class="line ${it && x.id === it.id ? 'on' : ''} ${fin ? 'fin' : ''}" data-a="open" data-id="${x.id}" id="ex-${x.id}" ${it && x.id === it.id ? 'aria-current="true"' : ''}>
            <span class="mark" aria-hidden="true">${fin ? icon('check', 16) : i + 1}</span>
            <span class="grow"><b>${esc(x.name)}</b><span>${esc(x.sets)} × ${esc(x.reps)}${x.rpe ? ` · RPE ${esc(x.rpe.replace(/\s*\(.*\)/, ''))}` : ''}${done.some(Boolean) && !fin ? ` · ${done.filter(Boolean).length} of ${done.length}` : ''}</span></span>
            <span class="num ${n.logged ? 'got' : ''}">${esc(n.shown)}</span></button></li>`;
        }).join('')}</ol>
        ${live && it ? '<button class="link" data-a="finish">Finish workout</button>' : ''}
      </section>`;
    const extras = nudges() + (catalogue ? '' : picturesCard());
    const focus = it ? focusView(day, it) : doneView(day, s);
    const act = actions(day, it, live);
    if (wide()) {
      return title + banners + `<div class="board"><div class="col-list">${weekStrip()}${list}${extras}</div>
        <div class="col-focus">${focus}<div class="act-here">${act}</div></div>
        <aside class="col-side" aria-label="About this lift">${it ? sidePanels(it) : ''}</aside></div>`;
    }
    $('#act').innerHTML = act;
    return title + banners + focus + list + extras;
  }

  const disc = (sys, w) => `<i class="pl ${sys}${String(w).replace('.', '_')}">${w}</i>`;
  // Under a barbell weight: the plates that go on each side, in their colours. A tap opens the calculator.
  function plateStrip(it, weight) {
    const o = loaderSet(), v = parseFloat(weight);
    if (!(v > 0)) return '';
    const goal = E.conv(v, su(), o.sys), r = PL.load(goal, o);
    const under = goal < o.bar - 0.3;
    const note = under ? `Less than the ${o.bar} ${o.sys} bar`
      : `${r.stack.length ? 'Each side' : 'Empty bar'} · ${o.bar} ${o.sys} bar${r.short >= 0.3 ? ` · ${tenth(r.short)} ${o.sys} short` : ''}`;
    const said = under || !r.stack.length ? note : `Plates on each side: ${r.stack.join(', ')} ${o.sys}. ${note}`;
    return `<button class="strip" data-a="to-plates" data-id="${it.id}" aria-label="${esc(said)}. Open the plate calculator">
      ${under ? '' : `<span class="side" aria-hidden="true"><u></u>${r.stack.map((w) => disc(o.sys, w)).join('')}<em></em></span>`}
      <span class="says">${esc(note)} ›</span></button>`;
  }

  function focusView(day, it) {
    const t = E.target(db, it.id, idx);
    const { n, l, count, done } = setInfo(it);
    const s = currentSet(it);
    const r = repsFor(it, s);
    const value = shownWeight(it, t, s);
    const goal = goalFor(t, s, it);
    const reps = (l.reps || [])[s] || '';
    const art = artFor(it);
    const mine = videos.filter((v) => v.itemId === it.id);
    const rpe = it.rpe ? it.rpe.replace(/\s*\(.*\)/, '') : '';
    const amrap = /amrap/i.test(it.rpe) ? (it.rpe.match(/\((.*)\)/) || [])[1] : '';
    const pills = Array.from({ length: count }, (_, i) => {
      const logged = done[i] ? `${shownWeight(it, t, i) || '✓'}${(l.reps || [])[i] ? '×' + l.reps[i] : ''}` : '';
      return `<button class="pill ${done[i] ? 'done' : ''} ${i === s ? 'on' : ''}" data-a="pick-set" data-s="${i}" aria-label="Set ${i + 1}${done[i] ? ', done' : ''}" ${i === s ? 'aria-current="step"' : ''}><b>${i + 1}</b><span>${esc(logged)}</span></button>`;
    }).join('') + (n.max > count ? `<button class="pill add" data-a="extra" data-id="${it.id}" aria-label="Add the optional set"><b>+</b><span>set</span></button>` : '');
    const dial = (kind, name, val, ph, mode) => `<div class="dial ${kind}">
        <button data-a="${kind}" data-id="${it.id}" data-s="${s}" data-d="-1" aria-label="Less ${name}">−</button>
        <label><input inputmode="${mode}" enterkeyhint="done" data-f="${kind}" data-id="${it.id}" data-s="${s}" value="${esc(val)}" placeholder="${esc(ph)}" aria-label="${name}, set ${s + 1}"><span>${kind === 'wt' ? su() : 'reps'}</span></label>
        <button data-a="${kind}" data-id="${it.id}" data-s="${s}" data-d="1" aria-label="More ${name}">+</button></div>`;
    const coach = it.load ? coachText(it) : '';
    const asc = /^asc\s+(.*)/i.exec(coach);
    const hint = [it.load && (asc ? `Coach: ${asc[1]}, ascending` : `Coach: ${coach}`), goal !== null && String(goal) !== value && `target ${goal} ${su()}`].filter(Boolean).join(' · ');
    const tool = (label, attrs, mark) => `<button ${attrs} data-id="${it.id}">${label}${mark ? `<i>${mark}</i>` : ''}</button>`;
    return `<section class="focus" data-id="${it.id}" aria-label="${esc(it.name)}">
      <div class="fhead">${art.length ? `<button class="thumbart" data-a="panel" data-p="picture" data-id="${it.id}" aria-label="How to do ${esc(it.name)}"><img data-art="${esc(art[0].thumb)}" alt=""></button>` : ''}
        <div class="grow"><h2>${esc(it.name)}</h2><p>Set ${s + 1} of ${count}${repsText(r) ? ` · ${esc(repsText(r))}` : ''}${rpe ? ` · <b>RPE ${esc(rpe)}</b>` : ''}</p></div></div>
      <div class="pills" role="group" aria-label="Sets">${pills}</div>
      ${dial('wt', 'weight', value, l.load && !l.w && !numberOnly(logText(l)) ? logText(l) : '—', 'decimal')}
      ${barbell(it) ? `<div class="stripwrap">${plateStrip(it, value)}</div>` : ''}
      ${r.seconds ? `<p class="timed">${r.seconds} seconds</p>` : dial('rep', 'reps', reps || (r.min || ''), '—', 'numeric')}
      <p class="hint">${esc(hint)}${amrap ? `${hint ? '<br>' : ''}<b>${esc(amrap)}</b>` : ''}</p>
      <div class="tools" role="group" aria-label="About this lift">
        ${tool('Last block', 'data-a="panel" data-p="last"')}
        ${tool('Coach note', 'data-a="panel" data-p="note"', it.note ? '•' : '')}
        ${tool('Why', 'data-a="panel" data-p="why"')}
        ${tool('How to', 'data-a="panel" data-p="picture"')}
        ${tool('Video', 'data-a="panel" data-p="video"', mine.length || '')}
        ${tool('More', 'data-a="panel" data-p="more"')}
      </div>
    </section>`;
  }

  function doneView(day, s) {
    const sets = day.items.reduce((a, x) => a + setInfo(x).done.filter(Boolean).length, 0);
    return `<section class="focus alldone" aria-label="Session done"><h2>${day.items.length ? 'Session done' : 'Nothing planned'}</h2>
      <p>${day.items.length} exercises · ${sets} sets${s.seconds ? ` · ${clock(s.seconds)}` : ''}</p>
      <div class="links"><button class="link" data-a="to-coach">Send to coach</button></div></section>`;
  }

  // The one main action, and the things that appear beside it for a moment.
  function actions(day, it, live) {
    const rated = view.rate && day.items.find((x) => x.id === view.rate);
    const rate = rated ? `<div class="rate"><p>How hard was <b>${esc(rated.name)}</b>?</p>${rpeChips(rated.id, '<button class="chip" data-a="rate-done">As planned</button>')}</div>` : '';
    if (!it) return rate + (live ? '<button class="btn primary big" data-a="finish">Finish workout</button>' : '<button class="btn primary big" data-a="next-day">Next session</button>');
    const t = E.target(db, it.id, idx);
    const { done } = setInfo(it);
    const s = currentSet(it);
    if (done.every(Boolean)) {
      const next = day.items.find((x) => !isFinished(x));
      return rate + `<div class="split"><button class="btn" data-a="set" data-id="${it.id}" data-s="${s}">Undo set ${s + 1}</button>${next ? `<button class="btn primary big" data-a="open" data-id="${next.id}">Next exercise</button>` : live ? '<button class="btn primary big" data-a="finish">Finish workout</button>' : '<button class="btn primary big" data-a="next-day">Next session</button>'}</div>`;
    }
    if (done[s]) return rate + `<button class="btn big" data-a="set" data-id="${it.id}" data-s="${s}">Undo set ${s + 1}</button>`;
    return rate + `<button class="btn primary big" data-a="set" data-id="${it.id}" data-s="${s}">Log set ${s + 1}<span>${esc(logLine(it, t, s))}</span></button>`;
  }
  const logLine = (it, t, s) => {
    const l = db.logs[it.id] || {}, r = repsFor(it, s), w = shownWeight(it, t, s);
    return [w && `${w} ${su()}`, r.seconds ? `${r.seconds} s` : (l.reps || [])[s] || r.min].filter(Boolean).join(' × ');
  };
  const rpeChips = (id, first = '') => {
    const l = db.logs[id] || {};
    return `<div class="rpes" role="group" aria-label="RPE">${first}${['6', '6.5', '7', '7.5', '8', '8.5', '9', '9.5', '10'].map((v) => `<button class="chip ${l.rpe === v ? 'on' : ''}" data-a="rpe" data-id="${id}" data-v="${v}" aria-pressed="${l.rpe === v}">${v}</button>`).join('')}</div>`;
  };

  // On a wide screen the things that are a tap away on a phone sit beside the lift.
  const sidePanels = (it) => `${lastBlockPanel(it)}${notePanel(it)}${whyPanel(it)}`;

  // The same slot in every week of this block, to set weights ahead.
  function weekSlots(id) {
    const row = rowOf(id);
    return row.block.weeks.map((w, wi) => idx.line.find((r) => r.bi === row.bi && r.wi === wi && r.di === row.di && r.key === row.key && r.nth === row.nth) || null);
  }
  const weekStepSize = () => (su() === 'kg' ? 2.5 : 5);
  function weeksPanel(it) {
    const cur = rowOf(it.id).wi;
    const cells = weekSlots(it.id).map((r, wi) => {
      if (!r) return `<div class="wk"><b>W${wi + 1}</b><span>not this week</span></div>`;
      const t = E.target(db, r.item.id, idx);
      return `<label class="wk ${wi === cur ? 'on' : ''}"><b>W${wi + 1}${E.isDone(db.logs[r.item.id]) ? ' ✓' : ''}</b><input inputmode="decimal" enterkeyhint="done" data-f="wk" data-id="${r.item.id}" value="${esc(logText(db.logs[r.item.id]))}" placeholder="${t.weight !== null ? goalFor(t, -1, r.item) : ''}" aria-label="Week ${wi + 1} weight"><span>${esc(r.item.load ? coachText(r.item) : r.item.rpe ? '@' + r.item.rpe : '')}</span></label>`;
    }).join('');
    return `<div class="panel weeks"><div class="row between"><h3>Weights by week (${su()})</h3><button class="link" data-a="fill-weeks" data-id="${it.id}">+${weekStepSize()} ${su()} a week</button></div>
      <div class="weekgrid">${cells}</div>
      <p class="small muted">A weight set here shows on that week. It counts once you log the sets.</p></div>`;
  }

  // This month: the coach's numbers and note.
  function notePanel(it) {
    return `<div class="panel now"><h3>This block</h3><p>${esc(prescription(it))}${it.load ? ` · coach ${esc(coachText(it))}` : ''}</p>
      ${it.note ? `<p class="note">${esc(it.note)}</p>` : '<p class="muted small">No note from your coach for this one.</p>'}</div>`;
  }
  // The target and how it was worked out.
  function whyPanel(it) {
    const t = E.target(db, it.id, idx);
    let why = t.why;
    if (t.weight !== null && su() !== db.profile.units && barbell(it) && /\d/.test(it.load || '')) {
      // the exact conversion is mentioned here and nowhere else
      const exact = refit(it.load, db.profile.units, (w) => tenth(E.conv(w, db.profile.units, su())));
      why = [`Coach wrote ${it.load} ${db.profile.units}, which is ${exact.replace(/^[a-z]+ /i, '')} ${su()} exactly. On the bar: ${targetText(it, t)} ${su()}, the nearest your plates make.`]
        .concat(why.filter((w) => !/^Coach/.test(w)));
    }
    return `<div class="panel why"><h3>Why ${t.weight !== null ? `${esc(targetText(it, t))} ${su()}` : 'no number yet'}</h3><ul>${why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>`;
  }

  // Previous block, kept apart: its ranges, what was actually lifted, its notes.
  function lastBlockPanel(it) {
    const row = rowOf(it.id);
    if (!row || row.bi === 0) return '<div class="panel prev"><h3>Last block</h3><p class="muted small">There is no earlier block yet.</p></div>';
    const prevBlock = db.blocks[row.bi - 1];
    const same = E.lastBlockRow(row, idx);
    if (!same) return `<div class="panel prev"><h3>Last block · ${esc(prevBlock.name)}</h3><p class="muted small">This exercise wasn't in it.</p></div>`;
    const line = (r) => {
      const l = db.logs[r.item.id];
      return `<div class="prevrow"><b>Wk ${r.wi + 1}</b><div>${esc(prescription(r.item))}${r.item.load ? ` · range <b>${esc(coachText(r.item))}</b>` : ''}<br>Lifted: <b>${esc(l && l.load ? logText(l) : 'not logged')}</b>${l && l.rpe ? ` at RPE ${esc(l.rpe)}` : ''}${r.item.note && (r === same || r.item.note !== same.item.note) ? `<div class="note">${esc(r.item.note)}</div>` : ''}</div></div>`;
    };
    const all = idx.line.filter((r) => r.bi === row.bi - 1 && r.key === row.key && r.di === same.di && r.nth === same.nth);
    // every week's number at a glance
    const numbers = all.filter((r) => (db.logs[r.item.id] || {}).load).map((r) => `<span>W${r.wi + 1} <b>${esc(logText(db.logs[r.item.id]))}</b></span>`).join('');
    const key = 'prev-' + it.id;
    return `<div class="panel prev"><h3>Last block · ${esc(prevBlock.name)}</h3>
      ${numbers && all.length > 1 ? `<div class="numbers">${numbers}</div>` : ''}${line(same)}
      ${all.length > 1 ? `<details data-d="${key}" ${view.details.has(key) ? 'open' : ''}><summary>All ${all.length} weeks</summary>${all.map((r) => line(r === same ? Object.assign({}, r, { item: Object.assign({}, r.item, { note: '' }) }) : r)).join('')}</details>` : ''}</div>`;
  }

  // Monday to Sunday: rest days, what's been trained, what the plan has left.
  function weekStrip() {
    const now = new Date();
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    const trained = new Set(Object.values(db.logs).filter((l) => l.at && E.isDone(l)).map((l) => E.dateKey(new Date(l.at))));
    const week = curWeek(), todayKey = E.dateKey(now);
    // a workout that is still open isn't done yet
    if (Object.values(db.sessions).some((s) => s.start && !s.end && E.dateKey(new Date(s.start)) === todayKey)) trained.delete(todayKey);
    const cells = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      const short = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][d.getDay()];
      const planned = week.days.some((x) => new RegExp('\\b' + short, 'i').test(x.name));
      const kind = trained.has(E.dateKey(d)) ? 'done' : E.isRestDay(db, d) ? 'rest' : planned ? 'lift' : '';
      return `<div class="wd ${kind} ${E.dateKey(d) === todayKey ? 'today' : ''}"><b>${titleCase(short)}</b><span>${d.getDate()}</span><em>${{ done: 'Done', rest: 'Rest', lift: 'Lift' }[kind] || '·'}</em></div>`;
    }).join('');
    const marked = db.rest.includes(todayKey);
    return `<div class="weekcard"><div class="row between"><h3>This week</h3>${(db.settings.restDays || []).includes(now.getDay()) ? '<span class="muted small">Today is a rest day</span>' : `<button class="link" data-a="rest-day" aria-pressed="${marked}">${marked ? 'Resting today ✓' : 'Rest today'}</button>`}</div><div class="weekstrip">${cells}</div></div>`;
  }

  function nudges() {
    const out = [];
    let old = null;
    try { for (let i = 0; i < root.localStorage.length; i++) { const k = root.localStorage.key(i); if (/momentum_dual/.test(k)) old = k; } } catch (e) { /* blocked */ }
    if (old && !db.oldImported) out.push(`<p class="banner">The previous version of this app has logs on this phone. <button class="link" data-a="import-old" data-key="${esc(old)}">Bring them over</button></p>`);
    const logged = Object.values(db.logs).some((l) => l.at);
    if (logged && (!db.lastBackup || Date.now() - Date.parse(db.lastBackup) > 14 * 864e5)) out.push('<p class="banner">Your training only lives on this phone. <button class="link" data-a="backup">Back up</button></p>');
    return out.join('');
  }
  const watchText = (w) => esc([w.type, clock(w.seconds), w.kcal && w.kcal + ' kcal', w.bpm && w.bpm + ' bpm'].filter(Boolean).join(', '));

  const videoWeight = (v) => E.convertText(v.weight || '', v.unit || db.profile.units, su());
  const thumb = (v) => `<button class="thumb" data-a="watch" data-id="${esc(v.id)}" style="${v.thumb ? `background-image:url('${esc(v.thumb)}')` : ''}" aria-label="Play ${esc(v.label)}"><span class="play">${icon('play', 24)}</span><em>${esc([videoWeight(v), v.reps && '× ' + v.reps].filter(Boolean).join(' ') || v.label)}<br>${dateShort(v.created)}</em></button>`;

  /* ---------- a lift's details, as a sheet ---------- */
  const PANELS = {
    sessions: () => {
      const block = curBlock(), week = curWeek();
      return ['Choose a day', `${weekStrip()}
        <div class="seg" role="group" aria-label="Week">${block.weeks.map((w, i) => `<button class="chip ${i === db.ui.week ? 'on' : ''}" data-a="week" data-i="${i}">${esc(w.name)}</button>`).join('')}</div>
        <div class="rows">${week.days.map((d, i) => { const p = dayProgress(d); return `<button class="nav ${i === db.ui.day ? 'on' : ''}" data-a="day" data-i="${i}"><span class="grow"><b>${esc(d.name)}</b><span>${esc(d.items.slice(0, 3).map((x) => x.name).join(', '))}</span></span><span class="num">${p.total && p.done === p.total ? '✓' : `${p.done}/${p.total}`}</span></button>`; }).join('')}</div>`];
    },
    last: (it) => [it.name, lastBlockPanel(it)],
    note: (it) => [it.name, notePanel(it)],
    why: (it) => [it.name, whyPanel(it)],
    picture: (it) => [it.name, catalogue ? cardArt(it) : picturesCard()],
    plates: (it) => [it.name, platesBody()],
    video: (it) => {
      const mine = videos.filter((v) => v.itemId === it.id), l = db.logs[it.id] || {};
      return [it.name, `<div class="grid2"><button class="btn primary" data-a="film" data-id="${it.id}">${icon('camera', 18)} Film a set</button><button class="btn" data-a="pick" data-id="${it.id}">${icon('photo', 18)} Add video</button></div>
        ${mine.length ? `<div class="vgrid">${mine.map(thumb).join('')}</div>` : '<p class="muted small">No videos of this lift yet. They stay on this phone.</p>'}
        ${l.link ? `<p class="small"><a href="${/^https?:\/\//i.test(l.link) ? esc(l.link) : '#'}" target="_blank" rel="noopener noreferrer">Saved video link</a></p>` : ''}`];
    },
    more: (it) => {
      const l = db.logs[it.id] || {}, t = E.target(db, it.id, idx);
      return [it.name, `<div><span class="lbl">RPE (leave empty if it went as planned)</span>${rpeChips(it.id)}</div>
        <div class="grid3" role="group" aria-label="How it felt">${['Fast', 'On target', 'Grinder'].map((v) => `<button class="chip ${l.feel === v ? 'on' : ''}" data-a="feel" data-id="${it.id}" data-v="${v}" aria-pressed="${l.feel === v}">${v}</button>`).join('')}</div>
        <label class="field"><span class="lbl">My cues for next time</span><textarea rows="2" data-f="cue" data-id="${it.id}">${esc(l.cue || '')}</textarea></label>
        <div><div class="row between"><label class="lbl" for="load-${it.id}">One weight for every set (${su()})</label><button class="link" data-a="step-size" aria-label="Change the weight step">Steps of ${weightStep()}</button></div>
          <div class="allwt"><button class="btn" data-a="all-wt" data-id="${it.id}" data-d="-1" aria-label="Less on every set">−${weightStep()}</button><input id="load-${it.id}" inputmode="decimal" enterkeyhint="done" data-f="load" data-id="${it.id}" value="${esc(logText(l))}" placeholder="${t.weight !== null ? goalFor(t, -1, it) : 'what you used'}"><button class="btn" data-a="all-wt" data-id="${it.id}" data-d="1" aria-label="More on every set">+${weightStep()}</button></div></div>
        ${rowOf(it.id).block.weeks.length > 1 ? weeksPanel(it) : ''}
        <div class="links">${catalogue && barbell(it) ? `<button class="link" data-a="panel" data-p="picture" data-id="${it.id}">How to do it</button>` : ''}<button class="link" data-a="edit" data-id="${it.id}">Edit exercise</button></div>`];
    },
    lift: (it) => {
      const row = rowOf(it.id);
      return [it.name, `<p class="muted">${esc(row.week.name)} · ${esc(row.day.name)} · ${esc(prescription(it))}</p>${notePanel(it)}
        ${row.block.weeks.length > 1 ? weeksPanel(it) : ''}
        ${row.block.id === db.currentBlockId ? `<button class="btn primary" data-a="go-day" data-w="${row.wi}" data-i="${row.di}" data-id="${it.id}">Open on Today</button>` : ''}
        <button class="btn" data-a="edit" data-id="${it.id}">Edit exercise</button>`];
    }
  };
  function drawPanel(opening) {
    const p = view.panel;
    if (!p || doc.querySelector('.player')) return;
    const row = p.id && rowOf(p.id);
    if (p.kind !== 'sessions' && !row) { view.panel = null; $('#layer').innerHTML = ''; return; }
    const at = $('.sheet') ? $('.sheet').scrollTop : 0;
    const [title, body] = PANELS[p.kind](row && row.item);
    $('#layer').innerHTML = sheetHtml(title, body, opening);
    if (!opening) $('.sheet').scrollTop = at;
    hydrate($('#layer'));
  }
  function openPanel(kind, id) {
    view.panel = { kind, id };
    drawPanel(true);
    const b = $('.sheet [data-a=close]');
    if (b) b.focus({ preventScroll: true });
  }

  /* ---------- plan ---------- */
  function planView() {
    const block = db.blocks.find((b) => b.id === view.planBlock) || curBlock();
    view.planBlock = block.id;
    const isCur = block.id === db.currentBlockId;
    const wi = Math.max(0, Math.min(block.weeks.length - 1, view.planWeek === null ? (isCur ? db.ui.week : 0) : view.planWeek));
    const week = block.weeks[wi];
    return header('Plan', `${block.name}${isCur ? '' : ' · not current'}`) + `<div class="stack">
      ${db.blocks.length > 1 ? `<div class="chips" role="group" aria-label="Block">${db.blocks.map((b) => `<button class="chip ${b.id === block.id ? 'on' : ''}" data-a="plan-block" data-id="${b.id}">${esc(b.name)}</button>`).join('')}</div>` : ''}
      <div class="seg" role="group" aria-label="Week">${block.weeks.map((w, i) => `<button class="chip ${i === wi ? 'on' : ''}" data-a="plan-week" data-i="${i}">${esc(w.name)}</button>`).join('')}</div>
      <div class="planweek">${(week ? week.days : []).map((d, di) => `<section class="planday">
        <div class="cap"><h2>${esc(d.name)}</h2>${isCur ? `<button class="link" data-a="go-day" data-w="${wi}" data-i="${di}">Open</button>` : ''}</div>
        <div class="rows">${d.items.map((it) => { const t = E.target(db, it.id, idx); const n = lineNumber(it, t); return `<button class="nav" data-a="panel" data-p="lift" data-id="${it.id}"><span class="grow"><b>${esc(it.name)}</b><span>${esc(prescription(it))}${it.load ? ' · ' + esc(coachText(it)) : ''}</span></span><span class="num ${n.logged ? 'got' : ''}">${esc(n.shown)}</span></button>`; }).join('')}</div>
        <button class="link" data-a="add-line" data-day="${d.id}">+ Exercise</button></section>`).join('')}</div>
      <button class="link" data-a="add-day" data-w="${wi}">+ Day</button>
      <button class="btn primary" data-a="next-block">Plan next block</button>
      <div class="links">
        <button class="link" data-a="open-plan">Open a plan</button><button class="link" data-a="paste-sheet">Paste a spreadsheet</button>
        ${isCur ? '' : `<button class="link" data-a="use-block" data-id="${block.id}">Make current</button>`}
        <button class="link" data-a="rename-block" data-id="${block.id}">Rename block</button>${db.blocks.length > 1 ? `<button class="link warn" data-a="delete-block" data-id="${block.id}">Delete block</button>` : ''}</div>
    </div>`;
  }

  /* ---------- more ---------- */
  function moreView() {
    const row = (action, title, text, extra) => `<button class="nav" data-a="${action}" ${extra || ''}><span class="grow"><b>${title}</b><span>${text}</span></span><span class="go" aria-hidden="true">›</span></button>`;
    return header('More', db.profile.name || '') + `<div class="stack">
      ${nudges()}
      <div class="rows">
        ${row('tab', 'Send to coach', 'A session, a week or the block', 'data-tab="coach"')}
        ${row('tab', 'Plate calculator', 'What goes on the bar', 'data-tab="plates"')}
        ${row('tab', 'Exercises and videos', `${videos.length} video${videos.length === 1 ? '' : 's'} on this phone`, 'data-tab="library"')}
        ${row('open-plan', 'Open a plan', 'A file or link from your coach')}
        ${row('paste-sheet', 'Paste a spreadsheet', 'Copy the cells, paste them here')}
        ${row('health', 'Apple Health and Watch', 'Through the Shortcuts app')}
        ${row('backup', 'Back up', db.lastBackup ? `Last one ${dateShort(db.lastBackup)}` : 'Plan, logs and videos in one file')}
        ${row('restore', 'Load a file', 'A backup, a data file or a plan')}
        ${row('settings', 'Settings', 'Name, units, maxes, rest days')}
      </div></div>`;
  }

  /* ---------- progress ---------- */
  function spark(points) {
    if (points.length < 2) return '';
    const lo = Math.min(...points), hi = Math.max(...points), span = hi - lo || 1;
    const xy = points.map((p, i) => `${((i / (points.length - 1)) * 296 + 2).toFixed(1)},${(44 - ((p - lo) / span) * 40).toFixed(1)}`).join(' ');
    return `<svg class="spark" viewBox="0 0 300 48" preserveAspectRatio="none" aria-hidden="true"><polyline points="${xy}" fill="none" stroke="#DC2626" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function progressView() {
    let total = 0;
    const cards = E.MAIN.map((lift) => {
      const m = E.estimateMax(db, lift, 'comp', undefined, idx);
      const s = E.sessions(db, lift, 'comp', undefined, idx).filter((x) => !x.low);
      const goal = db.goals[lift];
      if (m) total += Math.round(m.value);
      return `<section class="card"><div class="row between"><div><span class="eyebrow">${lift}</span>${m ? `<div class="num" style="font-size:34px">${Math.round(dw(m.value))} <span class="small muted">${su()} est. max</span></div>` : '<div class="nosets muted">No sets yet</div>'}</div></div>
        ${spark(s.map((x) => x.est))}
        ${goal && m ? `<div class="bar" style="margin-top:8px"><i style="width:${Math.min(100, (m.value / goal) * 100)}%"></i></div><p class="small muted" style="margin-top:4px">${Math.round((m.value / goal) * 100)}% of your ${Math.round(dw(goal))} goal</p>` : ''}
        ${m ? `<p class="small muted" style="margin-top:4px">${m.source === 'log' ? `Best set of your last 4 weeks: ${dw(m.from.p.weight)} × ${m.from.p.reps} at RPE ${m.from.p.rpe}${m.from.p.explicit ? '' : ' (as planned)'}` : 'From the max you entered'}</p>` : ''}</section>`;
    }).join('');
    const rec = E.recovery(db);
    const none = new Set();
    const done = idx.line.filter((r) => E.isDone(db.logs[r.item.id]));
    const seen = new Map();
    done.forEach((r) => seen.set(r.day.id, r));
    const history = [...seen.values()].reverse();
    const limit = view.details.has('all-history') ? history.length : 8;
    return header('Progress', total ? `Total ${Math.round(dw(total))} ${su()}` : '') + `<div class="stack">
      <div class="lifts">${cards}</div>
      <section class="card"><h3>Max calculator</h3>
        <div class="grid3" style="margin-top:10px"><label><span class="lbl">Weight</span><input id="cw" inputmode="decimal" data-f="calc"></label><label><span class="lbl">Reps</span><input id="cr" inputmode="numeric" data-f="calc" value="1"></label><label><span class="lbl">RPE</span><select id="ce" data-f="calc">${['10', '9.5', '9', '8.5', '8', '7.5', '7', '6.5', '6'].map((v) => `<option ${v === '8' ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
        <p class="num" id="cout" role="status"></p>
        <details data-d="table" ${view.details.has('table') ? 'open' : ''}><summary>RPE chart (% of max)</summary><table><tr><th>RPE</th>${[1, 2, 3, 4, 5, 6, 8].map((r) => `<th>${r}r</th>`).join('')}</tr>${[10, 9.5, 9, 8.5, 8, 7.5, 7, 6.5, 6].map((p) => `<tr><td><b>${p}</b></td>${[1, 2, 3, 4, 5, 6, 8].map((r) => `<td>${Math.round(E.pct(r, p) * 100)}</td>`).join('')}</tr>`).join('')}</table></details>
      </section>
      <section class="card"><h3>Recovery</h3><p class="small muted">Estimated from sets you log here. Fades back over a couple of days.</p>
        <div class="row" style="justify-content:center;margin-top:10px;gap:20px">${A.svg('front', 'recovery', none, '', rec).replace('<svg ', '<svg width="120" height="207" ')}${A.svg('back', 'recovery', none, '', rec).replace('<svg ', '<svg width="120" height="207" ')}</div>
        <div class="row wrap" style="gap:5px;margin-top:10px">${Object.entries(rec).map(([m, v]) => `<span class="tag"><i class="dot" style="background:${A.recoveryColor(v)}"></i>${esc(m === 'lowerback' ? 'Lower back' : titleCase(m))} ${v}%</span>`).join('')}</div>
      </section>
      <section class="card"><h3>History</h3><div class="list">${history.slice(0, limit).map((r) => {
        const s = db.sessions[r.day.id] || {};
        const p = dayProgress(r.day);
        const w = D.healthFor(db, s.start);
        return `<div class="li"><span class="grow"><b class="small">${esc(r.block.name)} · ${esc(r.week.name)} · ${esc(r.day.name)}</b><br><span class="small muted">${[s.start && dateShort(s.start), s.seconds && clock(s.seconds), `${p.done}/${p.total} exercises`].filter(Boolean).join(' · ')}${w.length ? '<br>⌚ ' + w.map(watchText).join(' · ') : ''}</span></span></div>`;
      }).join('') || '<p class="small muted">Nothing logged yet.</p>'}</div>
      ${history.length > limit ? '<button class="btn sm" data-a="toggle" data-key="all-history">Show all</button>' : ''}</section>
    </div>`;
  }

  /* ---------- videos ---------- */
  function videosView() {
    const list = videos.filter((v) => view.filter === 'all' || v.lift === view.filter);
    const bytes = videos.reduce((a, v) => a + v.size, 0);
    return `<div class="stack">
      <p class="small muted">${videos.length} on this phone · ${size(bytes)}</p>
      <div class="grid2"><button class="btn primary" data-a="film">${icon('camera', 18)} Film a lift</button><button class="btn" data-a="pick">${icon('photo', 18)} Add video</button></div>
      <div class="chips">${['all', 'squat', 'bench', 'deadlift', 'accessory'].map((c) => `<button class="chip red ${view.filter === c ? 'on' : ''}" data-a="filter" data-v="${c}">${titleCase(c)}</button>`).join('')}</div>
      ${list.length ? `<div class="vgrid">${list.map(thumb).join('')}</div>` : '<div class="card small muted">No videos yet. Film a set from any exercise, or add one here.</div>'}
      ${(db.extraLinks || []).length ? `<section class="card"><h3>Saved links</h3><div class="list">${db.extraLinks.map((x) => `<div class="li"><span class="grow"><b class="small">${esc(x.title)}</b><br><span class="small muted">${esc(x.cue || x.date)}</span></span>${/^https?:\/\//i.test(x.link) ? `<a href="${esc(x.link)}" target="_blank" rel="noopener noreferrer">Open</a>` : ''}</div>`).join('')}</div></section>` : ''}
    </div>`;
  }

  /* ---------- exercise pictures and library ---------- */
  const artUrls = new Map();
  function setCatalogue(list) {
    catalogue = list && list.length ? list : null;
    byName = new Map((catalogue || []).map((e) => [e.name.toLowerCase(), e]));
  }
  // Library entries that go with a line of the plan.
  const artFor = (it) => (catalogue ? Art.match(it.name, it.note).map((n) => byName.get(n.toLowerCase())).filter(Boolean) : []);
  async function artBlob(path) {
    let blob = await Store.getArt(path).catch(() => null);
    if (!blob) {
      const res = await root.fetch(Art.BASE + path, { referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error('not found');
      blob = await res.blob();
      await Store.putArt(path, blob).catch(() => {});
    }
    return blob;
  }
  // Fill in <img data-art> once the picture is on hand.
  function hydrate(within) {
    within.querySelectorAll('img[data-art]').forEach((img) => {
      const path = img.dataset.art;
      if (artUrls.has(path)) { img.src = artUrls.get(path); return; }
      artBlob(path).then((blob) => {
        if (!artUrls.has(path)) artUrls.set(path, URL.createObjectURL(blob));
        img.src = artUrls.get(path);
      }).catch(() => { img.classList.add('missing'); });
    });
  }
  function planLines() {
    const seen = new Map();
    db.blocks.forEach((b) => b.weeks.forEach((w) => w.days.forEach((d) => d.items.forEach((it) => seen.set(E.nameKey(it.name) + '|' + it.note, it)))));
    return [...seen.values()];
  }
  // One download: the catalogue, every thumbnail, and the moving pictures for this plan.
  async function getPictures() {
    if (downloading) return;
    downloading = { done: 0, total: 0, failed: 0 };
    render();
    try {
      const res = await root.fetch(Art.BASE + 'data/exercises.json', { referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error('catalogue');
      const list = Art.slim(await res.json());
      if (!list.length) throw new Error('catalogue');
      await Store.putArt('catalogue', list);
      setCatalogue(list);
      const paths = new Set(list.map((e) => e.thumb));
      planLines().forEach((it) => artFor(it).forEach((e) => paths.add(e.anim)));
      const queue = [...paths];
      downloading.total = queue.length;
      const worker = async () => {
        while (queue.length) {
          const p = queue.pop();
          try { await artBlob(p); } catch (e) { downloading.failed++; }
          downloading.done++;
          const el = $('#dl'); if (el) el.textContent = `${downloading.done} of ${downloading.total}`;
        }
      };
      await Promise.all(Array.from({ length: 6 }, worker));
      if (root.navigator.storage && root.navigator.storage.persist) root.navigator.storage.persist().catch(() => {});
      toast(downloading.failed ? `${downloading.failed} pictures didn't download. Tap again to retry.` : 'Pictures saved for offline use');
    } catch (e) {
      toast("Couldn't download the pictures. Check your connection.");
    }
    downloading = null;
    render();
  }
  const picturesCard = () => (downloading
    ? `<p class="banner" role="status">Downloading pictures… <b id="dl">${downloading.total ? downloading.done + ' of ' + downloading.total : ''}</b></p>`
    : root.navigator.onLine === false
      ? '<p class="banner">Exercise pictures can be downloaded once you are online.</p>'
      : '<p class="banner">See each movement in 3D. About 10 to 20 MB, saved for offline. <button class="link" data-a="get-pictures">Get the pictures</button></p>');

  const MUSCLE_LABEL = (m) => titleCase(String(m).replace(/_/g, ' '));
  function cardArt(it) {
    const list = artFor(it);
    if (!list.length) return catalogue ? '<p class="small muted">No picture for this one in the free set.</p>' : '';
    const at = Math.min(view.pick[it.id] || 0, list.length - 1);
    const e = list[at];
    const key = 'how-' + it.id;
    return `<div class="art"><img data-art="${esc(e.anim)}" alt="${esc(e.name)}"></div>
      ${list.length > 1 ? `<div class="chips">${list.map((x, i) => `<button class="chip red ${i === at ? 'on' : ''}" data-a="pick-art" data-id="${it.id}" data-i="${i}">${esc(x.name)}</button>`).join('')}</div>` : `<p class="small muted">${esc(e.name)}</p>`}
      ${e.steps.length ? `<details data-d="${key}" ${view.details.has(key) ? 'open' : ''}><summary>How to do it</summary><ol class="steps">${e.steps.map((s) => `<li class="small">${esc(s)}</li>`).join('')}</ol></details>` : ''}`;
  }

  const squash = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  const LIB_MUSCLES = ['all', 'chest', 'shoulders', 'triceps', 'biceps', 'lats', 'upper_back', 'lower_back', 'quads', 'hamstrings', 'glutes', 'calves', 'abs'];
  function libraryList() {
    const q = view.q.trim().toLowerCase();
    const inPlan = new Set();
    planLines().forEach((it) => artFor(it).forEach((e) => inPlan.add(e.name)));
    const list = catalogue.filter((e) => (!view.mine || q || inPlan.has(e.name)) &&
      (view.muscle === 'all' || e.primary.includes(view.muscle)) && (!q || squash(e.name).includes(squash(q))))
      .sort((a, b) => a.name.localeCompare(b.name));
    const shown = list.slice(0, 60);
    return `<p class="small muted">${list.length} movement${list.length === 1 ? '' : 's'}${list.length > shown.length ? ', first 60 shown: search to narrow' : ''}</p>
      <div class="lib">${shown.map((e) => `<button class="move" data-a="move" data-name="${esc(e.name)}"><img data-art="${esc(e.thumb)}" alt="" loading="lazy"><b>${esc(e.name)}</b></button>`).join('')}</div>`;
  }
  function libraryView() {
    const seg = `<div class="seg" role="group" aria-label="Library">${[['exercises', 'Exercises'], ['videos', `My videos (${videos.length})`]].map(([v, t]) => `<button class="chip ${view.lib === v ? 'on' : ''}" data-a="lib" data-v="${v}" aria-pressed="${view.lib === v}">${t}</button>`).join('')}</div>`;
    if (view.lib === 'videos') return header('Library', 'Your lifts on film') + `<div class="stack">${seg}${videosView()}</div>`;
    const body = !catalogue ? picturesCard() : `<input type="search" data-f="q" value="${esc(view.q)}" placeholder="Search all movements" aria-label="Search movements">
      <div class="chips"><button class="chip red ${view.mine ? 'on' : ''}" data-a="mine">In my plan</button>${LIB_MUSCLES.map((m) => `<button class="chip ${view.muscle === m ? 'on' : ''}" data-a="muscle" data-v="${m}">${m === 'all' ? 'All muscles' : MUSCLE_LABEL(m)}</button>`).join('')}</div>
      <div id="libList">${libraryList()}</div>
      <p class="small muted">Pictures: open-exercises-3d, CC BY-SA 4.0. Body adapted from Z-Anatomy and BodyParts3D, © The Database Center for Life Science.</p>
      ${downloading ? picturesCard() : '<button class="btn sm" data-a="get-pictures">Download again</button>'}`;
    return header('Library', catalogue ? `${catalogue.length} movements` : 'Exercise pictures') + `<div class="stack">${seg}${body}</div>`;
  }
  function moveSheet(name) {
    const e = byName.get(String(name).toLowerCase());
    if (!e) return;
    const lines = idx.line.filter((r) => artFor(r.item).includes(e) && E.isDone(db.logs[r.item.id]) && db.logs[r.item.id].load).slice(-6).reverse();
    sheet(e.name, `<div class="art"><img data-art="${esc(e.anim)}" alt="${esc(e.name)}"></div>
      <div class="row wrap" style="gap:5px">${e.primary.map((m) => `<span class="tag"><i class="dot" style="background:#DC2626"></i>${esc(MUSCLE_LABEL(m))}</span>`).join('')}${e.secondary.map((m) => `<span class="tag">${esc(MUSCLE_LABEL(m))}</span>`).join('')}</div>
      ${e.steps.length ? `<ol class="steps">${e.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
      ${lines.length ? `<div class="card"><span class="eyebrow">Your recent lifts</span><div class="list">${lines.map((r) => `<div class="li"><span class="grow small">${esc(r.block.name)} · ${esc(r.week.name)}<br><span class="muted">${esc(r.item.name)}</span></span><b class="num">${esc(logText(db.logs[r.item.id]))}</b></div>`).join('')}</div></div>` : ''}`);
    hydrate($('#layer'));
  }

  /* ---------- coach ---------- */
  function currentReport() {
    return S.report(db, db.currentBlockId, view.scope, db.ui.week, db.ui.day, view.withVideos ? videos : []);
  }
  function coachView() {
    const r = currentReport();
    const vids = r.days.flatMap((d) => d.lines.flatMap((l) => l.videos));
    const bytes = vids.reduce((a, v) => a + v.size, 0);
    const lines = r.days.reduce((a, d) => a + d.lines.length, 0);
    const day = curDay();
    const hosted = /^https?:$/.test(root.location.protocol);
    const pre = view.prepared;
    return header('Send to coach', 'Nothing is sent until you tap send') + `<div class="stack">
      <div class="seg" role="group" aria-label="What to send">${[['day', 'Session'], ['week', 'Week'], ['block', 'Block']].map(([v, t]) => `<button class="chip ${view.scope === v ? 'on' : ''}" data-a="scope" data-v="${v}">${t}</button>`).join('')}</div>
      <p>${esc(view.scope === 'block' ? r.block : view.scope === 'week' ? curWeek().name : curWeek().name + ' · ' + (day ? day.name : ''))}: <b>${lines} logged exercise${lines === 1 ? '' : 's'}</b>. <span class="muted">Change the day on Today.</span></p>
      ${su() !== db.profile.units ? `<p class="small muted">Your coach sees weights in ${db.profile.units}, the units the plan is written in.</p>` : ''}
      <label class="row check-row"><input type="checkbox" data-f="withVideos" ${view.withVideos ? 'checked' : ''}><span>Include videos (${vids.length}, ${size(bytes)})</span></label>
      ${bytes > 25e6 ? '<p class="small" style="color:var(--amber)">Too big for most email. Use AirDrop, a cloud drive, or WhatsApp as a document.</p>' : ''}
      ${pre ? `<p class="banner">Ready: ${esc(pre.zip.name)}, ${size(pre.zip.size)}</p>
          <button class="btn primary" data-a="send-zip">Send the package (.zip)</button>
          ${pre.videos.length ? `<button class="btn" data-a="send-videos">Send summary + ${pre.videos.length} video${pre.videos.length > 1 ? 's' : ''}</button>` : ''}
          <button class="btn" data-a="save-zip">Save the file instead</button>`
        : '<button class="btn primary" data-a="prepare">Build the coach package</button>'}
      <div class="links"><button class="link" data-a="send-text">Send as message</button><button class="link" data-a="preview">Preview</button>${hosted ? '<button class="link" data-a="send-link">Send a link (numbers only)</button>' : ''}</div>
      ${hosted ? '' : '<p class="small muted">The share link works once the app is on a web address.</p>'}
    </div>`;
  }

  /* ---------- sheets ---------- */
  const sheetHtml = (title, body, opening) => `<div class="sheetbg" data-a="bg"><div class="sheet ${opening ? 'opening' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="shead"><h2>${esc(title)}</h2><button class="iconbtn" data-a="close" aria-label="Close">${icon('x')}</button></div>${body}</div></div>`;
  function sheet(title, body) {
    view.panel = null;
    $('#layer').innerHTML = sheetHtml(title, body, true);
  }
  let onClose = null;
  function close() {
    const was = view.panel;
    view.panel = null;
    $('#layer').innerHTML = '';
    if (onClose) { onClose(); onClose = null; }
    if (was) render(); // weights typed in the sheet show on the screen behind it
  }
  let pending = null;
  function ask(title, text, yes, fn) {
    pending = fn;
    sheet(title, `<p class="muted">${esc(text)}</p><div class="grid2"><button class="btn" data-a="close">Cancel</button><button class="btn primary" data-a="yes">${esc(yes)}</button></div>`);
  }

  const field = (label, id, value, extra) => `<label style="display:block"><span class="lbl">${esc(label)}</span><input id="${id}" value="${esc(value)}" ${extra || ''}></label>`;

  function pasteSheet() {
    sheet("Coach's block", `<p class="small muted">Select the cells in the spreadsheet (headings included: Exercise, Sets, Reps, RPE, Range, Notes), copy, and paste here. Rows like “Week 2” or “Day 1 Monday” start a new week or day.</p>
      ${field('Block name', 'pname', new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric' }))}
      <textarea id="ptext" rows="7" placeholder="Week 1&#10;Day 1 Monday&#10;Exercise  Sets  Reps  RPE  Range" aria-label="Pasted cells"></textarea>
      <label class="row"><input type="checkbox" id="pold"><span class="small">This is an older block (history only)</span></label>
      <button class="btn primary" data-a="do-paste">Add block</button>`);
  }
  function doPaste() {
    const r = D.fromSheet($('#ptext').value, $('#pname').value.trim());
    if (!r.lines) return toast("Couldn't find any exercise rows in that.");
    const older = $('#pold').checked;
    const at = older ? Math.max(0, db.blocks.findIndex((b) => b.id === db.currentBlockId)) : db.blocks.length;
    db.blocks.splice(at, 0, r.block);
    Object.assign(db.logs, r.logs);
    if (!older || !db.currentBlockId) { db.currentBlockId = r.block.id; jumpToNext(); }
    view.planBlock = r.block.id; view.tab = older ? 'plan' : 'today';
    close(); save(); render();
    toast(`Added ${r.lines} exercises${r.skipped ? `, skipped ${r.skipped} rows` : ''}`);
  }

  function starterSheet() {
    sheet('Basic 4-week block', `<p class="small muted">A plain squat, bench and deadlift block to get going. It isn't coaching; edit anything in Plan.</p>
      ${field('Your name (optional)', 'sname', db.profile.name)}
      <label style="display:block"><span class="lbl">Units</span><select id="sunits"><option value="lb">lb</option><option value="kg">kg</option></select></label>
      <div class="grid3">${field('Squat max', 'ssq', '', 'inputmode="decimal"')}${field('Bench max', 'sbp', '', 'inputmode="decimal"')}${field('Deadlift max', 'sdl', '', 'inputmode="decimal"')}</div>
      <label style="display:block"><span class="lbl">Days a week</span><select id="sdays"><option>3</option><option>4</option></select></label>
      <button class="btn primary" data-a="do-starter">Create it</button>`);
  }
  function doStarter() {
    db.profile.name = $('#sname').value.trim();
    db.profile.units = $('#sunits').value;
    for (const [lift, id] of [['squat', 'ssq'], ['bench', 'sbp'], ['deadlift', 'sdl']]) { const v = parseFloat($('#' + id).value); if (v > 0) db.maxes[lift] = { value: v }; }
    const b = D.starter(Number($('#sdays').value));
    db.blocks.push(b); db.currentBlockId = b.id; db.ui = { week: 0, day: 0 };
    view.tab = 'today'; close(); save(); render();
  }

  /* next block */
  let draft = null;
  function nextBlockSheet() {
    const from = curBlock();
    const s = E.suggestBump(db, from.id);
    draft = { fromId: from.id, name: 'Next block', repShift: 0, lightWeek: false, bumps: s.bumps, notes: s.notes };
    const d = new Date(); d.setMonth(d.getMonth() + 1, 1);
    const month = d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    draft.name = db.blocks.some((b) => b.name === month) ? `Block ${db.blocks.length + 1}` : month;
    drawNext();
  }
  function preview() {
    const block = E.buildNextBlock(db, draft);
    const temp = Object.assign({}, db, { blocks: db.blocks.slice(0, db.blocks.findIndex((b) => b.id === draft.fromId) + 1).concat(block) });
    const tidx = E.index(temp);
    const rows = [];
    const seen = new Set();
    block.weeks[0].days.forEach((day) => day.items.forEach((it) => {
      const c = E.liftOf(it);
      if (!c.lift || seen.has(c.lift + c.variant)) return;
      seen.add(c.lift + c.variant);
      const t = E.target(temp, it.id, tidx);
      rows.push(`<div class="li"><span class="grow"><b class="small">${esc(it.name)}</b><br><span class="small muted">${esc(prescription(it))}</span></span><span class="num">${t.weight !== null ? onBar(t.weight) : '—'}</span></div>`);
    }));
    return rows.join('');
  }
  function drawNext() {
    sheet('Plan next block', `<p class="small muted">Copies the shape of <b>${esc(curBlock().name)}</b>. Each weight starts from what you lifted in the same slot, moves with the RPE chart if reps change, then adds the change below. Targets keep updating as you log.</p>
      ${field('Name', 'nname', draft.name, 'data-f="nname"')}
      <div><span class="lbl">Reps on squat, bench and deadlift</span><div class="grid3">${[[-1, 'One fewer'], [0, 'Same'], [1, 'One more']].map(([v, t]) => `<button class="chip red ${draft.repShift === v ? 'on' : ''}" data-a="shift" data-v="${v}">${t}</button>`).join('')}</div></div>
      <div><span class="lbl">Change on top, %</span><div class="grid3">${E.MAIN.map((l) => field(titleCase(l), 'b-' + l, (draft.bumps[l] * 100).toFixed(1), `inputmode="text" data-f="bump" data-lift="${l}"`)).join('')}</div>
        <ul class="small muted" style="list-style:none;margin-top:6px">${E.MAIN.map((l) => `<li>${titleCase(l)}: ${esc(draft.notes[l])}</li>`).join('')}</ul></div>
      <label class="row"><input type="checkbox" data-f="light" ${draft.lightWeek ? 'checked' : ''}><span class="small">Add a light week at the end</span></label>
      <div class="card"><span class="eyebrow">Week 1 main lifts</span><div class="list" id="npreview">${preview()}</div></div>
      <button class="btn primary" data-a="do-next">Create block</button>`);
  }
  function doNext() {
    const block = E.buildNextBlock(db, draft);
    const at = db.blocks.findIndex((b) => b.id === draft.fromId) + 1;
    db.blocks.splice(at, 0, block);
    db.currentBlockId = block.id; db.ui = { week: 0, day: 0 };
    view.planBlock = block.id; view.tab = 'today'; view.open = null;
    close(); save(); render(); toast(`${block.name} is ready`);
  }

  /* edit a line */
  function editSheet(id, dayId) {
    const row = id && rowOf(id);
    const it = row ? row.item : { name: '', sets: '3', reps: '8', rpe: '8', load: '', note: '' };
    const lift = it.lift || 'auto';
    sheet(row ? 'Edit exercise' : 'Add exercise', `${field('Exercise', 'ename', it.name)}
      <div class="grid3">${field('Sets', 'esets', it.sets)}${field('Reps', 'ereps', it.reps)}${field('RPE', 'erpe', it.rpe)}</div>
      ${field(`Weight or range (${db.profile.units})`, 'eload', it.load, 'placeholder="e.g. 225-235, 180 cap"')}
      <label style="display:block"><span class="lbl">Coach's note</span><textarea id="enote" rows="2">${esc(it.note)}</textarea></label>
      <label style="display:block"><span class="lbl">Counts toward</span><select id="elift">${[['auto', 'Work it out from the name'], ['squat', 'Squat max'], ['bench', 'Bench max'], ['deadlift', 'Deadlift max'], ['accessory', 'Accessory only']].map(([v, t]) => `<option value="${v}" ${lift === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <button class="btn primary" data-a="save-line" data-id="${row ? id : ''}" data-day="${dayId || ''}">Save</button>
      ${row ? `<button class="btn danger" data-a="del-line" data-id="${id}">Remove this exercise</button>` : ''}`);
  }
  function saveLine(id, dayId) {
    const val = { name: $('#ename').value.trim(), sets: $('#esets').value.trim() || '1', reps: $('#ereps').value.trim(), rpe: $('#erpe').value.trim(), load: $('#eload').value.trim(), note: $('#enote').value.trim() };
    if (!val.name) return toast('Give it a name.');
    const lift = $('#elift').value;
    if (lift !== 'auto') val.lift = lift;
    if (id) { const it = rowOf(id).item; delete it.lift; Object.assign(it, val); }
    else {
      const day = db.blocks.flatMap((b) => b.weeks.flatMap((w) => w.days)).find((d) => d.id === dayId);
      day.items.push(Object.assign({ id: E.uid('ex') }, val));
    }
    close(); save(); render();
  }

  /* settings */
  function settingsSheet() {
    const u = db.profile.units;
    const plate = (lift) => { const p = E.stepFor(db, lift); return `${p.step} ${p.unit}`; };
    const steps = ['1.25 kg', '2.5 kg', '5 kg', '2.5 lb', '5 lb', '10 lb'];
    sheet('Settings', `${field('Name', 'gname', db.profile.name)}
      <label style="display:block"><span class="lbl">Show and enter weights in</span><select id="gshow">${['lb', 'kg'].map((x) => `<option ${su() === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <label style="display:block"><span class="lbl">Plan is written in</span><select id="gunits" ${db.blocks.length ? 'disabled' : ''}><option ${u === 'lb' ? 'selected' : ''}>lb</option><option ${u === 'kg' ? 'selected' : ''}>kg</option></select></label>
      <div><span class="lbl">Your own maxes (empty = worked out from logs)</span><div class="grid3">${E.MAIN.map((l) => field(titleCase(l), 'gm-' + l, db.maxes[l] && db.maxes[l].fixed ? dw(db.maxes[l].value) : '', 'inputmode="decimal"')).join('')}</div></div>
      <div><span class="lbl">Goals</span><div class="grid3">${E.MAIN.map((l) => field(titleCase(l), 'gg-' + l, db.goals[l] ? dw(db.goals[l]) : '', 'inputmode="decimal"')).join('')}</div></div>
      <div><span class="lbl">Smallest jump you can load</span><div class="grid3">${E.MAIN.map((l) => `<label><span class="small muted">${titleCase(l)}</span><select id="gp-${l}">${steps.map((s) => `<option ${s === plate(l) ? 'selected' : ''}>${s}</option>`).join('')}</select></label>`).join('')}</div></div>
      <div><span class="lbl">Usual increase per block, %</span><div class="grid3">${E.MAIN.map((l) => field(titleCase(l), 'gb-' + l, db.settings.bumps[l], 'inputmode="decimal"')).join('')}</div></div>
      <div><span class="lbl">Rest days</span><div class="restpick">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, i) => `<label><input type="checkbox" data-rest="${(i + 1) % 7}" ${db.settings.restDays.includes((i + 1) % 7) ? 'checked' : ''}>${d}</label>`).join('')}</div><p class="small muted">Recovery comes back twice as fast on these.</p></div>
      ${field('Rest timer, seconds', 'grest', db.settings.restSec, 'inputmode="numeric"')}
      <label class="row"><input type="checkbox" id="gauto" ${db.settings.autoRest ? 'checked' : ''}><span class="small">Start rest timer when I tick a set</span></label>
      <label class="row"><input type="checkbox" id="gsound" ${db.settings.sound ? 'checked' : ''}><span class="small">Beep when rest is over</span></label>
      <button class="btn primary" data-a="save-settings">Save</button>
      <button class="btn" data-a="health">Apple Health and Watch</button>
      <div class="grid2"><button class="btn" data-a="backup">Back up</button><button class="btn" data-a="restore">Restore</button></div>
      <div class="grid2"><button class="btn" data-a="csv">Export CSV</button><button class="btn" data-a="old-paste">Old app backup</button></div>
      <p class="small muted">${standalone() ? 'Running from your Home Screen.' : 'To install: tap Share in Safari, then Add to Home Screen. Do this before adding data.'} <span id="quota"></span></p>
      <button class="btn danger" data-a="wipe">Erase everything on this phone</button>`);
    if (root.navigator.storage && root.navigator.storage.estimate) {
      root.navigator.storage.estimate().then((e) => { const q = $('#quota'); if (q && e.quota) q.textContent = `Storage used: ${size(e.usage || 0)} of about ${size(e.quota)}.`; }).catch(() => {});
    }
  }
  function saveSettings() {
    db.profile.name = $('#gname').value.trim();
    // the maxes and goals on the sheet were written in the unit on screen when it opened
    const was = su(), own = db.blocks.length ? db.profile.units : $('#gunits').value;
    const read = (id, held) => {
      const v = parseFloat($(id).value);
      if (!(v > 0)) return null;
      return held && v === E.disp(db, held) ? held : round2(E.conv(v, was, own));
    };
    const maxes = {}, goals = {};
    for (const l of E.MAIN) { maxes[l] = read('#gm-' + l, db.maxes[l] && db.maxes[l].value); goals[l] = read('#gg-' + l, db.goals[l]); }
    db.profile.units = own;
    const show = $('#gshow').value;
    db.settings.show = show === own ? '' : show;
    db.settings.restDays = Array.from(doc.querySelectorAll('[data-rest]')).filter((x) => x.checked).map((x) => Number(x.dataset.rest));
    for (const l of E.MAIN) {
      if (maxes[l]) db.maxes[l] = { value: maxes[l], fixed: true };
      else if (db.maxes[l]) db.maxes[l].fixed = false;
      if (goals[l]) db.goals[l] = goals[l]; else delete db.goals[l];
      const [step, unit] = $('#gp-' + l).value.split(' ');
      db.settings.plates[l] = { unit, step: Number(step) };
      const b = parseFloat($('#gb-' + l).value);
      if (Number.isFinite(b)) db.settings.bumps[l] = Math.max(-10, Math.min(10, b));
    }
    db.settings.restSec = Math.max(15, Math.min(900, parseInt($('#grest').value, 10) || 150));
    db.settings.autoRest = $('#gauto').checked;
    db.settings.sound = $('#gsound').checked;
    close(); save(); render(); toast('Saved');
  }

  /* Apple Health, by way of the Shortcuts app */
  function lastSession() {
    return Object.values(db.sessions).filter((s) => s.start && s.end).sort((a, b) => b.start.localeCompare(a.start))[0];
  }
  function healthLink(s) {
    const d = new Date(s.start);
    const p = (n) => String(n).padStart(2, '0');
    const local = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
    return `shortcuts://run-shortcut?name=${encodeURIComponent('Momentum Log')}&input=text&text=${encodeURIComponent(local + '|' + Math.max(1, Math.round(s.seconds / 60)))}`;
  }
  function healthSheet() {
    const s = lastSession();
    sheet('Apple Health and Watch', `<p class="small muted">A web app can't open Apple Health itself. The iPhone's Shortcuts app can carry data across, after a one-time setup of two shortcuts.</p>
      <div class="card stack"><span class="eyebrow">Watch → Momentum</span>
        <p class="small">Record the lift on your Watch, run <b>Momentum Sync</b>, then tap Paste. Time, calories and heart rate show on that day.</p>
        <a class="btn sm" href="shortcuts://run-shortcut?name=Momentum%20Sync">Run Momentum Sync</a>
        <button class="btn primary" data-a="paste-health">Paste from Health</button>
        <details data-d="hs1"><summary>Or paste by hand</summary><textarea id="htext" rows="4" aria-label="Workout lines"></textarea><button class="btn sm" data-a="paste-health-box">Add these</button></details></div>
      <div class="card stack"><span class="eyebrow">Momentum → Health</span>
        <p class="small">No Watch? Send the session's start and length to Health. Don't do both for one session or it's counted twice.</p>
        ${s ? `<a class="btn" href="${esc(healthLink(s))}">Log ${dateShort(s.start)} session (${clock(s.seconds)})</a>` : '<p class="small muted">Finish a workout first.</p>'}</div>
      <div class="card"><h3>Set up “Momentum Sync”</h3><ol class="steps"><li>Install the free <b>Actions</b> app (by Sindre Sorhus, needs iOS 26).</li><li>In Shortcuts, make a shortcut with this exact name.</li><li>Add <b>Find Workout</b> (from Actions), limited to the last 14 days.</li><li>Add <b>Repeat with Each</b>. Inside it, add <b>Text</b>: <code>start date|type|duration|active calories|average heart rate</code>, picking each as a variable from the workout, with the date in ISO 8601 format.</li><li>After the repeat, add <b>Combine Text</b> (new lines), then <b>Copy to Clipboard</b>.</li></ol></div>
      <div class="card"><h3>Set up “Momentum Log”</h3><ol class="steps"><li>New shortcut with this exact name.</li><li>Add <b>Split Text</b> on the shortcut input, custom separator <code>|</code>.</li><li>Add <b>Log Workout</b>: Traditional Strength Training, start date = first item, duration = second item in minutes.</li></ol></div>`);
  }
  function addHealth(text) {
    const list = D.parseHealth(text);
    if (!list.length) return toast('No workouts found in that text.');
    const n = D.mergeHealth(db, list);
    close(); save(); render(); toast(`${list.length} workouts read, ${n} new`);
  }

  /* ---------- files in and out ---------- */
  function chooseFile(accept, capture, fn) {
    const input = doc.createElement('input');
    input.type = 'file'; input.accept = accept;
    if (capture) input.setAttribute('capture', 'environment');
    input.style.display = 'none';
    input.addEventListener('change', () => { const f = input.files && input.files[0]; input.remove(); if (f) fn(f); });
    doc.body.appendChild(input);
    input.click();
  }
  function download(file) {
    const url = URL.createObjectURL(file);
    const a = doc.createElement('a');
    a.href = url; a.download = file.name;
    doc.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  // Must run straight from a tap, or iOS refuses to open the share sheet.
  function send(files, text) {
    const nav = root.navigator;
    const payload = files.length ? { files } : { text };
    if (files.length && text) payload.text = text;
    if (nav.share && (!files.length || (nav.canShare && nav.canShare({ files })))) {
      nav.share(payload).catch((e) => { if (e.name !== 'AbortError') { toast("Sharing didn't open. Saving the file instead."); files.forEach(download); } });
    } else if (files.length) {
      files.forEach(download); toast('Saved. Attach it in WhatsApp or email.');
    } else copy(text, 'Copied. Paste it to your coach.');
  }
  function copy(text, msg) {
    const fallback = () => sheet('Copy this', `<textarea rows="8" readonly>${esc(text)}</textarea>`);
    if (root.navigator.clipboard && root.navigator.clipboard.writeText) root.navigator.clipboard.writeText(text).then(() => toast(msg), fallback);
    else fallback();
  }
  const stamp = () => new Date().toISOString().slice(0, 10);
  const asFile = (blob, name, type) => new File([blob], name, { type: type || blob.type });

  async function prepare() {
    toast('Building…');
    const r = currentReport();
    const zip = await S.coachZip(db, r, videos);
    const used = r.days.flatMap((d) => d.lines.flatMap((l) => l.videos));
    view.prepared = {
      zip: asFile(zip, `momentum-${S.safeName(db.profile.name || 'lifter')}-${stamp()}.zip`, 'application/zip'),
      videos: used.map((v) => asFile(v.blob, S.videoFileName(v), v.type)),
      text: S.summaryText(r)
    };
    render();
  }
  async function makeBackup() {
    toast('Building backup…');
    const zip = await S.backupZip(db, videos);
    const file = asFile(zip, `momentum-backup-${stamp()}.zip`, 'application/zip');
    sheet('Backup ready', `<p class="small muted">${size(file.size)}: plan, logs and ${videos.length} videos. Save it to Files or a cloud drive.</p><button class="btn primary" data-a="send-backup">Save or send it</button>`);
    view.backup = file;
  }

  async function restoreFile(file) {
    try {
      let raw, clips = [];
      if (/\.zip$/i.test(file.name) || /zip/.test(file.type)) {
        const files = await S.unzip(file);
        if (!files.has('backup.json')) throw new Error('This zip is not a Momentum backup. Coach packages are for reading, not restoring.');
        raw = JSON.parse(await files.get('backup.json').text());
        for (const v of raw.videoIndex || []) {
          const blob = files.get(v.file);
          if (blob) { const o = Object.assign({}, v, { blob: blob.slice(0, blob.size, v.type) }); delete o.file; clips.push(o); }
        }
        delete raw.videoIndex;
      } else raw = JSON.parse(await file.text());
      if (D.isPlan(raw)) return offerPlan(D.readPlan(raw));
      if (D.isOldBackup(raw)) return mergeOld(raw);
      const next = D.normalise(raw);
      const apply = async () => {
        db = next;
        for (const v of clips) await Store.putVideo(v).catch(() => toast('Ran out of room for some videos.'));
        videos = await Store.videos().catch(() => clips);
        view.tab = 'today'; view.planBlock = null; view.prepared = null;
        if (db.blocks.length) jumpToNext();
        close(); await flush(); render(); toast('Loaded');
      };
      if (db.blocks.length) ask('Replace what is here?', 'This swaps the plan and logs on this phone for the ones in the file. Back up first if unsure.', 'Replace', apply);
      else await apply();
    } catch (e) {
      toast(e instanceof SyntaxError ? "That file isn't readable." : e.message || 'Could not read that file.');
    }
  }
  function mergeOld(raw) {
    if (!db.blocks.length) return toast('Load your data file first, then bring the old logs over.');
    const r = D.mergeOld(db, raw);
    db.oldImported = true;
    close(); save(); jumpToNext(); render();
    toast(`Brought over ${r.logs} logs${r.links ? ` and ${r.links} links` : ''}${r.missed ? `, ${r.missed} didn't match` : ''}`);
  }

  /* ---------- video ---------- */
  function thumbnail(blob) {
    return new Promise((resolve) => {
      let url = null;
      const v = doc.createElement('video');
      const done = (out) => { clearTimeout(t); if (url) URL.revokeObjectURL(url); resolve(out); };
      const t = setTimeout(() => done(''), 4000);
      try {
        url = URL.createObjectURL(blob);
        v.muted = true; v.playsInline = true; v.preload = 'auto';
        v.onloadeddata = () => { v.currentTime = Math.min(0.5, (v.duration || 1) / 3); };
        v.onseeked = () => {
          try {
            const c = doc.createElement('canvas');
            const k = 240 / Math.max(v.videoWidth, v.videoHeight, 1);
            c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
            c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
            done(c.toDataURL('image/jpeg', 0.7));
          } catch (e) { done(''); }
        };
        v.onerror = () => done('');
        v.src = url; v.load();
      } catch (e) { done(''); }
    });
  }
  function addVideo(itemId, camera) {
    chooseFile('video/*', camera, async (file) => {
      toast('Saving video…');
      const row = itemId && idx.byId.get(itemId);
      const l = (itemId && db.logs[itemId]) || {};
      const t = row && E.target(db, itemId, idx);
      const rec = {
        id: E.uid('vid'), itemId: itemId || null,
        lift: row ? row.lift || 'accessory' : ['squat', 'bench', 'deadlift'].includes(view.filter) ? view.filter : 'accessory',
        label: row ? row.item.name : 'Lift',
        weight: l.load ? logText(l) : t && t.weight !== null ? String(goalFor(t, -1, row.item)) : '',
        unit: su(),
        reps: (l.reps || []).filter(Boolean).pop() || (row ? String((E.parseReps(row.item.reps)[0] || {}).min || '') : ''),
        created: new Date().toISOString(), type: file.type || 'video/mp4', size: file.size,
        blob: file.slice(0, file.size, file.type || 'video/mp4'),
        thumb: await thumbnail(file)
      };
      try { await Store.putVideo(rec); } catch (e) { return toast('No room to save that video. Delete some or use a shorter clip.'); }
      if (root.navigator.storage && root.navigator.storage.persist) root.navigator.storage.persist().catch(() => {});
      videos.unshift(rec); view.prepared = null;
      render(); toast('Video saved on this phone');
    });
  }
  let urls = [];
  const urlFor = (v) => { const u = URL.createObjectURL(v.blob); urls.push(u); return u; };
  function player(id, otherId) {
    const v = videos.find((x) => x.id === id);
    if (!v) return;
    urls.forEach((u) => URL.revokeObjectURL(u)); urls = [];
    const other = videos.find((x) => x.id === otherId);
    const clip = (x) => `<video src="${urlFor(x)}" playsinline muted loop controls preload="auto" aria-label="${esc(x.label)}"></video>`;
    $('#layer').innerHTML = `<div class="player" role="dialog" aria-modal="true" aria-label="Video">
      <div class="row between"><div class="grow"><b>${esc(v.label)}</b><div class="small muted">${esc([videoWeight(v), v.reps && '× ' + v.reps, dateShort(v.created)].filter(Boolean).join(' · '))}${other ? ' vs ' + esc([videoWeight(other), dateShort(other.created)].filter(Boolean).join(' · ')) : ''}</div></div><button class="iconbtn" data-a="close-player" aria-label="Close">${icon('x')}</button></div>
      ${clip(v)}${other ? clip(other) : ''}
      <div class="grid3">${[0.25, 0.5, 1].map((s) => `<button class="chip red ${s === 1 ? 'on' : ''}" data-a="speed" data-v="${s}">${s}×</button>`).join('')}</div>
      <div class="grid3"><button class="btn sm" data-a="frame" data-v="-1" style="width:100%">‹ Frame</button><button class="btn sm" data-a="playall" style="width:100%">Play / pause</button><button class="btn sm" data-a="frame" data-v="1" style="width:100%">Frame ›</button></div>
      <div class="grid3"><button class="btn sm" data-a="compare" data-id="${esc(v.id)}" style="width:100%">Compare</button><button class="btn sm" data-a="share-video" data-id="${esc(v.id)}" style="width:100%">Send</button><button class="btn sm danger" data-a="delete-video" data-id="${esc(v.id)}" style="width:100%">Delete</button></div>
    </div>`;
  }
  function closePlayer() { $('#layer').innerHTML = ''; urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; drawPanel(); }
  const clips = () => Array.from(doc.querySelectorAll('.player video'));

  /* ---------- rest timer ---------- */
  let restEnd = 0, restTick = null, audio = null;
  function unlockAudio() {
    try { const C = root.AudioContext || root.webkitAudioContext; if (C && !audio) audio = new C(); if (audio && audio.state === 'suspended') audio.resume(); } catch (e) { /* no sound */ }
  }
  function beep() {
    if (!db.settings.sound || !audio) return;
    [0, 0.25].forEach((at) => {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
      o.frequency.value = 880; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + 0.2);
    });
  }
  // the thumb bar is only drawn when it holds something
  const dockState = () => { $('#dock').classList.toggle('on', !!$('#act').firstChild || !$('#rest').hidden); };
  function drawRest() {
    const el = $('#rest');
    if (!restEnd) { el.hidden = true; dockState(); return; }
    const left = (restEnd - Date.now()) / 1000;
    if (left <= 0) { restEnd = 0; el.hidden = true; dockState(); beep(); toast('Rest is over'); return; }
    el.hidden = false;
    dockState();
    el.innerHTML = `<div class="grow"><span class="eyebrow">Rest</span><div class="num">${clock(Math.ceil(left))}</div></div><button class="btn sm" data-a="rest-add">+30s</button><button class="btn sm" data-a="rest-skip">Skip</button>`;
  }
  function startRest() { restEnd = Date.now() + db.settings.restSec * 1000; drawRest(); }
  restTick = root.setInterval(() => {
    drawRest();
    const c = $('#liveClock'), d = db.blocks.length && curDay();
    if (c && d && db.sessions[d.id]) c.textContent = clock((Date.now() - Date.parse(db.sessions[d.id].start)) / 1000);
  }, 500);

  // For screen readers: said aloud, shown nowhere.
  function say(text) { const el = $('#say'); if (el) el.textContent = text; }

  /* ---------- actions ---------- */
  function ensureSession(dayId) {
    const s = db.sessions[dayId];
    if (!s) db.sessions[dayId] = { start: new Date().toISOString(), end: null, seconds: 0 };
  }
  function tickSet(id, s) {
    const row = rowOf(id), it = row.item;
    const { count, done } = setInfo(it);
    const t = E.target(db, id, idx);
    const value = shownWeight(it, t, s); // what the screen says will be logged
    const l = logOf(id);
    l.sets = Array.from({ length: count }, (_, i) => done[i]);
    l.sets[s] = !l.sets[s];
    l.done = l.sets.every(Boolean);
    view.rate = null;
    view.set = null;
    if (l.sets[s]) {
      // Ticking a set means it was done as shown. A single weight typed for the
      // whole line stands as it is.
      if (value && !(l.load && !l.auto && !l.w && (l.unit || db.profile.units) === su())) {
        adopt(l);
        l.w = Array.from({ length: count }, (_, i) => (l.w && l.w[i]) || '');
        if (l.auto === undefined) l.auto = true;
        if (!l.w[s]) l.w[s] = value;
        l.load = E.combine(l.w);
      }
      const r = repsFor(it, s);
      l.reps = l.reps || [];
      for (let i = 0; i < count; i++) l.reps[i] = l.reps[i] || '';
      if (!l.reps[s] && r.min) l.reps[s] = String(r.min);
      l.at = new Date().toISOString();
      ensureSession(row.day.id);
      unlockAudio();
      if (db.settings.autoRest) startRest();
      if (l.done) {
        const next = row.day.items.find((x) => !isFinished(x));
        view.open = next ? next.id : null;
        view.rate = id;
        say(`${it.name} done`);
      } else { view.open = id; say(`Set ${s + 1} logged`); }
    } else { view.open = id; view.set = s; }
    view.prepared = null;
    save(); render();
    if (l.done && root.scrollTo) root.scrollTo(0, 0);
  }

  /* ---------- a weight per set ---------- */
  // Moves a line to one weight per set, starting from what is already there.
  function perSet(id) {
    const { count } = setInfo(rowOf(id).item);
    const l = adopt(logOf(id));
    if (!l.w) l.w = Array.from({ length: count }, () => (l.load && numberOnly(l.load) ? l.load.trim() : ''));
    while (l.w.length < count) l.w.push('');
    return l;
  }
  const settle = (l) => { l.load = E.combine(l.w); l.auto = false; view.prepared = null; };
  const startWeight = () => (su() === 'kg' ? 20 : 45);
  function stepSet(id, s, dir) {
    const t = E.target(db, id, idx);
    const shown = parseFloat(shownWeight(rowOf(id).item, t, s));
    const l = perSet(id);
    const from = shown || goalFor(t, s, rowOf(id).item) || startWeight();
    l.w[s] = String(inSteps(from, dir, weightStep()));
    settle(l); save(); render();
  }
  function stepAll(id, dir) {
    const t = E.target(db, id, idx);
    const l = adopt(logOf(id));
    if (l.w) {
      l.w = l.w.map((x, s) => String(inSteps(parseFloat(x) || goalFor(t, s, rowOf(id).item) || startWeight(), dir, weightStep())));
      settle(l);
    } else {
      l.load = String(inSteps(topOf(l.load) || goalFor(t, 0, rowOf(id).item) || startWeight(), dir, weightStep()));
      l.auto = false; view.prepared = null;
    }
    save(); render();
  }
  function setWhole(l, text) {
    l.load = text; l.auto = false; delete l.w;
    if (su() === db.profile.units) delete l.unit; else l.unit = su();
    view.prepared = null;
  }
  function fillWeeks(id) {
    const slots = weekSlots(id);
    const here = rowOf(id).wi;
    const at = (wi) => { const r = slots[wi]; return r ? topOf(logText(db.logs[r.item.id])) : null; };
    const target = (wi) => { const r = slots[wi]; if (!r) return null; const t = E.target(db, r.item.id, idx); return t.weight === null ? null : goalFor(t, -1, r.item); };
    // start from this week's weight, else the first one entered, else the first target
    const order = [here].concat(slots.map((r, wi) => wi));
    let from = order.find((wi) => at(wi));
    const value = from !== undefined ? at(from) : null;
    if (value === null) from = order.find((wi) => target(wi) !== null);
    if (from === undefined) return toast('Enter one week first, then fill the rest.');
    const seed = value !== null ? value : target(from);
    let set = 0, kept = 0;
    slots.forEach((r, wi) => {
      if (!r) return;
      if (wi !== from && E.isDone(db.logs[r.item.id])) { kept++; return; }
      if (wi === from && value !== null) return;
      setWhole(logOf(r.item.id), String(round2(Math.max(0, seed + (wi - from) * weekStepSize()))));
      set++;
    });
    save(); render(); toast(`Set ${set} week${set === 1 ? '' : 's'}${kept ? `, left ${kept} already done` : ''}`);
  }

  /* ---------- plate loader ---------- */
  const loaderSys = () => db.loader.sys || su();
  const loaderSet = () => {
    const sys = loaderSys();
    return { sys, bar: PL.barFor(sys, db.loader.bar), collars: db.loader.collars, off: db.loader.off[sys] };
  };
  const tenth = (v) => String(Math.round(v * 10) / 10);
  // What the bar should weigh, in plate units: the target times the warm-up percent.
  const goalWeight = () => (db.loader.target ? E.conv((Number(db.loader.target) * db.loader.pct) / 100, db.loader.unit || su(), loaderSys()) : null);
  function autoload() {
    const goal = goalWeight();
    if (goal !== null) db.loader.stack = PL.load(goal, loaderSet()).stack;
  }
  function nextWeight(it) {
    const t = E.target(db, it.id, idx);
    const s = Math.max(0, setInfo(it).done.indexOf(false));
    return parseFloat(shownWeight(it, t, s)) || goalFor(t, s, it);
  }
  const platesView = () => header('Plates', 'What goes on the bar') + platesBody();
  // Opened from the menu, the calculator starts on today's next barbell weight.
  function loadNext() {
    const day = curDay();
    const next = day && day.items.find((it) => barbell(it) && !isFinished(it) && nextWeight(it));
    if (!next) return;
    Object.assign(db.loader, { target: String(parseFloat(nextWeight(next))), unit: su(), pct: 100 });
    autoload(); save();
  }
  function platesBody() {
    const L = db.loader, o = loaderSet(), sys = o.sys;
    const stack = L.stack.filter((w) => PL.PLATES[sys].includes(w)).sort((a, b) => b - a);
    const total = PL.total(o, stack), both = PL.both(total, sys);
    const goal = goalWeight();
    const gap = goal === null ? 0 : Math.round((goal - total) * 10) / 10;
    const counts = stack.reduce((m, w) => m.set(w, (m.get(w) || 0) + 1), new Map());
    const collar = o.collars ? '<i class="collar"></i>' : '';
    const today = (curDay() ? curDay().items : []).filter(barbell).map((it) => ({ it, w: nextWeight(it) })).filter((x) => x.w);
    return `<div class="stack loader">
      <section class="card">
        <div class="grid2 totals"><div class="tile"><span>Kilograms</span><b class="num">${tenth(both.kg)}</b></div><div class="tile"><span>Pounds</span><b class="num">${tenth(both.lb)}</b></div></div>
        <div class="barbell" aria-hidden="true"><div><em></em>${collar}${[...stack].reverse().map((w) => disc(sys, w)).join('')}<u></u><s>${o.bar} ${sys}</s><u></u>${stack.map((w) => disc(sys, w)).join('')}${collar}<em></em></div></div>
        <p class="small muted" style="text-align:center">Each side: ${tenth(stack.reduce((a, b) => a + b, 0))} ${sys} · bar ${o.bar} ${sys}${o.collars ? ` · collars ${PL.COLLARS[sys]} ${sys}` : ''}</p>
        ${goal !== null && Math.abs(gap) >= 0.3 ? `<p class="small" style="text-align:center;color:var(--amber)">${gap > 0 ? `${gap} ${sys} under ${tenth(goal)}: these plates can't make it exactly.` : `The empty bar is already ${-gap} ${sys} over.`}</p>` : ''}
        ${stack.length ? `<div class="row wrap" style="justify-content:center;margin-top:8px">${[...counts].map(([w, c]) => `<button class="chip" data-a="plate-off-bar" data-w="${w}" aria-label="Take one ${w} off each side"><i class="sw pl ${sys}${String(w).replace('.', '_')}"></i>${c} × ${w} ✕</button>`).join('')}<button class="chip" data-a="plate-clear">Clear</button></div>` : ''}
      </section>
      <section class="card stack">
        <div><span class="lbl">Load this weight</span><div class="loadrow"><input id="ptarget" data-f="ptarget" inputmode="decimal" value="${esc(L.target)}" placeholder="e.g. 225" aria-label="Weight to load"><select data-f="punit" aria-label="Unit">${['lb', 'kg'].map((u) => `<option ${(L.unit || su()) === u ? 'selected' : ''}>${u}</option>`).join('')}</select><button class="btn sm" data-a="plate-load">Load</button></div></div>
        ${today.length ? `<div class="row wrap">${today.map((x) => `<button class="chip" data-a="to-plates" data-id="${x.it.id}">${esc(x.it.name)} · ${x.w}</button>`).join('')}</div>` : ''}
        <div><span class="lbl">Warm-up</span><div class="chips warm">${[100, 90, 85, 80, 75, 70, 60].map((p) => `<button class="chip red ${L.pct === p ? 'on' : ''}" data-a="plate-pct" data-p="${p}">${p}%</button>`).join('')}</div></div>
      </section>
      <section class="card stack">
        <div><span class="lbl">Add a plate to each side</span><div class="rack">${PL.PLATES[sys].map((w) => { const gone = L.off[sys].includes(w); return `<div class="${gone ? 'gone' : ''}"><button class="pl ${sys}${String(w).replace('.', '_')}" data-a="plate-add" data-w="${w}" aria-label="Add ${w} ${sys}">${w}</button><button class="have" data-a="plate-have" data-w="${w}" aria-pressed="${!gone}" aria-label="The gym has ${w} ${sys} plates">${gone ? 'Off' : 'On'}</button></div>`; }).join('')}</div>
          <p class="small muted">Switch off plates your gym doesn't have. “Load” skips them.</p></div>
        <div class="grid2">${['kg', 'lb'].map((u) => `<button class="chip red ${sys === u ? 'on' : ''}" data-a="plate-sys" data-v="${u}">${u.toUpperCase()} plates</button>`).join('')}</div>
        <div class="chips">${PL.BARS[sys].map(([w, name]) => `<button class="chip ${o.bar === w ? 'on' : ''}" data-a="plate-bar" data-v="${w}">${name}</button>`).join('')}</div>
        <label class="row"><input type="checkbox" data-f="collars" ${L.collars ? 'checked' : ''}><span class="small">Competition collars (+${PL.COLLARS[sys]} ${sys})</span></label>
      </section>
    </div>`;
  }
  const plates = (change) => { change(db.loader); save(); render(); };

  /* ---------- a plan sent by a coach ---------- */
  function planSheet() {
    sheet('Open a plan', `<p class="small muted">Pick the plan file your coach sent, or paste their link (the whole message is fine).</p>
      <button class="btn primary" data-a="plan-file">Pick the file</button>
      <textarea id="plink" rows="4" placeholder="Paste the link here" aria-label="Plan link"></textarea>
      <button class="btn" data-a="plan-paste">Open the link</button>`);
  }
  let incoming = null;
  async function readPlanText(text) {
    const code = String(text).match(/#p=([zp][A-Za-z0-9_-]+)/);
    try {
      if (code) return D.readPlan(await S.unpack(code[1], D.PLAN_LIMIT));
      return D.readPlan(JSON.parse(String(text).trim()));
    } catch (e) {
      // our own checks explain themselves; anything else means it arrived damaged
      if (e.message === 'too big') throw new Error('This plan is too big to open.');
      if (/plan|app/i.test(e.message) && !(e instanceof SyntaxError)) throw e;
      throw new Error("That plan didn't come through whole. Ask your coach to send it again.");
    }
  }
  // Shows what's in the plan and asks before anything changes.
  function offerPlan(plan, link) {
    incoming = plan;
    const b = plan.block, days = Math.max(...b.weeks.map((w) => w.days.length));
    const same = D.sameName(db, b.name);
    const safari = link && isIos() && !standalone();
    const what = `<div class="card"><h3>${esc(b.name)}</h3><p class="small muted">${[plan.from && 'From ' + plan.from, plan.for && 'For ' + plan.for, `${b.weeks.length} week${b.weeks.length > 1 ? 's' : ''}, ${days} days a week, ${plan.lines} exercises`, 'written in ' + plan.units].filter(Boolean).map(esc).join('<br>')}</p></div>`;
    if (D.alreadyHave(db, plan)) return sheet('You already have this plan', what + '<button class="btn primary" data-a="close">OK</button>');
    sheet('Add this plan?', what +
      (safari ? `<p class="small" style="color:var(--amber)">This opened in Safari. If you use Momentum from your Home Screen, copy the link and paste it there, in Plan, Open a plan.</p><button class="btn" data-a="plan-copy">Copy the link</button>` : '') +
      (same ? `<p class="small muted">You already have a block called ${esc(same.name)}. Replacing it keeps what you've logged.</p><button class="btn primary" data-a="plan-add" data-replace="1">Replace it</button><button class="btn" data-a="plan-add">Keep both</button>`
        : '<button class="btn primary" data-a="plan-add">Add this plan</button>') +
      '<button class="btn" data-a="close">Cancel</button>');
  }
  function addPlan(replace) {
    if (!incoming) return;
    const r = D.addPlan(db, incoming, replace, videos.map((v) => v.itemId));
    incoming = null;
    view.tab = 'today'; view.planBlock = null; view.prepared = null;
    jumpToNext(); close(); save(); render(); root.scrollTo(0, 0);
    toast(r.kept ? 'Plan added. The old block is kept, since it has logs.' : 'Plan added');
  }
  const openPlan = (text, link) => readPlanText(text).then((plan) => offerPlan(plan, link), (e) => toast(e.message));

  const ACT = {
    tab: (b) => { if (b.dataset.tab === 'plates') loadNext(); view.tab = b.dataset.tab; view.prepared = null; view.rate = null; view.planWeek = null; view.panel = null; $('#layer').innerHTML = ''; render(); root.scrollTo(0, 0); },
    week: (b) => { db.ui.week = +b.dataset.i; view.open = null; view.set = null; view.rate = null; view.prepared = null; save(); render(); },
    day: (b) => { db.ui.day = +b.dataset.i; view.open = null; view.set = null; view.rate = null; view.prepared = null; save(); close(); render(); root.scrollTo(0, 0); },
    open: (b) => { view.open = b.dataset.id; view.set = null; render(); root.scrollTo(0, 0); },
    'pick-set': (b) => { view.open = focused(curDay()).id; view.set = +b.dataset.s; render(); },
    panel: (b) => openPanel(b.dataset.p, b.dataset.id),
    'rate-done': () => { view.rate = null; render(); },
    finish: () => {
      const d = curDay(), s = db.sessions[d.id];
      s.end = new Date().toISOString(); s.seconds = Math.round((Date.parse(s.end) - Date.parse(s.start)) / 1000);
      restEnd = 0; drawRest(); save(); render();
      const p = { done: d.items.filter((i) => E.isDone(db.logs[i.id])).length, total: d.items.length };
      sheet('Session done', `<div class="grid2"><div class="tile"><span>Time</span><b class="num">${clock(s.seconds)}</b></div><div class="tile"><span>Exercises</span><b class="num">${p.done}/${p.total}</b></div></div>
        <button class="btn primary" data-a="to-coach">Send to coach</button>
        <a class="btn" href="${esc(healthLink(s))}">Log to Apple Health</a>
        <p class="small muted">Needs the “Momentum Log” shortcut (Settings). Skip it if your Watch tracked this one.</p>
        <button class="btn" data-a="next-day">Next session</button>`);
    },
    'to-coach': () => { close(); view.tab = 'coach'; view.scope = 'day'; view.prepared = null; render(); root.scrollTo(0, 0); },
    'next-day': () => { close(); jumpToNext(); save(); render(); root.scrollTo(0, 0); },
    set: (b) => tickSet(b.dataset.id, +b.dataset.s),
    units: () => {
      const next = su() === 'kg' ? 'lb' : 'kg';
      db.settings.show = next === db.profile.units ? '' : next;
      view.prepared = null; save(); render();
      toast(next === 'kg' ? 'Showing kilograms' : 'Showing pounds');
    },
    'step-size': () => { const u = su(), s = db.settings.step; s[u] = u === 'kg' ? (s.kg === 2.5 ? 1.25 : 2.5) : (s.lb === 5 ? 2.5 : 5); save(); render(); },
    wt: (b) => stepSet(b.dataset.id, +b.dataset.s, +b.dataset.d),
    'all-wt': (b) => stepAll(b.dataset.id, +b.dataset.d),
    'fill-weeks': (b) => fillWeeks(b.dataset.id),
    'rest-day': () => { const k = E.dateKey(new Date()); db.rest = db.rest.includes(k) ? db.rest.filter((x) => x !== k) : db.rest.concat(k); save(); render(); },

    'to-plates': (b) => {
      const it = rowOf(b.dataset.id).item;
      const t = E.target(db, it.id, idx);
      const w = parseFloat(shownWeight(it, t, currentSet(it)));
      if (w) { Object.assign(db.loader, { target: String(w), unit: su(), pct: 100 }); autoload(); save(); }
      if (view.tab === 'plates') render(); else openPanel('plates', it.id);
    },
    'plate-load': () => plates((L) => { const v = parseFloat($('#ptarget').value); if (v > 0) { L.target = String(v); autoload(); } else toast('Type the weight to load.'); }),
    'plate-pct': (b) => plates((L) => { L.pct = +b.dataset.p; autoload(); }),
    'plate-add': (b) => plates((L) => { L.stack = L.stack.filter((w) => PL.PLATES[loaderSys()].includes(w)).concat(+b.dataset.w).slice(0, 14); L.target = ''; }),
    'plate-off-bar': (b) => plates((L) => { const i = L.stack.indexOf(+b.dataset.w); if (i >= 0) L.stack.splice(i, 1); L.target = ''; }),
    'plate-clear': () => plates((L) => { L.stack = []; L.target = ''; }),
    'plate-have': (b) => plates((L) => { const off = L.off[loaderSys()], w = +b.dataset.w, i = off.indexOf(w); if (i >= 0) off.splice(i, 1); else off.push(w); autoload(); }),
    'plate-sys': (b) => plates((L) => { L.sys = b.dataset.v; L.bar = 0; L.stack = []; autoload(); }),
    'plate-bar': (b) => plates((L) => { L.bar = +b.dataset.v; autoload(); }),

    'open-plan': planSheet,
    'plan-file': () => chooseFile('.json,application/json', false, async (f) => { if (f.size > D.PLAN_LIMIT) return toast('This plan is too big to open.'); openPlan(await f.text()); }),
    'plan-paste': () => openPlan($('#plink').value),
    'plan-add': (b) => addPlan(!!b.dataset.replace),
    'plan-copy': () => copy(view.planLink, 'Link copied'),
    extra: (b) => { const l = logOf(b.dataset.id); const info = setInfo(rowOf(b.dataset.id).item); l.extra = true; l.sets = Array.from({ length: info.n.max }, (_, i) => !!info.done[i]); l.done = false; view.open = b.dataset.id; view.set = info.count; save(); render(); },
    rep: (b) => {
      const id = b.dataset.id, s = +b.dataset.s, l = logOf(id);
      const r = E.parseReps(rowOf(id).item.reps);
      const base = (r[Math.min(s, r.length - 1)] || {}).min || 5;
      l.reps = l.reps || [];
      for (let i = 0; i < s; i++) l.reps[i] = l.reps[i] || '';
      l.reps[s] = String(Math.max(0, (l.reps[s] ? +l.reps[s] : base) + +b.dataset.d));
      view.open = id; view.set = s; save(); render();
    },
    rpe: (b) => { const l = logOf(b.dataset.id); l.rpe = l.rpe === b.dataset.v ? '' : b.dataset.v; if (view.rate === b.dataset.id) view.rate = null; save(); render(); },
    feel: (b) => { const l = logOf(b.dataset.id); l.feel = l.feel === b.dataset.v ? '' : b.dataset.v; save(); render(); },
    film: (b) => addVideo(b.dataset.id, true),
    pick: (b) => addVideo(b.dataset.id, false),
    watch: (b) => player(b.dataset.id),
    'close-player': closePlayer,
    speed: (b) => { clips().forEach((v) => { v.playbackRate = +b.dataset.v; }); doc.querySelectorAll('[data-a=speed]').forEach((x) => x.classList.toggle('on', x === b)); },
    frame: (b) => clips().forEach((v) => { v.pause(); v.currentTime = Math.max(0, v.currentTime + +b.dataset.v / 30); }),
    playall: () => { const all = clips(); const play = all.some((v) => v.paused); all.forEach((v) => { if (play) v.play(); else v.pause(); }); },
    compare: (b) => {
      const v = videos.find((x) => x.id === b.dataset.id);
      const others = videos.filter((x) => x.id !== v.id).sort((a, c) => (c.lift === v.lift) - (a.lift === v.lift));
      if (!others.length) return toast('Add a second video to compare.');
      closePlayer();
      sheet('Compare with', `<div class="vgrid">${others.map((o) => thumb(o).replace('data-a="watch"', `data-a="compare-with" data-first="${esc(v.id)}"`)).join('')}</div>`);
    },
    'compare-with': (b) => { close(); player(b.dataset.first, b.dataset.id); },
    'share-video': (b) => { const v = videos.find((x) => x.id === b.dataset.id); send([asFile(v.blob, S.videoFileName(v), v.type)], `${v.label} ${videoWeight(v)}`.trim()); },
    'delete-video': (b) => { const id = b.dataset.id; closePlayer(); ask('Delete this video?', "It's removed from this phone and can't be brought back.", 'Delete', async () => { await Store.deleteVideo(id).catch(() => {}); videos = videos.filter((v) => v.id !== id); close(); render(); }); },
    filter: (b) => { view.filter = b.dataset.v; render(); },
    lib: (b) => { view.lib = b.dataset.v; render(); },
    mine: () => { view.mine = !view.mine; render(); },
    muscle: (b) => { view.muscle = b.dataset.v; render(); },
    move: (b) => moveSheet(b.dataset.name),
    'pick-art': (b) => { view.pick[b.dataset.id] = +b.dataset.i; render(); },
    'get-pictures': () => getPictures(),

    'plan-block': (b) => { view.planBlock = b.dataset.id; view.planWeek = null; render(); },
    'plan-week': (b) => { view.planWeek = +b.dataset.i; render(); },
    'use-block': (b) => { db.currentBlockId = b.dataset.id; jumpToNext(); save(); render(); },
    'rename-block': (b) => { const bl = db.blocks.find((x) => x.id === b.dataset.id); sheet('Rename block', `${field('Name', 'rname', bl.name)}<button class="btn primary" data-a="do-rename" data-id="${bl.id}">Save</button>`); },
    'do-rename': (b) => { const v = $('#rname').value.trim(); if (v) db.blocks.find((x) => x.id === b.dataset.id).name = v; close(); save(); render(); },
    'delete-block': (b) => { const bl = db.blocks.find((x) => x.id === b.dataset.id); ask(`Delete ${bl.name}?`, 'Its plan and logs are removed. Videos stay.', 'Delete', () => { E.timeline(db).filter((r) => r.block.id === bl.id).forEach((r) => delete db.logs[r.item.id]); db.blocks = db.blocks.filter((x) => x.id !== bl.id); if (db.currentBlockId === bl.id) db.currentBlockId = db.blocks[db.blocks.length - 1].id; view.planBlock = null; db.ui = { week: 0, day: 0 }; close(); save(); render(); }); },
    toggle: (b) => { const k = b.dataset.key; if (view.details.has(k)) view.details.delete(k); else view.details.add(k); render(); },
    'go-day': (b) => { db.ui.week = +b.dataset.w; db.ui.day = +b.dataset.i; view.tab = 'today'; view.open = b.dataset.id || null; view.set = null; view.rate = null; view.panel = null; $('#layer').innerHTML = ''; save(); render(); root.scrollTo(0, 0); },
    edit: (b) => editSheet(b.dataset.id),
    'add-line': (b) => editSheet(null, b.dataset.day),
    'save-line': (b) => saveLine(b.dataset.id, b.dataset.day),
    'del-line': (b) => { const id = b.dataset.id, day = rowOf(id).day; ask('Remove this exercise?', 'Anything logged on it goes too.', 'Remove', () => { day.items = day.items.filter((x) => x.id !== id); delete db.logs[id]; close(); save(); render(); }); },
    'add-day': (b) => { const w = db.blocks.find((x) => x.id === view.planBlock).weeks[+b.dataset.w]; w.days.push({ id: E.uid('day'), name: `Day ${w.days.length + 1}`, items: [] }); save(); render(); },
    'next-block': nextBlockSheet,
    shift: (b) => { draft.repShift = +b.dataset.v; drawNext(); },
    'do-next': doNext,
    'paste-sheet': pasteSheet,
    'do-paste': doPaste,
    starter: starterSheet,
    'do-starter': doStarter,

    scope: (b) => { view.scope = b.dataset.v; view.prepared = null; render(); },
    prepare: () => prepare().catch(() => toast('Could not build the package. Try without videos.')),
    'send-zip': () => send([view.prepared.zip], ''),
    'save-zip': () => download(view.prepared.zip),
    'send-videos': () => send(view.prepared.videos, view.prepared.text),
    'send-text': () => send([], S.summaryText(currentReport())),
    'send-link': async () => {
      const r = currentReport();
      const url = root.location.href.split('#')[0] + '#r=' + (await S.encodeLink(r));
      view.link = url;
      sheet('Coach link', `<p class="small muted">The numbers are packed inside the link itself (${url.length.toLocaleString()} characters). Anyone who has the link can read them.</p>${url.length > 4000 ? '<p class="small" style="color:var(--amber)">Long links can get cut off in some apps. Send a shorter range or the package.</p>' : ''}<button class="btn primary" data-a="share-link">Send link</button><button class="btn" data-a="copy-link">Copy link</button>`);
    },
    'share-link': () => { if (root.navigator.share) root.navigator.share({ url: view.link }).catch(() => {}); else copy(view.link, 'Link copied'); },
    'copy-link': () => copy(view.link, 'Link copied'),
    preview: () => { const r = currentReport(); sheet('What your coach sees', `<div class="report">${S.reportBody(r)}</div>`); },

    settings: settingsSheet,
    'save-settings': saveSettings,
    health: healthSheet,
    'paste-health': () => {
      const c = root.navigator.clipboard;
      if (!c || !c.readText) return toast('Use “Or paste by hand” below.');
      c.readText().then(addHealth, () => toast('Paste was not allowed.'));
    },
    'paste-health-box': () => addHealth($('#htext').value),
    backup: () => makeBackup().catch(() => toast('Backup failed.')),
    'send-backup': () => { send([view.backup], ''); db.lastBackup = new Date().toISOString(); save(); render(); },
    restore: () => chooseFile('.json,.zip,application/json,application/zip', false, restoreFile),
    csv: () => send([new File([S.csv(db)], `momentum-log-${stamp()}.csv`, { type: 'text/csv' })], ''),
    'old-paste': () => sheet('Old app backup', `<p class="small muted">In the old app: Vault, Copy JSON. Paste it here.</p><textarea id="otext" rows="6" aria-label="Old backup"></textarea><button class="btn primary" data-a="do-old">Bring over</button>`),
    'do-old': () => { try { const o = JSON.parse($('#otext').value); if (!D.isOldBackup(o)) throw new Error('shape'); mergeOld(o); } catch (e) { toast("That isn't the old app's backup."); } },
    'import-old': (b) => { try { mergeOld(JSON.parse(root.localStorage.getItem(b.dataset.key))); } catch (e) { toast('Could not read the old logs.'); } },
    wipe: () => ask('Erase everything?', 'Plan, logs and videos on this phone are deleted for good.', 'Erase', async () => { await Store.wipe().catch(() => {}); db = D.blank(); videos = []; setCatalogue(null); artUrls.clear(); view.tab = 'today'; close(); render(); }),

    yes: () => { const fn = pending; pending = null; if (fn) fn(); },
    close,
    'rest-add': () => { restEnd += 30000; drawRest(); },
    'rest-skip': () => { restEnd = 0; drawRest(); }
  };

  function onClick(e) {
    const b = e.target.closest && e.target.closest('[data-a]');
    if (!b) return;
    if (b.dataset.a === 'bg') { if (e.target === b) close(); return; }
    const fn = ACT[b.dataset.a];
    if (fn) { e.preventDefault(); fn(b); }
  }
  function relabel(id, s) {
    const span = $('.btn.big span'), strip = $('.stripwrap'), row = rowOf(id);
    if (!row) return;
    const t = E.target(db, id, idx);
    if (span) span.textContent = logLine(row.item, t, s);
    if (strip) strip.innerHTML = plateStrip(row.item, shownWeight(row.item, t, s));
  }
  function onInput(e) {
    const el = e.target, f = el.dataset && el.dataset.f;
    if (!f) return;
    if (f === 'load') { setWhole(logOf(el.dataset.id), el.value.trim()); save(); } else if (f === 'wt') {
      const l = perSet(el.dataset.id); l.w[+el.dataset.s] = el.value.trim(); settle(l); save();
      view.open = el.dataset.id; view.set = +el.dataset.s;
      relabel(el.dataset.id, +el.dataset.s);
    } else if (f === 'wk') { setWhole(logOf(el.dataset.id), el.value.trim()); save(); }
    else if (f === 'ptarget') { db.loader.target = parseFloat(el.value) > 0 ? String(parseFloat(el.value)) : ''; save(); }
    else if (f === 'cue') { logOf(el.dataset.id).cue = el.value; save(); }
    else if (f === 'rep') { const l = logOf(el.dataset.id), s = +el.dataset.s; l.reps = l.reps || []; for (let i = 0; i < s; i++) l.reps[i] = l.reps[i] || ''; l.reps[s] = el.value.replace(/\D/g, '').slice(0, 2); save(); view.open = el.dataset.id; view.set = s; relabel(el.dataset.id, s); }
    else if (f === 'calc') {
      const w = parseFloat($('#cw').value), r = parseInt($('#cr').value, 10), p = parseFloat($('#ce').value);
      $('#cout').textContent = w > 0 && r > 0 && r <= 12 ? `${Math.round(E.e1rm(w, r, p))} ${su()} max` : '';
    } else if (f === 'nname') draft.name = el.value;
    else if (f === 'q') { view.q = el.value; const box = $('#libList'); box.innerHTML = libraryList(); hydrate(box); }
  }
  function onChange(e) {
    const el = e.target, f = el.dataset && el.dataset.f;
    if (f === 'withVideos') { view.withVideos = el.checked; view.prepared = null; render(); }
    else if (f === 'collars') plates((L) => { L.collars = el.checked; autoload(); });
    else if (f === 'punit') plates((L) => { L.unit = el.value; autoload(); });
    else if (f === 'light') { draft.lightWeek = el.checked; $('#npreview').innerHTML = preview(); }
    else if (f === 'bump') { const v = parseFloat(el.value); if (Number.isFinite(v)) draft.bumps[el.dataset.lift] = Math.max(-0.1, Math.min(0.1, v / 100)); $('#npreview').innerHTML = preview(); }
    else if (f === 'calc') onInput(e);
  }

  /* ---------- start ---------- */
  // A workout left running overnight ends at its last ticked set.
  function closeStale() {
    for (const [dayId, s] of Object.entries(db.sessions)) {
      if (!s.start || s.end || Date.now() - Date.parse(s.start) < 6 * 36e5) continue;
      const ids = db.blocks.flatMap((b) => b.weeks.flatMap((w) => w.days)).filter((d) => d.id === dayId).flatMap((d) => d.items.map((i) => i.id));
      const last = ids.map((id) => (db.logs[id] || {}).at).filter((at) => at && at >= s.start).sort().pop();
      s.end = last || s.start;
      s.seconds = Math.round((Date.parse(s.end) - Date.parse(s.start)) / 1000);
    }
  }
  async function showReport(code) {
    const style = doc.createElement('style');
    style.textContent = S.REPORT_CSS;
    doc.head.appendChild(style);
    try { $('#app').innerHTML = S.reportBody(await S.decodeLink(code)) + '<p class="small muted" style="margin-top:20px">Read-only. Sent from Momentum.</p>'; }
    catch (e) { $('#app').innerHTML = '<p style="padding-top:40px">This link is incomplete or damaged. Ask for it again.</p>'; }
  }
  // A tapped plan link: take the plan out of the address so a reload doesn't ask again.
  async function planFromAddress() {
    const hash = root.location.hash;
    if (!hash.startsWith('#p=')) return;
    view.planLink = root.location.href;
    if (root.history && root.history.replaceState) root.history.replaceState(null, '', root.location.pathname + root.location.search);
    await openPlan(hash, true);
  }
  async function start() {
    const hash = root.location.hash;
    if (hash.startsWith('#r=')) return showReport(hash.slice(3));
    doc.addEventListener('click', onClick);
    doc.addEventListener('input', onInput);
    doc.addEventListener('change', onChange);
    doc.addEventListener('toggle', (e) => { const k = e.target.dataset && e.target.dataset.d; if (k) { if (e.target.open) view.details.add(k); else view.details.delete(k); } }, true);
    // Number pads have no Return key: Enter or Done just closes the keyboard.
    doc.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.matches && e.target.matches('input')) e.target.blur();
      else if (e.key === 'Escape' && $('#layer').innerHTML) { if ($('.player')) closePlayer(); else close(); }
    });
    // the page leaves as much room at the bottom as the thumb bar takes
    if (root.ResizeObserver) new root.ResizeObserver(() => doc.body.style.setProperty('--dock', $('#dock').offsetHeight + 'px')).observe($('#dock'));
    let opener = null;
    doc.addEventListener('focusin', (e) => { if (e.target.closest && e.target.closest('#app, #act, #tabs') && e.target.matches('button')) opener = e.target; });
    if (root.MutationObserver) new root.MutationObserver(() => {
      const open = !!$('#layer').firstChild;
      for (const id of ['#app', '#tabs', '#dock']) $(id).toggleAttribute('inert', open);
      if (open) {
        const b = $('#layer [data-a=close]') || $('#layer button');
        if (b && !$('#layer').contains(doc.activeElement)) b.focus({ preventScroll: true });
      } else if (opener && (doc.activeElement === doc.body || !doc.activeElement)) {
        // the screen may have been redrawn since: find the same button again
        const same = opener.isConnected ? opener : [...doc.querySelectorAll('#app button, #act button, #tabs button')].find((x) => x.outerHTML === opener.outerHTML);
        if (same) same.focus({ preventScroll: true });
      }
    }).observe($('#layer'), { childList: true });
    // the keyboard covers the bottom of the page: --kb is how much, so dialogs and the thumb bar sit above it
    const vv = root.visualViewport;
    if (vv) {
      const kb = () => doc.documentElement.style.setProperty('--kb', Math.max(0, Math.round(root.innerHeight - vv.height - vv.offsetTop)) + 'px');
      vv.addEventListener('resize', kb); vv.addEventListener('scroll', kb);
    }
    // tapping the thumb bar keeps the keyboard until the tap has landed, so the button doesn't move away from the finger
    $('#dock').addEventListener('mousedown', (e) => e.preventDefault());
    $('#dock').addEventListener('click', () => { const a = doc.activeElement; if (a && a.matches && a.matches('input, textarea')) a.blur(); });
    // the tab bar steps out of the way of the keyboard
    const typing = (e) => !!(e.target.matches && e.target.matches('input:not([type=checkbox]), textarea'));
    doc.addEventListener('focusin', (e) => { if (typing(e)) doc.body.classList.add('typing'); });
    doc.addEventListener('focusout', (e) => { if (typing(e)) doc.body.classList.remove('typing'); });
    doc.addEventListener('focusin', (e) => { if (e.target.matches && e.target.matches('input[inputmode]') && e.target.select) e.target.select(); });
    for (const name of ['online', 'offline']) root.addEventListener(name, () => { if (!catalogue && db.blocks.length) render(); });
    if (root.matchMedia) { const mq = root.matchMedia('(min-width: 900px)'); if (mq.addEventListener) mq.addEventListener('change', () => render()); }
    root.addEventListener('pagehide', () => { if (saveTimer) flush(); });
    doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'hidden' && saveTimer) flush(); });
    try {
      const saved = await Store.load();
      if (saved) db = D.normalise(saved);
    } catch (e) { view.unreadable = true; }
    try { videos = await Store.videos(); } catch (e) { videos = []; }
    try { setCatalogue(await Store.getArt('catalogue')); } catch (e) { setCatalogue(null); }
    closeStale();
    if (db.blocks.length) jumpToNext();
    render();
    await planFromAddress();
    root.addEventListener('hashchange', planFromAddress);
    if ('serviceWorker' in root.navigator && /^https?:$/.test(root.location.protocol)) root.navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  MT.ui = { openPlan, start, state: () => db, videos: () => videos, catalogue: () => catalogue, downloading: () => downloading, stop: () => root.clearInterval(restTick), flush };
  MT.ready = start();
})(typeof globalThis !== 'undefined' ? globalThis : this);
