(function () {
	'use strict';
	var cfg = window.AIWPD || {};

	function api(path, method, body) {
		return fetch(cfg.rest + path, {
			method: method || 'POST',
			credentials: 'same-origin',
			headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': cfg.nonce },
			body: method === 'GET' || method === 'DELETE' ? undefined : JSON.stringify(body || {})
		}).then(function (r) {
			return r.json().then(function (j) {
				if (!r.ok) {
					var msg = (j && j.message) || 'Something went wrong';
					var d = j && j.data && j.data.details;
					if (d && d.recovery) { msg += '\n\n' + d.recovery.join('\n'); }
					throw new Error(msg);
				}
				return j;
			});
		});
	}

	function notice(el, text, kind) {
		var n = document.createElement('div');
		n.className = 'notice inline notice-' + (kind || 'error');
		var p = document.createElement('p');
		p.textContent = text;
		n.appendChild(p);
		el.parentNode.insertBefore(n, el.nextSibling);
		setTimeout(function () { if (n.parentNode) { n.parentNode.removeChild(n); } }, 9000);
	}

	document.addEventListener('click', function (e) {
		var copy = e.target.closest('[data-copy]');
		if (copy) {
			var text = copy.getAttribute('data-copy');
			var done = function () { var old = copy.textContent; copy.textContent = 'Copied'; setTimeout(function () { copy.textContent = old; }, 1500); };
			if (navigator.clipboard) { navigator.clipboard.writeText(text).then(done); } else {
				var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta); done();
			}
			return;
		}

		var diff = e.target.closest('[data-diff]');
		if (diff) {
			var box = diff.parentNode.nextElementSibling;
			if (box && !box.hidden) { box.hidden = true; return; }
			diff.disabled = true;
			api(diff.getAttribute('data-diff'), 'GET').then(function (j) {
				box.innerHTML = j.html;
				box.hidden = false;
			}).catch(function (err) { notice(diff, err.message); }).then(function () { diff.disabled = false; });
			return;
		}

		var btn = e.target.closest('[data-aiwpd-action]');
		if (!btn) { return; }
		e.preventDefault();
		var confirmText = btn.getAttribute('data-confirm');
		if (confirmText && !window.confirm(confirmText)) { return; }
		var body = {};
		try { body = JSON.parse(btn.getAttribute('data-body') || '{}'); } catch (x) { body = {}; }
		var promptText = btn.getAttribute('data-prompt');
		if (promptText) {
			var note = window.prompt(promptText, '');
			if (note === null) { return; }
			body.note = note;
		}
		btn.disabled = true;
		var label = btn.textContent;
		btn.textContent = 'Working...';
		api(btn.getAttribute('data-url'), btn.getAttribute('data-method') || 'POST', body).then(function (res) {
			if (btn.getAttribute('data-aiwpd-action') === 'webhook-test') { window.alert('Delivered (HTTP ' + res.http_status + ').'); btn.disabled = false; btn.textContent = label; return; }
			window.location.reload();
		}).catch(function (err) {
			btn.disabled = false;
			btn.textContent = label;
			window.alert(err.message);
		});
	});

	document.addEventListener('submit', function (e) {
		var f = e.target.closest('form[data-aiwpd-rest]');
		if (!f) { return; }
		e.preventDefault();
		var body = {};
		new FormData(f).forEach(function (v, k) { body[k] = v; });
		var b = f.querySelector('button[type=submit]');
		if (b) { b.disabled = true; }
		api(f.getAttribute('data-aiwpd-rest'), 'POST', body).then(function () { window.location.reload(); }).catch(function (err) { if (b) { b.disabled = false; } window.alert(err.message); });
	});

	var form = document.getElementById('aiwpd-token-form');
	if (form) {
		form.addEventListener('submit', function (e) {
			e.preventDefault();
			var fd = new FormData(form);
			var scopes = fd.getAll('scopes[]');
			scopes.push('read');
			var out = document.getElementById('aiwpd-token-result');
			api('tokens', 'POST', { name: fd.get('name'), scopes: scopes, days: parseInt(fd.get('days'), 10) || 0 }).then(function (j) {
				out.innerHTML = '';
				var box = document.createElement('div');
				box.className = 'notice notice-success inline aiwpd-token-box';
				var p = document.createElement('p');
				p.innerHTML = '<strong>Copy this token now. It will not be shown again.</strong>';
				var c = document.createElement('div');
				c.className = 'aiwpd-copy';
				var code = document.createElement('code');
				code.textContent = j.token;
				var b = document.createElement('button');
				b.type = 'button'; b.className = 'button'; b.setAttribute('data-copy', j.token); b.textContent = 'Copy';
				c.appendChild(code); c.appendChild(b);
				box.appendChild(p); box.appendChild(c);
				out.appendChild(box);
			}).catch(function (err) { notice(form, err.message); });
		});
	}
})();
