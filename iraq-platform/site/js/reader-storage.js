// Pages stamps the owner from the session on each private HTML response.
const ReaderStorage = (() => {
  const owner = document.documentElement.dataset.readerOwner;
  const verified = owner === 'guest' || /^[1-9]\d*$/.test(owner || '');
  const prefix = 'iq.reader.v2:' + owner + ':';
  function name(key) {
    if (!verified) throw new Error('Reader session unavailable');
    // Theme is a site-wide device preference.
    return key === 'ms.theme' ? key : prefix + key;
  }
  function scoped(store) {
    return {
      getItem(key) { return store.getItem(name(key)); },
      setItem(key, value) { store.setItem(name(key), value); },
      removeItem(key) { store.removeItem(name(key)); }
    };
  }
  function refresh() {
    document.documentElement.style.visibility = 'hidden';
    location.reload();
  }
  addEventListener('storage', event => {
    if (event.key === 'iq.reader.session-change') refresh();
  });
  addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  if (!verified) {
    addEventListener('DOMContentLoaded', () => {
      const message = document.createElement('p');
      message.textContent = 'تعذّر التحقق من الحساب. اتصل بالإنترنت ثم أعد فتح الصفحة.';
      message.setAttribute('role', 'alert');
      // قبل تحميل أنماط القارئ أو بدونها: رسالة في الوسط مع مخرج، لا صفحة مسدودة
      const button = (tag, text) => {
        const node = document.createElement(tag);
        node.textContent = text;
        node.style.cssText = 'display:inline-block;box-sizing:border-box;min-height:44px;margin:6px;padding:10px 18px;border:1px solid currentColor;border-radius:12px;background:none;color:inherit;font:inherit;text-decoration:none;cursor:pointer';
        return node;
      };
      const retry = button('button', 'إعادة المحاولة');
      retry.type = 'button';
      retry.onclick = () => location.reload();
      const back = button('a', 'العودة إلى المنصة');
      back.href = 'platform.html';
      const box = document.createElement('div');
      box.style.cssText = 'max-width:26rem;margin:22vh auto 0;padding:16px;text-align:center;line-height:1.8';
      box.append(message, retry, back);
      document.body.replaceChildren(box);
    });
  }
  return {owner, verified, scoped, name};
})();
