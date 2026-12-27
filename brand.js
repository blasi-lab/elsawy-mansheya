/* براندنج النسخة — بيتغيّر من config.js لكل نشر */
(function () {
  if (typeof BRAND === 'undefined' || !BRAND) return;
  var page = document.body.dataset.page || 'login';
  var b = document.querySelector('.brand-text b');
  var s = document.querySelector('.brand-text small');
  if (b) b.textContent = BRAND.name || b.textContent;
  if (s) s.textContent = BRAND.sub || s.textContent;
  var suffix = { login: ' | دخول', reset: ' | كلمة مرور جديدة', app: '' }[page] || '';
  document.title = (BRAND.title || BRAND.name || document.title) + suffix;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta && BRAND.theme) meta.setAttribute('content', BRAND.theme);
})();
