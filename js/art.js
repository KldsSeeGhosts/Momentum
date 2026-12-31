/* Exercise pictures from open-exercises-3d (CC BY-SA 4.0; body adapted from
   Z-Anatomy and BodyParts3D, (c) The Database Center for Life Science).
   Nothing is bundled: the phone downloads them once, then they work offline.
   This file only says which picture goes with which line of a plan. */
(function (root) {
  'use strict';
  const MT = root.MT || (root.MT = {});
  const A = {};
  A.BASE = 'https://cdn.jsdelivr.net/gh/yupipi93/open-exercises-3d@1.2.0/';

  // Most specific first: the first rule that matches a part of a name wins.
  const RULES = [
    [/y raise/, null],
    [/incline.*smith|smith.*incline/, 'Smith Machine Incline Bench Press'],
    [/incline.*(db|dbell|dumbbell)/, 'Incline Bench Press - Dumbbell'],
    [/incline.*(bench|press)/, 'Incline Bench Press - Barbell'],
    [/(db|dbell|dumbbell).*bench/, 'Benchpress Dumbbells'],
    [/(\bcg\b|close grip).*bench/, 'Close Grip Barbell Bench Press'],
    [/bench/, 'Bench Press'],
    [/(db|dbell|dumbbell).*(rdl|romanian)/, 'Dumbbell Romanian Deadlift'],
    [/rdl|romanian/, 'Romanian Deadlift'],
    [/sumo.*dead/, 'Sumo Deadlift'],
    [/dead ?lift/, 'Barbell Dead Lifts'],
    [/pendulum/, 'Pendular hack'],
    [/bgss|bulgarian/, 'Bulgarian Squat with Dumbbells'],
    [/hack/, 'Hack Squat Machine'],
    [/front squat/, 'Front Squats'],
    [/goblet/, 'Dumbbell Goblet Squat'],
    [/pro squat/, null],
    [/squat/, 'Barbell Full Squat'],
    [/leg press/, 'Leg Press'],
    [/leg ext/, 'Leg Extension'],
    [/hamstring curl|leg curl/, 'Leg Curls (laying)'],
    [/abduct/, 'Machine Hip Abduction'],
    [/adduct/, 'Seated Hip Adduction'],
    [/glute drive|hip thrust/, 'Machine Hip Thrust'],
    [/hyper|back extension/, 'Hyperextensions'],
    [/seated calf/, 'Machine Seated Calf Raise'],
    [/calf/, 'Standing Calf Raises using Machine'],
    [/leg raise/, 'Leg raises pull up bar'],
    [/russian twist/, 'Russian Twist'],
    [/plank/, 'Plank'],
    [/hammer row/, 'Seated Row (Machine)'],
    [/chest fly|pec fly|fly machine/, 'Machine chest fly'],
    [/face ?pull/, 'Cable Face Pull with Rope'],
    [/rear delt/, 'Cable Rear Delt Fly'],
    [/machine lateral|lateral raise machine/, 'Machine Lateral Raise'],
    [/lateral raise/, 'Lateral Dumbbell Raises'],
    [/machine.*(shoulder|overhead).*press|overhead machine|machine press/, 'Shoulder Press, on Machine'],
    [/\bohp\b|shoulder press|overhead press/, 'Shoulder Press, Dumbbells'],
    [/\bdips?\b/, 'Dips'],
    [/t ?bar/, 'T-Bar row'],
    [/chin ?ups?/, 'Chin Up'],
    [/pull ?ups?/, 'Pull-ups'],
    [/pull ?down/, 'Neutral-Grip Lat Pulldown, Upright'],
    [/chest supported/, 'Incline Chest-Supported Dumbbell Row'],
    [/(single arm|one arm|db|dbell|dumbbell|bent over).*row/, 'One Arm Bent Row'],
    [/row/, 'Seated Cable Row'],
    [/preacher/, 'Preacher Curl Machine'],
    [/hammer.*curl/, 'Hammer Curls'],
    [/curl.*(bar|ez)|(\bbb\b|barbell|ez).*curl/, 'Biceps Curls With Barbell'],
    [/\bjm\b/, 'JM Press'],
    [/overhead.*tricep|overhead.*extension/, 'Overhead Triceps Extension'],
    [/(tricep|\btri\b).*(extension|push ?down|press)|push ?down/, 'Tricep Rope Pushdowns'],
    [/curl/, 'Biceps Curls With Dumbbell']
  ];
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9/]+/g, ' ').trim();
  const one = (part) => { const r = RULES.find(([re]) => re.test(part)); return r ? r[1] : null; };
  // Library names for a line of a plan; "A or B" gives both.
  A.match = function (name, note) {
    const n = norm(name);
    if (/^arms?$/.test(n)) {
      const fromNote = norm(note).split(/\/| and | or /).map(one).filter(Boolean);
      return [...new Set(fromNote.length ? fromNote : ['Tricep Rope Pushdowns', 'Biceps Curls With Dumbbell'])];
    }
    const out = n.split(/\/| or /).map((p) => p.trim()).map(one).filter(Boolean);
    if (/lateral raise/.test(n) && /machine/.test(n)) out.push('Machine Lateral Raise');
    return [...new Set(out)];
  };

  // Keep only what the app shows from the 5 MB catalogue.
  A.slim = function (json) {
    const safe = (p) => (/^images\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.webp$/.test(p || '') ? p : '');
    const list = (json && json.exercises) || [];
    return list.filter((e) => e && e.name && e.name.en && e.images && safe(e.images.thumb)).map((e) => ({
      name: String(e.name.en),
      primary: ((e.muscles || {}).primary || []).map(String),
      secondary: ((e.muscles || {}).secondary || []).map(String),
      equipment: (e.equipment || []).map(String),
      steps: (((e.steps || {}).en) || []).map(String),
      thumb: safe(e.images.thumb),
      anim: safe(e.images.animation) || safe(e.images.card) || safe(e.images.thumb)
    }));
  };

  MT.art = A;
})(typeof globalThis !== 'undefined' ? globalThis : this);
