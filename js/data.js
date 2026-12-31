/* Data shapes and the ways plans and logs get in: blank state, starter block,
   backup files, the previous app's backup, rows pasted from a spreadsheet,
   and workouts coming back from Apple Health through a Shortcut. */
(function (root) {
  'use strict';
  const MT = root.MT || (root.MT = {});
  const E = MT.engine;
  const D = {};

  D.blank = () => ({
    app: 'momentum', version: 1,
    profile: { name: '', units: 'lb', bodyweight: '' },
    settings: {
      restSec: 150, autoRest: true, sound: true,
      bumps: { squat: 2, bench: 1, deadlift: 1.5 },
      plates: {},
      show: '', restDays: [], step: { lb: 5, kg: 2.5 }
    },
    rest: [],
    loader: { sys: '', bar: 0, collars: false, off: { kg: [], lb: [] }, target: '', unit: '', pct: 100, stack: [] },
    maxes: {}, goals: {},
    blocks: [], currentBlockId: null,
    logs: {}, sessions: {}, health: [],
    ui: { week: 0, day: 0 }, lastBackup: null
  });

  // Fill in anything a file doesn't carry, and refuse things that aren't ours.
  D.normalise = function (raw) {
    if (!raw || typeof raw !== 'object' || raw.app !== 'momentum' || !Array.isArray(raw.blocks)) {
      throw new Error("That isn't a Momentum data file.");
    }
    const b = D.blank();
    const db = Object.assign(b, raw);
    db.profile = Object.assign(D.blank().profile, raw.profile);
    db.settings = Object.assign(D.blank().settings, raw.settings);
    for (const k of ['maxes', 'goals', 'logs', 'sessions']) db[k] = raw[k] && typeof raw[k] === 'object' ? raw[k] : {};
    db.health = Array.isArray(raw.health) ? raw.health : [];
    db.ui = Object.assign({ week: 0, day: 0 }, raw.ui);
    D.tidy(db);
    db.blocks.forEach((bl) => {
      bl.id = String(bl.id || E.uid('blk'));
      bl.name = String(bl.name || 'Block');
      bl.weeks = Array.isArray(bl.weeks) ? bl.weeks : [];
      bl.weeks.forEach((w) => {
        w.days = Array.isArray(w.days) ? w.days : [];
        w.days.forEach((day) => {
          day.id = String(day.id || E.uid('day'));
          day.items = Array.isArray(day.items) ? day.items : [];
          day.items.forEach((it) => {
            it.id = String(it.id || E.uid('ex')).replace(/[^A-Za-z0-9_.-]/g, '_');
            for (const f of ['name', 'sets', 'reps', 'rpe', 'load', 'note']) it[f] = String(it[f] == null ? '' : it[f]);
          });
          day.id = day.id.replace(/[^A-Za-z0-9_.-]/g, '_');
        });
      });
      bl.id = bl.id.replace(/[^A-Za-z0-9_.-]/g, '_');
    });
    if (!db.blocks.some((x) => x.id === db.currentBlockId)) db.currentBlockId = db.blocks.length ? db.blocks[db.blocks.length - 1].id : null;
    return db;
  };

  const unitOr = (v, other) => (v === 'kg' || v === 'lb' ? v : other);
  const nums = (list) => (Array.isArray(list) ? list.map(Number).filter((v) => v > 0 && v <= 100) : []);
  // Settings that end up on screen or in sums are held to what the app knows.
  D.tidy = function (db) {
    db.profile.units = unitOr(db.profile.units, 'lb');
    const s = db.settings, blank = D.blank();
    s.show = unitOr(s.show, '');
    s.restDays = Array.isArray(s.restDays) ? s.restDays.map(Number).filter((v) => Number.isInteger(v) && v >= 0 && v <= 6) : [];
    s.step = { lb: s.step && s.step.lb === 2.5 ? 2.5 : 5, kg: s.step && s.step.kg === 1.25 ? 1.25 : 2.5 };
    db.rest = Array.isArray(db.rest) ? db.rest.filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)).slice(-120) : [];
    const l = Object.assign(blank.loader, db.loader);
    l.sys = unitOr(l.sys, '');
    l.unit = unitOr(l.unit, '');
    l.bar = Number(l.bar) || 0;
    l.pct = Number(l.pct) > 0 && Number(l.pct) <= 100 ? Number(l.pct) : 100;
    l.target = Number(l.target) > 0 ? String(Number(l.target)) : '';
    l.off = { kg: nums(l.off && l.off.kg), lb: nums(l.off && l.off.lb) };
    l.stack = nums(l.stack).slice(0, 20);
    db.loader = l;
    return db;
  };

  /* ---------- A block sent by a coach, as a file or a link ---------- */
  D.PLAN_LIMIT = 500000;
  D.isPlan = (o) => !!(o && typeof o === 'object' && o.app === 'momentum-plan');
  const textOf = (v, max) => String(v === null || v === undefined ? '' : v).replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max || 200);
  // Checks a plan file and rebuilds it with the app's own ids. Throws with a plain reason.
  D.readPlan = function (raw) {
    if (!D.isPlan(raw) || !raw.block || !Array.isArray(raw.block.weeks)) throw new Error("That isn't a Momentum plan.");
    if (raw.version !== 1) throw new Error('This plan was made for a newer version of the app.');
    if (JSON.stringify(raw).length > D.PLAN_LIMIT) throw new Error('This plan is too big to open.');
    if (raw.units !== 'lb' && raw.units !== 'kg') throw new Error("This plan doesn't say whether it is in lb or kg.");
    const tooBig = () => { throw new Error('This plan has more weeks, days or lines than the app can hold.'); };
    if (raw.block.weeks.length > 12) tooBig();
    let lines = 0;
    const weeks = raw.block.weeks.map((w, wi) => {
      const days = w && Array.isArray(w.days) ? w.days : [];
      if (days.length > 14) tooBig();
      return {
        name: textOf(w && w.name) || `Week ${wi + 1}`,
        days: days.map((d, di) => {
          const items = d && Array.isArray(d.items) ? d.items : [];
          if (items.length > 40) tooBig();
          return {
            id: E.uid('day'), name: textOf(d && d.name) || `Day ${di + 1}`,
            items: items.filter((it) => it && textOf(it.name)).map((it) => {
              lines++;
              const item = { id: E.uid('ex'), name: textOf(it.name), sets: textOf(it.sets) || '1', reps: textOf(it.reps), rpe: textOf(it.rpe), load: textOf(it.load), note: textOf(it.note, 500) };
              if (['squat', 'bench', 'deadlift', 'accessory'].includes(it.lift)) item.lift = it.lift;
              return item;
            })
          };
        }).filter((d) => d.items.length)
      };
    }).filter((w) => w.days.length);
    if (!lines) throw new Error('This plan has no exercises in it.');
    return {
      units: raw.units, from: textOf(raw.from, 60), for: textOf(raw.for, 60), lines,
      block: { id: E.uid('blk'), name: textOf(raw.block.name, 60) || "Coach's block", source: 'coach', bump: {}, weeks }
    };
  };
  const shape = (block, units, to) => JSON.stringify(block.weeks.map((w) => w.days.map((d) => d.items.map((i) => [i.name, i.sets, i.reps, i.rpe, E.convertText(i.load, units, to), i.note]))));
  D.sameName = (db, name) => db.blocks.find((b) => b.name.trim().toLowerCase() === name.trim().toLowerCase()) || null;
  D.alreadyHave = (db, plan) => db.blocks.some((b) => b.name.trim().toLowerCase() === plan.block.name.trim().toLowerCase() && shape(b, db.profile.units, db.profile.units) === shape(plan.block, plan.units, db.profile.units));

  // Adds a read plan. With replace, the block of the same name gives up its place,
  // and lines that match keep their ids, so logs and videos stay on them. If a
  // logged or filmed line has no match, the old block is kept as well.
  // used: ids of lines that have a video.
  D.addPlan = function (db, plan, replace, used) {
    const block = JSON.parse(JSON.stringify(plan.block));
    if (!db.blocks.length) { db.profile.units = plan.units; if (!db.profile.name) db.profile.name = plan.for; }
    block.weeks.forEach((w) => w.days.forEach((d) => d.items.forEach((it) => { it.load = E.convertText(it.load, plan.units, db.profile.units); })));
    const old = replace ? D.sameName(db, block.name) : null;
    let kept = false;
    if (old) {
      const at = db.blocks.indexOf(old);
      const keyed = (b) => {
        const map = new Map();
        b.weeks.forEach((w, wi) => w.days.forEach((d, di) => {
          const seen = {};
          d.items.forEach((it) => { const n = E.nameKey(it.name); seen[n] = (seen[n] || 0) + 1; map.set(`${wi}|${di}|${n}|${seen[n]}`, it); });
        }));
        return map;
      };
      const before = keyed(old), after = keyed(block);
      const worth = (id) => { const l = db.logs[id]; return (l && Object.values(l).some((v) => (Array.isArray(v) ? v.some(Boolean) : !!v))) || (used || []).includes(id); };
      kept = [...before].some(([k, it]) => worth(it.id) && !after.has(k));
      if (kept) { old.name = `${old.name} (old)`; db.blocks.splice(at + 1, 0, block); }
      else {
        for (const [k, it] of after) if (before.has(k)) it.id = before.get(k).id;
        for (const [k, it] of before) if (!after.has(k)) delete db.logs[it.id];
        db.blocks.splice(at, 1, block);
      }
    } else {
      if (D.sameName(db, block.name)) { let n = 2; while (D.sameName(db, `${block.name} (${n})`)) n++; block.name = `${block.name} (${n})`; }
      db.blocks.push(block);
    }
    db.currentBlockId = block.id;
    return { block, kept };
  };

  /* ---------- A starting block for someone with no plan yet ---------- */
  D.starter = function (daysPerWeek) {
    const line = (name, sets, reps, rpe) => ({ id: E.uid('ex'), name, sets: String(sets), reps: String(reps), rpe: String(rpe), load: '', note: '' });
    const waves = [{ top: '6.5', back: '6', acc: '7-8' }, { top: '7', back: '6.5', acc: '8-9' }, { top: '8', back: '7', acc: '8-9' }, { top: '8.5', back: '7', acc: '7-8' }];
    const plans = {
      3: [
        ['Day 1 · Squat', (w) => [line('Comp Squat', 1, 3, w.top), line('Comp Squat', 3, 5, w.back), line('Comp Bench Press', 3, 5, w.back), line('Leg Extensions', 2, '10-12', w.acc), line('Hamstring Curl', 2, '10-12', w.acc)]],
        ['Day 2 · Bench', (w) => [line('Comp Bench Press', 1, 3, w.top), line('Comp Bench Press', 3, 4, w.back), line('Lat Pulldown', 3, '8-10', w.acc), line('Dumbbell Lateral Raise', 3, '10-12', w.acc), line('Arms', 3, '8-10', w.acc)]],
        ['Day 3 · Deadlift', (w) => [line('Comp Deadlift', 1, 3, w.top), line('Comp Deadlift', 3, 4, w.back), line('Tempo Bench Press', 3, 4, w.back), line('Cable Row', 3, '8-10', w.acc), line('Standing Calf Raise', 2, '10-12', w.acc)]]
      ]
    };
    plans[4] = plans[3].concat([['Day 4 · Volume', (w) => [line('Tempo Squat', 3, 4, w.back), line('Close-Grip Bench Press', 3, 6, w.back), line('Dumbbell RDL', 3, '8-10', w.acc), line('Chest Supported Row', 3, '8-10', w.acc)]]]);
    const plan = plans[daysPerWeek] || plans[3];
    return {
      id: E.uid('blk'), name: 'Starter block', source: 'starter', bump: {},
      weeks: waves.map((w, i) => ({ name: `Week ${i + 1}`, days: plan.map(([name, make]) => ({ id: E.uid('day'), name, items: make(w) })) }))
    };
  };

  /* ---------- Previous app's "Copy JSON" backup ---------- */
  D.isOldBackup = (o) => !!(o && typeof o === 'object' && !o.app && o.logs && o.e1rms);
  // Its logs are keyed by the same line ids the data file keeps, so they drop straight in.
  // The updated version of that app can switch to kg, keeps a weight per set, a
  // plate setup and rest days. All of those come across.
  D.mergeOld = function (db, old) {
    const ids = new Set(E.timeline(db).map((r) => r.item.id));
    const own = db.profile.units;
    let logs = 0, missed = 0, links = 0;
    for (const [id, l] of Object.entries(old.logs || {})) {
      if (!ids.has(id)) { missed++; continue; }
      const cur = db.logs[id] || {};
      const next = Object.assign({}, cur);
      const unit = unitOr(l.unit, 'lb');
      // That app rounded kg to 1.25. If that is all that differs, keep the exact number.
      const sameAsHeld = unit === 'kg' && own === 'lb' && !cur.unit && /^[\d.]+$/.test(cur.load || '') && Math.round((Number(cur.load) * 0.45359237) / 1.25) * 1.25 === Number(l.actual);
      if (l.actual !== undefined && !sameAsHeld) {
        next.load = String(l.actual);
        delete next.w;
        if (unit === own) delete next.unit; else next.unit = unit;
        if (Array.isArray(l.setsWeights) && new Set(l.setsWeights.map(String).filter(Boolean)).size > 1) next.w = l.setsWeights.map(String);
      }
      if (l.rpe) next.rpe = String(l.rpe);
      if (l.feel) next.feel = String(l.feel);
      if (l.note) next.cue = String(l.note);
      if (l.videoUrl) next.link = String(l.videoUrl);
      if (Array.isArray(l.setsReps) && l.setsReps.some(Boolean)) next.reps = l.setsReps.map(String);
      if (Array.isArray(l.setsDone)) next.sets = l.setsDone.map(Boolean);
      if (l.done !== undefined) next.done = !!l.done;
      db.logs[id] = next; logs++;
    }
    for (const v of old.customVideos || []) {
      db.extraLinks = db.extraLinks || [];
      if (db.extraLinks.some((x) => x.id === v.id)) continue;
      db.extraLinks.push({ id: String(v.id), title: String(v.title || 'Lift'), lift: String(v.category || 'accessory'), link: String(v.videoUrl || ''), cue: String(v.note || ''), feel: String(v.feel || ''), date: String(v.subtitle || '') });
      links++;
    }
    if (unitOr(old.unit, '') && old.unit !== own) db.settings.show = old.unit;
    D.tidy(db);
    if (old.plateSystem === 'kg' || old.plateSystem === 'lb') {
      const off = { kg: [], lb: [] };
      for (const key of Array.isArray(old.plateDisabled) ? old.plateDisabled : []) { const [sys, w] = String(key).split(':'); if (off[sys] && Number(w) > 0) off[sys].push(Number(w)); }
      Object.assign(db.loader, { sys: old.plateSystem, bar: Number(old.plateBarWeight) || 0, collars: !!old.plateCollars, off });
    }
    if (Array.isArray(old.restDaysLogged)) {
      // Wednesday and Sunday were that app's fixed rest days.
      if (!db.settings.restDays.length) db.settings.restDays = [0, 3];
      db.rest = [...new Set(db.rest.concat(old.restDaysLogged.map(String)))].sort();
    }
    D.tidy(db);
    return { logs, missed, links };
  };

  /* ---------- Rows pasted from the coach's spreadsheet (or a CSV) ---------- */
  function cells(text) {
    const delim = text.includes('\t') ? '\t' : ',';
    const rows = [];
    let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') q = false;
        else cell += c;
      } else if (c === '"' && cell === '') q = true;
      else if (c === delim) { row.push(cell.trim()); cell = ''; }
      else if (c === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    row.push(cell.trim()); rows.push(row);
    return rows.filter((r) => r.some(Boolean));
  }
  const HEADS = {
    week: /^week/i, day: /^day/i, name: /^(exercise|movement|lift)/i, sets: /^sets?$/i, reps: /^reps?$/i,
    rpe: /^(rpe|intensity)/i, load: /^(load|range|weight|lbs?|kg|prescribed|target)/i, actual: /^(actual|done|lifted|result)/i, note: /^(notes?|comments?|cues?)/i
  };
  // Returns { block, logs, lines, skipped }
  D.fromSheet = function (text, blockName) {
    const rows = cells(String(text || ''));
    let map = null;
    const head = rows.findIndex((r) => r.some((c) => HEADS.name.test(c)) && r.some((c) => HEADS.sets.test(c) || HEADS.reps.test(c)));
    if (head >= 0) {
      map = {};
      rows[head].forEach((c, i) => { for (const [k, re] of Object.entries(HEADS)) if (map[k] === undefined && re.test(c)) { map[k] = i; break; } });
    }
    if (!map) map = { name: 0, sets: 1, reps: 2, rpe: 3, load: 4, actual: 5, note: 6 };
    const weeks = [];
    const logs = {};
    let week = null, day = null, lines = 0, skipped = 0;
    const getWeek = (label) => {
      const n = String(label).match(/\d+/);
      const name = n ? `Week ${n[0]}` : String(label);
      let w = weeks.find((x) => x.name === name);
      if (!w) { w = { name, days: [] }; weeks.push(w); }
      return w;
    };
    const getDay = (w, name) => {
      let d = w.days.find((x) => x.name.toLowerCase() === name.toLowerCase());
      if (!d) { d = { id: E.uid('day'), name, items: [] }; w.days.push(d); }
      return d;
    };
    rows.forEach((r, i) => {
      if (i === head) return;
      const filled = r.filter(Boolean);
      const first = filled[0] || '';
      if (filled.length <= 2 && /^week\s*\d+/i.test(first)) { week = getWeek(first); day = null; if (filled[1]) day = getDay(week, filled[1]); return; }
      if (filled.length <= 2 && /^(day\s*\d+|(mon|tues?|wed(nes)?|thu(rs)?|fri|sat(ur)?|sun)(day)?\b)/i.test(first)) {
        week = week || getWeek('1'); day = getDay(week, filled.join(' ')); return;
      }
      const get = (k) => (map[k] === undefined ? '' : r[map[k]] || '');
      if (get('week')) { const w = getWeek(get('week')); if (w !== week) { week = w; day = null; } }
      if (get('day')) { week = week || getWeek('1'); day = getDay(week, /^\d+$/.test(get('day')) ? `Day ${get('day')}` : get('day')); }
      const name = get('name');
      if (!name || (!get('sets') && !get('reps'))) { skipped++; return; }
      week = week || getWeek('1');
      day = day || getDay(week, 'Day 1');
      const item = { id: E.uid('ex'), name, sets: get('sets') || '1', reps: get('reps'), rpe: get('rpe'), load: get('load'), note: get('note') };
      day.items.push(item);
      if (get('actual')) logs[item.id] = { load: get('actual'), done: true };
      lines++;
    });
    const block = { id: E.uid('blk'), name: blockName || 'Coach block', source: 'coach', bump: {}, weeks: weeks.filter((w) => w.days.some((d) => d.items.length)) };
    block.weeks.forEach((w) => { w.days = w.days.filter((d) => d.items.length); });
    return { block, logs, lines, skipped };
  };

  /* ---------- Workouts copied from Apple Health by a Shortcut ---------- */
  D.parseDuration = function (s) {
    const t = String(s || '').trim();
    if (/^\d+(:\d+){1,2}$/.test(t)) {
      const p = t.split(':').map(Number);
      return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1];
    }
    const h = t.match(/(\d+(?:\.\d+)?)\s*h/i), m = t.match(/(\d+(?:\.\d+)?)\s*m(?!s)/i), sec = t.match(/(\d+)\s*s(ec)?\b/i);
    if (h || m || sec) return Math.round((h ? +h[1] * 3600 : 0) + (m ? +m[1] * 60 : 0) + (sec ? +sec[1] : 0));
    const n = parseFloat(t);
    if (!n) return 0;
    return Math.round(n > 600 ? n : n * 60); // bare number: seconds if large, else minutes
  };
  // One workout per line:  start | type | duration | active calories | average heart rate
  D.parseHealth = function (text) {
    const out = [];
    String(text || '').split(/\r?\n/).forEach((lineText) => {
      const p = lineText.split('|').map((x) => x.trim());
      if (p.length < 2) return;
      const start = Date.parse(p[0].replace(/\u202f/g, ' ').replace(/ at /i, ' '));
      if (!start) return;
      const num = (v) => { const n = parseFloat(String(v || '').replace(/,/g, '')); return Number.isFinite(n) && n > 0 ? Math.round(n) : null; };
      out.push({ start: new Date(start).toISOString(), type: (p[1] || 'Workout').slice(0, 60), seconds: D.parseDuration(p[2]), kcal: num(p[3]), bpm: num(p[4]) });
    });
    return out;
  };
  D.mergeHealth = function (db, list) {
    let added = 0;
    for (const w of list) {
      const i = db.health.findIndex((x) => x.start === w.start);
      if (i >= 0) db.health[i] = w; else { db.health.push(w); added++; }
    }
    db.health.sort((a, b) => a.start.localeCompare(b.start));
    return added;
  };
  D.dayKey = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  D.healthFor = (db, iso) => (iso ? db.health.filter((w) => D.dayKey(w.start) === D.dayKey(iso)) : []);

  MT.data = D;
})(typeof globalThis !== 'undefined' ? globalThis : this);
