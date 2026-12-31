/* Front and back muscle maps (drawn for the previous version of this app). */
(function (root) {
  'use strict';
  const MT = root.MT || (root.MT = {});
  let count = 0;
  const recoveryColor = (pct) => (pct >= 80 ? '#10B981' : pct >= 60 ? '#D97706' : '#B91C1C');
    function svg(side, mode, targetSet, sizeClass, recovery) {
      // mode = 'target' (highlights muscles used on selected day in deep crimson) or 'recovery' (heat map)
      const n = ++count;
      const r = recovery || {};
      const fillFor = (muscleId) => {
        if (mode === 'target') {
          if (targetSet.has(muscleId)) return '#B91C1C'; // Deep crimson active muscle
          return '#232732';
        }
        return recoveryColor(r[muscleId] ?? 80);
      };
      const opFor = (muscleId) => {
        if (mode === 'target') return targetSet.has(muscleId) ? '0.96' : '0.85';
        return '0.92';
      };
      const strokeFor = (muscleId) => {
        if (mode === 'target' && targetSet.has(muscleId)) return '#EF4444';
                return '#0F1117';
      };

      if (side === 'front') {
        return `
          <svg viewBox="0 0 220 380" class="${sizeClass} select-none" aria-label="Front anatomy muscle map">
            <defs>
              <linearGradient id="bb${n}" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#272B36"/>
                <stop offset="100%" stop-color="#191C24"/>
              </linearGradient>
              <filter id="cg${n}" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="0" stdDeviation="3" flood-color="#DC2626" flood-opacity="0.45"/>
              </filter>
            </defs>
            <!-- Head, Jaw & Neck -->
            <path d="M96,18 C96,8 124,8 124,18 L123,36 C122,45 116,51 110,51 C104,51 98,45 97,36 Z" fill="url(#bb${n})" stroke="#0F1117" stroke-width="1.5"/>
            <path d="M100,49 L120,49 L124,64 L96,64 Z" fill="url(#bb${n})" stroke="#0F1117" stroke-width="1.2"/>
            <!-- Traps (upper collar) -->
            <path d="M96,58 L74,70 L84,78 L100,68 Z" fill="${fillFor('back')}" opacity="${opFor('back')}" stroke="${strokeFor('back')}" stroke-width="1.2" data-m="back"/>
            <path d="M124,58 L146,70 L136,78 L120,68 Z" fill="${fillFor('back')}" opacity="${opFor('back')}" stroke="${strokeFor('back')}" stroke-width="1.2" data-m="back"/>

            <!-- Sculpted Deltoids (Shoulders) -->
            <path d="M74,70 C59,74 52,88 54,104 C60,108 69,105 74,95 C77,86 78,76 74,70 Z" fill="${fillFor('shoulders')}" opacity="${opFor('shoulders')}" stroke="${strokeFor('shoulders')}" stroke-width="1.4" data-m="shoulders"/>
            <path d="M146,70 C161,74 168,88 166,104 C160,108 151,105 146,95 C143,86 142,76 146,70 Z" fill="${fillFor('shoulders')}" opacity="${opFor('shoulders')}" stroke="${strokeFor('shoulders')}" stroke-width="1.4" data-m="shoulders"/>

            <!-- Pectorals (Chest - Left & Right sculpted pecs) -->
            <path d="M76,74 C88,71 103,72 108,76 L108,108 C96,112 81,109 74,101 C72,93 73,82 76,74 Z" fill="${fillFor('chest')}" opacity="${opFor('chest')}" stroke="${strokeFor('chest')}" stroke-width="1.4" data-m="chest"/>
            <path d="M144,74 C132,71 117,72 112,76 L112,108 C124,112 139,109 146,101 C148,93 147,82 144,74 Z" fill="${fillFor('chest')}" opacity="${opFor('chest')}" stroke="${strokeFor('chest')}" stroke-width="1.4" data-m="chest"/>

            <!-- Biceps -->
            <path d="M54,105 C50,122 50,138 56,152 C63,152 69,144 71,128 C72,115 70,106 64,103 Z" fill="${fillFor('biceps')}" opacity="${opFor('biceps')}" stroke="${strokeFor('biceps')}" stroke-width="1.4" data-m="biceps"/>
            <path d="M166,105 C170,122 170,138 164,152 C157,152 151,144 149,128 C148,115 150,106 156,103 Z" fill="${fillFor('biceps')}" opacity="${opFor('biceps')}" stroke="${strokeFor('biceps')}" stroke-width="1.4" data-m="biceps"/>

            <!-- Forearms & Hands -->
            <path d="M52,153 C46,172 41,192 40,208 L49,212 C54,196 61,176 64,154 Z" fill="url(#bb${n})" stroke="#0F1117" stroke-width="1.2"/>
            <path d="M168,153 C174,172 179,192 180,208 L171,212 C166,196 159,176 156,154 Z" fill="url(#bb${n})" stroke="#0F1117" stroke-width="1.2"/>
            <ellipse cx="43" cy="221" rx="6" ry="11" fill="#232732"/>
            <ellipse cx="177" cy="221" rx="6" ry="11" fill="#232732"/>

            <!-- Obliques & Serratus (Core sides) -->
            <path d="M75,108 L89,114 L88,166 L77,172 C73,152 72,130 75,108 Z" fill="${fillFor('abs')}" opacity="0.72" stroke="${strokeFor('abs')}" stroke-width="1.1" data-m="abs"/>
            <path d="M145,108 L131,114 L132,166 L143,172 C147,152 148,130 145,108 Z" fill="${fillFor('abs')}" opacity="0.72" stroke="${strokeFor('abs')}" stroke-width="1.1" data-m="abs"/>

            <!-- Rectus Abdominis (6-pack segments) -->
            <g data-m="abs" data-action="focus-muscle">
              <rect x="92" y="113" width="16" height="16" rx="4" fill="${fillFor('abs')}" opacity="${opFor('abs')}" stroke="${strokeFor('abs')}" stroke-width="1.2"/>
              <rect x="112" y="113" width="16" height="16" rx="4" fill="${fillFor('abs')}" opacity="${opFor('abs')}" stroke="${strokeFor('abs')}" stroke-width="1.2"/>
              <rect x="92" y="132" width="16" height="16" rx="4" fill="${fillFor('abs')}" opacity="${opFor('abs')}" stroke="${strokeFor('abs')}" stroke-width="1.2"/>
              <rect x="112" y="132" width="16" height="16" rx="4" fill="${fillFor('abs')}" opacity="${opFor('abs')}" stroke="${strokeFor('abs')}" stroke-width="1.2"/>
              <path d="M93,151 H108 V173 C101,173 95,168 93,161 Z" fill="${fillFor('abs')}" opacity="${opFor('abs')}" stroke="${strokeFor('abs')}" stroke-width="1.2"/>
              <path d="M112,151 H127 V161 C125,168 119,173 112,173 Z" fill="${fillFor('abs')}" opacity="${opFor('abs')}" stroke="${strokeFor('abs')}" stroke-width="1.2"/>
            </g>

            <!-- Pelvis / Waist -->
            <path d="M77,174 L143,174 L138,195 L110,204 L82,195 Z" fill="#1C2029" stroke="#0F1117" stroke-width="1.2"/>

            <!-- Quads (Outer sweep + Rectus Femoris + VMO Teardrop) -->
            <g data-m="quads" data-action="focus-muscle">
              <!-- Left Quad -->
              <path d="M77,188 C68,214 68,246 75,274 L91,274 C90,248 89,220 92,196 Z" fill="${fillFor('quads')}" opacity="${opFor('quads')}" stroke="${strokeFor('quads')}" stroke-width="1.3"/>
              <path d="M92,196 L106,204 L103,274 L91,274 Z" fill="${fillFor('quads')}" opacity="${opFor('quads')}" stroke="${strokeFor('quads')}" stroke-width="1.3"/>
              <!-- Right Quad -->
              <path d="M143,188 C152,214 152,246 145,274 L129,274 C130,248 131,220 128,196 Z" fill="${fillFor('quads')}" opacity="${opFor('quads')}" stroke="${strokeFor('quads')}" stroke-width="1.3"/>
              <path d="M128,196 L114,204 L117,274 L129,274 Z" fill="${fillFor('quads')}" opacity="${opFor('quads')}" stroke="${strokeFor('quads')}" stroke-width="1.3"/>
            </g>

            <!-- Knees & Shins / Calves (Front peek) -->
            <ellipse cx="89" cy="284" rx="11" ry="9" fill="#232732" stroke="#0F1117" stroke-width="1.2"/>
            <ellipse cx="131" cy="284" rx="11" ry="9" fill="#232732" stroke="#0F1117" stroke-width="1.2"/>
            <path d="M78,294 C73,314 76,336 82,356 L96,356 C100,336 102,314 99,294 Z" fill="${fillFor('calves')}" opacity="0.72" stroke="${strokeFor('calves')}" stroke-width="1.2" data-m="calves"/>
            <path d="M142,294 C147,314 144,336 138,356 L124,356 C120,336 118,314 121,294 Z" fill="${fillFor('calves')}" opacity="0.72" stroke="${strokeFor('calves')}" stroke-width="1.2" data-m="calves"/>
            <path d="M80,358 L97,358 L98,370 L74,370 Z" fill="#1C2029"/>
            <path d="M123,358 L140,358 L146,370 L122,370 Z" fill="#1C2029"/>
          </svg>
        `;
      } else {
        return `
          <svg viewBox="0 0 220 380" class="${sizeClass} select-none" aria-label="Back anatomy muscle map">
            <defs>
              <linearGradient id="bk${n}" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#272B36"/>
                <stop offset="100%" stop-color="#191C24"/>
              </linearGradient>
            </defs>
            <!-- Head & Neck -->
            <path d="M96,18 C96,8 124,8 124,18 L123,38 C121,46 116,50 110,50 C104,50 99,46 97,38 Z" fill="url(#bk${n})" stroke="#0F1117" stroke-width="1.5"/>
            <rect x="100" y="48" width="20" height="14" rx="4" fill="url(#bk${n})"/>

            <!-- Upper Back, Traps & Rhomboids (Diamond) -->
            <path d="M100,56 L120,56 L146,72 L134,108 L110,126 L86,108 L74,72 Z" fill="${fillFor('back')}" opacity="${opFor('back')}" stroke="${strokeFor('back')}" stroke-width="1.4" data-m="back"/>
            <!-- Lats (V-Taper Wings) -->
            <path d="M74,94 L92,114 L92,144 L78,140 C72,126 70,110 74,94 Z" fill="${fillFor('back')}" opacity="${opFor('back')}" stroke="${strokeFor('back')}" stroke-width="1.3" data-m="back"/>
            <path d="M146,94 L128,114 L128,144 L142,140 C148,126 150,110 146,94 Z" fill="${fillFor('back')}" opacity="${opFor('back')}" stroke="${strokeFor('back')}" stroke-width="1.3" data-m="back"/>

            <!-- Rear Deltoids (Shoulders) -->
            <path d="M74,71 C59,75 52,89 55,104 C62,107 70,103 75,93 Z" fill="${fillFor('shoulders')}" opacity="${opFor('shoulders')}" stroke="${strokeFor('shoulders')}" stroke-width="1.4" data-m="shoulders"/>
            <path d="M146,71 C161,75 168,89 165,104 C158,107 150,103 145,93 Z" fill="${fillFor('shoulders')}" opacity="${opFor('shoulders')}" stroke="${strokeFor('shoulders')}" stroke-width="1.4" data-m="shoulders"/>

            <!-- Triceps (Horseshoe back of arms) -->
            <path d="M54,104 C49,122 50,140 57,153 C65,152 71,142 72,124 C72,112 69,105 63,103 Z" fill="${fillFor('triceps')}" opacity="${opFor('triceps')}" stroke="${strokeFor('triceps')}" stroke-width="1.4" data-m="triceps"/>
            <path d="M166,104 C171,122 170,140 163,153 C155,152 149,142 148,124 C148,112 151,105 157,103 Z" fill="${fillFor('triceps')}" opacity="${opFor('triceps')}" stroke="${strokeFor('triceps')}" stroke-width="1.4" data-m="triceps"/>

            <!-- Forearms -->
            <path d="M52,154 C46,172 41,192 40,208 L49,212 C54,196 61,176 64,154 Z" fill="url(#bk${n})" stroke="#0F1117" stroke-width="1.2"/>
            <path d="M168,154 C174,172 179,192 180,208 L171,212 C166,196 159,176 156,154 Z" fill="url(#bk${n})" stroke="#0F1117" stroke-width="1.2"/>

            <!-- Lower Back (Spinal Erectors) -->
            <path d="M93,128 L108,128 L108,166 L86,166 C87,152 89,140 93,128 Z" fill="${fillFor('lowerback')}" opacity="${opFor('lowerback')}" stroke="${strokeFor('lowerback')}" stroke-width="1.3" data-m="lowerback"/>
            <path d="M127,128 L112,128 L112,166 L134,166 C133,152 131,140 127,128 Z" fill="${fillFor('lowerback')}" opacity="${opFor('lowerback')}" stroke="${strokeFor('lowerback')}" stroke-width="1.3" data-m="lowerback"/>

            <!-- Glutes -->
            <path d="M77,168 C71,182 72,202 84,212 L108,210 L108,168 Z" fill="${fillFor('glutes')}" opacity="${opFor('glutes')}" stroke="${strokeFor('glutes')}" stroke-width="1.4" data-m="glutes"/>
            <path d="M143,168 C149,182 148,202 136,212 L112,210 L112,168 Z" fill="${fillFor('glutes')}" opacity="${opFor('glutes')}" stroke="${strokeFor('glutes')}" stroke-width="1.4" data-m="glutes"/>

            <!-- Hamstrings -->
            <path d="M74,212 C70,236 72,260 79,278 L103,278 C106,258 107,236 106,213 Z" fill="${fillFor('hamstrings')}" opacity="${opFor('hamstrings')}" stroke="${strokeFor('hamstrings')}" stroke-width="1.4" data-m="hamstrings"/>
            <path d="M146,212 C150,236 148,260 141,278 L117,278 C114,258 113,236 114,213 Z" fill="${fillFor('hamstrings')}" opacity="${opFor('hamstrings')}" stroke="${strokeFor('hamstrings')}" stroke-width="1.4" data-m="hamstrings"/>

            <!-- Calves (Gastrocnemius diamond heads) -->
            <path d="M79,286 C72,306 73,328 82,354 L96,354 C103,328 104,306 99,286 Z" fill="${fillFor('calves')}" opacity="${opFor('calves')}" stroke="${strokeFor('calves')}" stroke-width="1.4" data-m="calves"/>
            <path d="M141,286 C148,306 147,328 138,354 L124,354 C117,328 116,306 121,286 Z" fill="${fillFor('calves')}" opacity="${opFor('calves')}" stroke="${strokeFor('calves')}" stroke-width="1.4" data-m="calves"/>
            <path d="M80,356 L97,356 L98,370 L76,370 Z" fill="#1C2029"/>
            <path d="M123,356 L140,356 L144,370 L122,370 Z" fill="#1C2029"/>
          </svg>
        `;
      }
    }
  MT.anatomy = { svg, recoveryColor };
})(typeof globalThis !== 'undefined' ? globalThis : this);
