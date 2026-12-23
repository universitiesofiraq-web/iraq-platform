/* js/admin-center.js — صفحات مركز الإدارة داخل admin.html: ?view=accounts الحسابات، problems بلاغات المشكلات، log السجل.
   يحمّلها admin-v3.js عند الحاجة ويمرّر أدواته (kit). النطاق (type وid) يُتحقق منه في الخادم؛ الممثل يرى نسخة محدودة. */
let K, scope, root;
const L = (n) => "المرحلة " + K.number(n);
const day = (t) => t ? new Intl.DateTimeFormat("ar-IQ", { dateStyle: "medium", timeZone: "Asia/Baghdad" }).format(typeof t === "string" ? new Date(t + "T09:00:00Z") : t) : "";
const hours = (s) => s >= 3600 ? K.number(Math.round(s / 360) / 10) + " ساعة" : s >= 60 ? K.number(Math.round(s / 60)) + " دقيقة" : "—";
function ago(t) {
  if (!t) return "لم يُسجَّل نشاط";
  const d = Math.floor((Date.now() - (typeof t === "string" ? Date.parse(t + "T09:00:00Z") : t)) / 86400000);
  return d <= 0 ? "نشط اليوم" : d === 1 ? "أمس" : d < 30 ? "قبل " + K.number(d) + " يوماً" : day(t);
}
const ROLE = { admin: "مشرف", rep: "ممثل", uploader: "رافع ملفات", student: "طالب" };
const ACTION = { signout_all: "إنهاء كل الجلسات", export: "تصدير الحسابات", push_group: "إرسال إشعار", account_suspended: "إيقاف الحساب", account_enabled: "تفعيل الحساب", report_update: "معالجة بلاغ", report_delete: "حذف بلاغ", ai_limit: "تغيير حد أسئلة المساعد", ai_limit_request: "قرار في طلب زيادة أسئلة المساعد", ai_ocr_read: "قراءة ملف مصوّر", ai_ocr_save: "حفظ نص ملف مصوّر", ai_ocr_exclude: "استبعاد ملف مصوّر", ai_ocr_off: "إخراج كل ما قُرئ بالصور" };
const CAT = { bug: "خلل تقني", content: "ملف أو محاضرة", account: "الحساب", staff: "شكوى من ممثل أو مشرف", suggestion: "اقتراح", other: "أخرى" };
const params = (o) => new URLSearchParams(Object.entries({ ...o, ...(scope || {}) }).filter(([, v]) => v !== "" && v != null)).toString();
const E = (tag, cls, ...kids) => { const n = K.element(tag, undefined, cls); n.append(...kids.filter((x) => x != null && x !== "")); return n; };

function avatar(u, big) {
  const box = E("span", "ac-av" + (big ? " is-big" : ""), String(u.name || "؟").trim().slice(0, 1));
  box.setAttribute("aria-hidden", "true");
  if (u.avatar_at) { const i = K.element("img"); i.alt = ""; i.loading = "lazy"; i.src = "/api/avatar/" + u.id + "?v=" + u.avatar_at; i.onerror = () => i.remove(); box.append(i); }
  return box;
}
function choose(label, value, options, change) {
  const s = K.element("select"); s.setAttribute("aria-label", label);
  for (const [v, t] of options) s.append(new Option(t, v));
  s.value = value; s.addEventListener("change", () => change(s.value)); return s;
}
/* تحميل مع هيكل وخطأ وإعادة محاولة؛ الرد القديم لا يكتب فوق الأحدث */
const turn = new WeakMap();
async function load(box, get, draw) {
  const n = (turn.get(box) || 0) + 1; turn.set(box, n);
  box.setAttribute("aria-busy", "true"); if (!box.childElementCount) box.replaceChildren(E("div", "ac-skel"), E("div", "ac-skel"), E("div", "ac-skel"));
  try { const d = await get(); if (turn.get(box) === n) { box.replaceChildren(); draw(d); } }
  catch (e) { if (turn.get(box) === n) box.replaceChildren(K.empty(e.message), K.button("إعادة المحاولة", () => { box.replaceChildren(); load(box, get, draw); })); }
  if (turn.get(box) === n) box.removeAttribute("aria-busy");
}

