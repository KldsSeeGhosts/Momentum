/* Everything that leaves the phone, only when the lifter asks: the coach
   package (.zip), the summary message, the read-only link, CSV and backups. */
(function (root) {
  'use strict';
  const MT = root.MT || (root.MT = {});
  const E = MT.engine;
  const S = {};

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  S.esc = esc;

  /* ---------- zip (stored, no compression: video is already compressed) ---------- */
  const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crcUpdate = (c, buf) => { for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return c >>> 0; };
  const readBytes = (blob) => (blob.arrayBuffer ? blob.arrayBuffer() : new Response(blob).arrayBuffer()).then((b) => new Uint8Array(b));
  async function crcOf(blob) {
    let c = 0xffffffff;
    for (let at = 0; at < blob.size; at += 4 << 20) c = crcUpdate(c, await readBytes(blob.slice(at, at + (4 << 20))));
    return (c ^ 0xffffffff) >>> 0;
  }
  const header = (size, fields) => {
    const b = new Uint8Array(size), v = new DataView(b.buffer);
    let o = 0;
    for (const [n, val] of fields) { if (n === 2) v.setUint16(o, val, true); else v.setUint32(o, val >>> 0, true); o += n; }
    return b;
  };
  // entries: [{ name, data: string | Blob }]
  S.zip = async function (entries) {
    const parts = [], central = [], enc = new TextEncoder();
    let offset = 0;
    const now = new Date();
    const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    for (const e of entries) {
      const name = enc.encode(e.name);
      const blob = typeof e.data === 'string' ? new Blob([enc.encode(e.data)]) : e.data;
      const crc = await crcOf(blob);
      const local = header(30, [[4, 0x04034b50], [2, 20], [2, 0x0800], [2, 0], [2, time], [2, date], [4, crc], [4, blob.size], [4, blob.size], [2, name.length], [2, 0]]);
      parts.push(local, name, blob);
      central.push(header(46, [[4, 0x02014b50], [2, 20], [2, 20], [2, 0x0800], [2, 0], [2, time], [2, date], [4, crc], [4, blob.size], [4, blob.size], [2, name.length], [2, 0], [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), name);
      offset += 30 + name.length + blob.size;
    }
    const size = central.reduce((a, p) => a + p.length, 0);
    const end = header(22, [[4, 0x06054b50], [2, 0], [2, 0], [2, entries.length], [2, entries.length], [4, size], [4, offset], [2, 0]]);
    return new Blob([...parts, ...central, end], { type: 'application/zip' });
  };
  // Reads stored or deflated entries. Returns Map(name -> Blob).
  S.unzip = async function (blob) {
    const tail = await readBytes(blob.slice(Math.max(0, blob.size - 66000)));
    let at = tail.length - 22;
    while (at >= 0 && !(tail[at] === 0x50 && tail[at + 1] === 0x4b && tail[at + 2] === 5 && tail[at + 3] === 6)) at--;
    if (at < 0) throw new Error("That file isn't a zip.");
    const tv = new DataView(tail.buffer, at);
    const count = tv.getUint16(10, true), size = tv.getUint32(12, true), start = tv.getUint32(16, true);
    const dir = await readBytes(blob.slice(start, start + size));
    const dv = new DataView(dir.buffer);
    const out = new Map();
    let o = 0;
    for (let i = 0; i < count; i++) {
      const method = dv.getUint16(o + 10, true), csize = dv.getUint32(o + 20, true), nlen = dv.getUint16(o + 28, true);
      const xlen = dv.getUint16(o + 30, true), clen = dv.getUint16(o + 32, true), lo = dv.getUint32(o + 42, true);
      const name = new TextDecoder().decode(dir.subarray(o + 46, o + 46 + nlen));
      const lh = new DataView((await readBytes(blob.slice(lo, lo + 30))).buffer);
      const from = lo + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
      let data = blob.slice(from, from + csize);
      if (method === 8) data = await new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
      else if (method !== 0) throw new Error('This zip uses a format the app cannot read.');
      out.set(name, data);
      o += 46 + nlen + xlen + clen;
    }
    return out;
  };

  /* ---------- What goes in a report ---------- */
  // scope: 'day' | 'week' | 'block', around the given week/day of a block
  S.report = function (db, blockId, scope, wi, di, videos) {
    const idx = E.index(db);
    const block = db.blocks.find((b) => b.id === blockId);
    const out = { name: db.profile.name, units: db.profile.units, block: block ? block.name : '', made: new Date().toISOString(), maxes: {}, days: [] };
    for (const lift of E.MAIN) { const m = E.estimateMax(db, lift, 'comp', undefined, idx); if (m) out.maxes[lift] = Math.round(m.value); }
    if (!block) return out;
    // The coach reads weights in the units their plan is written in.
    const inPlan = (l) => E.convertText(l.load || '', l.unit || db.profile.units, db.profile.units);
    block.weeks.forEach((w, i) => {
      if (scope !== 'block' && i !== wi) return;
      w.days.forEach((d, j) => {
        if (scope === 'day' && j !== di) return;
        const lines = d.items.filter((it) => { const l = db.logs[it.id]; return (l && (E.isDone(l) || l.cue || l.feel || l.link)) || (videos || []).some((v) => v.itemId === it.id); }).map((it) => {
          const l = db.logs[it.id] || {};
          const sets = (l.sets || []).filter(Boolean).length;
          return {
            id: it.id, name: it.name, plan: [`${it.sets} × ${it.reps}`, it.rpe && `RPE ${it.rpe}`, it.load].filter(Boolean).join(' · '),
            load: inPlan(l), reps: (l.reps || []).filter(Boolean).join(' / '), sets, rpe: l.rpe || '', feel: l.feel || '', cue: l.cue || '', link: l.link || '',
            videos: (videos || []).filter((v) => v.itemId === it.id)
          };
        });
        if (!lines.length) return;
        const s = db.sessions[d.id] || {};
        out.days.push({ week: w.name, day: d.name, when: s.start || null, seconds: s.seconds || 0, lines });
      });
    });
    return out;
  };
  const when = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : '');
  const mins = (sec) => (sec ? `${Math.round(sec / 60)} min` : '');

  S.summaryText = function (r) {
    const out = [`${r.name || 'Training'}: ${r.block}`];
    const m = Object.entries(r.maxes).map(([k, v]) => `${k} ${v}`).join(', ');
    if (m) out.push(`Estimated maxes (${r.units}): ${m}`);
    for (const d of r.days) {
      out.push('', [d.week, d.day, when(d.when), mins(d.seconds)].filter(Boolean).join(' · '));
      for (const l of d.lines) {
        out.push(`- ${l.name}: ${[l.load && `${l.load}`, l.reps && `reps ${l.reps}`, l.rpe && `RPE ${l.rpe}`, l.feel].filter(Boolean).join(', ') || 'done'} (plan ${l.plan})` + (l.cue ? ` — ${l.cue}` : ''));
      }
    }
    if (!r.days.length) out.push('', 'Nothing logged in this range yet.');
    return out.join('\n');
  };

  const safeLink = (u) => (/^https?:\/\//i.test(u) ? u : '');
  // Body of the coach's read-only view, used in the zip and behind the link.
  S.reportBody = function (r, fileFor) {
    const max = Object.entries(r.maxes || {}).map(([k, v]) => `<div class="m"><b>${esc(v)}</b><span>${esc(k)} est. max (${esc(r.units)})</span></div>`).join('');
    const days = (r.days || []).map((d) => `<section><h2>${esc(d.week)} · ${esc(d.day)}</h2><p class="d">${esc([when(d.when), mins(d.seconds)].filter(Boolean).join(' · '))}</p>${(d.lines || []).map((l) => `
      <article><h3>${esc(l.name)}</h3><p class="p">Plan: ${esc(l.plan)}</p>
      <p class="a"><b>${esc(l.load || 'Done')}</b>${l.reps ? ` · reps ${esc(l.reps)}` : ''}${l.rpe ? ` · RPE ${esc(l.rpe)}` : ''}${l.feel ? ` · ${esc(l.feel)}` : ''}</p>
      ${l.cue ? `<p class="c">${esc(l.cue)}</p>` : ''}${safeLink(l.link) ? `<p><a href="${esc(l.link)}" rel="noopener noreferrer">Video link</a></p>` : ''}
      ${fileFor ? (l.videos || []).map((v) => `<video controls playsinline preload="metadata" src="${esc(fileFor(v))}"></video>`).join('') : ''}</article>`).join('')}</section>`).join('');
    return `<header><h1>${esc(r.name || 'Training')}</h1><p>${esc(r.block)}</p></header><div class="ms">${max}</div>${days || '<p>Nothing logged in this range.</p>'}`;
  };
  const REPORT_CSS = 'body{margin:0;background:#0A0B0E;color:#F1F5F9;font:15px/1.45 -apple-system,system-ui,sans-serif;padding:20px;max-width:640px;margin-inline:auto}h1{margin:0;font-size:24px}header p{color:#FCA5A5;margin:4px 0 16px}.ms{display:flex;gap:8px;flex-wrap:wrap}.m{flex:1;background:#14161C;border:1px solid #23262F;border-radius:14px;padding:10px}.m b{font-size:22px;display:block}.m span{font-size:11px;color:#94A3B8}h2{font-size:16px;margin:24px 0 0}.d{color:#94A3B8;margin:2px 0 8px;font-size:12px}article{background:#14161C;border:1px solid #23262F;border-radius:14px;padding:12px;margin:8px 0}h3{margin:0;font-size:15px}.p{color:#94A3B8;margin:4px 0;font-size:13px}.a{margin:4px 0}.a b{color:#FCA5A5;font-size:18px}.c{border-left:3px solid #B91C1C;padding-left:8px}video{width:100%;border-radius:10px;margin-top:8px;background:#000}a{color:#FCA5A5}';
  S.REPORT_CSS = REPORT_CSS;
  S.reportHtml = (r, fileFor) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(r.name || 'Training')} · ${esc(r.block)}</title><style>${REPORT_CSS}</style></head><body>${S.reportBody(r, fileFor)}</body></html>`;

  const csvCell = (v) => { let s = String(v == null ? '' : v); if (/^[=+\-@]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  S.csv = function (db) {
    const rows = [['Block', 'Week', 'Day', 'Exercise', 'Sets', 'Reps', 'RPE', 'Load', 'Actual', 'Reps done', 'Actual RPE', 'Feel', 'Notes', 'My cues', 'Link']];
    for (const r of E.timeline(db)) {
      const l = db.logs[r.item.id] || {};
      rows.push([r.block.name, r.week.name, r.day.name, r.item.name, r.item.sets, r.item.reps, r.item.rpe, r.item.load, E.convertText(l.load || '', l.unit || db.profile.units, db.profile.units), (l.reps || []).filter(Boolean).join('/'), l.rpe, l.feel, r.item.note, l.cue, l.link]);
    }
    return rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  };

  const safeName = (s) => String(s || 'lift').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'lift';
  S.safeName = safeName;
  const extOf = (type) => (/quicktime/.test(type) ? 'mov' : /webm/.test(type) ? 'webm' : 'mp4');
  S.videoFileName = (v) => `${safeName(v.label)}-${v.id.slice(-6)}.${extOf(v.type || '')}`;

  // videos: records with .blob
  S.coachZip = async function (db, report, videos) {
    const used = new Set();
    report.days.forEach((d) => d.lines.forEach((l) => l.videos.forEach((v) => used.add(v.id))));
    const entries = [
      { name: 'report.html', data: S.reportHtml(report, (v) => 'videos/' + S.videoFileName(v)) },
      { name: 'summary.txt', data: S.summaryText(report) }
    ];
    for (const v of videos) if (used.has(v.id)) entries.push({ name: 'videos/' + S.videoFileName(v), data: v.blob });
    return S.zip(entries);
  };

  S.backupZip = async function (db, videos) {
    const meta = videos.map((v) => { const o = Object.assign({}, v); delete o.blob; o.file = 'videos/' + S.videoFileName(v); return o; });
    return S.zip([{ name: 'backup.json', data: JSON.stringify(Object.assign({}, db, { videoIndex: meta })) }].concat(videos.map((v) => ({ name: 'videos/' + S.videoFileName(v), data: v.blob }))));
  };

  /* ---------- Link: the report itself, packed into the part after # ---------- */
  const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  // JSON, raw DEFLATE where the browser can, base64url. "z" packed, "p" plain.
  S.pack = async function (value) {
    const bytes = new TextEncoder().encode(JSON.stringify(value));
    if (typeof CompressionStream !== 'undefined') {
      const packed = await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer();
      return 'z' + b64(new Uint8Array(packed));
    }
    return 'p' + b64(bytes);
  };
  // Stops unpacking past `limit` bytes, so a small link can't blow up into a huge one.
  S.unpack = async function (code, limit) {
    const max = limit || 2000000;
    let bytes = unb64(code.slice(1));
    if (code[0] === 'z') {
      const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      const parts = [];
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > max) { reader.cancel().catch(() => {}); throw new Error('too big'); }
        parts.push(value);
      }
      bytes = await readBytes(new Blob(parts));
    } else if (code[0] !== 'p' || bytes.length > max) throw new Error('bad link');
    return JSON.parse(new TextDecoder().decode(bytes));
  };
  S.encodeLink = async function (report) {
    const slim = Object.assign({}, report, { days: report.days.map((d) => Object.assign({}, d, { lines: d.lines.map((l) => { const o = Object.assign({}, l); delete o.videos; delete o.id; for (const k of Object.keys(o)) if (o[k] === '' || o[k] === 0) delete o[k]; return o; }) })) });
    return S.pack(slim);
  };
  S.decodeLink = async function (code) {
    const r = await S.unpack(code);
    if (!r || !Array.isArray(r.days)) throw new Error('bad link');
    return r;
  };

  MT.share = S;
})(typeof globalThis !== 'undefined' ? globalThis : this);
