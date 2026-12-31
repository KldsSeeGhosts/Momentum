/* Momentum engine: parsing the coach's shorthand, RPE math, estimated maxes,
   weight targets and next-block planning. No DOM, no storage. */
(function (root) {
  'use strict';
  const MT = root.MT || (root.MT = {});
  const E = {};
  const KG = 2.2046226218;
  const MAIN = ['squat', 'bench', 'deadlift'];
  E.MAIN = MAIN;

  /* ---------- RPE chart (same percentages the previous app used) ---------- */
  // Index 0 = 1 "effective rep" (reps + reps left in the tank), steps of 0.5.
  const CURVE = [1, .978, .955, .939, .922, .907, .892, .878, .863, .85, .837, .824, .811, .799,
    .786, .774, .762, .751, .739, .723, .707, .694, .68, .667, .653, .64, .626, .613];
  E.pct = function (reps, rpe) {
    const eff = Math.max(1, reps + (10 - rpe));
    const x = (eff - 1) * 2;
    const i = Math.floor(x), f = x - i;
    const at = (k) => (k < CURVE.length ? CURVE[k] : Math.max(0.35, CURVE[CURVE.length - 1] - 0.0135 * (k - CURVE.length + 1)));
    return at(i) + (at(i + 1) - at(i)) * f;
  };
  E.e1rm = (weight, reps, rpe) => weight / E.pct(reps, rpe);

  /* ---------- Units ----------
     db.profile.units is what the plan is written in. db.settings.show is what the
     lifter wants to read and type. Stored numbers are never rewritten by a switch:
     each log remembers the unit it was typed in. */
  E.showUnit = (db) => ((db.settings || {}).show === 'kg' || (db.settings || {}).show === 'lb' ? db.settings.show : db.profile.units);
  E.conv = (w, from, to) => (from === to ? w : from === 'kg' ? w * KG : w / KG);
  const half = (w) => Math.round(w * 2) / 2;
  // A weight held in plan units, as the lifter reads it.
  E.disp = function (db, w) {
    const own = db.profile.units, show = E.showUnit(db);
    return w === null || w === undefined || show === own ? w : half(E.conv(w, own, show));
  };
  // Rewrites the weights inside shorthand ("Asc 225-235", "200 for 5", "80kg 2x10 @8")
  // and leaves reps, sets, RPE, times and plate counts alone.
  E.convertText = function (str, from, to) {
    const text = String(str === null || str === undefined ? '' : str);
    if (from === to || !text) return text;
    return text.replace(/(\d+(?:\.\d+)?)(\s*(?:kgs?|lbs?)\b)?/gi, (m, num, unit, at) => {
      const before = text.slice(0, at), after = text.slice(at + m.length);
      if (!unit) {
        if (/(?:@|\brpe|\bfor|\bdid|[x\u00d7])\s*$/i.test(before)) return m;
        if (/^\s*(?:[x\u00d7]\s*\d|pl|sec|min\b|reps?\b|sets?\b|s\b|%)/i.test(after)) return m;
      }
      const src = unit ? (/kg/i.test(unit) ? 'kg' : 'lb') : from;
      const out = src === to ? Number(num) : half(E.conv(Number(num), src, to));
      return String(out) + (unit ? (/^\s/.test(unit) ? ' ' : '') + to : '');
    });
  };
  // Several set weights as one entry: "225" when they match, else "225, 230, 235".
  E.combine = function (list) {
    const clean = (list || []).map((v) => String(v === null || v === undefined ? '' : v).trim()).filter(Boolean);
    return new Set(clean).size === 1 ? clean[0] : clean.join(', ');
  };
  E.dateKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  /* ---------- Parsing the sheet shorthand ---------- */
  const splitSets = (s) => String(s || '').split(',').map((p) => p.trim()).filter(Boolean);
  const nums = (s) => (String(s).match(/\d+(?:\.\d+)?/g) || []).map(Number);

  E.parseSets = function (s) {
    const n = nums(s);
    if (!n.length) return { min: 1, max: 1 };
    return { min: Math.min(12, Math.max(1, Math.round(n[0]))), max: Math.min(12, Math.max(1, Math.round(n[n.length - 1]))) };
  };
  // "5-8,7-9,7-9" -> [{min:5,max:8},...]; "30 seconds" -> [{seconds:30}]
  E.parseReps = function (s) {
    if (/sec|min\b/i.test(String(s))) return [{ min: null, max: null, seconds: nums(s)[0] || 30 }];
    return splitSets(s).map((p) => {
      const n = nums(p);
      return n.length ? { min: n[0], max: n[n.length - 1] } : { min: null, max: null };
    });
  };
  // "6.5/7", "sub 6", "6/sub 6", "4-5", "6.5 (Last set AMRAP to RPE 7.5/8)"
  E.parseRpe = function (s) {
    let str = String(s || '').toLowerCase();
    let amrap = null;
    const paren = str.match(/\(([^)]*)\)/);
    if (paren && paren[1].includes('amrap')) {
      const a = nums(paren[1]).filter((v) => v >= 4 && v <= 10);
      if (a.length) amrap = (a[0] + a[a.length - 1]) / 2;
    }
    str = str.replace(/\([^)]*\)/g, ' ');
    const sets = splitSets(str).map((p) => {
      const vals = [];
      const sub = p.match(/sub\s*(\d+(?:\.\d+)?)/);
      if (sub) vals.push(Number(sub[1]) - 0.5);
      nums(p.replace(/sub\s*\d+(?:\.\d+)?/g, ' ')).forEach((v) => vals.push(v));
      const ok = vals.filter((v) => v >= 3 && v <= 10);
      return ok.length ? { min: Math.min(...ok), max: Math.max(...ok), mid: (Math.min(...ok) + Math.max(...ok)) / 2 } : null;
    });
    return { sets, amrap };
  };
  // "Asc 225-235", "180 cap", "353-374 cap", "85-95 top set sweetspot", "Ascending"
  E.parseLoad = function (s) {
    const str = String(s || '');
    const asc = /\basc(ending)?\b/i.test(str);
    const cap = /\bcap\b/i.test(str);
    const n = nums(str.replace(/\d+\s*(x|pl\b)\s*\d*/gi, ' ')).filter((v) => v > 0 && v < 1600);
    const out = { asc, cap, lo: null, hi: null };
    if (n.length) { out.lo = n[0]; out.hi = n.length > 1 ? n[1] : n[0]; }
    if (out.lo !== null && out.hi < out.lo) out.hi = out.lo;
    return out;
  };
  // What was actually lifted, as typed: "200 for 5, amrap 200 for 7", "80kg 2x10 @8", "Stack"
  E.parseActual = function (s, unit) {
    let str = ' ' + String(s || '') + ' ';
    let rpe = null, reps = null;
    const amrap = /amrap/i.test(str);
    str = str.replace(/(?:@|\brpe)\s*(\d+(?:\.\d+)?)/gi, (m, v) => { const x = Number(v); if (x >= 3 && x <= 10) rpe = x; return ' '; });
    str = str.replace(/(\d+)\s*x\s*(\d+)/gi, (m, a, b) => { reps = Math.max(reps || 0, Number(b)); return ' '; });
    str = str.replace(/\b(?:for|did)\s*(\d+)/gi, (m, v) => { reps = Math.max(reps || 0, Number(v)); return ' '; });
    str = str.replace(/\d+\s*pl\b/gi, ' ');
    const weights = [];
    str.replace(/(\d+(?:\.\d+)?)\s*(kg|lbs?)?/gi, (m, v, u) => {
      let w = Number(v);
      if (u && /kg/i.test(u) && unit !== 'kg') w *= KG;
      if (u && /lb/i.test(u) && unit === 'kg') w /= KG;
      if (w > 0 && w < 1600) weights.push(Math.round(w * 10) / 10);
      return m;
    });
    return { weights, reps, rpe, amrap, top: weights.length ? Math.max(...weights) : null, first: weights.length ? weights[0] : null };
  };

  /* ---------- Exercise classification ---------- */
  E.classify = function (name) {
    const n = String(name || '').toLowerCase();
    const accessory = /\b(db|dbell|dumbbell|machine|smith|leg press|incline|rdl|romanian|pendulum|hack|belt|goblet|split|bgss|trap bar|floor press|jm)\b/.test(n);
    let lift = null;
    if (!accessory) {
      if (/dead\s?lift/.test(n)) lift = 'deadlift';
      else if (/squat/.test(n) && !/front|zercher|box squat jump/.test(n)) lift = 'squat';
      else if (/bench/.test(n) && !/row|fly|raise/.test(n)) lift = 'bench';
    }
    let variant = 'comp';
    if (lift) {
      if (/tempo|\d-\d-\d/.test(n)) variant = 'tempo';
      else if (/\bcg\b|close[- ]grip/.test(n)) variant = 'close-grip';
      else if (/paus/.test(n)) variant = 'paused';
      else if (/sumo|deficit|block|rack|pin|board|larsen|spoto|snatch|stiff/.test(n)) variant = 'other';
    }
    return { lift, variant };
  };
  const VARIANT_FACTOR = { comp: 1, tempo: 0.9, 'close-grip': 0.93, paused: 0.95, other: 0.9 };
  E.VARIANT_FACTOR = VARIANT_FACTOR;
  E.liftOf = function (item) {
    if (item.lift !== undefined && item.lift !== null && item.lift !== 'auto') {
      if (item.lift === 'accessory') return { lift: null, variant: 'comp' };
      return { lift: item.lift, variant: item.variant || E.classify(item.name).variant };
    }
    return E.classify(item.name);
  };
  E.nameKey = (name) => String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  E.muscles = function (name) {
    const n = String(name || '').toLowerCase();
    const has = (re) => re.test(n);
    if (has(/hamstring|leg curl|nordic/)) return ['hamstrings'];
    if (has(/calf/)) return ['calves'];
    if (has(/leg raise|plank|twist|crunch|\bab\b|\babs\b|sit.?up/)) return ['abs'];
    if (has(/leg ext/)) return ['quads'];
    if (has(/rear delt|face ?pull|reverse fly/)) return ['shoulders', 'back'];
    if (has(/rdl|romanian|hyper|good ?morning/)) return ['hamstrings', 'glutes', 'lowerback'];
    if (has(/dead ?lift/)) return ['hamstrings', 'glutes', 'lowerback', 'back'];
    if (has(/squat|leg press|bgss|lunge|split/)) return ['quads', 'glutes'];
    if (has(/\bhip\b|glute|abduct|adduct/)) return ['glutes'];
    if (has(/lateral|y raise|ohp|overhead.*press|shoulder press/) && !has(/tricep/)) return ['shoulders'];
    if (has(/fly|pec/)) return ['chest'];
    if (has(/bench|incline|chest|dips?\b|push.?up/)) return ['chest', 'triceps', 'shoulders'];
    if (has(/row|pull ?down|pull.?up|\bchin(.?ups?)?\b|\blat\b/)) return ['back', 'biceps'];
    if (has(/tricep|\bjm\b|push ?down|skull/)) return ['triceps'];
    if (has(/curl|bicep/)) return ['biceps'];
    if (has(/\barms?\b/)) return ['biceps', 'triceps'];
    return ['back'];
  };

  /* ---------- Walking the plan ---------- */
  // Every planned line in training order, with its position.
  E.timeline = function (db) {
    const out = [];
    db.blocks.forEach((block, bi) => block.weeks.forEach((week, wi) => week.days.forEach((day, di) => {
      const seen = {};
      day.items.forEach((item, ii) => {
        const c = E.liftOf(item);
        const key = c.lift ? c.lift + ':' + c.variant : 'x:' + E.nameKey(item.name);
        seen[key] = (seen[key] || 0) + 1;
        out.push({ block, week, day, item, bi, wi, di, ii, lift: c.lift, variant: c.variant, key, nth: seen[key], order: out.length });
      });
    })));
    return out;
  };
  const indexOf = (db) => {
    const line = E.timeline(db);
    const byId = new Map(line.map((r) => [r.item.id, r]));
    return { line, byId };
  };
  E.index = indexOf;

  const isDone = (log) => !!(log && (log.done || (log.sets || []).some(Boolean)));
  E.isDone = isDone;

  // What a logged line tells us: weight (in plan units), reps, RPE and where each came from.
  E.performance = function (db, row) {
    const log = db.logs[row.item.id];
    if (!log || !isDone(log)) return null;
    const own = db.profile.units;
    const unit = log.unit === 'kg' || log.unit === 'lb' ? log.unit : own;
    const read = (text) => {
      const p = E.parseActual(text, unit);
      const w = row.lift ? p.top : p.first;
      return { p, weight: w ? Math.round(E.conv(w, unit, own) * 100) / 100 : null };
    };
    const whole = read(log.load);
    const parsed = whole.p;
    const rpeP = E.parseRpe(row.item.rpe);
    const target = rpeP.sets.find(Boolean) || null;
    const logged = (log.reps || []).map(Number).filter((v) => v > 0);
    const planned = E.parseReps(row.item.reps)[0];
    let weight = whole.weight;
    let reps = logged.length ? Math.max(...logged) : parsed.reps || (planned && planned.min) || null;
    let rpe = log.rpe ? Number(log.rpe) : parsed.rpe;
    const explicit = !!rpe;
    if (!rpe && parsed.amrap && rpeP.amrap) rpe = rpeP.amrap;
    if (!rpe && target) rpe = target.mid;

    // With a weight per set, weight and reps have to come from the same set.
    if (Array.isArray(log.w)) {
      let sets = log.w.map((text, i) => ({ weight: read(text).weight, reps: Number((log.reps || [])[i]) || (planned && planned.min) || null, ticked: !!(log.sets || [])[i] })).filter((x) => x.weight);
      if (sets.some((x) => x.ticked)) sets = sets.filter((x) => x.ticked);
      if (sets.length) {
        const score = (x) => (row.lift && x.reps ? E.e1rm(x.weight, x.reps, rpe || 8) : x.weight);
        const best = sets.reduce((a, b) => (score(b) > score(a) ? b : a));
        weight = best.weight;
        if (row.lift) reps = best.reps;
      }
    }
    if (!weight) return null;
    return { weight, reps, rpe, explicit, targetRpe: target ? target.mid : null, row };
  };

  /* ---------- Estimated max ---------- */
  // One point per training day: the best set that day, for one lift + variation.
  E.sessions = function (db, lift, variant, beforeOrder, idx) {
    const { line } = idx || indexOf(db);
    const days = new Map();
    for (const row of line) {
      if (beforeOrder !== undefined && row.order >= beforeOrder) break;
      if (row.lift !== lift || row.variant !== variant) continue;
      const p = E.performance(db, row);
      if (!p || !p.reps || !p.rpe || p.reps > 10) continue;
      const est = E.e1rm(p.weight, p.reps, p.rpe);
      const k = row.bi + '.' + row.wi + '.' + row.di;
      const cur = days.get(k);
      if (!cur || est > cur.est) days.set(k, { est, p, row, week: row.bi + '.' + row.wi, low: p.rpe < 6 });
    }
    return [...days.values()];
  };
  // Best day from the last 4 training weeks that include the lift.
  E.estimateMax = function (db, lift, variant, beforeOrder, idx) {
    const fixed = db.maxes && db.maxes[lift];
    const factor = VARIANT_FACTOR[variant] || 0.9;
    if (fixed && fixed.fixed && fixed.value) return { value: fixed.value * factor, source: 'yours', base: fixed.value };
    let s = E.sessions(db, lift, variant, beforeOrder, idx);
    if (s.some((x) => !x.low)) s = s.filter((x) => !x.low);
    if (s.length) {
      const weeks = [...new Set(s.map((x) => x.week))].slice(-4);
      const best = s.filter((x) => weeks.includes(x.week)).reduce((a, b) => (b.est > a.est ? b : a));
      return { value: best.est, source: 'log', from: best };
    }
    if (variant !== 'comp') {
      const comp = E.estimateMax(db, lift, 'comp', beforeOrder, idx);
      if (comp) return { value: comp.value * factor, source: 'comp', base: comp.value };
    }
    if (fixed && fixed.value) return { value: fixed.value * factor, source: 'start', base: fixed.value };
    return null;
  };

  /* ---------- Rounding to what can be loaded ---------- */
  E.stepFor = function (db, lift) {
    const own = db.profile.units, show = E.showUnit(db);
    const p = (db.settings.plates || {})[lift || 'other'];
    if (p && p.step && (show === own || (p.unit || own) === show)) return { unit: p.unit || own, step: p.step };
    return { unit: show, step: show === 'kg' ? 2.5 : 5 };
  };
  E.round = function (db, weight, lift, dir) {
    const { unit, step } = E.stepFor(db, lift);
    const own = db.profile.units;
    const k = own === unit ? 1 : own === 'lb' ? 1 / KG : KG;
    const f = dir === 'down' ? Math.floor : Math.round;
    const inPlate = f((weight * k) / step + 1e-9) * step;
    const back = inPlate / k;
    return own === unit || E.showUnit(db) !== own ? Math.round(back * 100) / 100 : Math.round(back);
  };

  // How the last logged day of this lift felt compared with the plan.
  E.recentFeel = function (db, lift, variant, beforeOrder, idx) {
    const { line } = idx;
    for (let i = Math.min(beforeOrder, line.length) - 1; i >= 0; i--) {
      const row = line[i];
      if (row.lift !== lift || row.variant !== variant) continue;
      const p = E.performance(db, row);
      if (!p) continue;
      // look at every line of that day, use the biggest miss or the biggest spare
      const diffs = line.filter((r) => r.bi === row.bi && r.wi === row.wi && r.di === row.di && r.lift === lift && r.variant === variant)
        .map((r) => E.performance(db, r)).filter((x) => x && x.explicit && x.targetRpe).map((x) => x.rpe - x.targetRpe);
      if (!diffs.length) return 0;
      const hi = Math.max(...diffs), lo = Math.min(...diffs);
      return hi > 0 ? hi : lo;
    }
    return 0;
  };

  // Same slot one block back: same week and day, else same week, else last week.
  E.lastBlockRow = function (row, idx) {
    if (row.bi === 0) return null;
    const prev = idx.line.filter((r) => r.bi === row.bi - 1 && r.key === row.key);
    if (!prev.length) return null;
    const weeks = Math.max(...prev.map((r) => r.wi)) + 1;
    const wi = Math.min(row.wi, weeks - 1);
    const repsOf = (r) => { const x = E.parseReps(r.item.reps)[0]; return (x && x.min) || 0; };
    const inWeek = prev.filter((r) => r.wi === wi);
    const pool = inWeek.length ? inWeek : prev;
    const rpeOf = (r) => { const x = E.parseRpe(r.item.rpe).sets.find(Boolean); return x ? x.mid : 0; };
    const score = (r) => Math.abs(repsOf(r) - repsOf(row)) + 2 * Math.abs(rpeOf(r) - rpeOf(row)) + (r.di === row.di ? 0 : 1.5) + 0.75 * Math.abs(r.nth - row.nth);
    return pool.slice().sort((x, y) => score(x) - score(y))[0];
  };

  const fmt = (w, db) => `${E.disp(db, w)} ${E.showUnit(db)}`;

  /* ---------- Today's target for one planned line ---------- */
  E.target = function (db, itemId, idx, depth) {
    idx = idx || indexOf(db);
    const row = idx.byId.get(itemId);
    if (!row) return null;
    const item = row.item;
    const reps = E.parseReps(item.reps);
    const rpeP = E.parseRpe(item.rpe);
    const sets = E.parseSets(item.sets);
    const load = E.parseLoad(item.load);
    const count = sets.min;
    const perSet = (w) => Array.from({ length: sets.max }, () => w);
    const out = { weight: null, sets: perSet(null), source: 'feel', why: [], count };
    const first = reps[0] || { min: null };
    if (first.seconds) { out.why.push('Timed work. No load to work out.'); return out; }
    const rpe = (rpeP.sets.find(Boolean) || {}).mid || null;

    if (!row.lift) return accessoryTarget(db, row, idx, out, load, first, rpeP, perSet);

    const n = first.min;
    const max = E.estimateMax(db, row.lift, row.variant, row.order, idx);
    const feel = E.recentFeel(db, row.lift, row.variant, row.order, idx);
    const chart = max && n && rpe ? max.value * E.pct(n, rpe) : null;
    if (chart) { out.chart = E.round(db, chart, row.lift); out.max = Math.round(max.value); }

    if (load.lo !== null) {
      // The coach gave numbers: stay inside them.
      let w;
      if (load.lo === load.hi) {
        w = load.lo;
        if (load.cap && feel >= 1) w = E.round(db, load.lo * 0.975, row.lift, 'down');
        out.why.push(load.cap ? `Coach caps this at ${fmt(load.lo, db)}.` : `Coach wrote ${fmt(load.lo, db)}.`);
      } else {
        const pos = feel >= 0.5 ? 0 : feel <= -0.5 ? 1 : 0.5;
        w = E.round(db, load.lo + pos * (load.hi - load.lo), row.lift);
        w = Math.min(load.hi, Math.max(load.lo, w));
        out.why.push(`Coach's range is ${E.disp(db, load.lo)}-${E.disp(db, load.hi)}. ` +
          (pos === 0 ? 'Bottom of it, because your last session felt harder than planned.'
            : pos === 1 ? 'Top of it, because your last session felt easier than planned.' : 'Middle of it.'));
      }
      out.weight = w; out.sets = perSet(w); out.source = 'coach';
      if (load.asc && load.hi > load.lo && sets.max > 1) {
        out.sets = Array.from({ length: sets.max }, (_, i) => Math.min(load.hi, E.round(db, load.lo + (load.hi - load.lo) * Math.min(1, i / Math.max(1, count - 1)), row.lift)));
        const from = E.disp(db, out.sets[0]), to = E.disp(db, out.sets[out.sets.length - 1]);
        out.label = `${from}-${to}`;
        out.why = [`Coach's range is ${E.disp(db, load.lo)}-${E.disp(db, load.hi)}, ascending: work up from ${from} to ${to} across the sets.`];
      }
      if (out.chart) out.why.push(`For reference, the RPE chart says ${fmt(out.chart, db)} from a ${Math.round(E.disp(db, out.max))} max.`);
      return out;
    }

    const adj = feel >= 1 ? -0.03 : feel <= -1 ? 0.02 : 0;
    const bump = (row.block.bump && row.block.bump[row.lift]) || 0;
    const prev = E.lastBlockRow(row, idx);
    let w = null;
    if (prev && n && (depth || 0) < 6) {
      const perf = E.performance(db, prev);
      const pReps = (E.parseReps(prev.item.reps)[0] || {}).min;
      const pRpe = (E.parseRpe(prev.item.rpe).sets.find(Boolean) || {}).mid;
      let base = perf ? perf.weight : null, how = 'you lifted';
      if (!base) { const t = E.target(db, prev.item.id, idx, (depth || 0) + 1); base = t && t.weight; how = 'the plan was'; }
      if (base && pReps && pRpe) {
        const useRpe = rpe || pRpe;
        w = base * (E.pct(n, useRpe) / E.pct(pReps, pRpe)) * (1 + bump) * (1 + adj);
        out.source = 'last-block';
        out.why.push(`Last block, same slot: ${how} ${fmt(base, db)} for ${pReps} at RPE ${pRpe}.`);
        if (pReps !== n || pRpe !== useRpe) out.why.push(`This one is ${n} at RPE ${useRpe}, so the RPE chart moves it.`);
        if (bump) out.why.push(`Block change ${bump > 0 ? '+' : ''}${(bump * 100).toFixed(1)}%.`);
        if (max && rpe) {
          const ceiling = max.value * E.pct(n, rpe) * 1.03;
          if (w > ceiling) { w = ceiling; out.why.push(`Held back to what your ${Math.round(E.disp(db, out.max))} max supports.`); }
        }
      }
    }
    if (w === null && chart) {
      w = chart * (1 + adj);
      out.source = 'max';
      out.why.push(`${n} reps at RPE ${rpe} is ${(E.pct(n, rpe) * 100).toFixed(1)}% on the RPE chart. Your estimated max is ${Math.round(E.disp(db, out.max))}.`);
    }
    if (w !== null) {
      if (adj) out.why.push(adj < 0 ? 'Down 3%: your last session ran at least 1 RPE hard.' : 'Up 2%: your last session ran at least 1 RPE easy.');
      out.weight = E.round(db, w, row.lift);
      out.sets = perSet(out.weight);
    } else {
      out.why.push(rpe ? `Work up to RPE ${rpe} and log it. The next target comes from that.` : 'Work up by feel and log it.');
    }
    return out;
  };

  // Accessories step up in the unit on screen, then go back to plan units.
  function accessoryTarget(db, row, idx, out, planLoad, first, rpeP, perSet) {
    const own = db.profile.units, show = E.showUnit(db);
    const see = (w) => (w === null || w === undefined ? w : E.disp(db, w));
    const load = Object.assign({}, planLoad, { lo: see(planLoad.lo), hi: see(planLoad.hi) });
    let last = null;
    for (let i = row.order - 1; i >= 0; i--) {
      const r = idx.line[i];
      if (r.key !== row.key) continue;
      const p = E.performance(db, r);
      if (p) { last = Object.assign({}, p, { weight: see(p.weight) }); break; }
    }
    const step = show === 'kg' ? (last && last.weight < 15 ? 1 : 2.5) : (last && last.weight <= 30 ? 2.5 : 5);
    const hiReps = first.max, loReps = first.min;
    const target = rpeP.sets.find(Boolean);
    let w = null;
    if (load.lo !== null) {
      w = load.lo;
      if (last && last.weight >= load.lo && last.weight < load.hi) w = last.weight;
      if (last && hiReps && last.reps >= hiReps && last.weight >= load.lo) w = Math.min(load.hi, last.weight + step);
      out.why.push(`Coach's range is ${load.lo}${load.hi !== load.lo ? '-' + load.hi : ''}.` + (last ? ` Last time: ${last.weight}.` : ''));
      out.source = 'coach';
    } else if (last) {
      const log = db.logs[last.row.item.id];
      const said = (log.reps || []).map(Number).filter((v) => v > 0);
      const lastReps = said.length >= 1 ? Math.min(...said) : E.parseActual(log.load, own).reps;
      const rpeOk = !last.explicit || !target || last.rpe <= target.max;
      if (lastReps && hiReps && lastReps >= hiReps && rpeOk) {
        w = last.weight + step;
        out.why.push(`You got ${lastReps} at ${last.weight} last time, the top of ${loReps}-${hiReps}. Add ${step} and start at ${loReps}.`);
      } else if (lastReps && loReps && lastReps < loReps && last.explicit && target && last.rpe >= target.max + 1) {
        w = Math.round((last.weight * 0.95) / step) * step;
        out.why.push(`Last time ${last.weight} came in under ${loReps} reps at a high RPE. Drop about 5%.`);
      } else {
        w = last.weight;
        out.why.push(hiReps ? `Stay at ${last.weight} until every set reaches ${hiReps}, then add ${step}.` : `Same as last time: ${last.weight}.`);
      }
      out.source = 'last-time';
    } else {
      out.why.push('No history yet. Pick a weight that lands on the RPE, then log it.');
    }
    if (w !== null) {
      out.weight = show === own ? w : Math.round(E.conv(w, show, own) * 100) / 100;
      out.sets = perSet(out.weight);
    }
    return out;
  }

  /* ---------- Planning the next block ---------- */
  // The percent change suggested for each main lift, from how the last block went.
  E.suggestBump = function (db, blockId) {
    const idx = indexOf(db);
    const bumps = {}, notes = {};
    for (const lift of MAIN) {
      const rows = idx.line.filter((r) => r.block.id === blockId && r.lift === lift);
      const base = ((db.settings.bumps || {})[lift] ?? 1) / 100;
      if (!rows.length) { bumps[lift] = base; notes[lift] = 'Not in the last block.'; continue; }
      const perfs = rows.map((r) => E.performance(db, r)).filter(Boolean);
      const done = rows.filter((r) => isDone(db.logs[r.item.id])).length / rows.length;
      const diffs = perfs.filter((p) => p.explicit && p.targetRpe).map((p) => p.rpe - p.targetRpe);
      const avg = diffs.length ? diffs.reduce((a, b) => a + b, 0) / diffs.length : null;
      if (done < 0.6) { bumps[lift] = 0; notes[lift] = `Only ${Math.round(done * 100)}% of its sets are logged, so no increase.`; }
      else if (avg !== null && avg >= 1) { bumps[lift] = -0.025; notes[lift] = `It ran ${avg.toFixed(1)} RPE hard on average, so back off.`; }
      else if (avg !== null && avg >= 0.25) { bumps[lift] = 0; notes[lift] = `It ran a little hard (+${avg.toFixed(1)} RPE), so hold.`; }
      else if (avg !== null && avg <= -0.5) { bumps[lift] = base + 0.015; notes[lift] = `It ran ${Math.abs(avg).toFixed(1)} RPE easy, so add a bit more.`; }
      else { bumps[lift] = base; notes[lift] = avg === null ? 'No RPE logged, so the normal increase.' : 'On plan, so the normal increase.'; }
    }
    return { bumps, notes };
  };

  const clone = (o) => JSON.parse(JSON.stringify(o));
  let seq = 0;
  E.uid = (p) => `${p}_${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  // opts: { name, fromId, repShift: -1|0|1, bumps: {squat,bench,deadlift}, lightWeek: bool }
  E.buildNextBlock = function (db, opts) {
    const from = db.blocks.find((b) => b.id === opts.fromId) || db.blocks[db.blocks.length - 1];
    const shift = opts.repShift || 0;
    const shiftReps = (s) => (shift ? String(s).replace(/\d+/g, (v) => String(Math.max(1, Number(v) + shift))) : s);
    const block = { id: E.uid('blk'), name: opts.name || 'Next block', source: 'built', fromId: from.id, bump: clone(opts.bumps || {}), weeks: clone(from.weeks) };
    block.weeks.forEach((week) => week.days.forEach((day) => {
      day.id = E.uid('day');
      day.items.forEach((item) => {
        const c = E.liftOf(item);
        item.id = E.uid('ex');
        item.note = '';
        item.rpe = String(item.rpe || '').replace(/\(([^)]*)\)/g, (m) => m); // keep AMRAP wording
        if (c.lift) { item.reps = shiftReps(item.reps); item.load = E.parseLoad(item.load).asc ? 'Ascending' : ''; }
        else item.load = /ascending/i.test(item.load || '') ? 'Ascending' : '';
      });
    }));
    if (opts.lightWeek) {
      const w = clone(block.weeks[0]);
      w.name = `Week ${block.weeks.length + 1} (light)`;
      w.days.forEach((day) => {
        day.id = E.uid('day');
        day.items.forEach((item) => {
          item.id = E.uid('ex');
          item.sets = String(Math.max(1, E.parseSets(item.sets).min - 1));
          if (item.rpe) item.rpe = '5.5';
        });
      });
      block.weeks.push(w);
    }
    return block;
  };

  /* ---------- Where you are, recovery ---------- */
  E.nextSession = function (db, blockId) {
    const block = db.blocks.find((b) => b.id === blockId) || db.blocks[db.blocks.length - 1];
    if (!block) return null;
    // the first day after the last one with anything logged, unless that one is half done
    const days = [];
    block.weeks.forEach((w, wi) => w.days.forEach((d, di) => days.push({ wi, di, done: d.items.filter((i) => isDone(db.logs[i.id])).length, total: d.items.length })));
    const open = days.find((d) => d.done < d.total && d.total);
    return open || days[days.length - 1] || null;
  };
  // Rest days: the weekdays the lifter picked, plus any marked by hand.
  E.isRestDay = (db, date) => ((db.settings || {}).restDays || []).includes(date.getDay()) || (db.rest || []).includes(E.dateKey(date));
  // Hours since `from`, with hours that fall on a rest day counted twice.
  E.fadeHours = function (db, from, to) {
    let hours = 0;
    for (let at = from; at < to;) {
      const d = new Date(at);
      const end = Math.min(to, new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime());
      hours += ((end - at) / 36e5) * (E.isRestDay(db, d) ? 2 : 1);
      at = end;
    }
    return hours;
  };
  // Fatigue from logged sets, fading by half every 36 hours.
  E.recovery = function (db, now) {
    const t = now || Date.now();
    const load = {};
    const { line } = indexOf(db);
    for (const row of line) {
      const log = db.logs[row.item.id];
      if (!log || !log.at || !isDone(log)) continue;
      const at = Date.parse(log.at);
      const since = (t - at) / 36e5;
      if (!(since >= 0) || since > 24 * 10) continue;
      const hours = E.fadeHours(db, at, t);
      const done = (log.sets || []).filter(Boolean).length || E.parseSets(row.item.sets).min;
      const ms = E.muscles(row.item.name);
      ms.forEach((m, i) => { load[m] = (load[m] || 0) + done * (i === 0 ? 9 : 5) * Math.pow(0.5, hours / 36); });
    }
    const out = {};
    ['chest', 'shoulders', 'biceps', 'abs', 'quads', 'back', 'triceps', 'lowerback', 'glutes', 'hamstrings', 'calves']
      .forEach((m) => { out[m] = Math.round(100 - Math.min(85, load[m] || 0)); });
    return out;
  };

  MT.engine = E;
  if (typeof module !== 'undefined' && module.exports) module.exports = MT;
})(typeof globalThis !== 'undefined' ? globalThis : this);
