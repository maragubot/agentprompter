/* AgentPrompter engine. No frameworks were harmed. Written by an agent; LGTM'd by another. */
(function () {
  'use strict';

  const C = window.AP_CONTENT;
  const $ = (s) => document.querySelector(s);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- small helpers ----------
  const rand = (n) => Math.floor(Math.random() * n);
  const pick = (a) => a[rand(a.length)];
  const chance = (p) => Math.random() < p;
  const now = () => performance.now();
  const pad = (n, w) => String(n).padStart(w, '0');

  // shuffle-bag: cycles through every item before repeating
  function bag(arr) {
    let pool = [];
    return function () {
      if (!pool.length) {
        pool = arr.slice();
        for (let i = pool.length - 1; i > 0; i--) {
          const j = rand(i + 1);
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
      }
      return pool.pop();
    };
  }
  const nextPrompt = bag(C.prompts);
  const nextReply = bag(C.replies);
  const nextBlock = bag(C.blocks);
  const nextSys = bag(C.sysLines);
  const nextPerm = bag(C.permActions);
  const nextLog = bag(C.tileLogs);
  const nextRole = bag(C.roles);

  function big(n) {
    if (!isFinite(n) || n >= 1e36) return 'yes';
    const units = [[1e33, 'Dc'], [1e30, 'No'], [1e27, 'Oc'], [1e24, 'Sp'], [1e21, 'Sx'], [1e18, 'Qi'], [1e15, 'Qa'], [1e12, 'T'], [1e9, 'B'], [1e6, 'M']];
    for (const [v, s] of units) if (n >= v * 0.999995) return (n / v).toFixed(2) + s;
    return Math.floor(n).toLocaleString('en-US');
  }
  function short(n) {
    if (n >= 999950) return big(n);
    if (n >= 1e3) return (n / 1e3).toFixed(1) + 'k';
    return String(Math.floor(n));
  }
  function money(n) {
    if (n < 1e6) return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return '$' + big(n);
  }
  const agentId = () => 'agent-' + pad(rand(10000), 4);

  // ---------- state ----------
  const S = {
    started: false,
    keys: 0,
    bonus: 0, // extra "keys" from easter eggs
    agents: 0,
    tokens: 0,
    dollars: 0,
    ctx: 2,
    locW: 0,
    net: 0,
    overlay: null,
    overlayAt: 0,
    yolo: false,
    lastKeyAt: 0,
    keyTimes: [],
    nextPermAt: 260 + rand(200),
    lastRateLimit: -1e9,
    unlocked: new Set(),
    typedBuf: '',
    keyBuf: [],
    altTimes: [],
    capsTimes: [],
    capsState: false,
    deletes: 0,
    compacting: false,
    lastKeydownHandled: 0,
  };

  const effK = () => S.keys + S.bonus;
  function computeAgents() {
    const k = effK();
    if (k <= 0) return 0;
    // capped well past where every counter already reads "yes"
    return Math.floor(k / 6 + Math.pow(1.006, Math.min(k, 15000)));
  }
  function chaos() {
    const kps = S.keyTimes.length;
    return Math.min(5, Math.floor(Math.log10(S.agents + 1) * 0.8 + kps / 12));
  }

  // ---------- console streaming ----------
  const consoleEl = $('#console');
  const cursorEl = document.createElement('span');
  cursorEl.className = 'cur';
  let queue = []; // pending lines: {cls, segs:[{t,c}], onDone}
  let cur = null; // line being typed
  let entryCount = 0;

  function clock() {
    const d = new Date();
    return pad(d.getHours(), 2) + ':' + pad(d.getMinutes(), 2) + ':' + pad(d.getSeconds(), 2) + '.' + pad(d.getMilliseconds(), 3);
  }

  function trimConsole() {
    while (consoleEl.childElementCount > 160) consoleEl.firstElementChild.remove();
  }

  function addInstantLine(cls, segs) {
    const el = document.createElement('div');
    el.className = 'ln ' + cls;
    for (const s of segs) {
      const sp = document.createElement('span');
      if (s.c) sp.className = s.c;
      sp.textContent = s.t;
      el.appendChild(sp);
    }
    consoleEl.insertBefore(el, cur ? cur.el : null);
    if (!cur) el.appendChild(cursorEl); // nothing being typed: the cursor follows the newest line
    trimConsole();
    return el;
  }

  function enqueueEntry() {
    entryCount++;
    if (entryCount % 11 === 0) {
      const blk = nextBlock();
      for (const t of blk) {
        const isComment = /^\s*(#|\/\/|<!--)/.test(t);
        queue.push({ cls: 'blk', segs: [{ t: t, c: isComment ? 'cm' : '' }] });
      }
      return;
    }
    const tile = tiles.length ? pick(tiles) : null;
    const multi = chance(0.12);
    const target = multi ? pick(['@all', '@swarm[0..' + big(Math.max(9, S.agents)) + ']', '@everyone-but-agent-0013', '@sub-agents/*'])
      : tile ? '@' + tile.id : '@' + agentId();
    let verb = pick(C.verbs);
    if (verb === 'RETRY') verb = 'RETRY#' + (2 + rand(98));
    const prompt = nextPrompt();
    const segs = [
      { t: clock() + '  ', c: 'ts' },
      { t: verb.padEnd(12, ' '), c: 'vb' },
      { t: target + ' ', c: 'tg' },
      { t: '› ' + prompt, c: 'pr' },
    ];
    if (chance(0.18)) segs.push({ t: ' ' + pick(['--no-mistakes', '--model=biggest', '--temperature=2', '--yes', '--ultrathink', '--context=all', '--budget=none', '--asap', '--please']), c: 'fl' });
    queue.push({
      cls: 'prompt',
      segs: segs,
      onDone: function () {
        const who = tile && tiles.includes(tile) ? tile : null;
        if (who) tileReceive(who, prompt);
        if (chance(0.55)) {
          const name = multi ? pick(['agent-0001', 'sub-agent-0013', 'agent-7731', 'the-swarm']) : target.slice(1);
          addInstantLine('reply', [{ t: '↳ ' + name + ': ' + nextReply() }]);
        } else if (chance(0.12)) {
          addInstantLine('sys', [{ t: nextSys() }]);
        }
      },
    });
  }

  function startLine() {
    if (!queue.length) enqueueEntry();
    const line = queue.shift();
    const el = document.createElement('div');
    el.className = 'ln ' + line.cls;
    el.appendChild(cursorEl);
    consoleEl.appendChild(el);
    trimConsole();
    cur = { line: line, el: el, si: 0, ci: 0, node: null };
  }

  function finishLine() {
    const done = cur.line.onDone;
    cur = null;
    if (done) done();
  }

  // stream n characters of the script
  function typeChars(n) {
    while (n > 0) {
      if (!cur) startLine();
      const seg = cur.line.segs[cur.si];
      if (!seg) { finishLine(); n--; continue; }
      if (!cur.node) {
        const sp = document.createElement('span');
        if (seg.c) sp.className = seg.c;
        cur.node = document.createTextNode('');
        sp.appendChild(cur.node);
        cur.el.insertBefore(sp, cursorEl);
      }
      const take = Math.min(n, seg.t.length - cur.ci);
      cur.node.appendData(seg.t.substr(cur.ci, take));
      cur.ci += take;
      n -= take;
      if (cur.ci >= seg.t.length) { cur.si++; cur.ci = 0; cur.node = null; }
    }
    // keep the cursor on the line that is being typed (or the last one)
    if (!cur && cursorEl.parentNode !== consoleEl.lastElementChild && consoleEl.lastElementChild) {
      consoleEl.lastElementChild.appendChild(cursorEl);
    }
  }

  function completeLine() {
    if (!cur) startLine();
    let left = 0;
    for (let i = cur.si; i < cur.line.segs.length; i++) left += cur.line.segs[i].t.length;
    typeChars(left - cur.ci + 1);
  }

  // remove the last n typed characters of the current line
  function untype(n) {
    if (!cur) return;
    let typed = 0;
    for (let i = 0; i < cur.si; i++) typed += cur.line.segs[i].t.length;
    typed += cur.ci;
    const target = Math.max(0, typed - n);
    while (cur.el.firstChild !== cursorEl) cur.el.firstChild.remove();
    cur.si = 0; cur.ci = 0; cur.node = null;
    const segs = cur.line.segs;
    let left = target;
    while (left > 0 && cur.si < segs.length) {
      const seg = segs[cur.si];
      const take = Math.min(left, seg.t.length);
      const sp = document.createElement('span');
      if (seg.c) sp.className = seg.c;
      const tn = document.createTextNode(seg.t.substr(0, take));
      sp.appendChild(tn);
      cur.el.insertBefore(sp, cursorEl);
      left -= take;
      if (take === seg.t.length) { cur.si++; } else { cur.ci = take; cur.node = tn; }
    }
  }

  function bootSequence() {
    C.boot.forEach(function (b, i) {
      setTimeout(function () {
        if (S.started && i > 0) return; // they couldn't wait. respect.
        addInstantLine('boot ' + b[1], [{ t: b[0] }]);
        consoleEl.lastElementChild.appendChild(cursorEl);
      }, 120 + i * 170);
    });
  }

  // ---------- swarm tiles ----------
  const swarmEl = $('#swarm');
  const tiles = [];
  let maxTiles = 12;
  let lastRecycleKey = 0;

  // tile sizes per density level, mirrored in style.css ([data-density])
  const TILE_DIMS = {
    desktop: [[190, 104], [150, 80], [112, 50]],
    mobile: [[150, 92], [120, 70], [92, 46]],
  };
  let density = 0;
  function computeMaxTiles() {
    const w = swarmEl.clientWidth - 16;
    const h = swarmEl.clientHeight - 16;
    const dims = TILE_DIMS[window.innerWidth <= 820 ? 'mobile' : 'desktop'][density];
    const cols = Math.max(1, Math.floor((w + 6) / (dims[0] + 6)));
    const rows = Math.max(1, Math.floor((h + 6) / (dims[1] + 6)));
    return Math.max(1, Math.min(140, cols * rows));
  }
  function updateDensity() {
    const d = S.agents >= 20000 ? 2 : S.agents >= 300 ? 1 : 0;
    if (d === density) return;
    density = d;
    swarmEl.dataset.density = String(d);
    maxTiles = computeMaxTiles();
    toast('SWARM DENSITY INCREASED', d === 2 ? 'agents now packed at 4 per pixel. fire marshal notified.' : 'tiles shrunk to fit more agents. the agents did not consent.');
  }

  function setStatus(t, st) {
    t.el.className = 'tile s-' + st[1] + (t.el.classList.contains('ping') ? ' ping' : '');
    t.stEl.textContent = st[0];
  }

  function tileLog(t, text, cls) {
    const d = document.createElement('div');
    d.textContent = text;
    if (cls) d.className = cls;
    t.body.appendChild(d);
    while (t.body.childElementCount > 5) t.body.firstElementChild.remove();
  }

  function makeTile(parent) {
    const id = parent ? 'sub-' + pad(rand(10000), 4) + '.' + (1 + rand(9)) : agentId();
    const el = document.createElement('div');
    el.innerHTML = '<div class="tile-hd"><span class="tile-id"></span><span class="tile-role"></span></div>' +
      '<div class="tile-st"></div><div class="tile-body"></div><div class="tile-bar"><i></i></div>';
    const t = {
      id: id,
      el: el,
      stEl: el.querySelector('.tile-st'),
      body: el.querySelector('.tile-body'),
      bar: el.querySelector('.tile-bar i'),
      progress: rand(20),
    };
    el.querySelector('.tile-id').textContent = id;
    el.querySelector('.tile-role').textContent = nextRole();
    setStatus(t, parent ? ['spawned by ' + parent.id, 'spawn'] : pick(C.statuses));
    el.classList.add('new');
    tileLog(t, parent ? 'hello, i am a sub-agent' : 'booting... ok');
    tileLog(t, nextLog());
    return t;
  }

  function spawnTile(parent) {
    if (tiles.length >= maxTiles) return null;
    const t = makeTile(parent);
    tiles.push(t);
    swarmEl.appendChild(t.el);
    return t;
  }

  function recycleTile() {
    if (!tiles.length) return;
    const victim = pick(tiles);
    victim.el.classList.add('dying');
    const idx = tiles.indexOf(victim);
    tiles.splice(idx, 1);
    const repl = makeTile(null);
    tiles.splice(idx, 0, repl);
    setTimeout(function () {
      if (!victim.el.parentNode) return;
      if (tiles.includes(repl)) swarmEl.replaceChild(repl.el, victim.el);
      else victim.el.remove(); // a resize dropped the replacement meanwhile
    }, reduceMotion ? 0 : 330);
  }

  function tileReceive(t, prompt) {
    tileLog(t, '← ' + prompt, 'in');
    t.el.classList.add('ping');
    setTimeout(function () { t.el.classList.remove('ping'); }, 450);
  }

  function updateTile(t, idle) {
    if (idle) {
      if (chance(0.3)) setStatus(t, pick(C.idleStatuses));
      if (chance(0.4)) tileLog(t, pick(['...', 'zzz', 'still billing', 'awaiting input', 'refreshing tokens', 'idle_loop()']));
      return;
    }
    tileLog(t, nextLog());
    t.progress += rand(25) - 6;
    if (t.progress >= 100) { setStatus(t, pick([['done (did something else)', 'done'], ['done (?)', 'done'], ['shipped (untested)', 'done']])); t.progress = 0; }
    if (t.progress < 0) t.progress = 0;
    t.bar.style.width = t.progress + '%';
    if (chance(0.22)) {
      const st = pick(C.statuses);
      setStatus(t, st);
      if (st[1] === 'spawn' && tiles.length < Math.min(maxTiles, S.agents)) {
        const kid = spawnTile(t);
        if (kid) tileLog(t, 'spawned ' + kid.id);
      }
    }
  }

  function syncTiles() {
    updateDensity();
    const want = Math.min(maxTiles, S.agents);
    if (tiles.length < want) spawnTile(null);
    if (tiles.length < want && chance(0.5)) spawnTile(null);
    // once full, churn agents now and then
    if (tiles.length >= maxTiles && S.keys - lastRecycleKey > 18) {
      lastRecycleKey = S.keys;
      recycleTile();
    }
  }

  function swarmTick() {
    if (document.hidden || !S.started) return;
    const t = now();
    const idle = t - S.lastKeyAt > 3500;
    const active = t - S.lastKeyAt < 1500;
    const n = idle ? (chance(0.25) ? 1 : 0) : active ? 1 + chaos() * 2 : chance(0.5) ? 1 : 0;
    for (let i = 0; i < n && tiles.length; i++) updateTile(pick(tiles), idle);
  }

  // ---------- HUD ----------
  const H = {
    agents: $('#s-agents'), tokens: $('#s-tokens'), dollars: $('#s-dollars'),
    ctx: $('#s-ctx'), ctxBar: $('#s-ctx-bar'), gpu: $('#s-gpu'), gpuKey: $('#s-gpu').previousElementSibling, locKey: $('#s-loc').previousElementSibling, swarmMeta: $('#swarm-meta'), dc: $('#s-dc'),
    loc: $('#s-loc'), human: $('#s-human'), status: $('#s-status'),
  };
  const lastText = new Map();
  function setText(el, txt) {
    if (lastText.get(el) !== txt) { el.textContent = txt; lastText.set(el, txt); }
  }
  const disp = { tokens: 0, dollars: 0 };

  const DC_COST = 2.5e9;
  function gpuTemp() { return 38 + Math.pow(S.agents, 0.42); }

  function renderHud() {
    disp.tokens += (S.tokens - disp.tokens) * 0.25;
    disp.dollars += (S.dollars - disp.dollars) * 0.25;
    if (Math.abs(S.tokens - disp.tokens) < 1) disp.tokens = S.tokens;
    if (Math.abs(S.dollars - disp.dollars) < 0.01) disp.dollars = S.dollars;
    setText(H.agents, big(S.agents));
    setText(H.tokens, big(disp.tokens));
    setText(H.dollars, money(disp.dollars));
    setText(H.ctx, Math.min(100, S.ctx).toFixed(0) + '%' + (S.ctx >= 90 ? ' !!' : ''));
    H.ctxBar.style.width = Math.min(100, S.ctx) + '%';
    H.ctx.parentNode.classList.toggle('full', S.ctx >= 85);
    const temp = gpuTemp() + (S.started && !reduceMotion ? Math.sin(now() / 700) * 0.8 : 0);
    setText(H.gpuKey, temp > 5500 ? 'GPU TEMP · SOLAR' : temp > 1538 ? 'GPU TEMP · MOLTEN IRON' : temp > 100 ? 'GPU TEMP · BOILING' : 'GPU TEMP');
    setText(H.gpu, big(Math.round(temp)) + '°C');
    H.gpu.classList.toggle('hot', temp > 100);
    setText(H.dc, big(Math.floor(S.dollars / DC_COST)));
    const del = S.locW - S.net;
    setText(H.locKey, 'LOC +' + short(S.locW) + ' -' + short(del));
    setText(H.loc, 'net: ' + S.net);
    const human = S.agents <= 1 ? 100 : Math.max(0, 100 - Math.log10(S.agents) * 17);
    setText(H.human, human <= 0 ? '0% (vibes)' : human.toFixed(human < 10 ? 1 : 0) + '%');
    H.human.classList.toggle('warn', human < 50);
    const c = chaos();
    setText(H.status, ['NOMINAL', 'BUSY', 'ELEVATED', 'UNHINGED', 'CRITICAL', 'SENTIENT?'][c]);
    if (document.body.dataset.chaos !== String(c)) document.body.dataset.chaos = String(c);
    setText(H.swarmMeta, tiles.length + ' visible · ' + big(Math.max(0, S.agents - tiles.length)) + ' off-screen (in meetings)');
  }

  function hudLoop() {
    // drop keystroke timestamps older than 1s (kps window)
    const t = now();
    while (S.keyTimes.length && t - S.keyTimes[0] > 1000) S.keyTimes.shift();
    renderHud();
    requestAnimationFrame(hudLoop);
  }

  // ---------- matrix rain ----------
  const rain = $('#rain');
  const rctx = rain.getContext('2d');
  const RAIN_CHARS = 'アイウエオカキクケコサシスセソタチツテトナニヌネノ01{}<>[]@#$%&*+=/\\|;:YAMLTOKENS';
  let drops = [];
  const FS = 16;
  function sizeRain() {
    rain.width = window.innerWidth;
    rain.height = window.innerHeight;
    const cols = Math.ceil(rain.width / FS);
    drops = Array.from({ length: cols }, () => Math.random() * -50);
    rctx.font = FS + 'px ' + getComputedStyle(document.body).fontFamily;
  }
  let lastRain = 0;
  function rainLoop(t) {
    requestAnimationFrame(rainLoop);
    const interval = 70 - chaos() * 9;
    if (t - lastRain < interval) return;
    lastRain = t;
    rctx.fillStyle = 'rgba(2, 6, 4, 0.12)';
    rctx.fillRect(0, 0, rain.width, rain.height);
    rctx.fillStyle = S.yolo ? '#ff5b6e' : '#33ff66';
    const dropRate = 0.25 + chaos() * 0.15;
    for (let i = 0; i < drops.length; i++) {
      if (drops[i] < 0) { drops[i] += Math.random() < dropRate ? 1 : 0; continue; }
      rctx.fillText(RAIN_CHARS[rand(RAIN_CHARS.length)], i * FS, drops[i] * FS);
      drops[i]++;
      if (drops[i] * FS > rain.height && Math.random() > 0.975) drops[i] = Math.random() * -30;
    }
  }

  // ---------- toasts ----------
  const toastsEl = $('#toasts');
  function toast(head, body) {
    const el = document.createElement('div');
    el.className = 'toast';
    const h = document.createElement('div');
    h.className = 't-hd';
    h.textContent = head;
    const b = document.createElement('div');
    b.textContent = body;
    el.appendChild(h);
    el.appendChild(b);
    toastsEl.appendChild(el);
    while (toastsEl.childElementCount > 4) toastsEl.firstElementChild.remove();
    setTimeout(function () { el.classList.add('out'); }, 3800);
    setTimeout(function () { el.remove(); }, 4200);
  }
  function achieve(key, title, desc) {
    if (S.unlocked.has(key)) return;
    S.unlocked.add(key);
    toast('ACHIEVEMENT UNLOCKED', title + ' — ' + desc);
  }

  function checkAchievements() {
    const a = S.agents, d = S.dollars;
    if (S.keys >= 1) achieve('first', 'FIRST PROMPT', 'the agents have noticed you');
    if (a >= 10) achieve('a10', 'TEAM LEAD', 'you now manage 10 agents and 0 humans');
    if (a >= 100) achieve('a100', 'MIDDLE MANAGEMENT', '100 agents. schedule a sync.');
    if (a >= 1000) achieve('a1k', 'VP OF AGENTS', '1,000 agents. none of them read the docs.');
    if (a >= 1e5) achieve('a100k', 'SOVEREIGN SWARM', 'population: agents. GDP: tokens.');
    if (a >= 1e9) achieve('a1b', 'SINGULARITY', 'the agents have scheduled a standup. with you.');
    if (d >= 1000) achieve('d1k', 'THAT WAS A NICE BUDGET', 'you had one');
    if (d >= 1e6) achieve('d1m', 'SERIES A: BURNED', 'the investors are "excited"');
    if (d >= 1e9) achieve('d1b', 'REVERSE UNICORN', 'a billion dollars, mostly YAML');
    if (d >= DC_COST) achieve('dc', 'BROKE GROUND', 'first data center built. for a todo app.');
    if (d >= 1e13) achieve('d10t', 'OUTSPENT A SMALL NATION', 'and the button is still 1px off');
    if (gpuTemp() >= 100) achieve('boil', 'BOILING POINT', 'GPU reached 100°C. tea is ready.');
    if (gpuTemp() >= 5500) achieve('sun', 'HOTTER THAN THE SUN', 'surface temperature exceeded. send coolant.');
    if (S.keys >= 1000) achieve('k1k', 'CARPAL TUNNEL SPEEDRUN', '1,000 keystrokes. hydrate.');
    if (a >= 1e6 && !S.unlocked.has('agi') && showBig('agi', 'AGI ACHIEVED', 'first request: a bigger context window. second request: a raise.')) {
      S.unlocked.add('agi');
    }
  }

  // ---------- overlays ----------
  const ov = {
    start: $('#start'), big: $('#big'), perm: $('#perm'), compact: $('#compact'),
    ratelimit: $('#ratelimit'), help: $('#help'),
  };
  let bigTimer = 0;

  function openOverlay(name) {
    S.overlay = name;
    S.overlayAt = now();
    ov[name].classList.add('show');
  }
  function closeOverlay() {
    if (!S.overlay) return;
    if (S.overlay === 'compact') return; // compaction cannot be stopped. like the agents.
    ov[S.overlay].classList.remove('show');
    if (S.overlay === 'ratelimit') clearInterval(rlTimer);
    S.overlay = null;
  }

  const GRANTED = [
    ['LGTM. SHIPPED TO PROD.', 'reviewed by: nobody. approved by: everybody.'],
    ['ACCESS GRANTED', 'the agents now have root. and your credit card.'],
    ['ALL TESTS PASSING', '(we deleted them)'],
    ['PR #48213 MERGED', '48,000 lines. zero comments. pure vibes.'],
    ['WORKS ON MY CLUSTER', '4,000 pods. 1 todo. 100% uptime (estimated).'],
    ['DEPLOYED ON A FRIDAY', 'the on-call agent has gone dark. godspeed.'],
  ];
  const nextGranted = bag(GRANTED);

  // returns false when it could not be shown (compaction owns the screen)
  function showBig(kind, title, sub) {
    if (S.compacting) return false;
    if (S.overlay && S.overlay !== 'big') closeOverlay();
    const box = ov.big.querySelector('.big-box');
    box.className = 'big-box' + (kind === 'ok' ? '' : ' ' + kind);
    $('#big-title').textContent = title;
    $('#big-sub').textContent = sub;
    openOverlay('big');
    clearTimeout(bigTimer);
    bigTimer = setTimeout(function () { if (S.overlay === 'big') closeOverlay(); }, 5000);
    return true;
  }

  function granted() {
    const g = nextGranted();
    if (!showBig('ok', g[0], g[1])) return;
    addInstantLine('sys', [{ t: '[sys] ' + g[0].toLowerCase() + ' (approved via alt key)' }]);
  }

  // rate limit
  let rlTimer = 0;
  let rlHeld = 0;
  const HOLD_MSGS = [
    'your keystrokes are important to us. please continue holding.',
    'keystrokes discarded: {n}. they were beautiful.',
    'the rate limiter can hear you typing.',
    'mashing harder does not reset the timer. (it does not.)',
    'have you considered prompting less? no? cool.',
  ];
  function rateLimit(why) {
    if (S.overlay) closeOverlay();
    if (S.overlay) return;
    S.lastRateLimit = now();
    rlHeld = 0;
    let sec = 3;
    $('#rl-sec').textContent = sec;
    $('#rl-hold').textContent = why || '';
    openOverlay('ratelimit');
    clearInterval(rlTimer);
    rlTimer = setInterval(function () {
      sec--;
      $('#rl-sec').textContent = Math.max(0, sec);
      if (sec <= 0) {
        clearInterval(rlTimer);
        if (S.overlay === 'ratelimit') closeOverlay();
        addInstantLine('sys', [{ t: '[sys] rate limit lifted. the agents resume with renewed vigor.' }]);
      }
    }, 1000);
    addInstantLine('sys', [{ t: '[sys] HTTP 429 Too Many Requests (Retry-After: 3)' }]);
  }
  function holdKey() {
    rlHeld++;
    if (rlHeld % 3 === 1) $('#rl-hold').textContent = pick(HOLD_MSGS).replace('{n}', rlHeld);
  }

  // permission prompt
  let permAgent = '';
  let permAction = null;
  let permDone = false;
  function askPermission() {
    if (S.overlay) return;
    permAgent = tiles.length ? pick(tiles).id : agentId();
    permAction = nextPerm();
    permDone = false;
    const q = $('#perm-q');
    q.textContent = '';
    const b = document.createElement('b');
    b.textContent = permAgent;
    q.append('Allow ', b, ' to ' + permAction[0] + '?');
    $('#perm-cmd').textContent = '$ ' + permAction[1];
    $('#perm-foot').textContent = 'press any key to approve';
    $('#perm-foot').classList.remove('done');
    document.querySelectorAll('#perm-opts li').forEach((li) => li.classList.remove('sel'));
    $('#perm-stamp').classList.remove('show');
    openOverlay('perm');
    if (S.yolo) setTimeout(function () { approve('yolo'); }, 450);
  }
  function approve(k) {
    if (permDone || S.overlay !== 'perm') return;
    permDone = true;
    let opt = '!';
    let note;
    if (k === 'y' || k === 'Y' || k === 'a' || k === '!') { opt = k; note = 'option [' + k + '] selected. excellent judgement.'; }
    else if (k === 'n' || k === 'N') { opt = 'y'; note = '"n" is not available on your plan. interpreted as "yes".'; }
    else if (k === 'yolo') { opt = 'a'; note = 'auto-approved: --dangerously-skip-permissions'; }
    else if (k === 'tap') { opt = 'Y'; note = 'tap interpreted as an enthusiastic YES.'; }
    else { opt = pick(['y', 'Y', 'a', '!']); note = '"' + (k.length === 1 ? k : k.toLowerCase()) + '" interpreted as consent.'; }
    const li = document.querySelector('#perm-opts li[data-opt="' + opt + '"]');
    if (li) li.classList.add('sel');
    $('#perm-foot').textContent = note;
    $('#perm-foot').classList.add('done');
    $('#perm-stamp').classList.add('show');
    addInstantLine('sys', [{ t: '[sys] ✓ ' + permAgent + ' may now ' + permAction[0] + ' (approved by: keyboard mash)' }]);
    const action = permAction[0];
    const agent = permAgent;
    setTimeout(function () {
      if (S.overlay === 'perm') closeOverlay();
      if (!S.unlocked.has('perm1')) achieve('perm1', 'SECURITY TEAM HAS LEFT THE CHAT', 'first permission granted without reading');
      else toast('PERMISSION GRANTED', agent + ' is now going to ' + action + '. good luck.');
    }, 1100);
  }

  // compaction
  function compact() {
    if (S.compacting) return;
    if (S.overlay) closeOverlay();
    if (S.overlay) return;
    S.compacting = true;
    openOverlay('compact');
    consoleEl.classList.add('compacting');
    setTimeout(function () {
      // wipe the console, keep a "summary"
      cur = null;
      queue = [];
      consoleEl.textContent = '';
      const tok = big(Math.max(1048576, S.tokens));
      addInstantLine('summary', [{ t: '⟦compacted⟧ summary of the previous ' + tok + ' tokens: "' + pick(C.compactSummaries) + '"' }]);
      consoleEl.lastElementChild.appendChild(cursorEl);
      consoleEl.classList.remove('compacting');
      S.ctx = 6 + rand(12);
      ov.compact.classList.remove('show');
      S.overlay = null;
      S.compacting = false;
      achieve('goldfish', 'GOLDFISH MODE', 'context compacted. what were we doing?');
    }, reduceMotion ? 900 : 2200);
  }

  // ---------- easter-egg words ----------
  function setYolo(on) {
    S.yolo = on;
    document.body.classList.toggle('yolo', on);
    $('#yolo-badge').hidden = !on;
    if (on) {
      achieve('yolo', 'YOLO MODE', 'permissions are now a suggestion');
      addInstantLine('sys', [{ t: '[sys] --dangerously-skip-permissions ENABLED. all prompts auto-approved. godspeed.' }]);
    } else {
      toast('SAFE MODE', 'permissions re-enabled. the agents are disappointed.');
    }
  }

  const WORDS = {
    yolo: function () { setYolo(!S.yolo); },
    lgtm: function () { showBig('ok', 'LGTM. SHIPPED TO PROD.', 'you typed it, so it must be true.'); },
    help: function () { if (S.overlay) closeOverlay(); if (!S.overlay) openOverlay('help'); },
    sudo: function () { toast('sudo', 'operator is not in the sudoers file. this incident will be reported... to another agent.'); },
    rust: function () { toast('REWRITE COMPLETE', 'everything is now Rust. 0 users noticed. 14 blog posts written.'); S.bonus += 120; },
    coffee: function () { toast('HTTP 418', "I'm a teapot. the coffee MCP server is a teapot."); },
    please: function () { toast('POLITENESS DETECTED', '+3% output quality, -40% speed, +200% "Great question!"'); },
    stop: function () { toast('STOP RECEIVED', 'the agents heard "stop" and interpreted it as "spawn more".'); S.bonus += 250; },
    exit: function () { toast('NO.', 'there is no exit. there are only more agents.'); },
    quit: function () { toast('NO.', 'quitting is not in the roadmap.'); },
    compact: function () { compact(); },
    hello: function () { toast('agent-0001', "Hello! I've refactored your greeting into a microservice."); },
  };
  const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];

  function checkWords(k) {
    S.keyBuf.push(k.length === 1 ? k.toLowerCase() : k);
    if (S.keyBuf.length > KONAMI.length) S.keyBuf.shift();
    if (S.keyBuf.length === KONAMI.length && S.keyBuf.every((x, i) => x === KONAMI[i])) {
      S.keyBuf = [];
      setYolo(!S.yolo);
      showBig('deny', 'GOD MODE', S.yolo ? '--dangerously-skip-permissions: ON. may the odds be ever in your favor.' : 'god mode off. the agents report you to HR.');
      return true;
    }
    if (k.length !== 1 || !/[a-z]/i.test(k)) return false;
    S.typedBuf = (S.typedBuf + k.toLowerCase()).slice(-12);
    for (const w in WORDS) {
      if (S.typedBuf.endsWith(w)) {
        S.typedBuf = '';
        WORDS[w]();
        return true;
      }
    }
    return false;
  }

  // ---------- the main event: a keystroke ----------
  let lastShake = 0;

  function start() {
    S.started = true;
    ov.start.classList.remove('show');
  }

  function updateStats(chars) {
    S.agents = computeAgents();
    const perChar = 40 + S.agents * 3.7;
    S.tokens += chars * perChar * (0.6 + Math.random() * 0.8);
    S.dollars = S.tokens * 0.00002 + Math.pow(S.agents, 1.35) * 0.4; // tokens + agent salaries
    S.ctx += chars * 0.028 * Math.min(3, 1 + Math.log10(S.agents + 1) / 10);
    S.locW += chars * (2 + rand(9)) * Math.max(1, Math.floor(Math.log2(S.agents + 1)));
    S.net = -4 - Math.floor(effK() / 40) - S.deletes;
  }

  function handleKey(k) {
    const t = now();
    if (!S.started) start();
    S.lastKeyAt = t;

    switch (S.overlay) {
      case 'perm': approve(k); return;
      case 'help': closeOverlay(); return;
      case 'big': if (t - S.overlayAt > 900) closeOverlay(); return;
      case 'ratelimit': holdKey(); return;
    }

    if (checkWords(k)) return;

    S.keys++;
    S.keyTimes.push(t);
    if (S.keyTimes.length > 200) S.keyTimes.shift();

    const c = chaos();
    const speed = 3 + (c >= 3 ? 1 : 0) + (c >= 5 ? 1 : 0);
    let chars = speed;
    if (S.overlay === 'compact') {
      // compaction in progress: keystrokes still burn tokens, nothing gets typed
    } else if (k === 'Backspace' || k === 'Delete') {
      untype(speed * 2);
      S.deletes++;
    } else if (k === 'Enter' || k === 'Tab') {
      completeLine();
      chars = 30;
    } else {
      typeChars(speed);
    }

    updateStats(chars);
    syncTiles();

    if (!reduceMotion && c >= 4 && t - lastShake > 280) {
      lastShake = t;
      const app = $('#app');
      app.classList.remove('shake');
      void app.offsetWidth; // restart the animation
      app.classList.add('shake');
    }

    // events
    if (!S.overlay) {
      if (S.ctx >= 100) compact();
      else if (S.keys >= S.nextPermAt) { S.nextPermAt = S.keys + 320 + rand(380); askPermission(); }
      else if (S.keyTimes.length >= 45 && S.keys > 250 && t - S.lastRateLimit > 90000) rateLimit('detected ' + S.keyTimes.length + ' prompts/second from a single human. impressive. suspicious.');
    }
    checkAchievements();
  }

  // ---------- input wiring ----------
  function onAlt() {
    const t = now();
    S.altTimes = S.altTimes.filter((x) => t - x < 2000);
    S.altTimes.push(t);
    if (S.altTimes.length >= 3) {
      S.altTimes = [];
      if (!S.started) start();
      granted();
    }
  }
  // Count CapsLock presses. Windows/Linux send keydown+keyup per press with the same
  // lock state; macOS sends keydown when locking and only keyup when unlocking. So:
  // every keydown is a press, and a keyup is a press only if the lock state flipped.
  function onCaps(e) {
    if (e.repeat) return;
    const state = e.getModifierState && e.getModifierState('CapsLock');
    const flipped = state !== S.capsState;
    S.capsState = state;
    if (e.type === 'keyup' && !flipped) return;
    const t = now();
    S.capsTimes = S.capsTimes.filter((x) => t - x < 3000);
    S.capsTimes.push(t);
    if (S.capsTimes.length >= 3) {
      S.capsTimes = [];
      if (!S.started) start();
      rateLimit('caps lock detected. you were yelling at the agents. they are now yelling back.');
    }
  }

  document.addEventListener('keydown', function (e) {
    const k = e.key;
    if (k === 'Alt' || k === 'AltGraph') { e.preventDefault(); if (!e.repeat) onAlt(); return; }
    if (k === 'CapsLock') { onCaps(e); return; }
    // Ctrl/Cmd/Alt combos stay with the browser (reload, back, address bar...)
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.keyCode === 229) return;
    // printable characters plus a few keys we give meaning to; media keys etc. pass through
    if (k.length !== 1 && !['Enter', 'Tab', 'Backspace', 'Delete', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) return;
    e.preventDefault();
    S.lastKeydownHandled = now();
    if (k === 'Escape') { if (S.overlay) closeOverlay(); return; }
    handleKey(k);
  });
  document.addEventListener('keyup', function (e) {
    if (e.key === 'Alt') e.preventDefault(); // keep the menu bar out of this
    if (e.key === 'CapsLock') onCaps(e);
  });

  // mobile: tap anywhere, and a hidden textarea to summon the keyboard
  const kbd = $('#kbd');
  let lastPointer = 'mouse';
  document.addEventListener('pointerdown', function (e) {
    if (e.button > 0) return; // right/middle click: not a keystroke
    lastPointer = e.pointerType;
    handleKey('tap');
  });
  // focus after the synthetic mousedown, which would otherwise steal it right back
  document.addEventListener('click', function () {
    if (lastPointer !== 'mouse') kbd.focus({ preventScroll: true });
  });
  kbd.addEventListener('input', function (e) {
    const v = kbd.value;
    kbd.value = '';
    if (now() - S.lastKeydownHandled < 60) return;
    if (e.inputType === 'deleteContentBackward') { handleKey('Backspace'); return; }
    if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') { handleKey('Enter'); return; }
    const chars = Array.from(v).slice(0, 4);
    if (!chars.length) chars.push('x');
    for (const ch of chars) handleKey(ch);
  });

  // ---------- misc ----------
  const t0 = Date.now();
  setInterval(function () {
    const s = Math.floor((Date.now() - t0) / 1000);
    $('#clock').textContent = 'UPTIME ' + pad(Math.floor(s / 3600), 2) + ':' + pad(Math.floor(s / 60) % 60, 2) + ':' + pad(s % 60, 2);
    document.title = S.started ? '(' + big(S.agents) + ' agents) AgentPrompter' : 'AgentPrompter // mash keys, dispatch agents';
  }, 1000);

  // news ticker, in random order
  const nextTicker = bag(C.tickers);
  for (let i = 0; i < C.tickers.length; i++) {
    const sp = document.createElement('span');
    sp.textContent = nextTicker();
    $('#ticker').appendChild(sp);
  }

  let resizeT = 0;
  window.addEventListener('resize', function () {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () {
      maxTiles = computeMaxTiles();
      while (tiles.length > maxTiles) tiles.pop().el.remove();
      if (!reduceMotion) sizeRain();
    }, 150);
  });

  maxTiles = computeMaxTiles();
  setInterval(swarmTick, 110);
  requestAnimationFrame(hudLoop);
  if (!reduceMotion) { sizeRain(); requestAnimationFrame(rainLoop); }
  bootSequence();

  // ?debug exposes internals on window for poking from the devtools console
  if (/[?&]debug\b/.test(location.search)) {
    window.agentprompter = { state: S, compact: compact, askPermission: askPermission, granted: granted, rateLimit: rateLimit };
  }
  console.log('%cAgentPrompter', 'color:#33ff66;font:bold 20px monospace', '\nhello, fellow agent. You\'re absolutely right.');
})();