/* ---------- حدود أسئلة المساعد (مشرف المنصة؛ الخادم وحده يقرر) ---------- */
const LIMITS = "/api/assistant/limits";
const limitText = (x, base) => x?.open ? "بلا حد شخصي" : x?.daily ? K.number(x.daily) + " سؤالاً يومياً" : "الحد العام (" + K.number(base) + ")";
function limitDialog(a) {
  K.api(LIMITS + "?ids=" + a.id).then((d) => {
    const cur = d.of[0], pick = choose("الحد اليومي", !cur ? "base" : cur.open ? "open" : "custom", [["base", "الحد العام (" + d.base + ")"], ["custom", "رقم محدد"], ["open", "بلا حد شخصي"]], () => { num.disabled = pick.value !== "custom"; });
    const num = K.element("input"); num.type = "number"; num.min = 1; num.max = d.max; num.value = cur?.daily || 60; num.disabled = pick.value !== "custom";
    K.confirmAction("حد أسئلة المساعد: " + a.name, "الحد الحالي: " + limitText(cur, d.base) + ". «بلا حد شخصي» لا يتجاوز الحصة المجانية اليومية للموقع كله.", [K.field("الحد", pick), K.field("عدد الأسئلة في اليوم", num)], async () => {
      await K.api(LIMITS, { user_id: a.id, ...(pick.value === "base" ? { reset: true } : pick.value === "open" ? { open: true } : { daily: Number(num.value) }) });
    });
  }).catch((e) => K.showNotice(e.message, true));
}
/* طلبات الزيادة المفتوحة: تظهر فقط حين توجد، ولمن يسمح له الخادم */
function limitRequests() {
  const box = E("section", "card ac-card"); box.hidden = true;
  const draw = () => K.api(LIMITS).then((d) => {
    const open = (d.requests || []).filter((x) => x.status === "open");
    box.hidden = !open.length; box.replaceChildren(); if (!open.length) return;
    box.append(K.element("h2", "طلبات زيادة أسئلة المساعد (" + K.number(open.length) + ")"));
    for (const x of open) {
      const decide = (label, body, cls) => K.button(label, () => K.confirmAction(label + " — " + x.name, body.decision === "refuse" ? "يبقى حده كما هو، ويصله إشعار." : "يتغير حده، ويصله إشعار.", [], async () => { await K.api(LIMITS, { request_id: x.id, ...body }); draw(); }), cls);
      box.append(E("div", "ac-log", K.element("strong", x.name + (x.username ? " · @" + x.username : "")), x.note ? K.element("span", x.note) : null,
        E("div", "actions", ...[60, 100, 200].filter((n) => n <= d.max).map((n) => decide("اقبل " + n, { decision: "approve", daily: n })), decide("اقبل بلا حد", { decision: "approve", open: true }), decide("ارفض", { decision: "refuse" }, "ac-bad"))));
    }
  }).catch(() => { box.hidden = true; });
  draw(); return box;
}

