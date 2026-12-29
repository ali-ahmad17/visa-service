(function ($) {
  if (!window.LR || /[?&]lr_off=1/.test(location.search)) return;
  // Har handler try/catch mein: tracker ka error form ko kabhi na roke
  function safe(fn) { return function () { try { fn.apply(this, arguments); } catch (e) {} }; }
  function cookie(n) { return (document.cookie.match('(?:^|; )' + n + '=([a-z0-9]+)') || [])[1]; }
  function setCookie(n, v, age) { document.cookie = n + '=' + v + ';path=/;max-age=' + age + ';SameSite=Lax'; }
  var sid = cookie('lr_sid');
  function ensureSid() {
    if (sid || !LR.track) return;
    sid = Array.from(crypto.getRandomValues(new Uint8Array(20)), function (b) { return (b % 36).toString(36); }).join('');
    setCookie('lr_sid', sid, 2592000);
  }
  if (!LR.consent) ensureSid();
  function needs(k) { var m = LR.consentMap[k]; return m ? m === 'yes' : !!LR.consent; }
  var timers = {}, pending = {};

  function keyOf(f) {
    var val = function (n) { var e = f.querySelector('input[name="' + n + '"]'); return e && e.value; };
    var id = f.getAttribute('id') || '', nf = f.closest('.nf-form-cont'), m;
    if (f.matches('form.checkout, .wc-block-checkout__form')) return 'woocommerce';
    if (f.classList.contains('elementor-form')) return 'elementor:' + val('form_id');
    if (val('_wpcf7')) return 'cf7:' + val('_wpcf7');
    if (f.classList.contains('wpforms-form')) return 'wpforms:' + f.dataset.formid;
    if ((m = id.match(/^gform_(\d+)$/))) return 'gravity:' + m[1];
    if (f.classList.contains('frm-fluent-form')) return 'fluent:' + f.dataset.form_id;
    if (nf && (m = nf.id.match(/nf-form-(\d+)/))) return 'ninja:' + m[1];
    if (f.closest('.frm_forms')) return 'formidable:' + val('form_id');
    return 'html:' + (id || f.getAttribute('name') || location.pathname);
  }
  function ignored(f) {
    if (keyOf(f) === 'woocommerce') return false;
    return f.matches('[role="search"], .cart, .woocommerce-cart-form') ||
      !!f.querySelector('input[type="password"], input[type="search"], input[name="s"]');
  }
  function fields(f) {
    var out = {};
    f.querySelectorAll('input, select, textarea').forEach(function (el) {
      if (/^(hidden|password|file|submit|button)$/.test(el.type) || !el.value) return;
      if (/^(checkbox|radio)$/.test(el.type) && !el.checked) return;
      var name = el.name || el.id;
      var label = ((el.labels && el.labels[0] && el.labels[0].textContent) || el.placeholder || name || '').trim().slice(0, 60);
      var hay = (name + ' ' + label + ' ' + (el.autocomplete || '')).toLowerCase();
      if (/pass|card|cc-|cvv|cvc|otp|cnic|iban|account/.test(hay)) return;
      if (LR.skip.some(function (s) { return hay.indexOf(s) > -1; })) return;
      out[label] = out[label] ? out[label] + ', ' + el.value : el.value;
    });
    return out;
  }
  function send(path, body, nonce) {
    var h = { 'Content-Type': 'application/json' };
    if (nonce) h['X-WP-Nonce'] = nonce;
    fetch(LR.api + path, { method: 'POST', headers: h, body: JSON.stringify(body), keepalive: true }).catch(function () {});
  }
  function flush(k) {
    clearTimeout(timers[k]);
    var f = pending[k];
    if (!f) return;
    delete pending[k];
    if (needs(k) && !cookie('lr_ok')) return;
    ensureSid();
    send('save', { consent: !!cookie('lr_ok'), sid: sid, key: k, url: location.href, last: f.lrLast, fields: fields(f) });
  }
  function onInput(e) {
    var f = e.target.closest && e.target.closest('form');
    if (!LR.track || !f || ignored(f)) return;
    var k = keyOf(f);
    if (LR.excluded.indexOf(k) > -1 || (k === 'woocommerce' && !LR.woo)) return;
    f.lrLast = ((e.target.labels && e.target.labels[0] && e.target.labels[0].textContent) || e.target.placeholder || e.target.name || '').trim();
    if (LR.notice && !f.lrNotice) {
      f.lrNotice = true;
      var s = document.createElement('small');
      s.className = 'lr-notice';
      s.textContent = LR.notice;
      f.insertAdjacentElement('afterend', s);
    }
    pending[k] = f;
    clearTimeout(timers[k]);
    timers[k] = setTimeout(safe(function () { flush(k); }), +LR.delay);
  }
  function done(k) {
    clearTimeout(timers[k]);
    delete pending[k];
    if (LR.track && sid) send('done', { sid: sid, key: k });
  }
  function doneForm(f) { if (f) done(keyOf(f)); }

  var quiet = { capture: true, passive: true };
  // Consent box form ke bahar lagta hai, is liye submission par asar nahi
  function addBox(f) {
    if (!f || !LR.track || (f.lrBox && f.lrBox.isConnected) || ignored(f)) return;
    var k = keyOf(f);
    if (!needs(k) || LR.excluded.indexOf(k) > -1 || (k === 'woocommerce' && !LR.woo)) return;
    var l = document.createElement('label'), c = document.createElement('input');
    l.className = 'lr-consent';
    l.style.cssText = 'display:block;margin:10px 0;padding:12px 14px;border:1px solid rgba(128,128,128,.35);border-left:4px solid #12a57a;border-radius:10px;font-size:13px;line-height:1.6;cursor:pointer';
    c.style.cssText = 'margin-right:8px;accent-color:#12a57a';
    c.type = 'checkbox';
    c.checked = !!cookie('lr_ok');
    l.append(c, ' ' + LR.consentText + ' ');
    if (LR.privacy) {
      var a = document.createElement('a');
      a.href = LR.privacy; a.target = '_blank'; a.textContent = 'Privacy Policy';
      l.append(a);
    }
    c.addEventListener('change', safe(function () {
      if (c.checked) {
        setCookie('lr_ok', '1', 2592000);
        ensureSid();
        pending[k] = f;
        flush(k);
        if (k === 'woocommerce') setTimeout(function () { $(document.body).trigger('update_checkout'); }, 1000);
      } else {
        setCookie('lr_ok', '0', 0);
        Object.keys(pending).forEach(function (x) { clearTimeout(timers[x]); delete pending[x]; });
        if (sid) send('forget', { sid: sid });
      }
      document.querySelectorAll('.lr-consent input').forEach(function (x) { x.checked = c.checked; });
    }));
    f.lrBox = l;
    f.insertAdjacentElement(k === 'woocommerce' ? 'beforebegin' : 'afterend', l);
  }
  var addBoxes = safe(function () { document.querySelectorAll('form').forEach(addBox); });
  window.addEventListener('load', function () { addBoxes(); setTimeout(addBoxes, 1500); });
  document.addEventListener('focusin', safe(function (e) { addBox(e.target.closest('form')); }), quiet);
  $(document).on('elementor/popup/show', addBoxes);
  var flushAll = safe(function () { Object.keys(pending).forEach(flush); });
  document.addEventListener('input', safe(onInput), quiet);
  document.addEventListener('change', safe(onInput), quiet);
  window.addEventListener('pagehide', flushAll);
  document.addEventListener('submit', flushAll, quiet);
  // Sirf non-AJAX forms: AJAX builders preventDefault karte hain
  window.addEventListener('submit', safe(function (e) {
    if (!e.defaultPrevented && keyOf(e.target) !== 'woocommerce') doneForm(e.target);
  }));
  $(document).on('submit_success wpformsAjaxSubmitSuccess fluentform_submission_success', 'form', safe(function () { doneForm(this); }));
  document.addEventListener('wpcf7mailsent', safe(function (e) {
    doneForm(e.target.matches('form') ? e.target : e.target.querySelector('form'));
  }));
  $(document).on('gform_confirmation_loaded', safe(function (e, id) { done('gravity:' + id); }));
  $(document).on('nfFormSubmitResponse', safe(function (e, r) {
    var errors = r && r.response && r.response.errors;
    if (r && (!errors || !Object.keys(errors).length)) done('ninja:' + r.id);
  }));

  // Admin browse kare to page ke forms register hon
  function detect() {
    if (!LR.nonce) return;
    var list = [];
    document.querySelectorAll('form').forEach(function (f) {
      if (!ignored(f)) list.push({ key: keyOf(f), name: f.getAttribute('name') || document.title, url: location.href });
    });
    if (list.length) send('detect', { forms: list }, LR.nonce);
  }
  window.addEventListener('load', function () { setTimeout(safe(detect), 1500); });
  $(document).on('elementor/popup/show', safe(detect));
})(jQuery);
