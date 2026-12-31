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
  const view = { tab: 'today', open: null, details: new Set(), filter: 'all', scope: 'day', withVideos: true, prepared: null, planBlock: null, lib: 'exercises', q: '', muscle: 'all', mine: true, pick: {}, weeks: null };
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
    return Store.save(db).catch(() => { if (!warned) { warned = true; toast('This browser is not keeping data. Back up before closing.'); } });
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
  const dayProgress = (day) => ({ done: day.items.filter((i) => E.isDone(db.logs[i.id])).length, total: day.items.length });
  const prescription = (it) => `${it.sets} × ${it.reps}${it.rpe ? ' @ RPE ' + it.rpe.replace(/\s*\(.*\)/, '') : ''}`;
  const titleCase = (s) => s[0].toUpperCase() + s.slice(1);

  /* ---------- weights in the unit on screen ---------- */
  const su = () => E.showUnit(db);
  const dw = (w) => E.disp(db, w); // plan units -> screen
  const planText = (text) => E.convertText(text, db.profile.units, su());
  const logText = (l) => E.convertText((l && l.load) || '', (l && l.unit) || db.profile.units, su());
  const setText = (l, s) => E.convertText((l.w && l.w[s]) || '', l.unit || db.profile.units, su());
  const numberOnly = (text) => /^\s*\d+(\.\d+)?\s*$/.test(text);
  const topOf = (text) => E.parseActual(text, su()).top;
  const round2 = (v) => Math.round(v * 100) / 100;
  const inSteps = (cur, dir, step) => round2(Math.max(0, (dir > 0 ? Math.floor(cur / step + 1e-9) + 1 : Math.ceil(cur / step - 1e-9) - 1) * step));
  const weightStep = () => db.settings.step[su()];
  // Before a weight is changed, bring what the line already holds into the screen's unit.
  function adopt(l) {
    const own = db.profile.units, from = l.unit || own, to = su();
    if (from !== to) {
      if (l.load) l.load = E.convertText(l.load, from, to);
      if (l.w) l.w = l.w.map((x) => E.convertText(x, from, to));
    }
    if (to === own) delete l.unit; else l.unit = to;
    return l;
  }

  function jumpToNext() {
    const b = curBlock();
    if (!b) return;
    const n = E.nextSession(db, b.id);
    if (n) { db.ui.week = n.wi; db.ui.day = n.di; }
    view.open = null;
  }

  /* ---------- render ---------- */
  const TABS = [['today', 'Today'], ['plan', 'Plan'], ['plates', 'Plates'], ['library', 'Library'], ['progress', 'Progress'], ['coach', 'Coach']];
  function header(title, sub) {
    return `<header class="top"><div class="t"><h1>${esc(title)}</h1><p>${esc(sub || '')}</p></div><button class="units" data-a="units" aria-label="Weights are in ${su()}. Switch to ${su() === 'kg' ? 'lb' : 'kg'}">${['lb', 'kg'].map((u) => `<span class="${su() === u ? 'on' : ''}">${u.toUpperCase()}</span>`).join('')}</button><button class="iconbtn" data-a="settings" aria-label="Settings">${icon('gear')}</button></header>`;
  }
  function render() {
    const app = $('#app');
    idx = E.index(db);
    const has = db.blocks.length && curBlock() && curBlock().weeks.length;
    $('#tabs').hidden = !has;
    if (!has) { app.innerHTML = welcome(); return; }
    $('#tabs div').innerHTML = TABS.map(([id, label]) => `<button data-a="tab" data-tab="${id}" class="${view.tab === id ? 'on' : ''}">${icon(id)}<span>${label}</span></button>`).join('');
    const screens = { today: todayView, plan: planView, plates: platesView, progress: progressView, library: libraryView, coach: coachView };
    app.innerHTML = (screens[view.tab] || todayView)();
    hydrate(app);
  }

  /* ---------- welcome ---------- */
  const isIos = () => /iphone|ipad|ipod/i.test(root.navigator.userAgent);
  const standalone = () => root.navigator.standalone || (root.matchMedia && root.matchMedia('(display-mode: standalone)').matches);
  function welcome() {
    return `<div class="welcome stack">
      <div><h1 style="font-size:40px;font-weight:900;letter-spacing:-.03em">Momentum</h1><p class="muted">Your plan, your lifts, your videos. All of it stays on this phone.</p></div>
      ${isIos() && !standalone() ? '<div class="card hero"><span class="eyebrow">Do this first</span><p class="small" style="margin-top:6px">Tap <b>Share</b>, then <b>Add to Home Screen</b>, and open Momentum from there. Safari and the Home Screen app keep separate data, so set up inside the app.</p></div>' : ''}
      <button class="btn primary" data-a="restore">Load my data or backup file</button>
      <button class="btn" data-a="open-plan">Open a plan from my coach</button>
      <button class="btn" data-a="paste-sheet">Paste my coach's spreadsheet</button>
      <button class="btn" data-a="starter">Start from a basic 4-week block</button>
      <p class="small muted">Nothing is uploaded. There is no account.</p>
    </div>`;
  }

  /* ---------- today ---------- */
  function todayView() {
    const block = curBlock(), week = curWeek(), day = curDay();
    if (!day) return header('Today', block.name) + '<div class="card">This week has no days yet. Add one in Plan.</div>';
    const prog = dayProgress(day);
    let setsDone = 0, setsAll = 0;
    day.items.forEach((it) => { const n = E.parseSets(it.sets).min; const l = db.logs[it.id] || {}; setsAll += n; setsDone += Math.min(n, l.sets ? l.sets.filter(Boolean).length : l.done ? n : 0); });
    const pct = setsAll ? Math.round((setsDone / setsAll) * 100) : 0;
    const counts = {};
    day.items.forEach((it) => E.muscles(it.name).forEach((m, i) => { counts[m] = (counts[m] || 0) + (i ? 0.6 : 1); }));
    const top = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    const target = new Set(top);
    const rec = E.recovery(db);
    const MN = { lowerback: 'Lower back' };
    const s = db.sessions[day.id] || {};
    const live = s.start && !s.end;
    const watch = D.healthFor(db, s.start);
    const open = day.items.some((i) => i.id === view.open) ? view.open : (day.items.find((i) => !(db.logs[i.id] || {}).done) || {}).id;
    if (view.open === null) view.open = open;

    const tiles = E.MAIN.map((l) => { const m = E.estimateMax(db, l, 'comp', undefined, idx); return `<button class="tile" data-a="tab" data-tab="progress"><span>${l}</span><b class="num">${m ? Math.round(dw(m.value)) : '—'}</b><span>est. ${su()}</span></button>`; }).join('');

    return header('Today', `${db.profile.name ? db.profile.name + ' · ' : ''}${block.name}`) + `<div class="stack">
      ${nudges()}
      <section class="card hero">
        <div class="row between"><span class="eyebrow">${esc(week.name)} · ${live ? 'In progress' : prog.done === prog.total ? 'Done' : 'Up next'}</span>${live ? `<span class="num" id="liveClock">${clock((Date.now() - Date.parse(s.start)) / 1000)}</span>` : s.seconds ? `<span class="tag">${clock(s.seconds)}</span>` : ''}</div>
        <h2 style="margin-top:4px">${esc(day.name)}</h2>
        <div class="row" style="margin-top:12px;gap:12px">
          <div class="maps">${A.svg('front', 'target', target, '')}${A.svg('back', 'target', target, '')}</div>
          <div class="grow"><div class="row wrap" style="gap:5px">${top.slice(0, 4).map((m) => `<span class="tag"><i class="dot" style="background:${A.recoveryColor(rec[m])}"></i>${esc(MN[m] || titleCase(m))}</span>`).join('')}</div>
          <p class="small muted" style="margin-top:8px">${day.items.length} exercises · ${setsAll} sets</p></div>
          <div class="ring" style="--p:${pct}"><i>${pct}%</i></div>
        </div>
        ${watch.length ? `<p class="small" style="margin-top:10px">⌚ ${watch.map(watchText).join(' · ')}</p>` : ''}
        <div style="margin-top:12px">${live ? '<button class="btn good" data-a="finish">Finish workout</button>' : `<button class="btn primary" data-a="start">${s.end ? 'Start again' : 'Start workout'}</button>`}</div>
      </section>
      ${weekStrip()}
      <div class="chips">${block.weeks.map((w, i) => `<button class="chip ${i === db.ui.week ? 'on' : ''}" data-a="week" data-i="${i}">${esc(w.name)}</button>`).join('')}</div>
      <div class="days">${week.days.map((d, i) => { const p = dayProgress(d); const all = p.total && p.done === p.total; return `<button class="day ${i === db.ui.day ? 'on' : ''} ${all ? 'done' : ''}" data-a="day" data-i="${i}"><b>${esc(shortDay(d.name))}</b><span>${all ? '✓' : p.done + '/' + p.total}</span></button>`; }).join('')}</div>
      ${catalogue ? '' : picturesCard()}
      ${day.items.map((it, i) => exerciseCard(it, i)).join('')}
      <div class="grid3">${tiles}</div>
    </div>`;
  }

  function nudges() {
    const out = [];
    let old = null;
    try { for (let i = 0; i < root.localStorage.length; i++) { const k = root.localStorage.key(i); if (/momentum_dual/.test(k)) old = k; } } catch (e) { /* blocked */ }
    if (old && !db.oldImported) out.push(`<div class="card"><p class="small">The previous version of this app has logs on this phone.</p><button class="btn sm" data-a="import-old" data-key="${esc(old)}" style="margin-top:8px">Bring them over</button></div>`);
    const logged = Object.values(db.logs).some((l) => l.at);
    if (logged && (!db.lastBackup || Date.now() - Date.parse(db.lastBackup) > 14 * 864e5)) out.push('<div class="card row"><p class="small grow">Your training only lives on this phone. Save a backup.</p><button class="btn sm" data-a="backup">Back up</button></div>');
    return out.join('');
  }

  const watchText = (w) => esc([w.type, clock(w.seconds), w.kcal && w.kcal + ' kcal', w.bpm && w.bpm + ' bpm'].filter(Boolean).join(', '));

  function setInfo(it) {
    const n = E.parseSets(it.sets), l = db.logs[it.id] || {};
    const count = Math.max(n.min, (l.sets || []).length, l.extra ? n.max : n.min);
    const done = Array.from({ length: count }, (_, i) => (l.sets ? !!l.sets[i] : !!l.done));
    return { n, l, count, done };
  }

  // Barbell lifts get a shortcut to the plate loader.
  const barbell = (it) => {
    const row = rowOf(it.id), n = it.name.toLowerCase();
    return !!(row && row.lift) || (/barbell|\brdl\b|romanian/.test(n) && !/\bdb\b|dbell|dumbbell|machine|cable|smith/.test(n));
  };

  function exerciseCard(it, i) {
    const t = E.target(db, it.id, idx);
    const { n, l, count, done } = setInfo(it);
    const isOpen = view.open === it.id;
    const allDone = done.every(Boolean);
    const logged = logText(l);
    const top = l.w ? topOf(logged) : null;
    const shown = l.load ? (top ? String(top) : logged) : t.label || (t.weight !== null ? String(dw(t.weight)) : '—');
    const what = l.load ? (!E.isDone(l) ? 'your pick' : logged.includes(',') ? 'top set' : 'lifted') : t.weight !== null ? 'target' : '';
    const head = `<button class="exhead" data-a="open" data-id="${it.id}" aria-expanded="${isOpen}">
      ${artFor(it).length && !allDone ? `<span class="mini"><img data-art="${esc(artFor(it)[0].thumb)}" alt=""><i>${i + 1}</i></span>` : `<span class="badge">${allDone ? icon('check', 18) : i + 1}</span>`}
      <span class="grow"><h3>${esc(it.name)}</h3><span class="small muted">${esc(prescription(it))}</span><span class="pips">${done.map((d) => `<i class="${d ? 'on' : ''}"></i>`).join('')}</span></span>
      <span class="target">${shown.length <= 7 ? `<b class="num">${esc(shown)}</b><small>${what}</small>` : '<small>logged</small>'}</span>
    </button>`;
    if (!isOpen) return `<article class="ex ${allDone ? 'done' : ''}" id="ex-${it.id}">${head}</article>`;

    const reps = E.parseReps(it.reps);
    const sets = Array.from({ length: count }, (_, s) => {
      const r = reps[Math.min(s, reps.length - 1)] || { min: null };
      const val = (l.reps || [])[s] || '';
      const w = t.sets[s] !== undefined && t.sets[s] !== null ? t.sets[s] : t.weight;
      const typed = l.w ? setText(l, s) : l.load && !l.auto && numberOnly(logged) ? logged.trim() : '';
      const goal = [r.seconds ? r.seconds + 's' : r.min === r.max ? r.min && r.min + ' reps' : r.min + '-' + r.max + ' reps', w !== null && dw(w) + ' ' + su()].filter(Boolean).join(' · ');
      return `<div class="setrow ${done[s] ? 'on' : ''}">
        <div class="sethead"><b class="small">Set ${s + 1}</b><span class="small muted grow">${esc(goal)}</span><button class="check" data-a="set" data-id="${it.id}" data-s="${s}" aria-pressed="${done[s]}" aria-label="Set ${s + 1} done">${icon('check')}</button></div>
        <div class="grid2">
          <div class="stepper"><button data-a="wt" data-id="${it.id}" data-s="${s}" data-d="-1" aria-label="Less weight, set ${s + 1}">−</button><input inputmode="decimal" data-f="wt" data-id="${it.id}" data-s="${s}" value="${esc(typed)}" placeholder="${w !== null ? dw(w) : su()}" aria-label="Weight in ${su()}, set ${s + 1}"><button data-a="wt" data-id="${it.id}" data-s="${s}" data-d="1" aria-label="More weight, set ${s + 1}">+</button></div>
          <div class="stepper"><button data-a="rep" data-id="${it.id}" data-s="${s}" data-d="-1" aria-label="One rep less">−</button><input inputmode="numeric" data-f="rep" data-id="${it.id}" data-s="${s}" value="${esc(val)}" placeholder="${esc(r.min || '')}" aria-label="Reps, set ${s + 1}"><button data-a="rep" data-id="${it.id}" data-s="${s}" data-d="1" aria-label="One rep more">+</button></div>
        </div>
      </div>`;
    }).join('');

    const mine = videos.filter((v) => v.itemId === it.id);
    const weeks = rowOf(it.id).block.weeks.length;
    return `<article class="ex open ${allDone ? 'done' : ''}" id="ex-${it.id}">${head}<div class="exbody">
      ${cardArt(it)}
      ${thisBlockPanel(it, t)}
      ${lastBlockPanel(it)}
      ${weeks > 1 || barbell(it) ? `<div class="row wrap">${barbell(it) ? `<button class="btn sm" data-a="to-plates" data-id="${it.id}">${icon('plates', 16)} Load the bar</button>` : ''}${weeks > 1 ? `<button class="btn sm" data-a="weeks" data-id="${it.id}" aria-expanded="${view.weeks === it.id}">All ${weeks} weeks ${view.weeks === it.id ? '▴' : '▾'}</button>` : ''}</div>` : ''}
      ${view.weeks === it.id ? weeksPanel(it) : ''}
      <div><div class="row between"><span class="lbl">Sets · weight (${su()}) and reps</span><button class="chip" data-a="step-size" aria-label="Change the weight step">±${weightStep()} ${su()}</button></div>${sets}${n.max > count ? `<button class="btn sm" data-a="extra" data-id="${it.id}" style="margin-top:8px">+ Optional set</button>` : ''}</div>
      <div class="load"><label class="lbl" for="load-${it.id}">Weight lifted, all sets (${su()})</label><div class="allwt"><button class="btn sm" data-a="all-wt" data-id="${it.id}" data-d="-1" aria-label="Less on every set">−${weightStep()}</button><input id="load-${it.id}" data-f="load" data-id="${it.id}" value="${esc(logged)}" placeholder="${t.weight !== null ? dw(t.weight) : 'what you used'}"><button class="btn sm" data-a="all-wt" data-id="${it.id}" data-d="1" aria-label="More on every set">+${weightStep()}</button></div></div>
      <div><span class="lbl">RPE <span style="text-transform:none;letter-spacing:0">(leave empty if it went as planned)</span></span><div class="rpes">${['6', '6.5', '7', '7.5', '8', '8.5', '9', '9.5', '10'].map((v) => `<button class="chip red ${l.rpe === v ? 'on' : ''}" data-a="rpe" data-id="${it.id}" data-v="${v}">${v}</button>`).join('')}</div></div>
      <div class="grid3">${['Fast', 'On target', 'Grinder'].map((v) => `<button class="chip red ${l.feel === v ? 'on' : ''}" data-a="feel" data-id="${it.id}" data-v="${v}">${v}</button>`).join('')}</div>
      <div class="grid2"><button class="btn" data-a="film" data-id="${it.id}">${icon('camera', 18)} Film set</button><button class="btn" data-a="pick" data-id="${it.id}">${icon('photo', 18)} Add video</button></div>
      ${mine.length ? `<div class="thumbs">${mine.map(thumb).join('')}</div>` : ''}
      <textarea rows="2" data-f="cue" data-id="${it.id}" placeholder="My cues for next time" aria-label="My cues">${esc(l.cue || '')}</textarea>
      ${l.link ? `<p class="small"><a href="${/^https?:\/\//i.test(l.link) ? esc(l.link) : '#'}" target="_blank" rel="noopener noreferrer">Saved video link</a></p>` : ''}
    </div></article>`;
  }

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
      return `<label class="wk ${wi === cur ? 'on' : ''}"><b>W${wi + 1}${E.isDone(db.logs[r.item.id]) ? ' ✓' : ''}</b><input inputmode="decimal" data-f="wk" data-id="${r.item.id}" value="${esc(logText(db.logs[r.item.id]))}" placeholder="${t.weight !== null ? dw(t.weight) : ''}" aria-label="Week ${wi + 1} weight"><span>${esc(r.item.load ? planText(r.item.load) : r.item.rpe ? '@' + r.item.rpe : '')}</span></label>`;
    }).join('');
    return `<div class="panel weeks"><div class="row between"><span class="eyebrow">Weights by week (${su()})</span><button class="btn sm" data-a="fill-weeks" data-id="${it.id}">+${weekStepSize()} ${su()} a week</button></div>
      <div class="weekgrid">${cells}</div>
      <p class="small muted">A weight set here shows on that week. It counts once you tick the sets.</p></div>`;
  }

  // This month: the coach's numbers and notes, and the target worked out from them.
  function thisBlockPanel(it, t) {
    const key = 'why-' + it.id;
    return `<div class="panel now">
      <span class="eyebrow">This block · ${esc(curBlock().name)}</span>
      <div class="row between" style="margin-top:6px"><div class="grow">
        <div class="row wrap"><span class="tag">${esc(it.sets)} × ${esc(it.reps)}</span>${it.rpe ? `<span class="tag rpe">RPE ${esc(it.rpe.replace(/\s*\(.*\)/, ''))}</span>` : ''}${it.load ? `<span class="tag">Coach: ${esc(planText(it.load))}</span>` : ''}</div>
      </div>${t.weight !== null ? `<div class="target"><b class="num">${esc(t.label || dw(t.weight))}</b><small>target ${su()}</small></div>` : ''}</div>
      ${/amrap/i.test(it.rpe) ? `<p class="small" style="margin-top:6px">${esc((it.rpe.match(/\((.*)\)/) || [])[1] || '')}</p>` : ''}
      ${it.note ? `<p class="note"><b>Coach's note:</b> ${esc(it.note)}</p>` : ''}
      <details data-d="${key}" ${view.details.has(key) ? 'open' : ''}><summary>Why this number</summary><ul>${t.why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></details>
    </div>`;
  }

  // Previous block, kept apart: its ranges, what was actually lifted, its notes.
  function lastBlockPanel(it) {
    const row = rowOf(it.id);
    if (!row || row.bi === 0) return '';
    const prevBlock = db.blocks[row.bi - 1];
    const same = E.lastBlockRow(row, idx);
    if (!same) return `<div class="panel prev"><span class="eyebrow">Last block · ${esc(prevBlock.name)}</span><p class="small muted" style="margin-top:5px">This exercise wasn't in it.</p></div>`;
    const line = (r) => {
      const l = db.logs[r.item.id];
      return `<div class="prevrow"><b>Wk ${r.wi + 1}</b><div>${esc(prescription(r.item))}${r.item.load ? ` · range <b>${esc(planText(r.item.load))}</b>` : ''}<br>Lifted: <b style="color:var(--text)">${esc(l && l.load ? logText(l) : 'not logged')}</b>${l && l.rpe ? ` at RPE ${esc(l.rpe)}` : ''}${r.item.note ? `<div class="note">${esc(r.item.note)}</div>` : ''}</div></div>`;
    };
    const all = idx.line.filter((r) => r.bi === row.bi - 1 && r.key === row.key && r.di === same.di && r.nth === same.nth);
    // every week's number at a glance
    const numbers = all.filter((r) => (db.logs[r.item.id] || {}).load).map((r) => `<span class="tag">W${r.wi + 1} <b>${esc(logText(db.logs[r.item.id]))}</b></span>`).join('');
    const key = 'prev-' + it.id;
    return `<div class="panel prev"><span class="eyebrow">Last block · ${esc(prevBlock.name)}</span>${line(same)}
      ${numbers && all.length > 1 ? `<div class="row wrap numbers">${numbers}</div>` : ''}
      ${all.length > 1 ? `<details data-d="${key}" ${view.details.has(key) ? 'open' : ''}><summary>All ${all.length} weeks</summary>${all.map(line).join('')}</details>` : ''}</div>`;
  }

  // Monday to Sunday: rest days, what's been trained, what the plan has left.
  function weekStrip() {
    const now = new Date();
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    const trained = new Set(Object.values(db.logs).filter((l) => l.at && E.isDone(l)).map((l) => E.dateKey(new Date(l.at))));
    const week = curWeek(), todayKey = E.dateKey(now);
    const cells = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      const short = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][d.getDay()];
      const planned = week.days.some((x) => new RegExp('\\b' + short, 'i').test(x.name));
      const kind = trained.has(E.dateKey(d)) ? 'done' : E.isRestDay(db, d) ? 'rest' : planned ? 'lift' : '';
      return `<div class="wd ${kind} ${E.dateKey(d) === todayKey ? 'today' : ''}"><b>${titleCase(short)}</b><span>${d.getDate()}</span><em>${{ done: 'Done', rest: 'Rest', lift: 'Lift' }[kind] || '·'}</em></div>`;
    }).join('');
    const marked = db.rest.includes(todayKey);
    return `<section class="card weekcard"><div class="row between"><span class="eyebrow">This week</span>${(db.settings.restDays || []).includes(now.getDay()) ? '<span class="tag">Rest day</span>' : `<button class="btn sm" data-a="rest-day" aria-pressed="${marked}">${marked ? 'Resting today ✓' : 'Rest today'}</button>`}</div><div class="weekstrip">${cells}</div></section>`;
  }

  const videoWeight = (v) => E.convertText(v.weight || '', v.unit || db.profile.units, su());
  const thumb = (v) => `<button class="thumb" data-a="watch" data-id="${esc(v.id)}" style="${v.thumb ? `background-image:url('${esc(v.thumb)}')` : ''}" aria-label="Play ${esc(v.label)}"><span class="play">${icon('play', 24)}</span><em>${esc([videoWeight(v), v.reps && '× ' + v.reps].filter(Boolean).join(' ') || v.label)}<br>${dateShort(v.created)}</em></button>`;

  /* ---------- plan ---------- */
  function planView() {
    const block = db.blocks.find((b) => b.id === view.planBlock) || curBlock();
    view.planBlock = block.id;
    const isCur = block.id === db.currentBlockId;
    return header('Plan', `${db.blocks.length} block${db.blocks.length > 1 ? 's' : ''}`) + `<div class="stack">
      <div class="grid2"><button class="btn primary" data-a="next-block">Plan next block</button><button class="btn" data-a="open-plan">Open a plan</button></div>
      <button class="btn" data-a="paste-sheet">Paste coach's spreadsheet</button>
      <div class="chips">${db.blocks.map((b) => `<button class="chip ${b.id === block.id ? 'on' : ''}" data-a="plan-block" data-id="${b.id}">${esc(b.name)}${b.id === db.currentBlockId ? ' ●' : ''}</button>`).join('')}</div>
      <div class="card row between wrap"><div class="grow"><h3>${esc(block.name)}</h3><span class="small muted">${isCur ? 'Current block' : block.source === 'coach' ? "From your coach" : 'Planned here'}</span></div>
        ${isCur ? '' : `<button class="btn sm" data-a="use-block" data-id="${block.id}">Make current</button>`}
        <button class="btn sm" data-a="rename-block" data-id="${block.id}">Rename</button>${db.blocks.length > 1 ? `<button class="btn sm danger" data-a="delete-block" data-id="${block.id}">Delete</button>` : ''}</div>
      ${block.weeks.map((w, wi) => {
        const key = `wk-${block.id}-${wi}`;
        const openWeek = view.details.has(key);
        return `<section class="card"><button class="li" data-a="toggle" data-key="${key}" style="padding:0" aria-expanded="${openWeek}"><h3 class="grow">${esc(w.name)}</h3><span class="small muted">${w.days.length} days ${openWeek ? '▴' : '▾'}</span></button>
          ${openWeek ? w.days.map((d, di) => `<div style="margin-top:14px"><div class="row between"><span class="eyebrow">${esc(d.name)}</span>${isCur ? `<button class="btn sm" data-a="go-day" data-w="${wi}" data-i="${di}">Open</button>` : ''}</div>
            <div class="list">${d.items.map((it) => { const t = E.target(db, it.id, idx); const l = db.logs[it.id]; return `<button class="li" data-a="edit" data-id="${it.id}"><span class="grow"><b class="small">${esc(it.name)}</b><br><span class="small muted">${esc(prescription(it))}${it.load ? ' · ' + esc(planText(it.load)) : ''}</span></span><span class="num">${l && l.load && logText(l).length <= 8 ? esc(logText(l)) + (E.isDone(l) ? ' ✓' : '') : t.weight !== null ? dw(t.weight) : ''}</span></button>`; }).join('')}</div>
            <button class="btn sm" data-a="add-line" data-day="${d.id}">+ Exercise</button></div>`).join('') + `<button class="btn sm" data-a="add-day" data-w="${wi}" style="margin-top:14px">+ Day</button>` : ''}
        </section>`;
      }).join('')}
    </div>`;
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
      return `<section class="card"><div class="row between"><div><span class="eyebrow">${lift}</span><div class="num" style="font-size:34px">${m ? Math.round(dw(m.value)) : '—'} <span class="small muted">${su()} est. max</span></div></div></div>
        ${spark(s.map((x) => x.est))}
        ${goal && m ? `<div class="bar" style="margin-top:8px"><i style="width:${Math.min(100, (m.value / goal) * 100)}%"></i></div><p class="small muted" style="margin-top:4px">${Math.round((m.value / goal) * 100)}% of your ${Math.round(dw(goal))} goal</p>` : ''}
        <p class="small muted" style="margin-top:4px">${m && m.source === 'log' ? `Best set of your last 4 weeks: ${dw(m.from.p.weight)} × ${m.from.p.reps} at RPE ${m.from.p.rpe}${m.from.p.explicit ? '' : ' (as planned)'}` : m ? 'From the max you entered' : 'Log a set to see this'}</p></section>`;
    }).join('');
    const rec = E.recovery(db);
    const none = new Set();
    const done = idx.line.filter((r) => E.isDone(db.logs[r.item.id]));
    const seen = new Map();
    done.forEach((r) => seen.set(r.day.id, r));
    const history = [...seen.values()].reverse();
    const limit = view.details.has('all-history') ? history.length : 8;
    return header('Progress', total ? `Total ${Math.round(dw(total))} ${su()}` : '') + `<div class="stack">
      ${cards}
      <section class="card"><h3>Max calculator</h3>
        <div class="grid3" style="margin-top:10px"><label><span class="lbl">Weight</span><input id="cw" inputmode="decimal" data-f="calc"></label><label><span class="lbl">Reps</span><input id="cr" inputmode="numeric" data-f="calc" value="1"></label><label><span class="lbl">RPE</span><select id="ce" data-f="calc">${['10', '9.5', '9', '8.5', '8', '7.5', '7', '6.5', '6'].map((v) => `<option ${v === '8' ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
        <p class="num" id="cout" style="font-size:28px;margin-top:8px;color:var(--good)">—</p>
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
    ? `<div class="card"><p class="small">Downloading pictures… <b id="dl">${downloading.total ? downloading.done + ' of ' + downloading.total : ''}</b></p></div>`
    : `<div class="card"><h3>See every movement</h3><p class="small muted">Free animated 3D pictures with the working muscles lit. Downloaded once to this phone, roughly 10 to 20 MB; after that they work with no signal.</p><button class="btn sm" data-a="get-pictures" style="margin-top:9px">Get the pictures</button></div>`);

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
    const seg = `<div class="grid2">${[['exercises', 'Exercises'], ['videos', `My videos (${videos.length})`]].map(([v, t]) => `<button class="chip red ${view.lib === v ? 'on' : ''}" data-a="lib" data-v="${v}">${t}</button>`).join('')}</div>`;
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
    return header('Coach', 'Nothing is sent until you tap send') + `<div class="stack">
      ${su() !== db.profile.units ? `<p class="small muted">Your coach sees weights in ${db.profile.units}, the units the plan is written in.</p>` : ''}
      <section class="card">
        <span class="eyebrow">What to send</span>
        <div class="grid3" style="margin-top:8px">${[['day', 'Session'], ['week', 'Week'], ['block', 'Block']].map(([v, t]) => `<button class="chip red ${view.scope === v ? 'on' : ''}" data-a="scope" data-v="${v}">${t}</button>`).join('')}</div>
        <p class="small muted" style="margin-top:8px">${esc(view.scope === 'block' ? r.block : view.scope === 'week' ? curWeek().name : curWeek().name + ' · ' + (day ? day.name : ''))}: ${lines} logged exercise${lines === 1 ? '' : 's'}. Change the day or week on Today.</p>
        <label class="row" style="margin-top:10px"><input type="checkbox" data-f="withVideos" ${view.withVideos ? 'checked' : ''}><span class="small">Include videos (${vids.length}, ${size(bytes)})</span></label>
        ${bytes > 25e6 ? '<p class="small" style="color:var(--amber);margin-top:6px">Too big for most email. Use AirDrop, a cloud drive, or WhatsApp as a document.</p>' : ''}
      </section>
      ${pre ? `<section class="card hero stack"><span class="eyebrow">Ready · ${esc(pre.zip.name)} · ${size(pre.zip.size)}</span>
          <button class="btn primary" data-a="send-zip">Send the package (.zip)</button>
          ${pre.videos.length ? `<button class="btn" data-a="send-videos">Send summary + ${pre.videos.length} video${pre.videos.length > 1 ? 's' : ''}</button>` : ''}
          <button class="btn" data-a="save-zip">Save the file instead</button></section>`
        : '<button class="btn primary" data-a="prepare">Build the coach package</button>'}
      <div class="grid2"><button class="btn" data-a="send-text">Send as message</button><button class="btn" data-a="preview">Preview</button></div>
      ${hosted ? '<button class="btn" data-a="send-link">Send a link (numbers only, no video)</button>' : '<p class="small muted">The share link works once the app is on a web address.</p>'}
      <section class="card"><h3>New block from your coach?</h3><p class="small muted">Copy the cells from the spreadsheet and paste them in.</p><button class="btn" data-a="paste-sheet" style="margin-top:10px">Paste coach's block</button></section>
    </div>`;
  }

  /* ---------- sheets ---------- */
  function sheet(title, body) {
    $('#layer').innerHTML = `<div class="sheetbg" data-a="bg"><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="row between"><h2>${esc(title)}</h2><button class="iconbtn" data-a="close" aria-label="Close">${icon('x')}</button></div>${body}</div></div>`;
  }
  let onClose = null;
  function close() {
    $('#layer').innerHTML = '';
    if (onClose) { onClose(); onClose = null; }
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
      rows.push(`<div class="li"><span class="grow"><b class="small">${esc(it.name)}</b><br><span class="small muted">${esc(prescription(it))}</span></span><span class="num">${t.weight !== null ? dw(t.weight) : '—'}</span></div>`);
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
        weight: l.load ? logText(l) : t && t.weight !== null ? String(dw(t.weight)) : '',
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
  function closePlayer() { $('#layer').innerHTML = ''; urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; }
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
  function drawRest() {
    const el = $('#rest');
    if (!restEnd) { el.hidden = true; return; }
    const left = (restEnd - Date.now()) / 1000;
    if (left <= 0) { restEnd = 0; el.hidden = true; beep(); toast('Rest is over'); return; }
    el.hidden = false;
    el.innerHTML = `<div class="grow"><span class="eyebrow">Rest</span><div class="num">${clock(Math.ceil(left))}</div></div><button class="btn sm" data-a="rest-add">+30s</button><button class="btn sm" data-a="rest-skip">Skip</button>`;
  }
  function startRest() { restEnd = Date.now() + db.settings.restSec * 1000; drawRest(); }
  restTick = root.setInterval(() => {
    drawRest();
    const c = $('#liveClock'), d = db.blocks.length && curDay();
    if (c && d && db.sessions[d.id]) c.textContent = clock((Date.now() - Date.parse(db.sessions[d.id].start)) / 1000);
  }, 500);

  /* ---------- actions ---------- */
  function ensureSession(dayId) {
    const s = db.sessions[dayId];
    if (!s) db.sessions[dayId] = { start: new Date().toISOString(), end: null, seconds: 0 };
  }
  function tickSet(id, s) {
    const row = rowOf(id), it = row.item;
    const { count, done } = setInfo(it);
    const l = logOf(id);
    l.sets = Array.from({ length: count }, (_, i) => done[i]);
    l.sets[s] = !l.sets[s];
    l.done = l.sets.every(Boolean);
    if (l.sets[s]) {
      const t = E.target(db, id, idx);
      const w = t.sets[s] !== undefined && t.sets[s] !== null ? t.sets[s] : t.weight;
      // Ticking a set means it was done as written, unless changed. A single weight
      // typed for the whole line stands as it is.
      if (w !== null && !(l.load && !l.auto && !l.w)) {
        adopt(l);
        l.w = Array.from({ length: count }, (_, i) => (l.w && l.w[i]) || '');
        if (l.auto === undefined) l.auto = true;
        // after the lifter changes a weight, the next sets start from theirs
        if (!l.w[s]) l.w[s] = (!l.auto && l.w.slice(0, s).filter(Boolean).pop()) || String(dw(w));
        l.load = E.combine(l.w);
      }
      const r = E.parseReps(it.reps)[Math.min(s, E.parseReps(it.reps).length - 1)];
      l.reps = l.reps || [];
      for (let i = 0; i < count; i++) l.reps[i] = l.reps[i] || '';
      if (!l.reps[s] && r && r.min) l.reps[s] = String(r.min);
      l.at = new Date().toISOString();
      ensureSession(row.day.id);
      unlockAudio();
      if (db.settings.autoRest) startRest();
      if (l.done) {
        const next = row.day.items.find((x) => !(db.logs[x.id] || {}).done);
        view.open = next ? next.id : id;
      }
    }
    view.prepared = null;
    save(); render();
    if (l.done && view.open !== id) { const el = doc.getElementById('ex-' + view.open); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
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
  const goalFor = (t, s) => { const w = t.sets[s] !== undefined && t.sets[s] !== null ? t.sets[s] : t.weight; return w === null ? null : dw(w); };
  const startWeight = () => (su() === 'kg' ? 20 : 45);
  function stepSet(id, s, dir) {
    const t = E.target(db, id, idx);
    const l = perSet(id);
    const from = parseFloat(l.w[s]) || goalFor(t, s) || startWeight();
    l.w[s] = String(inSteps(from, dir, weightStep()));
    settle(l); save(); render();
  }
  function stepAll(id, dir) {
    const t = E.target(db, id, idx);
    const l = adopt(logOf(id));
    if (l.w) {
      l.w = l.w.map((x, s) => String(inSteps(parseFloat(x) || goalFor(t, s) || startWeight(), dir, weightStep())));
      settle(l);
    } else {
      l.load = String(inSteps(topOf(l.load) || goalFor(t, 0) || startWeight(), dir, weightStep()));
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
    const target = (wi) => { const r = slots[wi]; if (!r) return null; const t = E.target(db, r.item.id, idx); return t.weight === null ? null : dw(t.weight); };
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
    const { l, done } = setInfo(it);
    const s = Math.max(0, done.indexOf(false));
    const typed = l.w ? parseFloat(setText(l, s)) : l.load && !l.auto && numberOnly(logText(l)) ? parseFloat(logText(l)) : null;
    return typed || goalFor(t, s);
  }
  function platesView() {
    const L = db.loader, o = loaderSet(), sys = o.sys;
    const stack = L.stack.filter((w) => PL.PLATES[sys].includes(w)).sort((a, b) => b - a);
    const total = PL.total(o, stack), both = PL.both(total, sys);
    const goal = goalWeight();
    const gap = goal === null ? 0 : Math.round((goal - total) * 10) / 10;
    const disc = (w) => `<i class="pl ${sys}${String(w).replace('.', '_')}">${w}</i>`;
    const counts = stack.reduce((m, w) => m.set(w, (m.get(w) || 0) + 1), new Map());
    const collar = o.collars ? '<i class="collar"></i>' : '';
    const today = (curDay() ? curDay().items : []).filter(barbell).map((it) => ({ it, w: nextWeight(it) })).filter((x) => x.w);
    return header('Plates', 'What goes on the bar') + `<div class="stack">
      <section class="card">
        <div class="grid2 totals"><div class="tile"><span>Kilograms</span><b class="num">${tenth(both.kg)}</b></div><div class="tile"><span>Pounds</span><b class="num">${tenth(both.lb)}</b></div></div>
        <div class="barbell" aria-hidden="true"><div>${collar}${[...stack].reverse().map(disc).join('')}<u></u><s>${o.bar} ${sys}</s><u></u>${stack.map(disc).join('')}${collar}</div></div>
        <p class="small muted" style="text-align:center">Each side: ${tenth(stack.reduce((a, b) => a + b, 0))} ${sys} · bar ${o.bar} ${sys}${o.collars ? ` · collars ${PL.COLLARS[sys]} ${sys}` : ''}</p>
        ${goal !== null && Math.abs(gap) >= 0.3 ? `<p class="small" style="text-align:center;color:var(--amber)">${gap > 0 ? `${gap} ${sys} under ${tenth(goal)}: these plates can't make it exactly.` : `The empty bar is already ${-gap} ${sys} over.`}</p>` : ''}
        ${stack.length ? `<div class="row wrap" style="justify-content:center;margin-top:8px">${[...counts].map(([w, c]) => `<button class="chip" data-a="plate-off-bar" data-w="${w}" aria-label="Take one ${w} off each side">${c} × ${w} ✕</button>`).join('')}<button class="chip" data-a="plate-clear">Clear</button></div>` : ''}
      </section>
      <section class="card stack">
        <div><span class="lbl">Load this weight</span><div class="loadrow"><input id="ptarget" data-f="ptarget" inputmode="decimal" value="${esc(L.target)}" placeholder="e.g. 225" aria-label="Weight to load"><select data-f="punit" aria-label="Unit">${['lb', 'kg'].map((u) => `<option ${(L.unit || su()) === u ? 'selected' : ''}>${u}</option>`).join('')}</select><button class="btn sm" data-a="plate-load">Load</button></div></div>
        ${today.length ? `<div class="chips">${today.map((x) => `<button class="chip" data-a="to-plates" data-id="${x.it.id}">${esc(x.it.name)} · ${x.w}</button>`).join('')}</div>` : ''}
        <div><span class="lbl">Warm-up</span><div class="chips">${[100, 90, 85, 80, 75, 70, 60].map((p) => `<button class="chip red ${L.pct === p ? 'on' : ''}" data-a="plate-pct" data-p="${p}">${p}%</button>`).join('')}</div></div>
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
    tab: (b) => { view.tab = b.dataset.tab; view.prepared = null; render(); root.scrollTo(0, 0); },
    week: (b) => { db.ui.week = +b.dataset.i; view.open = null; view.prepared = null; save(); render(); },
    day: (b) => { db.ui.day = +b.dataset.i; view.open = null; view.prepared = null; save(); render(); },
    open: (b) => { view.open = view.open === b.dataset.id ? '' : b.dataset.id; render(); },
    start: () => { const d = curDay(); db.sessions[d.id] = { start: new Date().toISOString(), end: null, seconds: 0 }; unlockAudio(); save(); render(); },
    finish: () => {
      const d = curDay(), s = db.sessions[d.id];
      s.end = new Date().toISOString(); s.seconds = Math.round((Date.parse(s.end) - Date.parse(s.start)) / 1000);
      restEnd = 0; drawRest(); save(); render();
      const p = dayProgress(d);
      sheet('Session done', `<div class="grid2"><div class="tile"><span>Time</span><b class="num">${clock(s.seconds)}</b></div><div class="tile"><span>Exercises</span><b class="num">${p.done}/${p.total}</b></div></div>
        <button class="btn primary" data-a="to-coach">Send to coach</button>
        <a class="btn" href="${esc(healthLink(s))}">Log to Apple Health</a>
        <p class="small muted">Needs the “Momentum Log” shortcut (Settings). Skip it if your Watch tracked this one.</p>
        <button class="btn" data-a="next-day">Next session</button>`);
    },
    'to-coach': () => { close(); view.tab = 'coach'; view.scope = 'day'; view.prepared = null; render(); },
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
    weeks: (b) => { view.weeks = view.weeks === b.dataset.id ? null : b.dataset.id; render(); },
    'fill-weeks': (b) => fillWeeks(b.dataset.id),
    'rest-day': () => { const k = E.dateKey(new Date()); db.rest = db.rest.includes(k) ? db.rest.filter((x) => x !== k) : db.rest.concat(k); save(); render(); },

    'to-plates': (b) => {
      const w = nextWeight(rowOf(b.dataset.id).item);
      const moving = view.tab !== 'plates';
      view.tab = 'plates';
      plates((L) => { if (w) { L.target = String(w); L.unit = su(); L.pct = 100; autoload(); } });
      if (moving) root.scrollTo(0, 0);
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
    extra: (b) => { const l = logOf(b.dataset.id); const info = setInfo(rowOf(b.dataset.id).item); l.extra = true; l.sets = Array.from({ length: info.n.max }, (_, i) => !!info.done[i]); l.done = false; save(); render(); },
    rep: (b) => {
      const id = b.dataset.id, s = +b.dataset.s, l = logOf(id);
      const r = E.parseReps(rowOf(id).item.reps);
      const base = (r[Math.min(s, r.length - 1)] || {}).min || 5;
      l.reps = l.reps || [];
      for (let i = 0; i < s; i++) l.reps[i] = l.reps[i] || '';
      l.reps[s] = String(Math.max(0, (l.reps[s] ? +l.reps[s] : base) + +b.dataset.d));
      save(); render();
    },
    rpe: (b) => { const l = logOf(b.dataset.id); l.rpe = l.rpe === b.dataset.v ? '' : b.dataset.v; save(); render(); },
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

    'plan-block': (b) => { view.planBlock = b.dataset.id; render(); },
    'use-block': (b) => { db.currentBlockId = b.dataset.id; jumpToNext(); save(); render(); },
    'rename-block': (b) => { const bl = db.blocks.find((x) => x.id === b.dataset.id); sheet('Rename block', `${field('Name', 'rname', bl.name)}<button class="btn primary" data-a="do-rename" data-id="${bl.id}">Save</button>`); },
    'do-rename': (b) => { const v = $('#rname').value.trim(); if (v) db.blocks.find((x) => x.id === b.dataset.id).name = v; close(); save(); render(); },
    'delete-block': (b) => { const bl = db.blocks.find((x) => x.id === b.dataset.id); ask(`Delete ${bl.name}?`, 'Its plan and logs are removed. Videos stay.', 'Delete', () => { E.timeline(db).filter((r) => r.block.id === bl.id).forEach((r) => delete db.logs[r.item.id]); db.blocks = db.blocks.filter((x) => x.id !== bl.id); if (db.currentBlockId === bl.id) db.currentBlockId = db.blocks[db.blocks.length - 1].id; view.planBlock = null; db.ui = { week: 0, day: 0 }; close(); save(); render(); }); },
    toggle: (b) => { const k = b.dataset.key; if (view.details.has(k)) view.details.delete(k); else view.details.add(k); render(); },
    'go-day': (b) => { db.ui.week = +b.dataset.w; db.ui.day = +b.dataset.i; view.tab = 'today'; view.open = null; render(); root.scrollTo(0, 0); },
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
  function onInput(e) {
    const el = e.target, f = el.dataset && el.dataset.f;
    if (!f) return;
    if (f === 'load') {
      const l = logOf(el.dataset.id); setWhole(l, el.value.trim()); save();
      doc.querySelectorAll(`input[data-f=wt][data-id="${el.dataset.id}"]`).forEach((x) => { x.value = numberOnly(l.load) ? l.load : ''; });
    } else if (f === 'wt') {
      const l = perSet(el.dataset.id); l.w[+el.dataset.s] = el.value.trim(); settle(l); save();
      const all = $('#load-' + el.dataset.id.replace(/\./g, '\\.')); if (all) all.value = l.load;
    } else if (f === 'wk') { setWhole(logOf(el.dataset.id), el.value.trim()); save(); }
    else if (f === 'ptarget') { db.loader.target = parseFloat(el.value) > 0 ? String(parseFloat(el.value)) : ''; save(); }
    else if (f === 'cue') { logOf(el.dataset.id).cue = el.value; save(); }
    else if (f === 'rep') { const l = logOf(el.dataset.id), s = +el.dataset.s; l.reps = l.reps || []; for (let i = 0; i < s; i++) l.reps[i] = l.reps[i] || ''; l.reps[s] = el.value.replace(/\D/g, '').slice(0, 2); save(); }
    else if (f === 'calc') {
      const w = parseFloat($('#cw').value), r = parseInt($('#cr').value, 10), p = parseFloat($('#ce').value);
      $('#cout').textContent = w > 0 && r > 0 && r <= 12 ? `${Math.round(E.e1rm(w, r, p))} ${su()} max` : '—';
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
    root.addEventListener('pagehide', () => { if (saveTimer) flush(); });
    doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'hidden' && saveTimer) flush(); });
    try {
      const saved = await Store.load();
      if (saved) db = D.normalise(saved);
    } catch (e) { toast('Saved data could not be read. Restore a backup.'); }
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