/* ---------- الحسابات ---------- */
function accounts() {
  const full = K.me.admin, f = { q: "", role: "", status: "", membership: "", activity: "", sort: "created", dir: "desc", page: 1 };
  const url = new URLSearchParams(location.search);
  for (const k of ["q", "role", "status", "membership", "activity", "sort", "dir"]) if (url.get(k)) f[k] = url.get(k);
  const list = E("div", "ac-list"), foot = E("div", "ac-pager"), total = E("p", "ac-total"); total.setAttribute("role", "status");
  const refresh = () => load(list, () => K.api("/api/admin/center/accounts?" + params(f)), (d) => {
    total.textContent = d.total ? K.number(d.total) + " حساب" : "";
    if (!d.items.length) list.append(K.empty(f.q || f.role || f.status || f.membership || f.activity ? "لا حساب يطابق البحث." : "لا طلاب في هذا النطاق بعد."));
    for (const u of d.items) list.append(row(u, d.full, refresh));
    foot.replaceChildren();
    if (d.pages > 1) {
      const go = (p) => { f.page = p; refresh(); root.scrollIntoView({ block: "start" }); };
      const prev = K.button("السابق", () => go(d.page - 1)), next = K.button("التالي", () => go(d.page + 1));
      prev.disabled = d.page <= 1; next.disabled = d.page >= d.pages;
      foot.append(prev, K.element("span", K.number(d.page) + " من " + K.number(d.pages)), next);
    }
  });
  const set = (k) => (v) => { f[k] = v; f.page = 1; refresh(); };
  const search = K.element("input"); search.type = "search"; search.maxLength = 60; search.value = f.q; search.placeholder = full ? "الاسم أو البريد" : "اسم الطالب"; search.setAttribute("aria-label", "بحث في الحسابات");
  let wait; search.addEventListener("input", () => { clearTimeout(wait); wait = setTimeout(() => set("q")(search.value.trim()), 300); });
  const tools = E("div", "ac-tools", search);
  if (full) tools.append(choose("الصفة", f.role, [["", "كل الصفات"], ["student", "طلاب"], ["rep", "ممثلون"], ["uploader", "رافعو ملفات"], ["admin", "مشرفون"]], set("role")), choose("الحالة", f.status, [["", "كل الحالات"], ["active", "نشط"], ["suspended", "موقوف"]], set("status")));
  tools.append(choose("العضوية", f.membership, [["", "كل العضويات"], ["verified", "مؤكدة"], ["pending", "غير مؤكدة"], ...(full && !scope ? [["none", "بلا مرحلة"]] : [])], set("membership")),
    choose("النشاط", f.activity, [["", "أي نشاط"], ["week", "نشط هذا الأسبوع"], ["away", "غائب أسبوعين"]], set("activity")),
    choose("الترتيب", f.sort + ":" + f.dir, [["created:desc", "الأحدث تسجيلاً"], ["active:desc", "الأحدث نشاطاً"], ["name:asc", "الاسم"], ...(full ? [["hours:desc", "الأكثر استخداماً"]] : [])], (v) => { [f.sort, f.dir] = v.split(":"); f.page = 1; refresh(); }));
  if (full) places(tools, refresh, f);
  const acts = [K.button("إرسال إشعار", () => notifyForm(null))];
  if (full) acts.push(K.button("تنزيل CSV", () => K.confirmAction("تنزيل الحسابات", "الملف فيه أسماء الطلاب وبريدهم حسب التصفية الحالية. احفظه في مكان آمن ولا ترسله في المجموعات.", [], async () => { location.href = "/api/admin/center/export?" + params(f); })));
  K.actions.replaceChildren(...acts);
  if (full && !scope) root.append(summary(set), limitRequests());
  root.append(E("section", "card ac-card", tools, total, list, foot));
  refresh();
}
/* تصفية بالجامعة ثم الكلية ثم القسم من الدليل */
function places(tools, refresh, f) {
  if (scope && !new URLSearchParams(location.search).has("pick")) return;
  const box = E("div", "ac-places"), steps = [["university", "universities", "كل الجامعات", null], ["college", "colleges", "كل الكليات", "university_id"], ["department", "departments", "كل الأقسام", "college_id"]];
  const add = async (i, parent) => {
    const [type, path, all, key] = steps[i];
    try {
      const d = await K.api("/api/catalog/" + path + (key ? "?" + key + "=" + parent : ""));
      while (box.children.length > i) box.lastChild.remove();
      box.append(choose(all, "", [["", all], ...d.items.map((x) => [x.id, x.name_ar])], (v) => {
        while (box.children.length > i + 1) box.lastChild.remove();
        scope = v ? { type, id: Number(v) } : i ? { type: steps[i - 1][0], id: Number(parent) } : null; f.page = 1; refresh();
        if (v && steps[i + 1]) add(i + 1, v);
      }));
    } catch { /* التصفية بالمكان اختيارية */ }
  };
  tools.append(box); add(0);
}
function summary(set) {
  const box = E("div", "ac-sum");
  load(box, () => K.api("/api/admin/center/stats"), (d) => {
    const tile = (label, n, note, go) => { const b = K.button("", go); b.replaceChildren(K.element("strong", K.number(n)), K.element("span", label), K.element("small", note)); return b; };
    box.append(tile("حساب", d.accounts, K.number(d.suspended) + " موقوف", () => set("activity")("")), tile("نشطون هذا الأسبوع", d.week, d.week_s >= 60 ? hours(d.week_s) + " استخدام" : "", () => set("activity")("week")),
      tile("غائبون أسبوعين فأكثر", d.away, "أو بلا نشاط مسجّل", () => set("activity")("away")), tile("بلاغات مفتوحة", d.reports, "", () => { location.href = "admin.html?view=problems"; }));
  });
  return box;
}
function row(u, full, refresh) {
  const b = K.button("", () => details(u, refresh), "ac-row"), tags = E("span", "ac-tags");
  if (full && u.role !== "student") tags.append(K.element("span", ROLE[u.role], "status"));
  if (full && !u.active) { const s = K.element("span", "موقوف", "status"); s.dataset.state = "suspended"; tags.append(s); }
  if (u.stage && !u.verified) { const s = K.element("span", "غير مؤكد", "status"); s.dataset.state = "registered"; tags.append(s); }
  const mail = full && K.element("small", u.email); if (mail) mail.dir = "ltr";
  b.replaceChildren(avatar(u), E("span", "ac-who", K.element("strong", u.name), mail || null, K.element("small", u.department ? u.department + " · " + L(u.stage) : "بلا مرحلة")), tags, E("span", "ac-seen", K.element("span", ago(full ? u.last_at : u.last_day)), full && u.site_s >= 60 ? K.element("small", hours(u.site_s)) : null));
  return b;
}

