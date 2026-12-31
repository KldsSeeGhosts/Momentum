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
      plates: {}
    },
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
  D.mergeOld = function (db, old) {
    const ids = new Set(E.timeline(db).map((r) => r.item.id));
    let logs = 0, missed = 0, links = 0;
    for (const [id, l] of Object.entries(old.logs || {})) {
      if (!ids.has(id)) { missed++; continue; }
      const cur = db.logs[id] || {};
      const next = Object.assign({}, cur);
      if (l.actual !== undefined) next.load = String(l.actual);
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
