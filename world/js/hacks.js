// The puzzles. Each one simulates a real class of weakness entirely in the browser.
import { audio } from './audio.js';

export function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const k in props || {}) { const v = props[k]; if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v); }
  for (const c of kids.flat()) if (c != null) e.append(c);
  return e;
}
const svg = (tag, props, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in props) e.setAttribute(k, props[k]); e.append(...kids); return e; };

// ---------------------------------------------------------------- network
function network(root, win) {
  const log = h('div', { class: 'log', role: 'log', 'aria-live': 'polite' }), inp = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'Terminal command', enterkeyhint: 'send' }), ps = h('span', { class: 'ps' }), chips = h('div', { class: 'chips' });
  let mode = 'sh', scanned = 0, seen = false, done = false; const hist = []; let hi = 0;
  const out = (t, c) => { log.append(h('div', { class: c || '' }, t)); log.scrollTop = log.scrollHeight; };
  const prompt = () => { ps.textContent = { sh: 'john@deck:~$', user: 'login:', pass: 'password:', tl: 'traffic#' }[mode]; inp.type = mode === 'pass' ? 'password' : 'text'; suggest(); };
  const suggest = () => {
    let s = mode === 'sh' ? (!scanned ? ['nmap 10.0.13.0/24'] : scanned === 1 ? ['nmap -sV 10.0.13.37'] : ['cat sticker.txt', 'telnet 10.0.13.37']) : mode === 'user' ? (seen ? ['admin'] : ['root', 'admin']) : mode === 'pass' ? (seen ? ['admin'] : ['letmein', 'admin']) : ['status', 'lights --all green'];
    chips.replaceChildren(...s.map((c) => h('button', { type: 'button', onclick: () => run(c) }, c)));
  };
  let user = '';
  function run(raw) {
    if (done) return; const c = raw.trim(); audio.key(); out(`${ps.textContent} ${mode === 'pass' ? '•'.repeat(c.length) : c}`, 'me'); inp.value = ''; if (c && mode !== 'pass') { hist.push(c); hi = hist.length; }
    const [cmd, ...a] = c.split(/\s+/), arg = a.join(' ');
    if (mode === 'user') { user = c; mode = 'pass'; return prompt(); }
    if (mode === 'pass') { if (user === 'admin' && c === 'admin') { mode = 'tl'; audio.good(); out('Welcome to TRAFFICMASTER 3000 (firmware: 2009)', 'ok'); out('Type "lights --all green" for a good time. Type "status" for a bad one.'); } else { mode = 'sh'; audio.bad(); out('Login incorrect. Connection closed.', 'err'); if (!seen) out('Engineers love writing things on stickers. Try: ls'); } return prompt(); }
    if (mode === 'tl') { if (/^lights\b/.test(c) && /green/.test(c)) { done = true; audio.good(); out('All 412 junctions set to GREEN. Somewhere, a taxi driver weeps with joy.', 'ok'); chips.replaceChildren(); inp.disabled = true; setTimeout(win, 1100); return; } if (cmd === 'status') out('junctions: 412   working: 409   on time: 0'); else if (cmd === 'exit') { mode = 'sh'; out('Connection closed.'); } else out('Commands: status, lights --all <red|amber|green>, exit'); return prompt(); }
    if (!cmd) { /* blank line */ }
    else if (cmd === 'help') out('nmap  telnet  ls  cat  whoami  ping  clear');
    else if (cmd === 'nmap') {
      if (!arg) out('usage: nmap [-sV] <target>');
      else if (/\/\d+/.test(arg) || !arg.includes('10.0.13.37')) { scanned = Math.max(scanned, 1); out('Nmap scan report for 10.0.13.0/24'); out('10.0.13.1    gateway        up'); out('10.0.13.12   cctv-pole-3    up'); out('10.0.13.37   traffic-ctl    up   <- this cabinet', 'ok'); out('3 hosts up. Try a version scan of the interesting one: nmap -sV 10.0.13.37'); }
      else { scanned = 2; out('PORT     STATE  SERVICE  VERSION'); out('22/tcp   closed ssh'); out('23/tcp   open   telnet   TrafficMaster 3000 mgmt', 'ok'); out('80/tcp   open   http     403 Forbidden'); out('Telnet, in this day and age.'); }
    } else if (cmd === 'telnet' || cmd === 'nc') { if (!arg.includes('10.0.13.37')) out('No answer.'); else { mode = 'user'; out('Trying 10.0.13.37... connected.'); out('TRAFFICMASTER 3000. Authorised personnel only, please.'); } }
    else if (cmd === 'ssh') out('ssh: connect to host port 22: Connection refused. Telnet is open though.', 'err');
    else if (cmd === 'ls') out('sticker.txt   (transcribed from the inside of the cabinet door)');
    else if (cmd === 'cat') { if (arg.includes('sticker')) { seen = true; out('"DEFAULT LOGIN admin / admin. CHANGE BEFORE GOING LIVE!!"', 'ok'); out('Dated 2009.'); } else out('cat: no such file. Miaow.'); }
    else if (cmd === 'whoami') out('A guest with a raincoat and permission to test this cabinet.');
    else if (cmd === 'ping') out('64 bytes from ' + (arg || 'nowhere') + ': time=1337ms'); else if (cmd === 'clear') log.replaceChildren(); else if (cmd === 'sudo') out('This incident will be reported. To John.'); else out(cmd + ': command not found. Try help.', 'err');
    prompt();
  }
  root.append(h('div', { class: 'term' }, log, h('form', { class: 'line', onsubmit: (e) => { e.preventDefault(); run(inp.value); } }, ps, inp)), h('p', { class: 'small' }, 'Type, or tap a command:'), chips);
  inp.addEventListener('keydown', (e) => { if (e.key === 'ArrowUp' && hist.length) { hi = Math.max(0, hi - 1); inp.value = hist[hi]; e.preventDefault(); } else if (e.key === 'ArrowDown') { hi = Math.min(hist.length, hi + 1); inp.value = hist[hi] || ''; } });
  out('Laptop plugged into the cabinet. You are on the junction network.'); out('Goal: find the light controller and turn everything green.'); prompt(); return inp;
}