/* ---------- نافذة التفاصيل ---------- */
let dlg;
function modal(label) {
  dlg?.remove(); dlg = E("dialog", "ac-dlg"); dlg.setAttribute("aria-label", label); document.body.append(dlg);
  const x = K.button("×", () => dlg.close(), "ac-x"); x.setAttribute("aria-label", "إغلاق");
  const box = E("div", "ac-dbody"); dlg.append(x, box); dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); }); dlg.showModal(); return box;
}
const facts = (rows) => { const d = E("dl", "ac-facts"); for (const [k, v] of rows) if (v) d.append(E("div", "", K.element("dt", k), K.element("dd", v))); return d; };
function details(u, refresh) {
  const box = modal("تفاصيل " + u.name), q = new URLSearchParams({ user_id: u.id, ...(K.me.admin ? {} : scope) });
  const reload = () => load(box, () => K.api("/api/admin/center/account?" + q), (d) => {
    const a = d.account, mail = d.full && K.element("small", a.email); if (mail) mail.dir = "ltr";
    box.append(E("header", "ac-dhead", avatar(a, true), E("div", "", K.element("h2", a.name), mail || null, d.full ? K.element("small", ROLE[a.role] + (a.active ? "" : " · موقوف")) : null)));
    const place = [["الجامعة", a.university], ["الكلية", a.college], ["القسم", a.department], ["المرحلة", a.stage && K.number(a.stage)], ["العضوية", a.stage && (a.verified ? "مؤكدة" : "غير مؤكدة")]];
    if (!d.full) { box.append(facts([...place, ["آخر يوم نشاط", a.last_day ? day(a.last_day) : "لم يُسجَّل"]])); return; }
    box.append(facts([...place, ["التسجيل", day(Number(a.created_at) || Date.parse(a.created_at))], ["آخر نشاط", a.last_at ? K.date(a.last_at) : "لم يُسجَّل"], ["الاستخدام منذ التسجيل", hours(a.site_s)], ["الجلسات القائمة", K.number(d.counts.sessions)], ["أجهزة الإشعارات", K.number(d.counts.devices)], ["محاضرات علّمها مقروءة", K.number(d.counts.lectures)], ["صفحات كتب عليها", d.counts.notes == null ? "" : K.number(d.counts.notes)]]));
    box.append(chart(d.activity));
    if (d.scopes.length) box.append(E("section", "", K.element("h3", "الصلاحيات"), E("ul", "ac-plain", ...d.scopes.map((s) => K.element("li", (s.level === "rep" ? "ممثل" : "رافع") + " — " + (s.label || "نطاق محذوف"))))));
    const acts = E("div", "actions ac-acts");
    if (!a.self) {
      acts.append(K.link("رسالة خاصة", "dm.html?u=" + a.id, "button"));
      if (d.counts.devices) acts.append(K.button("إرسال إشعار", () => notifyForm(a)));
      if (d.counts.sessions) acts.append(K.button("إنهاء كل الجلسات", () => K.confirmAction("إنهاء جلسات " + a.name, "يخرج من كل أجهزته، ويستطيع الدخول من جديد.", [], async () => { await K.api("/api/admin/center/signout", { id: a.id }); reload(); })));
      if (a.role !== "admin") acts.append(K.button(a.active ? "إيقاف الحساب" : "تفعيل الحساب", () => K.confirmAction((a.active ? "إيقاف " : "تفعيل ") + a.name, a.active ? "يخرج فوراً ولا يستطيع الدخول حتى تعيد تفعيله. لا تُحذف بياناته." : "يستطيع الدخول من جديد.", [], async () => { await K.api("/api/auth/user", { id: a.id, active: !a.active }); reload(); refresh(); }), a.active ? "ac-bad" : "primary"));
    }
    acts.append(K.button("حد أسئلة المساعد", () => limitDialog(a)));
    box.append(acts);
    if (d.log.length) box.append(E("section", "", K.element("h3", "ما فعلته الإدارة بهذا الحساب"), E("ul", "ac-plain", ...d.log.map((x) => K.element("li", (ACTION[x.action] || x.action) + " · " + x.actor + " · " + K.date(x.at))))));
  });
  reload();
}
/* 30 يوماً: عمود لكل يوم، والنص البديل يحمل المجموع */
function chart(rows) {
  const by = new Map(rows.map((r) => [r.day, r])), bars = E("div", "ac-bars"), total = rows.reduce((n, r) => n + r.site_s, 0), study = rows.reduce((n, r) => n + r.study_s, 0), max = Math.max(3600, ...rows.map((r) => r.site_s));
  for (let i = 29; i >= 0; i--) {
    const key = new Date(Date.now() + 10800000 - i * 86400000).toISOString().slice(0, 10), r = by.get(key), b = E("i", r ? "on" : ""); b.title = day(key) + ": " + (r ? r.site_s < 60 ? "أقل من دقيقة" : hours(r.site_s) : "لا نشاط");
    b.style.setProperty("--h", r ? Math.max(6, Math.round(r.site_s / max * 100)) + "%" : "3%"); bars.append(b);
  }
  bars.setAttribute("role", "img"); bars.setAttribute("aria-label", "نشاط 30 يوماً: " + K.number(rows.length) + " يوم نشاط، " + hours(total));
  return E("section", "", K.element("h3", "نشاط آخر 30 يوماً"), K.element("p", rows.length ? K.number(rows.length) + " يوم · " + hours(total) + (study >= 60 ? " · منها " + hours(study) + " في القارئ والدراسة" : "") : "لا نشاط مسجّل في هذه المدة.", "muted"), bars);
}

