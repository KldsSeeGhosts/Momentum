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

  const STEP = 1.25;
  // For each side, every weight (in STEPs, up to room) the gym's plates can make,
  // with the fewest plates that make it.
  function reach(room, o) {
    const off = o.off || [];
    const sizes = P.PLATES[o.sys].filter((w) => !off.includes(w)).map((w) => [w, Math.round(w / STEP)]);
    const count = [0], last = [0];
    for (let i = 1; i <= room; i++) {
      count[i] = Infinity;
      for (const [w, units] of sizes) if (units <= i && count[i - units] + 1 < count[i]) { count[i] = count[i - units] + 1; last[i] = w; }
    }
    return { count, last };
  }
  const clamp = (n) => Math.max(0, Math.min(1200, n));

  // The bar total nearest the target that these plates can make. A tie, or a cap, goes under.
  P.nearest = function (target, o, cap) {
    const side = (Math.min(target, 3000) - base(o)) / 2;
    const { count } = reach(clamp(Math.ceil(side / STEP) + 40), o);
    let best = base(o);
    count.forEach((c, i) => {
      const total = base(o) + 2 * i * STEP;
      if (c !== Infinity && !(cap && total > target + 0.05) && Math.abs(total - target) < Math.abs(best - target) - 1e-9) best = total;
    });
    return best;
  };

  // The heaviest load that doesn't pass the target (in plate units), using as few
  // plates as possible from those the gym has. Returns { stack, total, short }.
  P.load = function (target, o) {
    const room = clamp(Math.floor(((Math.min(target, 3000) - base(o)) / 2 + 0.05) / STEP));
    const { count, last } = reach(room, o);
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
