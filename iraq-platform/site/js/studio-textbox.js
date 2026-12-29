/* MEDIXA Study Studio — text boxes and sticky notes, edited in place (2026-12-23، بطلب محمد: «اضافة النص صعبة جداً ولا
   يمكن تحريك النص وتغيير حجمه بسهولة»).
   One live box over the page, in one of two modes:
     select: frame + handles. Drag anywhere = move, corner = bigger / smaller text, side = width (the text rewraps), tap = type.
     edit:   the same frame with a caret inside; the text looks exactly as it will be saved. Border and handles still work.
   While a box is live its saved copy is hidden on the ink layer (S.skip); each finished gesture is one undo step.
   Geometry stays in page fractions; sizes are in 1/800 of the page width, as in studio-ink. */
(function () {
  'use strict';
  const M = window.MedixaStudio; if (!M) return;
  const C = M.C, S = M.S, HEX6 = /^#[0-9a-f]{6}$/i;
  const COLORS = [['#18334b', 'كحلي'], ['#e43d56', 'أحمر'], ['#2f6fed', 'أزرق'], ['#168c8c', 'تركوازي'], ['#e67e22', 'برتقالي'], ['#7c4dff', 'بنفسجي']];
  const FILLS = [['#fff3a3', 'أصفر'], ['#cdeff0', 'سماوي'], ['#ffd9de', 'وردي'], ['#dcf3c6', 'أخضر'], ['#ffb3a7', 'مرجاني'], ['#dcd2ff', 'بنفسجي فاتح'], ['#ffffff', 'أبيض']];
  const NOTE = 0.28, ICON_W = 44 / 800;                          /* a note's side and its folded icon, in page widths */
  const SIZES = [10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 60, 72, 96], MIN = 6, MAX = 96;
  const isText = s => !!s && (s.tool === 'text' || s.tool === 'sticky');
  const rtlOf = t => /[\u0590-\u08ff]/.test(t), clamp = C.clamp, byId = id => S.items.find(s => s && s.id === id);
  const phone = () => matchMedia('(max-width: 720px)').matches;
  const el = (tag, cls) => { const n = document.createElement(tag); if (cls) n.className = cls; return n; };
  const svg = d => '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const IC = {
    move: '<path d="M12 3v18M3 12h18M12 3l-2.5 2.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5"/>',
    edit: '<path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z"/><path d="m14.5 7.5 3 3"/>',
    minus: '<path d="M6 12h12"/>', plus: '<path d="M6 12h12M12 6v12"/>',
    l: '<path d="M4 6h16M4 12h10M4 18h13"/>', c: '<path d="M4 6h16M7 12h10M5.5 18h13"/>', r: '<path d="M4 6h16M10 12h10M7 18h13"/>',
    fold: '<path d="M14 10V4M14 10h6M14 10l6-6M10 14v6M10 14H4M10 14l-6 6"/>',
    dup: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>',
    del: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', done: '<path d="m5 12 5 5 9-10"/>'
  };
  let A = null;                                                  /* the live box: {pg, id, d, mode, root, ta, g, ax, rtl} */
  let bar = null, B = {}, mine = false, closedStamp = -1, handledAt = -1e9, press = null, raf = 0;

  /* ---------- geometry ---------- */
  const lim = pg => ({ x0: -pg.ext.l, y0: -pg.ext.t, x1: 1 + pg.ext.r, y1: 1 + pg.ext.b });
  const placeholder = d => d.tool === 'sticky' ? 'اكتب الملاحظة' : 'اكتب هنا';
  function layout() {
    if (!A) return; const { pg, d, root, ta } = A, L = lim(pg), rtl = d.text.trim() ? rtlOf(d.text) : true;
    if (d.aw) {
      if (A.rtl !== undefined && rtl !== A.rtl && !A.fresh) A.ax = rtl ? d.x + d.w : d.x;   /* an edited box keeps the side its text starts from */
      const room = rtl ? A.ax - L.x0 : L.x1 - A.ax, want = M.textWidth(d.text ? d : Object.assign({}, d, { text: placeholder(d) }));
      d.w = Math.min(Math.max(0.03, want), Math.max(room, 0.12)); d.x = rtl ? A.ax - d.w : A.ax;
    }
    A.rtl = rtl;
    d.w = Math.min(d.w, L.x1 - L.x0); d.h = Math.max(M.fitTextHeight(d, pg), d.bh || 0);
    d.x = clamp(d.x, L.x0, L.x1 - d.w); d.y = clamp(d.y, L.y0, Math.max(L.y0, L.y1 - d.h));
    const fs = d.size * pg.cssW / 800;
    root.style.left = (d.x + pg.ext.l) * pg.cssW + 'px'; root.style.top = (d.y + pg.ext.t) * pg.cssH + 'px';
    root.style.width = d.w * pg.cssW + 'px'; root.style.height = d.h * pg.cssH + 'px';
    root.classList.toggle('is-low', d.h * pg.cssH < 52);          /* one short line: only two corners, so they never touch */
    ta.dir = rtl ? 'rtl' : 'ltr'; ta.style.textAlign = d.al ? { l: 'left', c: 'center', r: 'right' }[d.al] : rtl ? 'right' : 'left';
    /* iPhone zooms the whole page into a field whose font is under 16px: lay it out at 16px and scale it back */
    const k = Math.max(1, 16 / fs), F = fs * k; ta.style.width = ta.style.height = k * 100 + '%';
    ta.style.font = M.textFont(d, F); ta.style.lineHeight = '1.35'; ta.style.padding = F * 0.4 + 'px'; ta.style.color = d.color; ta.style.caretColor = d.color;
    ta.style.background = d.tool === 'sticky' ? d.fill || FILLS[0][0] : 'transparent';
    ta.style.transform = 'scale(' + 1 / k + ')' + (d.tool === 'sticky' ? '' : ' translateY(' + M.textShift(d, F).toFixed(2) + 'px)');
    if (ta.scrollTop) ta.scrollTop = 0;
    drawKids(); syncBar(); place();
  }

  /* ---------- what is written on a note travels and folds with it ---------- */
  function kidsOf(pg, note) {
    const at = S.items.indexOf(note), b = C.bounds(note);
    return S.items.filter((s, i) => {
      if (!s || i <= at || s.page !== pg.n || s.tool === 'sticky' || s.tool === 'texthl' || s.tool === 'highlight' || !C.validStroke(s) || M.folded(s)) return false;
      const q = C.bounds(s), x = (q[0] + q[2]) / 2, y = (q[1] + q[3]) / 2; return x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];
    });
  }
  /* the live box covers the ink layer, so the writing on it is repeated on top of the box */
  function drawKids() {
    const cv = A.kc; if (!cv) return; const { pg, d, kids } = A, W = d.w * pg.cssW, H = d.h * pg.cssH, k = Math.min(devicePixelRatio || 1, 2), ref = A.g && A.g.k === 'move' ? A.org : d;
    cv.width = Math.max(1, Math.round(W * k)); cv.height = Math.max(1, Math.round(H * k));
    const ctx = cv.getContext('2d'); ctx.scale(k, k); ctx.translate(-ref.x * pg.cssW, -ref.y * pg.cssH);
    for (const s of kids) M.drawStroke(ctx, s, pg.cssW, pg.cssH);
  }
  /* one edit of a saved item; returns its history step */
  function edit(id, props) {
    const cur = byId(id), before = {}; for (const k of Object.keys(props)) before[k] = cur[k] === undefined ? null : cur[k];
    S.items[S.items.indexOf(cur)] = Object.assign({}, cur, props); return { k: 'edit', id, before, after: props };
  }
  const shifted = (s, dx, dy) => ({ points: s.points.map(p => [p[0] + dx, p[1] + dy].concat(p.slice(2))), rev: (s.rev || 1) + 1 });
  const redraw = n => { M.rebuildIndexPage(n); M.invalidate(n); };
  function fold() {
    if (!A || A.d.tool !== 'sticky') return; if (A.g) gestureEnd(false); save(); const pg = A.pg, s = A.id && byId(A.id); if (!s) return;
    const kids = kidsOf(pg, s), mine = new Set(kids.map(k => k.id)); drop();
    const ops = [edit(s.id, { min: 1, mw: ICON_W, mh: ICON_W * pg.cssW / pg.cssH, fx: s.points[0][0], fy: s.points[0][1], rev: (s.rev || 1) + 1 })];
    for (const k of S.items.filter(k => k && (mine.has(k.id) || k.on === s.id))) ops.push(edit(k.id, { on: mine.has(k.id) ? s.id : null, rev: (k.rev || 1) + 1 }));
    M.commit(ops); redraw(pg.n);
  }
  function unfold(pg, s) {
    close(); const dx = s.points[0][0] - (s.fx === undefined ? s.points[0][0] : s.fx), dy = s.points[0][1] - (s.fy === undefined ? s.points[0][1] : s.fy);
    const ops = [edit(s.id, { min: null, rev: (s.rev || 1) + 1 })];
    if (dx || dy) for (const k of S.items.filter(k => k && k.on === s.id)) ops.push(edit(k.id, shifted(k, dx, dy)));   /* the icon was moved while folded */
    M.commit(ops); redraw(pg.n); open(pg, byId(s.id), { mode: 'select' });
  }

  /* ---------- open / save / close ---------- */
  const hide = () => { S.skip = A && A.id ? new Set([A.id, ...A.kids.map(k => k.id)]) : null; if (A) M.invalidate(A.pg.n); };
  function open(pg, item, o) {
    o = o || {}; close(); if (M.selection && M.selection.count()) M.selection.clear();
    let d;
    if (item) d = { tool: item.tool, text: item.text, size: item.size || 18, bold: !!item.bold, italic: !!item.italic, color: item.color || '#18334b', fill: item.fill || null, al: item.al || null, aw: !!item.aw, bh: item.bh || 0, x: item.points[0][0], y: item.points[0][1], w: item.w || 0.28, h: item.h || 0.1 };
    else {
      const st = M.style('text') || {}, tool = o.tool || 'text', fixed = o.w || (tool === 'sticky' ? 0.28 : 0);
      d = { tool, text: '', size: clamp(st.size || 18, MIN, MAX), bold: !!st.bold, italic: !!st.italic, color: HEX6.test(st.color || '') ? st.color : '#18334b', fill: tool === 'sticky' ? FILLS[0][0] : null, al: null, aw: !fixed, x: o.at[0], y: o.at[1], w: fixed || 0.1, h: 0.04 };
      if (!o.w && d.size === 18 && pg.cssW < 620) d.size = Math.min(28, Math.round(14 * 800 / pg.cssW));   /* the default size is unreadable on a phone-wide page */
      if (tool === 'sticky') { d.w = o.w || NOTE; d.bh = d.w * pg.cssW / pg.cssH; d.h = d.bh; d.aw = false; }   /* a square sheet of paper */
      else d.y -= d.size * 0.9 * pg.cssW / 800 / pg.cssH;        /* the caret lands where the student tapped */
    }
    const root = el('div', 'st-editor st-tb'), ta = el('textarea');
    root.dataset.kind = d.tool; root.setAttribute('role', 'group'); root.setAttribute('aria-label', d.tool === 'sticky' ? 'ملاحظة لاصقة' : 'مربع نص');
    ta.maxLength = C.LIMITS.text; ta.value = d.text; ta.placeholder = placeholder(d); ta.spellcheck = false; ta.setAttribute('aria-label', d.tool === 'sticky' ? 'نص الملاحظة اللاصقة' : 'نص التعليق');
    root.append(ta);
    const kids = item && item.tool === 'sticky' ? kidsOf(pg, item) : [], kc = kids.length ? el('canvas', 'tb-ink') : null; if (kc) { kc.setAttribute('aria-hidden', 'true'); root.append(kc); }
    for (const k of ['nw', 'ne', 'sw', 'se', 'w', 'e']) { const h = el('i', 'tb-h th-' + k); h.dataset.h = k; h.setAttribute('aria-hidden', 'true'); root.append(h); }
    A = { pg, kids, kc, org: { x: d.x, y: d.y }, id: item ? item.id : null, d, mode: '', root, ta, g: null, fresh: !item, rtl: undefined, ax: item ? (rtlOf(d.text) ? d.x + d.w : d.x) : d.x };
    A.base = JSON.stringify(M.style('text') || {});
    ta.addEventListener('input', () => { if (!A || A.ta !== ta) return; d.text = ta.value; layout(); });
    ta.addEventListener('keydown', e => {
      if (e.isComposing) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (d.text.trim()) { save(); setMode('select'); } else close(); }
      else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); close(); }
    });
    root.addEventListener('pointerdown', onRootDown); root.addEventListener('pointermove', e => { if (A && A.g && A.g.id === e.pointerId) gesture(e); });
    for (const t of ['pointerup', 'pointercancel']) root.addEventListener(t, e => { if (A && A.g && A.g.id === e.pointerId) gestureEnd(t === 'pointercancel'); });
    root.addEventListener('contextmenu', e => { if (e.target !== ta) e.preventDefault(); });
    pg.wrap.append(root); hide(); buildBar(); A.ro = window.ResizeObserver ? new ResizeObserver(() => { if (A && A.root === root) layout(); }) : null; if (A.ro) A.ro.observe(pg.ink);
    setMode(o.mode || 'edit', o.quiet);
    if (!item && d.tool === 'sticky' && A.mode === 'select') save();   /* the paper stays even before anything is written on it */
    return A;
  }
  function setMode(m, quiet) {
    if (!A) return; A.mode = m; const { root, ta } = A;
    root.classList.toggle('is-edit', m === 'edit'); ta.readOnly = m !== 'edit'; ta.tabIndex = m === 'edit' ? 0 : -1;
    layout();
    if (m === 'edit' && !quiet) { ta.focus({ preventScroll: true }); try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch {} setTimeout(reveal, 60); }
    else if (m !== 'edit' && document.activeElement === ta) ta.blur();
  }
  /* what differs from the saved copy becomes one history step */
  function save() {
    if (!A) return; const { d, pg } = A, text = d.text.replace(/\s+$/, ''), cur = A.id && byId(A.id);
    if (A.id && !cur) return;                                    /* removed meanwhile (undo, clear page) */
    if (!text && d.tool !== 'sticky') { if (cur) { M.commit(M.removeItems([A.id])); A.id = null; hide(); } return; }
    const want = { text, size: d.size, bold: d.bold, italic: d.italic, color: d.color, al: d.al, aw: d.aw || null, w: d.w, h: Math.max(M.fitTextHeight(Object.assign({}, d, { text }), pg), d.bh || 0), points: [[d.x, d.y]] };
    if (d.tool === 'sticky') { want.fill = d.fill; want.bh = d.bh || null; }
    if (!cur) {
      const s = { id: C.newId(), v: 2, rev: 1, page: pg.n, tool: d.tool, width: 3 };
      for (const k of Object.keys(want)) if (want[k] !== null && want[k] !== false) s[k] = want[k];
      if (!C.validStroke(s)) return;
      A.id = s.id; A.fresh = false; const op = M.addItem(s); M.commit([op]); hide(); return;
    }
    const was = { size: cur.size || 18, bold: !!cur.bold, italic: !!cur.italic, color: cur.color || '#18334b', al: cur.al || null, aw: cur.aw || null, text: cur.text, fill: cur.fill || FILLS[0][0], bh: cur.bh || null }, props = {};
    const moved = Math.abs(cur.points[0][0] - d.x) > 1e-6 || Math.abs(cur.points[0][1] - d.y) > 1e-6, near = (a, b) => Math.abs((a || 0) - b) < 1e-6;
    for (const k of Object.keys(was)) if (k in want && want[k] !== was[k]) props[k] = want[k];
    if (moved && A.touched) props.points = want.points;
    if (A.touched || Object.keys(props).length) { if (!near(cur.w, want.w)) props.w = want.w; if (!near(cur.h, want.h)) props.h = want.h; if (moved && !props.points) props.points = want.points; }
    if (!Object.keys(props).length) return;
    props.rev = (cur.rev || 1) + 1; const n = Object.assign({}, cur, props); if (!C.validStroke(n)) return;
    const before = {}; for (const k of Object.keys(props)) before[k] = cur[k] === undefined ? null : cur[k];
    S.items[S.items.indexOf(cur)] = n; const ops = [{ k: 'edit', id: cur.id, before, after: props }];
    if (A.carry && props.points) { const dx = d.x - cur.points[0][0], dy = d.y - cur.points[0][1]; for (const k of A.kids) if (byId(k.id)) ops.push(edit(k.id, shifted(byId(k.id), dx, dy))); A.kids = A.kids.map(k => byId(k.id)).filter(Boolean); }
    A.carry = false; A.org = { x: d.x, y: d.y }; M.rebuildIndexPage(pg.n); M.commit(ops); A.touched = false;
  }
  function drop() {
    const a = A; if (!a) return; A = null; if (a.ro) a.ro.disconnect(); S.skip = null; a.root.remove(); M.invalidate(a.pg.n);
    if (bar) { bar.hidden = true; B.pal.hidden = true; } document.documentElement.classList.remove('st-tb-on');
  }
  function close() { if (!A) return; if (A.g) gestureEnd(false); save(); drop(); }

  /* ---------- gestures on the frame ---------- */
  function handleAt(e) {
    const mouse = e.pointerType === 'mouse', b = A.root.getBoundingClientRect(), inside = e.clientX > b.left && e.clientX < b.right && e.clientY > b.top && e.clientY < b.bottom;
    let best = null, bd = inside ? (mouse ? 9 : 14) : (mouse ? 16 : 28);
    for (const h of A.root.querySelectorAll('.tb-h')) {
      const r = h.getBoundingClientRect(); if (!r.width) continue;
      const q = Math.hypot(e.clientX - (r.left + r.right) / 2, e.clientY - (r.top + r.bottom) / 2); if (q < bd) { bd = q; best = h.dataset.h; }
    }
    return best || 'move';
  }
  function onRootDown(e) {
    if (!A || A.g || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (A.mode === 'edit' && e.target === A.ta) return;           /* the caret */
    e.preventDefault(); start(e, handleAt(e)); try { A.root.setPointerCapture(e.pointerId); } catch {}
  }
  function start(e, k) { A.g = { id: e.pointerId, k, x: e.clientX, y: e.clientY, d0: Object.assign({}, A.d), ax0: A.ax, moved: false }; A.root.dataset.drag = k; }
  function gesture(e) {
    const g = A.g, { pg, d } = A, o = g.d0, px = e.clientX - g.x, py = e.clientY - g.y;
    if (!g.moved && Math.hypot(px, py) < (e.pointerType === 'mouse' ? 3 : 6)) return;
    if (!g.moved) { g.moved = true; A.touched = true; A.root.classList.add('is-drag'); if (bar) bar.classList.add('is-away'); }
    const L = lim(pg), dx = px / pg.cssW, dy = py / pg.cssH, right = o.x + o.w, bottom = o.y + o.h;
    if (g.k === 'move') { A.carry = true; d.x = clamp(o.x + dx, L.x0, L.x1 - o.w); d.y = clamp(o.y + dy, L.y0, Math.max(L.y0, L.y1 - o.h)); A.ax = g.ax0 + d.x - o.x; }
    else if (g.k === 'e' || g.k === 'w') {                       /* width only: the text rewraps, its size stays */
      const min = Math.max(40 / pg.cssW, d.size * 1.8 / 800); d.aw = false;
      if (g.k === 'e') d.w = clamp(o.w + dx, min, L.x1 - o.x); else { d.w = clamp(o.w - dx, min, right - L.x0); d.x = right - d.w; }
    } else if (d.tool === 'sticky') {                            /* corner of a note: the paper, the writing stays its size */
      const sx = g.k.includes('e') ? 1 : -1, sy = g.k.includes('s') ? 1 : -1, mw = 60 / pg.cssW, mh = 60 / pg.cssH;
      d.aw = false; d.w = clamp(o.w + sx * dx, mw, sx > 0 ? L.x1 - o.x : right - L.x0); d.bh = clamp(o.h + sy * dy, mh, sy > 0 ? L.y1 - o.y : bottom - L.y0);
      d.x = sx > 0 ? o.x : right - d.w; d.h = Math.max(M.fitTextHeight(d, pg), d.bh); d.y = sy > 0 ? o.y : bottom - d.h;
    } else {                                                     /* corner: text and box together, from the opposite corner */
      const W = o.w * pg.cssW, H = o.h * pg.cssH, sx = g.k.includes('e') ? 1 : -1, sy = g.k.includes('s') ? 1 : -1, room = (sx > 0 ? L.x1 - o.x : right - L.x0) / o.w;
      const f0 = clamp(1 + (sx * px * W + sy * py * H) / (W * W + H * H), 0.05, Math.max(1, room));
      d.size = clamp(Math.round(o.size * f0 * 2) / 2, MIN, MAX); d.w = o.w * d.size / o.size;
      if (d.aw) d.w = M.textWidth(d);
      d.w = Math.min(d.w, L.x1 - L.x0); d.h = M.fitTextHeight(d, pg); d.x = sx > 0 ? o.x : right - d.w; d.y = sy > 0 ? o.y : bottom - d.h; A.ax = A.rtl ? d.x + d.w : d.x;
    }
    layout();
  }
  function gestureEnd(cancelled) {
    const g = A.g; A.g = null; delete A.root.dataset.drag; A.root.classList.remove('is-drag'); if (bar) bar.classList.remove('is-away');
    if (cancelled) { Object.assign(A.d, g.d0); A.ax = g.ax0; layout(); return; }
    if (g.moved) { if (g.k.length === 2 && A.d.tool !== 'sticky') remember(); if (A.id) save(); place(); return; }
    if (g.k === 'move' && A.mode === 'select') setMode('edit');  /* a tap on a selected box starts typing */
    else if (A.mode === 'edit') A.ta.focus({ preventScroll: true });
  }

  /* ---------- the bar ---------- */
  /* the next note starts like this one */
  function remember() { const { d } = A; mine = true; M.setStyle('text', { size: d.size, bold: d.bold, italic: d.italic, color: d.color }); mine = false; A.base = JSON.stringify(M.style('text')); }
  function apply(props) { if (!A) return; Object.assign(A.d, props); if ('size' in props) A.touched = true; layout(); remember(); if (A.mode === 'select') save(); }
  function step(n) { const s = A.d.size, i = n > 0 ? SIZES.find(v => v > s + 0.01) : [...SIZES].reverse().find(v => v < s - 0.01); if (i) apply({ size: i }); }
  function buildBar() {
    document.documentElement.classList.add('st-tb-on'); if (bar) { bar.hidden = false; return; }
    bar = el('div', 'st-tbbar'); bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'تنسيق النص');
    const row = el('div', 'tb-row'), btn = (cls, label, html, fn) => { const b = el('button', 'tb-b ' + cls); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.innerHTML = html; if (fn) b.addEventListener('click', fn); row.append(b); return b; };
    const sep = () => row.append(el('span', 'tb-sep'));
    const mv = B.mv = btn('tb-move', 'اسحب لتحريك النص', svg(IC.move));   /* reachable while the keyboard is open, when a small box is all caret */
    mv.addEventListener('pointerdown', e => { if (!A) return; e.preventDefault(); start(e, 'move'); try { mv.setPointerCapture(e.pointerId); } catch {} });
    mv.addEventListener('pointermove', e => { if (A && A.g && A.g.id === e.pointerId) gesture(e); });
    for (const t of ['pointerup', 'pointercancel']) mv.addEventListener(t, e => { if (A && A.g && A.g.id === e.pointerId) { A.g.k = A.g.moved ? 'move' : 'none'; gestureEnd(t === 'pointercancel'); } });
    B.edit = btn('tb-edit', 'تعديل النص', svg(IC.edit), () => A && setMode('edit')); sep();
    btn('tb-minus', 'تصغير النص', svg(IC.minus), () => A && step(-1));
    B.size = el('select', 'st-ed-size'); B.size.setAttribute('aria-label', 'حجم الخط'); B.size.addEventListener('change', () => { apply({ size: +B.size.value }); if (A && A.mode === 'edit') A.ta.focus({ preventScroll: true }); }); row.append(B.size);
    btn('tb-plus', 'تكبير النص', svg(IC.plus), () => A && step(1)); sep();
    B.color = btn('tb-color', 'اللون', '<span class="tb-dot"></span>', () => { B.pal.hidden = !B.pal.hidden; B.color.setAttribute('aria-expanded', String(!B.pal.hidden)); place(); });
    B.b = btn('st-ed-tog st-ed-b', 'عريض', '<b>B</b>', () => A && apply({ bold: !A.d.bold })); B.i = btn('st-ed-tog st-ed-i', 'مائل', '<i>I</i>', () => A && apply({ italic: !A.d.italic }));
    B.al = btn('tb-al', 'محاذاة النص', '', () => { if (!A) return; const o = ['r', 'c', 'l'], now = A.d.al || (A.rtl ? 'r' : 'l'); apply({ al: o[(o.indexOf(now) + 1) % 3] }); }); sep();
    B.fold = btn('tb-fold', 'طيّ الملاحظة', svg(IC.fold), fold); B.dup = btn('tb-dup', 'تكرار', svg(IC.dup), duplicate); B.del = btn('st-del', 'حذف', svg(IC.del), remove); btn('st-ok', 'تم', svg(IC.done), () => close());
    B.pal = el('div', 'tb-pal'); B.pal.hidden = true;
    const group = (label, list, prop) => { const g = el('div', 'tb-sws'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', label); for (const [c, n] of list) { const b = el('button', prop === 'fill' ? 'tb-sw st-fill' : 'tb-sw'); b.type = 'button'; b.dataset[prop] = c; b.title = n; b.setAttribute('aria-label', n); b.style.setProperty('--sw', c); b.addEventListener('click', () => apply({ [prop]: c })); g.append(b); } B.pal.append(g); return g; };
    const g = group('لون النص', COLORS, 'color'); B.any = el('input', 'st-ed-color'); B.any.type = 'color'; B.any.setAttribute('aria-label', 'لون آخر'); B.any.title = 'لون آخر';
    B.any.addEventListener('input', () => { if (A) { A.d.color = B.any.value; layout(); } }); B.any.addEventListener('change', () => apply({ color: B.any.value })); g.append(B.any);
    B.more = el('div', 'tb-sws tb-more'); B.pal.append(B.more);
    B.fills = group('لون الملاحظة', FILLS, 'fill');
    bar.append(B.pal, row); document.body.append(bar);
    bar.addEventListener('pointerdown', e => { if (!e.target.closest('select,input')) e.preventDefault(); }); bar.addEventListener('mousedown', e => { if (!e.target.closest('select,input')) e.preventDefault(); });   /* the keyboard stays open */
  }
  /* a phone has room for one row: the less used buttons join the colours */
  function foldBar() {
    const f = phone(); if (B.folded === f) return; B.folded = f; const list = [B.b, B.i, B.al, B.dup];
    if (f) B.more.append(...list); else { B.color.after(B.b, B.i, B.al); B.del.before(B.dup); }
    B.more.hidden = !f; const t = f ? 'اللون والتنسيق' : 'اللون'; B.color.title = t; B.color.setAttribute('aria-label', t);
  }
  function syncBar() {
    if (!bar || !A) return; foldBar(); const { d } = A, v = String(d.size);
    if (B.size.dataset.v !== v) { B.size.replaceChildren(...[...new Set(SIZES.concat(d.size))].sort((a, b) => a - b).map(n => { const o = el('option'); o.value = n; o.textContent = n; return o; })); B.size.value = v; B.size.dataset.v = v; }
    if (B.size.value !== v) B.size.value = v;
    B.b.setAttribute('aria-pressed', String(d.bold)); B.i.setAttribute('aria-pressed', String(d.italic)); B.color.style.setProperty('--sw', d.color); if (HEX6.test(d.color)) B.any.value = d.color;
    const al = d.al || (A.rtl ? 'r' : 'l'); if (B.al.dataset.v !== al) { B.al.dataset.v = al; B.al.innerHTML = svg(IC[al]); }
    for (const b of B.pal.querySelectorAll('.tb-sw')) b.setAttribute('aria-pressed', String(b.dataset.fill ? b.dataset.fill === d.fill : b.dataset.color === d.color));
    B.fills.hidden = B.fold.hidden = d.tool !== 'sticky'; B.mv.hidden = d.tool === 'sticky' && phone();   /* the paper is big enough to drag, and the row must fit */ B.edit.hidden = A.mode === 'edit';
  }
  const view = () => { const v = window.visualViewport; return v && v.scale < 1.05 ? { t: v.offsetTop, b: v.offsetTop + v.height } : { t: 0, b: innerHeight }; };
  function topEdge() { let y = 8; for (const s of ['#studio-toolbar', '#st-quickbar', 'body > header']) { const n = document.querySelector(s); if (!n) continue; const r = n.getBoundingClientRect(); if (r.height && r.top < innerHeight / 3 && r.bottom < innerHeight / 2) y = Math.max(y, r.bottom + 8); } return y; }
  function place() {
    if (!A || !bar) return; const r = A.root.getBoundingClientRect(), v = view(), w = bar.offsetWidth, h = bar.offsetHeight; let x, y;
    if (phone()) {                                               /* above the keyboard, or above the drawing bar */
      const tb = document.getElementById('studio-toolbar'), tr = tb && tb.getBoundingClientRect(), floor = tr && tr.height && tr.top > innerHeight / 2 ? Math.min(v.b, tr.top) : v.b;
      x = (innerWidth - w) / 2; y = floor - h - 8;
    } else {
      const top = topEdge(); x = clamp((r.left + r.right) / 2 - w / 2, 8, Math.max(8, innerWidth - w - 8)); y = r.top - h - 18;
      if (y < top) y = r.bottom + 18; if (y + h > v.b - 8) y = Math.max(top, v.b - h - 8);
    }
    bar.style.left = Math.round(x) + 'px'; bar.style.top = Math.round(y) + 'px';
    bar.style.visibility = !A.g && (r.bottom < 0 || r.top > innerHeight) ? 'hidden' : '';
  }
  const later = () => { if (A && !raf) raf = requestAnimationFrame(() => { raf = 0; place(); }); };
  /* the keyboard opened over the box: bring the line being typed above it */
  function reveal() {
    if (!A || A.mode !== 'edit' || A.g) return; const r = A.root.getBoundingClientRect(), v = view(), low = v.b - (phone() && bar ? bar.offsetHeight + 24 : 24), top = topEdge() + 8;
    if (r.bottom > low) scrollBy({ top: Math.min(r.bottom - low, Math.max(0, r.top - top)), behavior: 'instant' }); else if (r.top < top && r.bottom < low) scrollBy({ top: r.top - top, behavior: 'instant' });
    place();
  }
  addEventListener('scroll', later, { passive: true, capture: true }); addEventListener('resize', later);
  if (window.visualViewport) { visualViewport.addEventListener('resize', () => { later(); setTimeout(reveal, 80); }); visualViewport.addEventListener('scroll', later); }

  function duplicate() {
    if (!A) return; save(); const s = A.id && byId(A.id), pg = A.pg; if (!s) return; const L = lim(pg), n = JSON.parse(JSON.stringify(s)); n.id = C.newId(); n.rev = 1;
    const y = s.points[0][1] + s.h + 12 / pg.cssH; n.points = [[s.points[0][0], y + s.h <= L.y1 ? y : Math.max(L.y0, s.points[0][1] - s.h - 12 / pg.cssH)]];
    const dy = n.points[0][1] - s.points[0][1], copies = A.kids.map(k => Object.assign(JSON.parse(JSON.stringify(k)), { id: C.newId() }, shifted(k, 0, dy), { rev: 1 }));
    drop(); M.commit([M.addItem(n), ...copies.map(c => M.addItem(c))]); open(pg, n, { mode: 'select' });
  }
  function remove() { if (!A) return; const id = A.id, kids = A.kids.map(k => k.id); drop(); if (id && byId(id)) M.commit(M.removeItems([id, ...kids])); }

  /* ---------- the tools on the page ---------- */
  function textAt(pg, p) {
    const px = 4 / pg.cssW, py = 4 / pg.cssH;
    for (let i = S.items.length - 1; i >= 0; i--) { const s = S.items[i]; if (!isText(s) || s.page !== pg.n || !C.validStroke(s) || M.folded(s)) continue; const b = C.bounds(s); if (p[0] >= b[0] - px && p[0] <= b[2] + px && p[1] >= b[1] - py && p[1] <= b[3] + py) return s; }
    return null;
  }
  for (const t of ['text', 'sticky']) M.registerTool(t, {
    down(pg, e, p) {
      handledAt = performance.now(); const hit = textAt(pg, p);
      if (!hit && (A || closedStamp === e.timeStamp)) { close(); return false; }   /* the first tap outside only finishes the box */
      press = { pg, p, hit, x: e.clientX, y: e.clientY, tool: t, live: false }; return true;
    },
    move(pg, e, p) {
      const q = press; if (!q) return;
      if (!q.live) {
        const dx = e.clientX - q.x, d = Math.hypot(dx, e.clientY - q.y);
        if (q.hit ? d < 6 : Math.abs(dx) < 28) return;           /* drag a box that is not selected yet = move it; drag on empty page = a box of that width */
        if (q.hit && q.hit.min) return;                          /* a folded note opens on a tap */
        q.live = true;
        if (q.hit) { open(pg, q.hit, { mode: 'select' }); start({ pointerId: 'tool', clientX: q.x, clientY: q.y }, 'move'); }
        else open(pg, null, { tool: q.tool, at: q.p, w: Math.abs(dx) / pg.cssW, mode: 'edit', quiet: true });
      }
      if (!A) return;
      if (q.hit) gesture(e); else { const w = Math.max(60 / pg.cssW, Math.abs(p[0] - q.p[0])); A.d.w = w; A.d.x = p[0] < q.p[0] ? q.p[0] - w : q.p[0]; layout(); }
    },
    up(pg, e, cancelled) {
      const q = press; press = null; handledAt = performance.now(); if (!q) return;
      if (q.live) { if (!A) return; if (q.hit) gestureEnd(cancelled); else if (cancelled) drop(); else if (q.tool === 'sticky') { A.d.bh = A.d.w * A.pg.cssW / A.pg.cssH; setMode('select'); save(); } else setMode('edit'); return; }
      if (cancelled) return;
      if (q.hit && q.hit.min) unfold(pg, q.hit); else open(pg, q.hit, q.hit ? { mode: 'edit' } : { tool: q.tool, at: q.p, mode: q.tool === 'sticky' ? 'select' : 'edit' });
    }
  });
  const spot = ev => {
    const c = ev.target && ev.target.closest && ev.target.closest('canvas.ink'); if (!c) return null; const pg = [...S.pages.values()].find(x => x.ink === c); if (!pg) return null;
    const r = c.getBoundingClientRect(), x = pg.ext; return { pg, p: [(ev.clientX - r.left) / r.width * (1 + x.l + x.r) - x.l, (ev.clientY - r.top) / r.height * (1 + x.t + x.b) - x.t] };
  };
  addEventListener('pointerdown', e => {
    if (!A) return; const t = e.target;
    if (t && t.closest && (A.root.contains(t) || t.closest('.st-tbbar,#studio-toolbar,.st-pop,#st-toolset'))) return;
    const inText = S.tool === 'text' || S.tool === 'sticky', s = inText && spot(e);
    closedStamp = e.timeStamp; if (s && textAt(s.pg, s.p)) closedStamp = -1; close();
  }, true);
  /* Taps the engine does not turn into a tool: the hand tool, and a finger while the Pencil is the one that writes. */
  let downStamp = -1; addEventListener('pointerdown', e => { downStamp = e.timeStamp; }, true);
  addEventListener('click', e => {
    if (A && A.mode === 'edit' && document.activeElement !== A.ta && performance.now() - handledAt < 700) { A.ta.focus({ preventScroll: true }); return; }
    if ((S.tool !== 'hand' && performance.now() - handledAt < 700) || !['hand', 'text', 'sticky'].includes(S.tool)) return;
    const s = spot(e); if (!s) return; const hit = textAt(s.pg, s.p);
    if (S.tool === 'hand') { if (hit) { e.stopPropagation(); if (hit.min) unfold(s.pg, hit); else open(s.pg, hit, { mode: 'select' }); } return; }
    if (!hit && closedStamp === downStamp) return;
    e.stopPropagation(); if (hit && hit.min) unfold(s.pg, hit); else open(s.pg, hit, hit ? { mode: 'edit' } : { tool: S.tool, at: s.p, mode: S.tool === 'sticky' ? 'select' : 'edit' });
  }, true);
  addEventListener('dblclick', e => { const s = spot(e), hit = s && textAt(s.pg, s.p); if (hit) hit.min ? unfold(s.pg, hit) : open(s.pg, hit, { mode: 'edit' }); });   /* any other tool */
  addEventListener('keydown', e => {
    if (!A || A.mode !== 'select' || (e.target.closest && e.target.closest('input,textarea,select,[contenteditable]'))) return;
    const n = e.shiftKey ? 10 : 1, k = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[e.key], stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (k) { stop(); A.carry = true; A.d.x += k[0] / A.pg.cssW; A.d.y += k[1] / A.pg.cssH; A.ax += k[0] / A.pg.cssW; A.touched = true; layout(); save(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { stop(); remove(); }
    else if (e.key === 'Enter' || e.key === 'F2') { stop(); setMode('edit'); }
    else if (e.key === 'Escape') { stop(); close(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { stop(); duplicate(); }
  }, true);
  M.on('tool', () => close());
  M.on('style', () => {                                          /* the colour row under the drawing bar and the settings sheet restyle the live box too */
    if (mine || !A || !(S.tool === 'text' || S.tool === 'sticky')) return; const st = M.style('text') || {}, was = JSON.parse(A.base), props = {}; A.base = JSON.stringify(st);
    for (const k of ['size', 'bold', 'italic', 'color']) if (st[k] !== was[k]) props[k] = st[k];
    if (Object.keys(props).length) { Object.assign(A.d, props); if ('size' in props) A.touched = true; layout(); if (A.mode === 'select') save(); }
  });
  M.on('select-refresh', () => {                                 /* undo / redo changed or removed the live box */
    if (!A || !A.id) return; const s = byId(A.id), { pg, mode } = A; drop(); if (s && mode === 'select') open(pg, s, { mode: 'select' });
  });
  addEventListener('visibilitychange', () => { if (A && document.visibilityState === 'hidden') save(); }, true); addEventListener('pagehide', () => { if (A) save(); }, true);
  M.textbox = { open: (id, mode) => { const s = byId(id), pg = s && M.page(s.page); if (!pg || !isText(s)) return false; if (s.min) { unfold(pg, s); return true; } return !!open(pg, s, { mode: mode || 'select' }); }, close, get active() { return A ? { id: A.id, mode: A.mode, d: Object.assign({}, A.d) } : null; } };
})();