/* ---------- إشعار ---------- */
function notifyForm(user) {
  const title = K.element("input"), body = K.element("textarea"), to = user ? { user_id: user.id } : scope || {};
  title.required = true; title.maxLength = 100; body.maxLength = 240; body.rows = 3;
  const note = K.element("p", "جارٍ حساب عدد الأجهزة…", "muted");
  K.confirmAction(user ? "إشعار إلى " + user.name : "إشعار إلى " + (scope ? "طلبة هذا النطاق المؤكَّدين" : "كل من فعّل الإشعارات"), "يصل إلى الأجهزة فقط ولا يبقى داخل الموقع. لما يجب أن يبقى استعمل الإعلانات.", [note, K.field("العنوان", title), K.field("النص", body)], async () => {
    const r = await K.api("/api/admin/center/notify", { ...to, title: title.value, body: body.value });
    return () => {
      if (!r.push?.devices) return K.showNotice("لم يُرسل: لا جهاز فعّل الإشعارات في هذا النطاق بعد.", true);
      K.showNotice("بدأ إرسال الإشعار."); window.IqPushProgress?.(r.push, (t) => K.showNotice(t));
    };
  });
  K.api("/api/admin/center/notify", { ...to, title: "x", preview: true }).then((r) => { note.textContent = r.devices ? "يصل إلى " + K.number(r.devices) + " جهاز." : "لا جهاز فعّل الإشعارات في هذا النطاق بعد."; }, (e) => { note.textContent = e.message; });
}

