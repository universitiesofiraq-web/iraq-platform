// تقدّم «التدريب على التشريح» في حساب Medixa (منقول من cloud-progress.js الأصلي في اللعبة).
// الزائر يلعب ويُحفظ تقدّمه على الجهاز؛ بعد مستويين تطلب اللعبة الدخول (window.__saAuth) فيُحوَّل إلى صفحة دخول Medixa.
(() => {
  const key = 'bonetype.v2';
  const syncedKey = 'bonetype.cloud.last-synced';
  const endpoint = '/api/anatomy/progress';
  let revision = 0, lastSaved = null, pending = null, saving = false, ready = false;
  const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
               set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };

  function setSession(signedIn) {
    window.__saAuth = { signedIn };
    window.dispatchEvent(new CustomEvent('sa-session', { detail: { signedIn } }));
  }
  window.addEventListener('sa-auth', () => {
    location.href = '/login.html?next=' + encodeURIComponent(location.pathname + location.search);
  });

  async function flush() {
    if (!ready || saving || !pending) return;
    const snapshot = pending;
    saving = true;
    try {
      const r = await fetch(endpoint, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ snapshot, revision }) });
      if (r.status === 409) { ready = false; return; } // تغيّر من جهاز آخر: يبقى المحلي ويُدمج عند الفتح التالي
      if (!r.ok) throw new Error('save');
      revision = (await r.json()).revision;
      lastSaved = JSON.stringify(snapshot);
      ls.set(syncedKey, lastSaved);
      if (pending === snapshot) pending = null;
    } catch { /* يبقى محفوظاً على الجهاز */ } finally { saving = false; }
    if (pending && pending !== snapshot) void flush();
  }

  window.addEventListener('bonetype', ({ detail }) => {
    if (!detail || detail.type !== 'save') return;
    const snapshot = structuredClone(detail.store);
    if (JSON.stringify(snapshot) === lastSaved && !pending) return;
    pending = snapshot;
    void flush();
  });

  async function connect() {
    const local = ls.get(key);
    const r = await fetch(endpoint, { cache: 'no-store', credentials: 'same-origin' });
    if (r.status === 401) { setSession(false); return; }
    if (!r.ok) return; // بلا اتصال أو بلا قاعدة: اللعب يستمر محلياً ولا يُمنع أحد
    setSession(true);
    const cloud = await r.json();
    revision = cloud.revision;
    lastSaved = cloud.snapshot && JSON.stringify(cloud.snapshot);
    const current = ls.get(key), prev = ls.get(syncedKey);
    if (lastSaved && current !== lastSaved) {
      if (!local || (current === local && local === prev)) { // جهاز جديد أو لم يتغيّر هنا: نأخذ ما في الحساب
        ls.set(key, lastSaved); ls.set(syncedKey, lastSaved);
        if (ls.get(key) !== lastSaved) return; // التخزين المحلي لا يقبل الكتابة: لا نعيد التحميل بلا فائدة
        try { if (sessionStorage.getItem('anlab.reload')) return; sessionStorage.setItem('anlab.reload', '1'); } catch {}
        location.reload();
        return;
      }
      return; // تعارض: لا نكتب فوق أي طرف
    }
    ready = true;
    if (lastSaved) ls.set(syncedKey, lastSaved);
    if (current && !lastSaved) pending = JSON.parse(current);
    if (pending && JSON.stringify(pending) === lastSaved) pending = null;
    void flush();
  }
  try { setTimeout(() => sessionStorage.removeItem('anlab.reload'), 10000); } catch {}
  connect().catch(() => {});
})();
