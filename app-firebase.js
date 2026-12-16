/* Bestandsliste – Anbindung an Firebase (Datenbank, Login, Bilder) und PWA.
   Stellt dieselbe Schnittstelle bereit wie die Claude-Version (window.claude.use),
   damit index.html unverändert weiterarbeiten kann. */
(function () {
  'use strict';
  const cfg = window.FIREBASE_CONFIG || {};
  const DOMAINS = (window.FIRMEN_DOMAINS || []).map(d => String(d).toLowerCase().trim()).filter(Boolean);
  const EXTERN = new URLSearchParams(location.search).has('extern');
  const PIX = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  const $ = s => document.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Service Worker (Installierbarkeit, schneller Start) ----------
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }

  if (!cfg.apiKey || /HIER_EINTRAGEN/.test(cfg.apiKey)) {
    window.claude = { use: async () => null };
    document.addEventListener('DOMContentLoaded', () => showBox('<h2>Noch nicht eingerichtet</h2><p>In <b>firebase-config.js</b> fehlen die Firebase-Zugangsdaten. Siehe ANLEITUNG.md, Schritt 3.</p>'));
    return;
  }

  firebase.initializeApp(cfg);
  const auth = firebase.auth();
  const fs = firebase.firestore();
  try { fs.settings({ ignoreUndefinedProperties: true, merge: true, experimentalAutoDetectLongPolling: true }); } catch (e) {}
  // Jeder Tab hält seine eigene Verbindung (kein Teilen zwischen Tabs: ein eingefrorener
  // Hintergrund-Tab würde sonst die anderen blockieren). Weitere Tabs laufen ohne Offline-Speicher.
  fs.enablePersistence().catch(() => {});

  const isStaff = u => !!u && !!u.email && u.emailVerified && DOMAINS.some(d => u.email.toLowerCase().endsWith('@' + d));
  const domainOk = email => DOMAINS.some(d => String(email || '').toLowerCase().trim().endsWith('@' + d));
  let mode = null, current = null, resolveReady, tab = 'in';
  const ready = new Promise(r => (resolveReady = r));

  auth.onAuthStateChanged(async u => {
    current = u;
    if (isStaff(u)) {
      hideBox();
      if (!mode) {
        mode = 'staff';
        fs.doc('users/' + u.uid).set({ email: u.email, name: u.displayName || u.email.split('@')[0], last: Date.now() }, { merge: true }).catch(() => {});
        resolveReady(mode);
        whenDom(() => addStaffUi(u));
      }
      return;
    }
    if (mode === 'staff') { location.reload(); return; }       // abgemeldet → neu laden
    if (EXTERN) { if (!mode) { mode = 'extern'; resolveReady(mode); } return; }
    whenDom(() => showLogin(u));
  });

  // ---------- Bilder (in Firestore gespeichert, bei Bedarf nachgeladen) ----------
  const cache = new Map(), pending = new Map();
  window.BLOB_SRC = id => cache.get(id) || PIX;
  function loadImg(id) {
    if (cache.has(id)) return Promise.resolve(cache.get(id));
    if (!pending.has(id)) pending.set(id, fs.doc('img/' + id).get().then(s => { const d = s.exists ? s.data().d : ''; if (d) cache.set(id, d); return d; }).catch(() => ''));
    return pending.get(id);
  }
  function fillImgs(root) {
    (root.querySelectorAll ? root : document).querySelectorAll('img[data-blob]').forEach(fillOne);
    if (root.matches && root.matches('img[data-blob]')) fillOne(root);
  }
  function fillOne(img) {
    const id = img.dataset.blob; if (!id) return;
    if (cache.has(id)) { if (img.src !== cache.get(id)) img.src = cache.get(id); return; }
    loadImg(id).then(d => { if (img.dataset.blob !== id) return; if (d) img.src = d; else img.dispatchEvent(new Event('error')); });
  }
  whenDom(() => {
    fillImgs(document);
    new MutationObserver(ms => {
      for (const m of ms) {
        if (m.type === 'attributes') { if (m.target.matches && m.target.matches('img[data-blob]')) fillOne(m.target); continue; }
        for (const n of m.addedNodes) if (n.nodeType === 1) fillImgs(n);
      }
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-blob'] });
  });
  async function blobToDataUrl(blob) { return await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); }); }
  async function shrinkToFit(blob, type) {
    let url = await blobToDataUrl(blob);
    if (url.length <= 700000 || type === 'image/svg+xml') return url;
    const img = await createImageBitmap(blob);
    for (const [max, q] of [[1000, .8], [800, .75], [600, .7], [450, .65]]) {
      const s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      const x = c.getContext('2d'); if (type !== 'image/png') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
      x.drawImage(img, 0, 0, c.width, c.height);
      url = c.toDataURL(type === 'image/png' ? 'image/png' : 'image/jpeg', q);
      if (url.length <= 700000) return url;
    }
    return url;
  }

  // ---------- Schnittstellen wie in der Claude-Version ----------
  // Auch reine Statusänderungen melden (Zwischenspeicher → vom Server bestätigt),
  // sonst bleibt „Evtl. nicht aktuell“ stehen, wenn sich seit dem letzten Besuch nichts geändert hat.
  let fromServer = false;
  const mark = cb => snap => { if (snap && snap.metadata && !snap.metadata.fromCache) fromServer = true; return cb(snap); };
  const live = r => { const o = r.onSnapshot.bind(r); r.onSnapshot = (...a) => typeof a[0] === 'function' ? o({ includeMetadataChanges: true }, mark(a[0]), ...a.slice(1)) : o(...a); return r; };
  // Kommt nach dem Start keine Antwort vom Server, Verbindung einmal neu aufbauen (nach 7 s und 25 s).
  const kick = () => { if (fromServer || !navigator.onLine || typeof fs.disableNetwork !== 'function') return; fs.disableNetwork().then(() => fs.enableNetwork()).catch(() => {}); };
  setTimeout(kick, 7000); setTimeout(kick, 25000);
  addEventListener('online', () => { fromServer = false; setTimeout(kick, 5000); });
  const db = { doc: p => live(fs.doc(p)), collection: p => live(fs.collection(p)) };
  const userApi = {
    can: async () => mode === 'staff',
    canEdit: async () => mode === 'staff',
    isOwner: async () => false,
    id: async () => (mode === 'staff' && current ? current.uid : null),
    me: async () => ({ id: current?.uid || null, name: current?.displayName || current?.email || '' }),
    profiles: async ids => {
      const out = {};
      await Promise.all([...new Set(ids)].map(async id => {
        try { const s = await fs.doc('users/' + id).get(); const d = s.exists ? s.data() : null; out[id] = { id, name: d ? (d.name || d.email || '') : '' }; }
        catch (e) { out[id] = { id, name: '' }; }
      }));
      return out;
    }
  };
  const assetsApi = {
    upload: async (blob, opt) => {
      const type = (opt && opt.type) || blob.type || 'image/jpeg';
      const d = await shrinkToFit(blob, type);
      if (d.length > 950000) throw { code: 'too_large', message: 'Bild zu groß' };
      const id = fs.collection('img').doc().id;
      await fs.doc('img/' + id).set({ d, t: Date.now() });
      cache.set(id, d);
      return { id, url: d, sizeBytes: blob.size, contentType: type };
    },
    delete: async id => { try { await fs.doc('img/' + id).delete(); } catch (e) {} cache.delete(id); return { deleted: true }; },
    list: async () => ({ assets: [], usage: {} })
  };
  const MIME = { csv: 'text/csv;charset=utf-8', html: 'text/html;charset=utf-8', json: 'application/json', txt: 'text/plain;charset=utf-8' };
  const downloadsApi = {
    save: async ({ filename, data }) => {
      const ext = String(filename).split('.').pop().toLowerCase();
      const blob = data instanceof Blob ? data : new Blob([data], { type: MIME[ext] || 'application/octet-stream' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
      document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
      return { status: 'saved' };
    }
  };
  window.claude = {
    use: async name => {
      const m = await ready;
      if (name === 'db') return db;
      if (name === 'user') return userApi;
      if (name === 'assets') return m === 'staff' ? assetsApi : null;
      if (name === 'downloads') return downloadsApi;
      return null;
    }
  };

  // ---------- Oberfläche: Login, Abmelden, Externen-Link ----------
  function whenDom(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true }); else fn(); }
  function css() {
    if ($('#fbCss')) return;
    const st = document.createElement('style'); st.id = 'fbCss';
    st.textContent = `#fbBox{position:fixed;inset:0;z-index:80;background:rgba(6,10,30,.55);display:grid;place-items:center;padding:16px;overflow:auto}
#fbBox .card{background:var(--bg,#fff);color:var(--ink,#0b0d14);width:min(420px,100%);border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.35);overflow:hidden}
#fbBox .hd{background:#E9590C;color:#fff;padding:18px 20px}#fbBox .hd h2{font:800 26px/1.1 Montserrat,"Space Grotesk",sans-serif;margin:0}#fbBox .hd p{margin:4px 0 0;opacity:.9}
#fbBox .bd{padding:18px 20px 20px}#fbBox label{display:block;font-size:14px;font-weight:500;margin:0 0 12px}#fbBox input{margin-top:4px}
#fbBox .tabs{display:flex;gap:4px;margin-bottom:14px}#fbBox .tabs button{flex:1;min-height:40px}#fbBox .tabs button[aria-pressed=true]{background:var(--ink,#0b0d14);color:var(--bg,#fff)}
#fbBox .msg{font-size:14px;margin:8px 0 0;min-height:20px}#fbBox .msg.err{color:#b42318}#fbBox .msg.ok{color:#0f7a43}
#fbBox .go{width:100%;background:#E9590C;border-color:#E9590C;color:#fff}#fbBox .lnk{border:0;background:none;color:inherit;text-decoration:underline;padding:6px 0;min-height:0;font-size:14px}
.extbox input{font-size:14px}`;
    document.head.append(st);
  }
  function showBox(inner) { css(); let b = $('#fbBox'); if (!b) { b = document.createElement('div'); b.id = 'fbBox'; document.body.append(b); } b.innerHTML = `<div class="card" role="dialog" aria-modal="true"><div class="hd"><h2>${esc(document.title || 'Bestandsliste')}</h2><p>Mitarbeiter-Login</p></div><div class="bd">${inner}</div></div>`; return b; }
  function hideBox() { const b = $('#fbBox'); if (b) b.remove(); }
  const ERR = {
    'auth/invalid-credential': 'E-Mail oder Passwort stimmt nicht.', 'auth/wrong-password': 'E-Mail oder Passwort stimmt nicht.', 'auth/user-not-found': 'Für diese E-Mail gibt es noch kein Konto. Bitte zuerst registrieren.',
    'auth/email-already-in-use': 'Für diese E-Mail gibt es schon ein Konto. Bitte anmelden oder Passwort zurücksetzen.', 'auth/weak-password': 'Das Passwort muss mindestens 8 Zeichen haben.',
    'auth/invalid-email': 'Bitte eine gültige E-Mail-Adresse eingeben.', 'auth/too-many-requests': 'Zu viele Versuche. Bitte kurz warten.', 'auth/network-request-failed': 'Keine Verbindung zum Internet.'
  };
  const errText = e => ERR[e && e.code] || ('Das hat nicht geklappt' + (e && e.code ? ' (' + e.code + ')' : '') + '.');
  function showLogin(u) {
    if (u && !u.emailVerified && domainOk(u.email)) return showVerify(u);
    if (u && !domainOk(u.email)) return showWrongDomain(u);
    const b = showBox(`<div class="tabs" role="group"><button type="button" data-t="in" aria-pressed="${tab === 'in'}">Anmelden</button><button type="button" data-t="reg" aria-pressed="${tab === 'reg'}">Registrieren</button></div>
      <form id="fbForm" autocomplete="on"><label>Firmen-E-Mail<input type="email" name="email" required autocomplete="username" placeholder="name@${esc(DOMAINS[0] || 'firma.de')}"></label>
      <label>Passwort<input type="password" name="pw" required minlength="8" autocomplete="${tab === 'in' ? 'current-password' : 'new-password'}" placeholder="${tab === 'in' ? '' : 'mindestens 8 Zeichen'}"></label>
      <button class="go">${tab === 'in' ? 'Anmelden' : 'Konto anlegen'}</button><p class="msg" id="fbMsg" role="status"></p></form>
      ${tab === 'in' ? '<button type="button" class="lnk" id="fbReset">Passwort vergessen?</button>' : `<p style="font-size:14px;margin:8px 0 0">Nur Adressen mit ${DOMAINS.map(d => '@' + esc(d)).join(', ')} werden freigeschaltet. Nach dem Anlegen kommt eine E-Mail zur Bestätigung.</p>`}`);
    b.querySelectorAll('[data-t]').forEach(x => x.onclick = () => { tab = x.dataset.t; showLogin(null); });
    const f = $('#fbForm'), msg = (t, c) => { const m = $('#fbMsg'); m.textContent = t; m.className = 'msg ' + (c || ''); };
    f.onsubmit = async e => {
      e.preventDefault(); const email = f.querySelector('[name=email]').value.trim(), pw = f.querySelector('[name=pw]').value;
      if (!domainOk(email)) return msg('Bitte die Firmen-E-Mail verwenden (' + DOMAINS.map(d => '@' + d).join(', ') + ').', 'err');
      f.querySelector('.go').disabled = true; msg('Bitte warten …');
      try {
        if (tab === 'in') await auth.signInWithEmailAndPassword(email, pw);
        else { const c = await auth.createUserWithEmailAndPassword(email, pw); await c.user.sendEmailVerification({ url: location.origin + location.pathname }); }
      } catch (err) { msg(errText(err), 'err'); f.querySelector('.go').disabled = false; }
    };
    const r = $('#fbReset'); if (r) r.onclick = async () => {
      const email = f.querySelector('[name=email]').value.trim(); if (!email) return msg('Bitte zuerst die E-Mail eintragen.', 'err');
      try { await auth.sendPasswordResetEmail(email, { url: location.origin + location.pathname }); msg('E-Mail zum Zurücksetzen ist unterwegs.', 'ok'); } catch (err) { msg(errText(err), 'err'); }
    };
    setTimeout(() => f.querySelector('[name=email]').focus(), 50);
  }
  function showVerify(u) {
    showBox(`<p>Fast geschafft: Wir haben eine E-Mail an <b>${esc(u.email)}</b> geschickt. Bitte den Link darin anklicken und danach hier fortfahren.</p>
      <button type="button" class="go" id="fbDone">Ich habe bestätigt</button><p class="msg" id="fbMsg" role="status"></p>
      <button type="button" class="lnk" id="fbAgain">E-Mail erneut senden</button> · <button type="button" class="lnk" id="fbOut">Abmelden</button>`);
    const msg = (t, c) => { const m = $('#fbMsg'); m.textContent = t; m.className = 'msg ' + (c || ''); };
    $('#fbDone').onclick = async () => { await u.reload(); await u.getIdToken(true); if (auth.currentUser.emailVerified) location.reload(); else msg('Noch nicht bestätigt. Bitte den Link in der E-Mail anklicken.', 'err'); };
    $('#fbAgain').onclick = async () => { try { await u.sendEmailVerification({ url: location.origin + location.pathname }); msg('E-Mail erneut gesendet.', 'ok'); } catch (err) { msg(errText(err), 'err'); } };
    $('#fbOut').onclick = () => auth.signOut();
  }
  function showWrongDomain(u) {
    showBox(`<p>Die Adresse <b>${esc(u.email)}</b> ist nicht freigeschaltet. Bitte mit der Firmen-E-Mail anmelden.</p><button type="button" class="go" id="fbOut">Abmelden</button>`);
    $('#fbOut').onclick = () => auth.signOut();
  }
  function addStaffUi(u) {
    const meta = $('header .meta');
    if (meta && !$('#bLogout')) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chip tbtn'; b.id = 'bLogout'; b.textContent = 'Abmelden'; b.title = 'Angemeldet als ' + u.email;
      b.onclick = () => auth.signOut(); meta.append(b);
    }
    const panel = $('#v-einst .panel');
    if (panel && !$('#extBox')) {
      const link = location.origin + location.pathname + '?extern';
      const d = document.createElement('div'); d.id = 'extBox'; d.className = 'extbox';
      d.innerHTML = `<h3 style="margin-top:20px">Link für Externe</h3><p class="hint" style="margin:0 0 8px">Wer diesen Link hat, sieht ohne Anmeldung nur Bild, Name, Gesamt, Verfügbar und Im Einsatz.</p><div class="inline"><input readonly value="${esc(link)}" aria-label="Link für Externe"><button type="button" id="extCopy">Kopieren</button></div>`;
      panel.append(d);
      $('#extCopy').onclick = async () => { try { await navigator.clipboard.writeText(link); $('#extCopy').textContent = 'Kopiert'; } catch (e) { d.querySelector('input').select(); } };
    }
  }
})();