// ---------------------------------------------------------------- web: a real (tiny) SQL WHERE evaluator, so any valid injection works
export function sqlWhere(where, rows) {
  const tk = []; let i = 0; const err = (n) => { throw new Error(`You have an error in your SQL syntax near '${where.slice(n, n + 18)}'`); };
  while (i < where.length) {
    const s = where.slice(i); let m;
    if ((m = /^\s+/.exec(s))) { i += m[0].length; continue; }
    if (/^(--|#|;)/.test(s)) break;
    if ((m = /^\/\*.*?\*\//.exec(s))) { i += m[0].length; continue; }
    if (s[0] === "'") { let v = '', j = i + 1; for (;;) { if (j >= where.length) err(i); if (where[j] === "'") { if (where[j + 1] === "'") { v += "'"; j += 2; continue; } break; } v += where[j++]; } tk.push({ t: 'v', v, at: i }); i = j + 1; continue; }
    if ((m = /^\d+(\.\d+)?/.exec(s))) { tk.push({ t: 'v', v: +m[0], at: i }); i += m[0].length; continue; }
    if ((m = /^(<>|!=|<=|>=|=|<|>|\(|\)|\|\||&&)/.exec(s))) { tk.push({ t: 'o', v: m[0], at: i }); i += m[0].length; continue; }
    if ((m = /^[a-z_]\w*/i.exec(s))) { const w = m[0].toLowerCase(); tk.push(['and', 'or', 'not', 'like'].includes(w) ? { t: 'o', v: w, at: i } : w === 'true' || w === 'false' ? { t: 'v', v: w === 'true' ? 1 : 0, at: i } : { t: 'c', v: w, at: i }); i += m[0].length; continue; }
    err(i);
  }
  let p = 0; const peek = () => tk[p], is = (...v) => tk[p] && tk[p].t === 'o' && v.includes(tk[p].v), bad = () => err(tk[p] ? tk[p].at : where.length);
  const atom = () => { const k = tk[p]; if (!k) bad(); if (is('(')) { p++; const e = or(); if (!is(')')) bad(); p++; return e; } if (k.t === 'v') { p++; return () => k.v; } if (k.t === 'c') { if (!(k.v in rows[0])) throw new Error(`Unknown column '${k.v}' in 'where clause'`); p++; return (r) => r[k.v]; } return bad(); };
  const num = (v) => (typeof v === 'number' ? v : parseFloat(v) || 0), truth = (v) => (typeof v === 'boolean' ? v : num(v) !== 0);
  const cmp = () => { let a = atom(); while (is('=', '<>', '!=', '<', '>', '<=', '>=', 'like')) { const o = tk[p++].v, l = a, b = atom(); a = (r) => { let x = l(r), y = b(r); if (o === 'like') return new RegExp('^' + String(y).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$', 'i').test(x); if (typeof x !== typeof y) { x = num(x); y = num(y); } else if (typeof x === 'string') { x = x.toLowerCase(); y = y.toLowerCase(); } return o === '=' ? x === y : o === '<>' || o === '!=' ? x !== y : o === '<' ? x < y : o === '>' ? x > y : o === '<=' ? x <= y : x >= y; }; } return a; };
  const not = () => { if (is('not')) { p++; const e = not(); return (r) => !truth(e(r)); } return cmp(); };
  const and = () => { let a = not(); while (is('and', '&&')) { p++; const l = a, b = not(); a = (r) => truth(l(r)) && truth(b(r)); } return a; };
  const or = () => { let a = and(); while (is('or', '||')) { p++; const l = a, b = and(); a = (r) => truth(l(r)) || truth(b(r)); } return a; };
  const e = or(); if (peek()) bad(); return rows.filter((r) => truth(e(r)));
}
function web(root, win) {
  const rows = [{ user: 'admin', pass: Math.random().toString(36) + 'Xq!' }, { user: 'morag', pass: Math.random().toString(36) + 'Zz?' }];
  const mk = (id, label) => h('input', { id, type: 'text', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', maxlength: '60', 'aria-label': label });
  const u = mk('sq-u', 'Username'), p = mk('sq-p', 'Password'), q = h('pre', { class: 'query', 'aria-live': 'polite' }), msg = h('p', { class: 'msg', role: 'status' }, 'The password is long and random. You will not guess it.');
  let last = u, done = false; for (const e of [u, p]) { e.addEventListener('focus', () => (last = e)); e.addEventListener('input', show); }
  function show() { const s = (v) => h('mark', {}, v); q.replaceChildren("SELECT * FROM users\nWHERE user = '", s(u.value), "'\n  AND pass = '", s(p.value), "'"); }
  function go(e) {
    e.preventDefault(); if (done) return;
    try { const r = sqlWhere(`user = '${u.value}' AND pass = '${p.value}'`, rows); if (r.length) { done = true; audio.good(); msg.className = 'msg ok'; msg.textContent = `Welcome back, ${r[0].user}! The database returned ${r.length} row${r.length > 1 ? 's' : ''}.`; setTimeout(win, 1100); } else { audio.bad(); msg.className = 'msg err'; msg.textContent = 'Wrong username or password. The database returned 0 rows.'; } }
    catch (x) { audio.bad(); msg.className = 'msg err'; msg.textContent = x.message + '. Interesting: your text is reaching the database as code.'; }
  }
  const ins = (t) => { const a = last.selectionStart ?? last.value.length, b = last.selectionEnd ?? a; last.value = (last.value.slice(0, a) + t + last.value.slice(b)).slice(0, 60); last.setSelectionRange(a + t.length, a + t.length); show(); audio.key(); };
  root.append(h('form', { class: 'cms', onsubmit: go }, h('h3', {}, 'Clyde Outdoor Media: billboard login'), h('label', { for: 'sq-u' }, 'Username'), u, h('label', { for: 'sq-p' }, 'Password'), p, h('button', { class: 'go' }, 'Log in')),
    h('p', { class: 'small' }, 'Your debug proxy shows the query the server builds:'), q, h('div', { class: 'chips' }, ["'", ' OR ', '1=1', ' -- ', 'admin'].map((t) => h('button', { type: 'button', onmousedown: (e) => e.preventDefault(), onclick: () => ins(t) }, t.trim())), h('button', { type: 'button', onclick: () => { u.value = p.value = ''; show(); } }, 'clear')), msg);
  show(); return u;
}

// ---------------------------------------------------------------- active directory: walk the attack path
const N = { you: [12, 40, 'j.mcghee', 'you'], help: [30, 14, 'Helpdesk', 'group'], print: [14, 74, 'PRINTER-01', 'computer'], svc: [38, 58, 'svc_backup', 'service'], gal: [54, 14, 'a.gallus', 'user'], file: [58, 78, 'FILESRV-01', 'server'], boy: [74, 50, 'm.boyle', 'user'], da: [88, 20, 'DOMAIN ADMINS', 'group'] };
const E = [
  ['you', 'help', 'MemberOf', 0, 'You were already in Helpdesk. No noise, not much gained.'], ['you', 'print', 'CanRDP', 2, 'You are now admin of a printer. PC LOAD LETTER.'],
  ['you', 'svc', 'Kerberoast', 1, 'Requested a ticket for svc_backup and cracked it offline: "Password123".'], ['help', 'gal', 'ForceChangePassword', 3, 'a.gallus is locked out and phoning the SOC. Loud.'],
  ['svc', 'file', 'AdminTo', 1, 'Backup accounts are admin everywhere they back up. FILESRV-01 is yours.'], ['file', 'boy', 'HasSession', 1, 'm.boyle left a session open. Credentials lifted from memory.'], ['boy', 'da', 'MemberOf', 0, 'm.boyle is a Domain Admin. So are you.'],
];
function ad(root, win) {
  let own, noise, done = false; const g = svg('svg', { viewBox: '0 0 100 92', class: 'graph', role: 'img', 'aria-label': 'Attack path graph' }), moves = h('div', { class: 'moves' }), msg = h('p', { class: 'msg', role: 'status' }), bar = h('i'), meter = h('div', { class: 'meter' }, h('span', {}, 'SOC suspicion'), h('b', {}, bar));
  const reset = (m) => { own = new Set(['you']); noise = 0; msg.className = 'msg' + (m ? ' err' : ''); msg.textContent = m || 'You have one ordinary user account. Find a quiet route to Domain Admins.'; draw(); };
  function take(e) { if (done || own.has(e[1])) return; noise += e[3]; if (noise >= 5) { audio.bad(); return reset('The SOC spotted you and reset everything. Try a quieter route.'); } own.add(e[1]); audio.good(); msg.className = 'msg'; msg.textContent = e[4]; if (e[1] === 'da') { done = true; msg.className = 'msg ok'; setTimeout(win, 1300); } draw(); }
  function draw() {
    const kids = [];
    for (const e of E) { const [a, b] = [N[e[0]], N[e[1]]], open = own.has(e[0]) && !own.has(e[1]), hot = own.has(e[0]) && own.has(e[1]); kids.push(svg('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: hot ? 'hot' : open ? 'open' : '' })); if (own.has(e[0])) kids.push(svg('text', { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 - 1.5, class: 'el' }, e[2])); }
    for (const k in N) { const [x, y, name, kind] = N[k], e = E.find((v) => v[1] === k && own.has(v[0]) && !own.has(k)); const n = svg('g', { class: 'node' + (own.has(k) ? ' own' : e ? ' next' : '') + (k === 'da' ? ' goal' : '') }, svg('circle', { cx: x, cy: y, r: k === 'da' ? 5.4 : 4.3 }), svg('text', { x, y: y + 9.4 }, name), svg('text', { x, y: y + 1.2, class: 'k' }, { you: '☻', user: '☺', group: '⁂', computer: '▣', server: '▤', service: '⚙' }[kind])); if (e) n.addEventListener('click', () => take(e)); kids.push(n); }
    g.replaceChildren(...kids); bar.style.width = Math.min(100, noise * 20) + '%';
    moves.replaceChildren(...E.filter((e) => own.has(e[0]) && !own.has(e[1])).map((e) => h('button', { type: 'button', onclick: () => take(e) }, h('b', {}, e[2]), ' ' + N[e[1]][2])));
  }
  root.append(g, meter, msg, moves); reset(); return moves.querySelector('button');
}

// ---------------------------------------------------------------- cloud: leaky storage
function cloud(root, win) {
  let token = false, path = '', done = false; const list = h('div', { class: 'files' }), crumb = h('p', { class: 'crumb' }), msg = h('p', { class: 'msg', role: 'status' }, 'Somebody else’s computer, somebody else’s permissions.');
  const say = (t, c) => { msg.className = 'msg ' + (c || ''); msg.textContent = t; };
  const row = (name, note, go) => h('button', { type: 'button', onclick: () => { audio.click(); go(); } }, h('b', {}, name), h('span', {}, note));
  function view(p, body) { path = p; crumb.textContent = 'storage://glasgow-weather' + p; list.replaceChildren(...body); }
  const back = () => row('..', 'back', home);
  function home() { view('/', [row('public-web', 'anonymous read: on', () => view('/public-web', [back(), row('index.html', '2 KB', () => say('It says: "Today: rain. Tomorrow: see today."')), row('sun.png', '404', () => say('File not found. File never found.', 'err'))])), row('backups', 'anonymous read: on', backups), row('weather-control', token ? 'token accepted' : 'private', ctl)]); }
  function backups() { say('A backups folder open to the whole internet. That happens more than you would think.'); view('/backups', [back(), row('holiday.jpg', '3 MB', () => say('Millport, 1998. Raining.')), row('config.old.json', '1 KB', () => { view('/backups/config.old.json', [back(), h('pre', {}, '{\n  "container": "weather-control",\n  "comment": "TODO rotate this before launch",\n  "sas_token": "sp=rwdl&se=2099-12-31&sig=dHdvIGNvbmVz"\n}'), h('button', { type: 'button', class: 'go', onclick: () => { token = true; audio.good(); say('Token loaded. Read, write and delete until 2099.', 'ok'); home(); } }, 'Use this token')]); })]); }
  function ctl() { if (!token) { audio.bad(); return say('403: this container needs a token. Has anyone left one lying about?', 'err'); } const o = h('output', {}, '14 mm/h'), r = h('input', { type: 'range', min: '0', max: '14', value: '14', id: 'rain', oninput: () => (o.textContent = r.value + ' mm/h') }); view('/weather-control/rain.json', [back(), h('label', { class: 'slide', for: 'rain' }, 'Rainfall ', o), r, h('button', { type: 'button', class: 'go', onclick: () => { if (done) return; if (+r.value > 0) { audio.bad(); say(`Set to ${r.value} mm/h. Locals still describe it as "no bad out".`); } else { done = true; audio.good(); say('Rain set to 0. Checking whether Glasgow supports this value…', 'ok'); setTimeout(win, 1300); } } }, 'Save')]); }
  root.append(h('div', { class: 'browser' }, crumb, list), msg); home(); return list.querySelector('button');
}

// ---------------------------------------------------------------- mobile: hook the checks
function mobile(root, win) {
  const M = [['isDeviceRooted()', true, false, 'Security check'], ['verifyCertificatePin(host)', false, true, 'Trusts only its own server certificate'], ['isRaining()', true, null, 'Returns the weather'], ['currentUserIsAdmin()', false, true, 'Decides who may post to the tower']];
  const hook = M.map(() => null); let done = false; const log = h('div', { class: 'log short', role: 'log', 'aria-live': 'polite' }), box = h('div', { class: 'hooks' });
  const out = (t, c) => { log.append(h('div', { class: c || '' }, t)); log.scrollTop = log.scrollHeight; };
  function draw() { box.replaceChildren(...M.map(([name, val, , note], i) => { const v = hook[i] == null ? val : hook[i]; return h('button', { type: 'button', class: hook[i] == null ? '' : 'on', 'aria-pressed': hook[i] != null ? 'true' : 'false', onclick: () => { hook[i] = hook[i] == null ? !val : null; audio.key(); draw(); } }, h('code', {}, name), h('small', {}, note), h('b', {}, (hook[i] == null ? 'returns ' : 'hooked: ') + v)); })); }
  function run() {
    if (done) return; log.replaceChildren(); audio.click(); const v = M.map((m, i) => (hook[i] == null ? m[1] : hook[i])); out('Launching TowerControl.apk…');
    if (hook[2] != null) out('isRaining() → false. The app looks out of the window and overrules you.');
    if (v[0]) { audio.bad(); return out('Rooted device detected. The app closed itself.', 'err'); } out('Root check passed.', 'ok');
    if (!v[1]) { audio.bad(); return out('Certificate mismatch: your proxy was noticed. Connection dropped.', 'err'); } out('Certificate accepted. You can read its traffic.', 'ok');
    if (!v[3]) { audio.bad(); return out('"Only admins can post to the tower." Checked on the phone, not the server…', 'err'); }
    done = true; audio.good(); out('Admin panel open. Posting message to the tower.', 'ok'); setTimeout(win, 1200);
  }
  root.append(h('p', {}, 'The tower across the river is run from an Android app. Tap a method to hook it and flip what it returns, then launch the app.'), box, h('button', { type: 'button', class: 'go', onclick: run }, 'Launch app'), log); draw(); out('Instrumentation attached to TowerControl.apk'); return box.querySelector('button');
}

export const HACKS = {
  network: { name: 'Traffic control', skill: 'Network', build: network, hints: ['Scan the network first: nmap 10.0.13.0/24, then nmap -sV 10.0.13.37.', 'Port 23 is telnet. Read sticker.txt for the login.', 'telnet 10.0.13.37, then admin, admin, then lights --all green.'],
    did: 'The controller still had its factory password, so nothing needed breaking.', fix: 'Change default credentials, turn off telnet and keep control systems on their own network.', real: 'John uses nmap, responder, ntlmrelayx, netexec and impacket on internal and external networks.' },
  web: { name: 'Billboard', skill: 'Web', build: web, hints: ['Type a single quote as the username and read the error.', 'Close the quote early, then add a condition that is always true.', "Username: admin' --   (the dashes comment out the password check)"],
    did: 'The login page pasted your text straight into its database query, so you rewrote the question.', fix: 'Use parameterised queries, so input can never become code.', real: 'John tests web applications with Burp Suite, sqlmap, ffuf and nuclei, against OWASP ASVS.' },
  ad: { name: 'Polis box', skill: 'Active Directory', build: ad, hints: ['Every move makes noise. Resetting passwords is very loud.', 'Service accounts often have weak passwords and far too much access.', 'Kerberoast svc_backup, then FILESRV-01, then m.boyle, then Domain Admins.'],
    did: 'One weak service account password led, step by step, to control of the whole domain.', fix: 'Give service accounts long managed passwords and keep admins from logging in to ordinary servers.', real: 'John maps paths like this with BloodHound and Certipy, including Kerberoasting and AD CS (ESC1, 4 and 8).' },
  cloud: { name: 'The cloud', skill: 'Cloud', build: cloud, hints: ['Two of the three containers are readable by anyone.', 'Old config files in backups tend to contain secrets.', 'backups, config.old.json, use the token, then weather-control and set rain to 0.'],
    did: 'A public backup held a key to the private storage, and the key did not expire until 2099.', fix: 'Block public access by default, scan for secrets and issue short-lived tokens.', real: 'John reviews Azure and Entra ID, with ScoutSuite and conditional-access reviews.' },
  mobile: { name: 'Phone box', skill: 'Mobile', build: mobile, hints: ['Launch the app and see which check fails first.', 'A check that runs on your phone is a check you control.', 'Hook isDeviceRooted, verifyCertificatePin and currentUserIsAdmin. Leave the weather alone.'],
    did: 'Every check ran on your own phone, so you changed the answers.', fix: 'Treat the app as untrusted and enforce permissions on the server.', real: 'John tests Android apps with Frida and Objection, including reversing and SSL-pinning bypass.' },
  crane: { name: 'The crane', skill: 'Finale', did: 'Tradition has been restored.', fix: 'None. The council gave up years ago.', real: 'You have hacked Glasgow. Imagine what a professional could find on your network.' },
};
export const ORDER = ['network', 'web', 'ad', 'cloud', 'mobile', 'crane'];
