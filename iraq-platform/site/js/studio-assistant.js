/* المساعد الذكي داخل قارئ PDF. زر «المرشد الذكي» الموجود (study-assistant-bridge.js) يفتح لوحة: بجانب الملف من 700px، ومن الأسفل على الهاتف.
   مدخل واحد فقط: لا زر ثانٍ في الرأس. المرشد السابق (يعرف النص المحدد ويستشهد بالصفحات) يبقى متاحاً من رأس اللوحة.
   اللوحة إطار لصفحة assistant.html?in=reader (أنماط القارئ والمساعد لا تختلط)، يُحمَّل عند أول فتح فقط ويبقى بعد الإغلاق.
   window.IqReaderAssistant هو ما يقرؤه الإطار (js/assistant-page.js). لا يُرسل شيء قبل أن يسأل الطالب. */
(() => {
  'use strict';
  const M = window.MedixaStudio;
  if (!M || document.documentElement.classList.contains('st-embed')) return;
  const raw = new URLSearchParams(location.search).get('file') || '', book = /^notebook:/.test(raw);
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
  /* the page in front of the student; on a blank sheet, the PDF page before it */
  const page = () => { const R = M.reader; let i = R.pages.findIndex(p => p.id === R.current()); while (i > 0 && R.pages[i].kind !== 'src') i--; return R.pages[i] && R.pages[i].kind === 'src' ? R.pages[i].id : 1; };
  /* through the reader's own store: it holds the study data in memory, so a write behind its back would be lost or refused */
  const save = (mode, items) => {
    const D = window.MedixaStudyStore; if (!D) return false;
    return items.every(it => mode === 'cards' ? D.addCard({ question: it.q, answer: it.a, page: it.page || 1 }) : D.addQuiz({ question: it.q, options: it.options.slice(), correct: it.correct, page: it.page || 1, explanation: it.why || '' }));
  };
  const name = () => { const T = M.tabs; if (!T) return document.title; const t = T.state && T.state().open.find(x => x.src === raw); return t && t.title && t.title !== 'ملف' ? t.title : T.titleFor(raw); };
  window.IqReaderAssistant = {
    file: book ? '' : raw, /* تُقرأ عند الفتح: اسم الملف يصل مع قائمة المحاضرات بعد تحميل القارئ */
    get title() { return name(); },
    doc: () => (M.reader && M.reader.doc) || null, page, save, back: 'pdf-notes.html' + location.search
  };

  let box = null, frame = null;
  const fab = () => document.querySelector('.sab-fab');
  /* the phone keyboard covers the page without resizing it: keep the panel inside what is really visible */
  const fit = () => { const v = window.visualViewport; if (!box || box.hidden || !v) return; box.style.setProperty('--ai-vh', Math.round(v.height) + 'px'); box.style.setProperty('--ai-top', Math.round(v.offsetTop) + 'px'); };
  function build() {
    box = el('section'); box.id = 'st-ai'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'المساعد الذكي');
    const head = el('div', 'ai-bar'), x = el('button', 'ai-x', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'إغلاق المساعد'); x.onclick = close;
    const old = el('button', 'ai-old', 'المرشد السابق'); old.type = 'button'; old.title = 'يشرح النص المحدد ويستشهد بصفحات الملف'; old.onclick = guide;
    head.append(el('strong', '', book ? 'المساعد الذكي' : 'اسأل عن هذا الملف'), old, x);
    frame = el('iframe'); frame.title = 'المساعد الذكي'; frame.src = 'assistant.html?in=reader';
    frame.addEventListener('load', () => { if (!ready()) return guide(); theme(); try { frame.contentWindow.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented) close(); }); } catch {} });
    box.append(head, frame); document.body.append(box);
  }
  /* صفحة المساعد غير منشورة أو تعذّر تحميلها: لا لوحة فارغة، بل المرشد نفسه كما كان */
  const ready = () => { try { return !!frame.contentDocument.querySelector('script[src*="assistant"]'); } catch { return false; } };
  function guide() { const bad = frame && !ready(); close(); if (bad) { box.remove(); box = frame = null; } if (window.IQGuide) window.IQGuide.open(); }
  /* the panel follows the reader's light / dark, not the site's */
  const theme = () => { try { frame.contentDocument.documentElement.dataset.theme = document.body.classList.contains('medixa-dark') ? 'dark' : 'light'; } catch {} };
  function open() { if (M.closePops) M.closePops(); if (!box) build(); theme(); box.hidden = false; document.documentElement.classList.add('st-ai-open'); fit(); }
  function close() { if (!box || box.hidden) return; box.hidden = true; document.documentElement.classList.remove('st-ai-open'); const f = fab(); if (f) f.focus({ preventScroll: true }); }
  addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  if (window.visualViewport) for (const ev of ['resize', 'scroll']) visualViewport.addEventListener(ev, fit);
  M.assistant = { open, close };
})();
