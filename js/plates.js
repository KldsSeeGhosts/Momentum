/* Loading a barbell: which plates go on each side. No DOM, no storage. */
(function (root) {
  'use strict';
  const MT = root.MT || (root.MT = {});
  const P = {};
  P.PLATES = { kg: [25, 20, 15, 10, 5, 2.5, 1.25], lb: [45, 35, 25, 10, 5, 2.5] };
  P.BARS = { kg: [[20, '20 kg bar'], [25, '25 kg squat bar'], [15, '15 kg bar']], lb: [[45, '45 lb bar'], [55, '55 lb squat bar'], [35, '35 lb bar']] };
  P.COLLARS = { kg: 5, lb: 11 }; // competition collars, the pair
  const LB_PER_KG = 2.2046226218;

  P.barFor = (sys, bar) => (P.BARS[sys].some(([v]) => v === Number(bar)) ? Number(bar) : P.BARS[sys][0][0]);
  const base = (o) => P.barFor(o.sys, o.bar) + (o.collars ? P.COLLARS[o.sys] : 0);
  P.total = (o, stack) => base(o) + 2 * (stack || []).reduce((a, b) => a + Number(b || 0), 0);
  P.both = (total, sys) => (sys === 'kg' ? { kg: total, lb: total * LB_PER_KG } : { kg: total / LB_PER_KG, lb: total });

  // The heaviest load that doesn't pass the target (in plate units), using as few
  // plates as possible from those the gym has. Returns { stack, total, short }.
  P.load = function (target, o) {
    const STEP = 1.25;
    const off = o.off || [];
    const sizes = P.PLATES[o.sys].filter((w) => !off.includes(w)).map((w) => [w, Math.round(w / STEP)]);
    const room = Math.max(0, Math.min(1200, Math.floor(((Math.min(target, 3000) - base(o)) / 2 + 0.05) / STEP)));
    const count = [0], last = [0];
    for (let i = 1; i <= room; i++) {
      count[i] = Infinity;
      for (const [w, units] of sizes) if (units <= i && count[i - units] + 1 < count[i]) { count[i] = count[i - units] + 1; last[i] = w; }
    }
    let at = room;
    while (at > 0 && count[at] === Infinity) at--;
    const stack = [];
    while (at > 0) { stack.push(last[at]); at -= Math.round(last[at] / STEP); }
    stack.sort((a, b) => b - a);
    const total = P.total(o, stack);
    return { stack, total, short: Math.round((target - total) * 100) / 100 };
  };

  MT.plates = P;
  if (typeof module !== 'undefined' && module.exports) module.exports = MT;
})(typeof globalThis !== 'undefined' ? globalThis : this);
