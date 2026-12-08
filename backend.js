/* Workout Builder: shared Firebase storage with no sign-in, organised into groups.
   Each group gets its own private space. People join a group with an invite link or an
   8-character code, then each phone picks who is using it. Does nothing until
   firebase-config.js holds a real Firebase config. */
(function () {
  const cfg = window.FIREBASE_CONFIG, legacy = window.WB_TEAM || '';
  if (!cfg || !cfg.apiKey || /PASTE/.test(cfg.apiKey)) return;
  const V = '10.12.2', base = 'https://www.gstatic.com/firebasejs/' + V + '/';
  const KP = 'wbfb-person', KG = 'wbfb-group', ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const slug = n => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'me';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const save = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch (e) {} };
  const wipeLocal = () => { try { ['wb-settings', 'wb-hist', 'wb-cur'].forEach(k => localStorage.removeItem(k)); } catch (e) {} };
  const cleanCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').split('').filter(ch => ABC.includes(ch)).join('').slice(0, 8);
  const showCode = c => c ? c.slice(0, 4) + '-' + c.slice(4) : '';
  const genCode = () => { const a = new Uint32Array(8); crypto.getRandomValues(a); return Array.from(a, x => ABC[x % ABC.length]).join(''); };
  async function keyFor(code) {
    const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('wb-group:' + code));
    return 'g' + Array.from(new Uint8Array(h), b => b.toString(16).padStart(2, '0')).join('').slice(0, 31);
  }

  let me = load(KP), grp = load(KG), fsMod, fdb, readyResolve;
  if (!grp && legacy.length >= 24) grp = { key: legacy, name: '', code: '' }; // phones set up before groups existed
  const ready = new Promise(r => (readyResolve = r));
  const invite = cleanCode(new URLSearchParams(location.search).get('join'));

  /* raw Firestore access by full path (used before the app connects) */
  const raw = {
    get: async p => { const s = await fsMod.getDoc(fsMod.doc(fdb, p)); return s.exists() ? s.data() : null; },
    set: (p, d) => fsMod.setDoc(fsMod.doc(fdb, p), d)
  };
  async function resolve(code) {
    if (code.length !== 8) return null;
    const v = await raw.get('t/' + (await keyFor(code)) + '/meta/group');
    if (!v) return null;
    return v.alias ? { key: v.alias, name: v.name || '', code } : { key: await keyFor(code), name: v.name || '', code };
  }
  async function ensureMeta() {
    if (!grp) return;
    let v = null; try { v = await raw.get('t/' + grp.key + '/meta/group'); } catch (e) { return; }
    if (v && v.code) { grp = { key: grp.key, name: v.name || '', code: v.code }; save(KG, grp); return; }
    if (grp.key !== legacy) return;
    // first run after the update for the original group: give it a code and a name
    const code = genCode(), name = (window.WB_PEOPLE || []).join(' & ') || 'Our group';
    await raw.set('t/' + (await keyFor(code)) + '/meta/group', { alias: grp.key, name, code });
    await raw.set('t/' + grp.key + '/meta/group', { name, code, created: Date.now() });
    grp = { key: grp.key, name, code }; save(KG, grp);
  }
  async function members() {
    const out = [];
    try {
      const d = await raw.get('t/' + grp.key + '/duos/shared');
      if (d) (d.members || []).forEach(id => out.push({ id, name: (d.names && d.names[id]) || id }));
    } catch (e) {}
    if (grp.key === legacy) (window.WB_PEOPLE || []).forEach(n => { if (!out.some(m => m.id === slug(n))) out.push({ id: slug(n), name: n }); });
    return out;
  }

  /* ---------- screens ---------- */
  const css = `
  #wbWho{position:fixed;inset:0;z-index:50;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px}
  #wbWho .box{background:var(--card,#fff);color:var(--ink,#17171a);border:1px solid var(--line,#ddd);border-radius:16px;padding:20px;width:100%;max-width:380px;display:grid;gap:10px;font:16px/1.5 Barlow,system-ui,sans-serif;max-height:90vh;overflow:auto}
  #wbWho h2{font:800 30px/1.05 "Barlow Condensed",sans-serif;margin:0}
  #wbWho p{margin:0;font-size:14px;opacity:.8}
  #wbWho button{min-height:52px;border-radius:12px;border:0;font-weight:700;font-size:18px;cursor:pointer;background:var(--acc,#2f6fed);color:var(--on-acc,#fff)}
  #wbWho button.sec{background:var(--card2,#eee);color:inherit;border:1.5px solid var(--line,#ddd)}
  #wbWho .alt{background:transparent;color:inherit;text-decoration:underline;font-weight:600;font-size:15px;min-height:44px;border:0}
  #wbWho input{min-height:50px;border:1.5px solid var(--line,#ddd);border-radius:10px;padding:8px 12px;font-size:17px;background:var(--bg,#f4f2ee);color:inherit;width:100%;box-sizing:border-box}
  #wbWho input.code{text-transform:uppercase;letter-spacing:.15em;font-weight:800;text-align:center;font-size:22px}
  #wbWho .err{color:var(--bad,#d33);font-size:14px;min-height:1em}
  #wbSwitch{background:none;border:1px solid #555;color:#c9c5bd;border-radius:8px;padding:2px 8px;margin-top:4px;font-size:12px;cursor:pointer;display:block;margin-left:auto}`;
  function addCss() { if (document.getElementById('wbWhoCss')) return; const s = document.createElement('style'); s.id = 'wbWhoCss'; s.textContent = css; document.head.appendChild(s); }
  function screen(html, onClick) {
    addCss();
    let d = document.getElementById('wbWho');
    if (!d) { d = document.createElement('div'); d.id = 'wbWho'; document.body.appendChild(d); }
    d.innerHTML = '<div class="box">' + html + '</div>';
    d.onclick = e => { const b = e.target.closest('button'); if (b) onClick(b, d); };
    d.onkeydown = e => { if (e.key === 'Enter') { const b = d.querySelector('button[data-enter]'); if (b) onClick(b, d); } };
    const i = d.querySelector('input'); if (i) setTimeout(() => i.focus(), 50);
    return d;
  }
  const closeScreen = () => { const d = document.getElementById('wbWho'); if (d) d.remove(); };
  const val = id => (document.getElementById(id) || {}).value || '';
  const err = t => { const e = document.querySelector('#wbWho .err'); if (e) e.textContent = t; };

  function welcome() {
    screen(`<h2>Workout Builder</h2><p>Train with your group: everyone gets the same exercises, with their own weights, sets and rest.</p>
      <button data-a="join">Join a group</button><button class="sec" data-a="new">Start a new group</button>`,
      b => { if (b.dataset.a === 'join') joinScreen(); if (b.dataset.a === 'new') newScreen(); });
  }
  function joinScreen(pre) {
    screen(`<h2>Join a group</h2><p>Type the 8-character code someone in your group shared with you.</p>
      <input id="wbCode" class="code" placeholder="ABCD-EFGH" autocomplete="off" autocapitalize="characters" value="${esc(showCode(pre || ''))}">
      <div class="err"></div><button data-a="go" data-enter>Join</button><button class="alt" data-a="back">Back</button>`,
      async b => {
        if (b.dataset.a === 'back') return grp ? whoScreen() : welcome();
        const code = cleanCode(val('wbCode'));
        if (code.length !== 8) return err('Codes are 8 letters and numbers.');
        b.disabled = true; err('');
        let g = null; try { g = await resolve(code); } catch (e) { b.disabled = false; return err('Can’t reach the server. Check your connection.'); }
        b.disabled = false;
        if (!g) return err('No group found with that code.');
        setGroup(g); whoScreen();
      });
  }
  function newScreen() {
    screen(`<h2>Start a group</h2><p>You'll get a link and a code to send to the people you train with.</p>
      <input id="wbMe" placeholder="Your first name" autocomplete="given-name"><input id="wbGn" placeholder="Group name (optional)">
      <div class="err"></div><button data-a="go" data-enter>Create group</button><button class="alt" data-a="back">Back</button>`,
      async b => {
        if (b.dataset.a === 'back') return welcome();
        const n = val('wbMe').trim(); if (!n) return err('Type your name first.');
        const name = val('wbGn').trim() || n + "'s group", code = genCode(), key = await keyFor(code);
        b.disabled = true;
        try { await raw.set('t/' + key + '/meta/group', { name, code, created: Date.now() }); }
        catch (e) { b.disabled = false; return err('Can’t reach the server. Check your connection.'); }
        setGroup({ key, name, code }); pick(n);
      });
  }
  async function whoScreen() {
    screen(`<h2>Who's using this phone?</h2><p>Loading your group…</p>`, () => {});
    const ms = await members();
    screen(`<h2>Who's using this phone?</h2><p>${grp.name ? esc(grp.name) + '. ' : ''}Pick once. Your workouts stay yours.</p>
      ${ms.map(m => `<button data-n="${esc(m.name)}">${esc(m.name)}</button>`).join('')}
      <button class="${ms.length ? 'alt' : 'sec'}" data-a="new">${ms.length ? "I'm new here" : 'Add my name'}</button>
      <input id="wbName" placeholder="First name" style="display:none" autocomplete="given-name"><button id="wbOk" data-a="ok" style="display:none" data-enter>Continue</button>
      <button class="alt" data-a="other">Use a different group</button>`,
      b => {
        if (b.dataset.n) return pick(b.dataset.n);
        if (b.dataset.a === 'new') { document.getElementById('wbName').style.display = ''; document.getElementById('wbOk').style.display = ''; document.getElementById('wbName').focus(); }
        if (b.dataset.a === 'ok') pick(val('wbName'));
        if (b.dataset.a === 'other') { save(KG, null); grp = null; welcome(); }
      });
  }
  function setGroup(g) {
    const changed = !grp || grp.key !== g.key;
    grp = g; save(KG, g);
    if (changed) { me = null; save(KP, null); wipeLocal(); }
    if (invite) try { history.replaceState(null, '', location.pathname); } catch (e) {}
  }
  function pick(n) { n = String(n || '').trim(); if (!n) return; me = { id: slug(n), name: n }; save(KP, me); closeScreen(); done(); }

  function addSwitch() {
    const s = document.getElementById('sync'); if (!s || document.getElementById('wbSwitch')) return;
    addCss();
    const b = document.createElement('button'); b.id = 'wbSwitch'; b.textContent = me.name + ' · switch';
    b.onclick = () => WBG.switchPerson();
    s.insertAdjacentElement('afterend', b);
  }
  function done() { addSwitch(); readyResolve(true); ensureMeta().then(() => window.dispatchEvent(new Event('wb-group'))).catch(() => {}); }

  async function start() {
    try {
      const [app, fs] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-firestore.js')]);
      fsMod = fs;
      const a = app.initializeApp(cfg);
      try { fdb = fs.initializeFirestore(a, { localCache: fs.persistentLocalCache() }); } catch (e) { fdb = fs.getFirestore(a); }
    } catch (e) { console.error('Firebase failed to load', e); readyResolve(false); return; }
    if (invite && (!grp || grp.code !== invite)) {
      let g = null; try { g = await resolve(invite); } catch (e) {}
      if (g && grp && grp.key === g.key) { setGroup(g); }
      else if (g) {
        return screen(`<h2>Join ${esc(g.name || 'this group')}?</h2><p>You'll train together: the same exercises, each with your own weights, sets and rest.</p>
          ${grp && me ? `<p>This phone is set up as ${esc(me.name)} in another group. Joining switches it over; your workouts there stay saved online.</p>` : ''}
          <button data-a="yes" data-enter>Join group</button><button class="alt" data-a="no">Not now</button>`,
          b => { if (b.dataset.a === 'yes') { setGroup(g); whoScreen(); } else { try { history.replaceState(null, '', location.pathname); } catch (e) {} grp && me ? (closeScreen(), done()) : grp ? whoScreen() : welcome(); } });
      } else if (!grp) return joinScreen(invite);
    }
    if (!grp) return welcome();
    if (!me || !me.id) return whoScreen();
    done();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  /* ---------- the app's storage interface ---------- */
  const P = path => 't/' + grp.key + '/' + path;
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
  const WBG = window.WBG = {
    group: () => (grp ? { name: grp.name, code: showCode(grp.code), raw: grp.code } : null),
    me: () => me,
    inviteUrl: () => (grp && grp.code ? location.origin + location.pathname + '?join=' + grp.code : ''),
    switchPerson: () => { save(KP, null); wipeLocal(); location.reload(); },
    /* public directory shared by every group: usernames and stats people chose to share */
    pub: {
      get: async id => { await ready; return raw.get('t/wb-public-friend-directory-v1/u/' + id); },
      set: async (id, d) => { await ready; return raw.set('t/wb-public-friend-directory-v1/u/' + id, d); },
      del: async id => { await ready; return fsMod.deleteDoc(fsMod.doc(fdb, 't/wb-public-friend-directory-v1/u/' + id)); }
    },
    leave: () => { save(KP, null); save(KG, null); wipeLocal(); location.href = location.pathname; }
  };
  window.claude = { use: async name => { const ok = await ready; if (!ok) return null; return name === 'db' ? db : name === 'user' ? user : null; } };
  window.WB_BACKEND = 'firebase';
  window.WB_TEAM_MODE = true;
})();
