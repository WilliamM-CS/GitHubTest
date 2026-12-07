/* Workout Builder: shared Firebase storage with no sign-in.
   Everyone who opens this copy of the app shares one private "team" space, so partners
   sync automatically. Each phone just picks who is using it. Does nothing until
   firebase-config.js holds a real Firebase config. */
(function () {
  const cfg = window.FIREBASE_CONFIG, team = window.WB_TEAM;
  if (!cfg || !cfg.apiKey || /PASTE/.test(cfg.apiKey) || !team || team.length < 24) return;
  const V = '10.12.2', base = 'https://www.gstatic.com/firebasejs/' + V + '/';
  const people = (window.WB_PEOPLE || []).filter(Boolean);
  const slug = n => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'me';
  const K = 'wbfb-person';
  let fsMod, fdb, me = null, readyResolve;
  const ready = new Promise(r => (readyResolve = r));
  try { me = JSON.parse(localStorage.getItem(K) || 'null'); } catch (e) { me = null; }

  const css = `
  #wbWho{position:fixed;inset:0;z-index:50;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px}
  #wbWho .box{background:var(--card,#fff);color:var(--ink,#17171a);border-radius:14px;padding:20px;width:100%;max-width:380px;display:grid;gap:10px;font:16px/1.5 Barlow,system-ui,sans-serif}
  #wbWho h2{font:800 30px "Barlow Condensed",sans-serif;margin:0}
  #wbWho button{min-height:52px;border-radius:12px;border:0;font-weight:700;font-size:18px;cursor:pointer;background:#ff5a1f;color:#fff}
  #wbWho .alt{background:transparent;color:inherit;text-decoration:underline;font-weight:600;font-size:15px;min-height:44px}
  #wbWho input{min-height:48px;border:1.5px solid var(--line,#ddd);border-radius:10px;padding:8px 12px;font-size:17px;background:var(--bg,#f4f2ee);color:inherit}
  #wbSwitch{background:none;border:1px solid #555;color:#c9c5bd;border-radius:8px;padding:2px 8px;margin-top:4px;font-size:12px;cursor:pointer;display:block;margin-left:auto}`;
  function addCss() { if (document.getElementById('wbWhoCss')) return; const s = document.createElement('style'); s.id = 'wbWhoCss'; s.textContent = css; document.head.appendChild(s); }

  function askWho() {
    addCss();
    const d = document.createElement('div'); d.id = 'wbWho';
    d.innerHTML = `<div class="box"><h2>Who's using this phone?</h2>
      <p style="margin:0;font-size:14px;opacity:.8">Pick once. Your workouts stay yours, and you two get linked up automatically.</p>
      ${people.map(n => `<button data-n="${n.replace(/[&<>"']/g, '')}">${n.replace(/[&<>"']/g, '')}</button>`).join('')}
      <button class="alt" id="wbOther">Someone else</button>
      <input id="wbName" placeholder="First name" style="display:none"><button id="wbOk" style="display:none">Continue</button></div>`;
    document.body.appendChild(d);
    const pick = n => { n = n.trim(); if (!n) return; me = { id: slug(n), name: n }; try { localStorage.setItem(K, JSON.stringify(me)); } catch (e) {} d.remove(); start(); };
    d.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.n) pick(b.dataset.n);
      if (b.id === 'wbOther') { document.getElementById('wbName').style.display = ''; document.getElementById('wbOk').style.display = ''; document.getElementById('wbName').focus(); }
      if (b.id === 'wbOk') pick(document.getElementById('wbName').value); });
  }
  function addSwitch() {
    const s = document.getElementById('sync'); if (!s || document.getElementById('wbSwitch')) return;
    addCss();
    const b = document.createElement('button'); b.id = 'wbSwitch'; b.textContent = me.name + ' · switch';
    b.onclick = () => { try { localStorage.removeItem(K); ['wb-settings', 'wb-hist', 'wb-cur'].forEach(k => localStorage.removeItem(k)); } catch (e) {} location.reload(); };
    s.insertAdjacentElement('afterend', b);
  }
  async function start() {
    try {
      const [app, fs] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-firestore.js')]);
      fsMod = fs;
      const a = app.initializeApp(cfg);
      try { fdb = fs.initializeFirestore(a, { localCache: fs.persistentLocalCache() }); } catch (e) { fdb = fs.getFirestore(a); }
      addSwitch();
      readyResolve(true);
    } catch (e) { console.error('Firebase failed to load', e); readyResolve(false); }
  }
  if (me && me.id) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start(); }
  else { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', askWho); else askWho(); }

  const P = path => 't/' + team + '/' + path;
  const wrap = s => ({ id: s.id, exists: s.exists(), data: () => s.data(), metadata: { fromCache: s.metadata.fromCache, hasPendingWrites: s.metadata.hasPendingWrites } });
  function docRef(path) {
    const r = () => fsMod.doc(fdb, P(path));
    return {
      id: path.split('/').pop(), path,
      get: async () => wrap(await fsMod.getDoc(r())),
      set: d => fsMod.setDoc(r(), d),
      update: d => fsMod.updateDoc(r(), d),
      delete: () => fsMod.deleteDoc(r()),
      onSnapshot: (next, err) => fsMod.onSnapshot(r(), s => next(wrap(s)), e => err && err({ code: 'unavailable', message: String(e) })),
      collection: p => colRef(path + '/' + p)
    };
  }
  function colRef(path) {
    return {
      path,
      doc: id => docRef(path + '/' + (id || Math.random().toString(36).slice(2, 12))),
      get: async () => { const s = await fsMod.getDocs(fsMod.collection(fdb, P(path))); return { docs: s.docs.map(wrap), size: s.size, empty: s.empty }; }
    };
  }
  const db = { doc: docRef, collection: colRef };
  const user = {
    id: async () => (me ? me.id : null),
    displayName: async () => (me ? me.name : ''),
    profiles: async ids => Object.fromEntries(ids.map(i => [i, { name: '' }])),
    isOwner: async () => true
  };
  window.claude = { use: async name => { const ok = await ready; if (!ok) return null; return name === 'db' ? db : name === 'user' ? user : null; } };
  window.WB_BACKEND = 'firebase';
  window.WB_TEAM_MODE = true;
})();