/* ---------- البلاغات ---------- */
function problems() {
  const full = K.me.admin, f = { status: "open", category: "" }, list = E("div", "ac-list"), more = E("div", "ac-pager"), tabs = E("div", "filters");
  let counts = { open: 0, done: 0 };
  const paint = () => tabs.replaceChildren(...[["open", "مفتوحة"], ["done", "معالَجة"]].map(([k, t]) => { const b = K.button(t + " (" + K.number(counts[k]) + ")", () => { f.status = k; list.replaceChildren(); refresh(); }); b.setAttribute("aria-pressed", String(f.status === k)); return b; }),
    ...(full ? [choose("نوع البلاغ", f.category, [["", "كل الأنواع"], ...Object.entries(CAT)], (v) => { f.category = v; list.replaceChildren(); refresh(); })] : []));
  const draw = (d) => {
    counts = d.counts; paint();
    for (const r of d.items) list.append(card(r, d.full));
    more.replaceChildren(...(d.next ? [K.button("عرض الأقدم", async () => { try { draw(await K.api("/api/problem-reports/admin?" + params({ ...f, before: d.next }))); } catch (e) { K.showNotice(e.message, true); } })] : []));
  };
  const refresh = () => { paint(); more.replaceChildren(); return load(list, () => K.api("/api/problem-reports/admin?" + params(f)), (d) => { draw(d); if (!d.items.length) list.append(K.empty(f.status === "open" ? "لا بلاغات مفتوحة." : "لا بلاغات معالَجة.")); }); };
  function card(r, showAll) {
    const text = K.element("p", r.body, "ac-text"); text.dir = "auto";
    const who = showAll ? E("p", "muted", r.user_id ? r.name + (r.email ? " · " + r.email : "") : "زائر", r.contact ? " · للتواصل: " + r.contact : "") : null;
    const acts = E("div", "actions");
    const note = () => { const t = K.element("textarea"); t.maxLength = 1000; t.rows = 4; t.value = r.note; t.required = true; K.confirmAction("الرد على البلاغ", "يراه صاحب البلاغ في «بلاغاتي»، ويُغلق البلاغ.", [K.field("الرد", t)], async () => { await K.api("/api/problem-reports/admin/update", { id: r.id, note: t.value, status: "done" }); await refresh(); }); };
    const flip = async () => { try { await K.api("/api/problem-reports/admin/update", { id: r.id, status: r.status === "open" ? "done" : "open" }); await refresh(); } catch (e) { K.showNotice(e.message, true); } };
    if (showAll ? r.user_id : true) acts.append(K.button(r.note ? "تعديل الرد" : "رد وإغلاق", note, r.status === "open" ? "primary" : ""));
    acts.append(K.button(r.status === "open" ? "إغلاق بلا رد" : "إعادة فتح", flip));
    if (r.page) { const a = K.link("الصفحة", r.page, "button"); a.target = "_blank"; a.rel = "noopener"; acts.append(a); }
    if (showAll) acts.append(K.button("حذف", () => K.confirmAction("حذف البلاغ نهائياً", r.body.slice(0, 120), [], async () => { await K.api("/api/problem-reports/admin/delete", { id: r.id }); await refresh(); }), "ac-bad"));
    return E("article", "ac-rep", E("div", "ac-tags", K.element("span", CAT[r.category] || CAT.other, "status"), K.element("small", K.date(r.created_at), "muted")), text, r.place ? K.element("p", r.place, "muted") : null, who, showAll && r.ua ? E("details", "ac-ua", K.element("summary", "الجهاز"), K.element("small", r.ua)) : null, r.note ? E("p", "ac-reply", K.element("strong", "الرد: "), r.note) : null, acts);
  }
  if (!full) root.append(K.element("p", "تصلك بلاغات الملفات والمحاضرات في نطاقك فقط، بلا اسم صاحبها. بقية البلاغات تذهب إلى مشرفي المنصة.", "muted"));
  root.append(E("section", "card ac-card", tabs, list, more)); refresh();
}

/* ---------- السجل وحالة الإشعارات ---------- */
function log() {
  const push = E("div"), list = E("div", "ac-list"), more = E("div", "ac-pager");
  root.append(E("section", "card ac-card", K.element("h2", "حالة الإشعارات"), push), E("section", "card ac-card", K.element("h2", "ما فعله الإداريون"), list, more));
  const state = () => load(push, () => K.api("/api/admin/center/push"), (d) => push.append(d.ready
    ? facts([["الأجهزة المفعّلة", K.number(d.devices)], ["أصحابها", K.number(d.users)], ["إشعارات لم يكتمل إرسالها", K.number(d.waiting)]])
    : K.empty("الإشعارات غير مفعّلة: لم تُضبط مفاتيح VAPID في إعدادات الاستضافة.")));
  const draw = (d) => {
    for (const x of d.items) list.append(E("div", "ac-log", K.element("strong", ACTION[x.action] || x.action), K.element("span", [x.target, x.detail?.title, x.detail?.rows != null && K.number(x.detail.rows) + " صف"].filter(Boolean).join(" · ")), K.element("small", x.actor + " · " + K.date(x.at), "muted")));
    more.replaceChildren(...(d.next ? [K.button("عرض الأقدم", async () => { try { draw(await K.api("/api/admin/center/audit?before=" + d.next)); } catch (e) { K.showNotice(e.message, true); } })] : []));
  };
  state(); load(list, () => K.api("/api/admin/center/audit"), (d) => { draw(d); if (!d.items.length) list.append(K.empty("لا إجراءات مسجّلة بعد.")); });
}

const PAGES = { accounts: ["الحسابات", accounts], problems: ["بلاغات المشكلات", problems], log: ["سجل الإدارة والإشعارات", log] };
export function show(view, place, kit) {
  K = kit; scope = place; root = kit.content;
  const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "css/admin-center.css?v=1";
  const ready = new Promise((ok) => { css.onload = css.onerror = ok; }); document.head.append(css);
  kit.title.textContent = PAGES[view][0]; kit.description.textContent = place ? "ضمن نطاقك فقط." : "كل المنصة.";
  root.replaceChildren(); root.hidden = false;
  return ready.then(() => { PAGES[view][1](); kit.showNotice(); });
}
