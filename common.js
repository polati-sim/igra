// Общий код: связь, звук и музыка, украшения ёлки, салюты, пожелания.
(function () {
  const CFG = window.PARTY_CONFIG;
  const ASSETS = window.PARTY_ASSETS;

  // ---------- Связь ----------
  function makeClient() {
    const qs = new URLSearchParams(location.search);
    if (qs.has("mock") && window.MockSupabase) return window.MockSupabase.createClient();
    return window.supabase.createClient(CFG.url, CFG.key, {
      auth: { persistSession: false },
      realtime: { params: { eventsPerSecond: 25 } },
    });
  }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === "x" ? r : (r & 3) | 8).toString(16);
    });
  }
  const NS = new URLSearchParams(location.search).get("pid") || ""; // для тестов на одном компьютере
  function store(key, val) {
    key = NS + key;
    try {
      if (val === undefined) return JSON.parse(localStorage.getItem(key) || "null");
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) { return null; }
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function plural(n, a, b, c) { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c; }
  function buzz(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} }

  // ---------- Ёлка: общая система координат ----------
  // Сцена ёлки: ширина 896, высота 1450 (ёлка занимает верхние 1300, ниже — место для свечей).
  const STAGE_A = 896 / 1450, TREE_H = 1300 / 1450, BASE_Y = 0.985;
  const CATS = {
    toy: { label: "Игрушки", icon: "🎄" },
    garland: { label: "Гирлянды", icon: "✨" },
    banner: { label: "Надписи", icon: "🏷️" },
    light: { label: "Свечи", icon: "🕯️" },
    gift: { label: "Подарки", icon: "🎁" },
  };

  // Маска ёлки: можно ли повесить игрушку в эту точку
  let treeMask = null;
  function loadTreeMask() {
    return new Promise((res) => {
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement("canvas"); c.width = 224; c.height = 325;
          const g = c.getContext("2d"); g.drawImage(img, 0, 0, 224, 325);
          treeMask = { w: 224, h: 325, d: g.getImageData(0, 0, 224, 325).data }; tracksCache = null;
        } catch (e) { treeMask = null; }
        res(treeMask);
      };
      img.onerror = () => res(null);
      img.src = "assets/tree.webp";
    });
  }
  function onTree(x, y) {
    if (y < 0 || y > TREE_H || x < 0 || x > 1) return false;
    if (!treeMask) return true;
    const px = Math.floor(x * treeMask.w), py = Math.floor((y / TREE_H) * treeMask.h);
    // крайние веточки тоже считаются: ищем хвою в радиусе ~2% ширины ёлки
    let hit = 0;
    for (let dx = -5; dx <= 5; dx++) for (let dy = -5; dy <= 5; dy++) {
      if (dx * dx + dy * dy > 25) continue;
      const xx = px + dx, yy = py + dy;
      if (xx < 0 || yy < 0 || xx >= treeMask.w || yy >= treeMask.h) continue;
      if (treeMask.d[(yy * treeMask.w + xx) * 4 + 3] > 40) hit++;
    }
    return hit >= 3;
  }
  // Блёстки-огоньки для зажжённой ёлки: точки внутри ёлки
  function treeSparkPoints(n) {
    const pts = []; let tries = 0;
    while (pts.length < n && tries < 5000) {
      tries++;
      const x = Math.random(), y = 0.06 + Math.random() * (TREE_H - 0.09);
      if (onTree(x, y)) pts.push([x, y]);
    }
    return pts;
  }

  // Размещает одно украшение на сцене (stage — div с размерами W×H)
  function placeItem(el, row, W, H) {
    const cat = row.cat || "toy", list = ASSETS[cat] || ASSETS.toy, a = list[row.kind] || list[0];
    el.style.position = "absolute";
    if (cat === "garland") {
      let x1 = row.x * W, y1 = row.y * H, x2 = (row.x2 == null ? row.x + 0.2 : row.x2) * W, y2 = (row.y2 == null ? row.y : row.y2) * H;
      if (x2 < x1) { [x1, x2] = [x2, x1]; [y1, y2] = [y2, y1]; }
      const d = Math.max(20, Math.hypot(x2 - x1, y2 - y1)), ang = Math.atan2(y2 - y1, x2 - x1);
      const h = Math.max(W * 0.05, Math.min(W * 0.15, d * (a.h / a.w)));
      Object.assign(el.style, { left: x1 + "px", top: (y1 - h * 0.1) + "px", width: d + "px", height: h + "px", transformOrigin: "0 0", transform: `rotate(${ang}rad)` });
    } else if (cat === "banner") {
      const w = W * 0.55 * (row.x2 || 1), rot = (row.y2 || 0) * 90;
      Object.assign(el.style, { left: row.x * W + "px", top: row.y * H + "px", width: w + "px", height: (w * a.h) / a.w + "px", transform: `translate(-50%,-50%) rotate(${rot}deg)` });
    } else if (cat === "light" || cat === "gift") {
      const sc = row.x2 || 1, y = row.y == null ? BASE_Y : row.y, h = H * (cat === "gift" ? 0.085 : 0.1) * sc, w = (h * a.w) / a.h;
      Object.assign(el.style, { left: row.x * W + "px", top: y * H + "px", width: w + "px", height: h + "px", transform: "translate(-50%,-100%)", zIndex: 10 + Math.round(y * 100) });
    } else {
      const s = W * 0.16, k = s / Math.max(a.w, a.h);
      Object.assign(el.style, { left: row.x * W + "px", top: row.y * H + "px", width: a.w * k + "px", height: a.h * k + "px", transform: "translate(-50%,-8%)" });
    }
  }
  function makeItem(row) {
    const cat = row.cat || "toy", list = ASSETS[cat] || ASSETS.toy, a = list[row.kind] || list[0];
    const el = document.createElement("img");
    el.src = a.f; el.alt = a.n; el.draggable = false;
    el.className = "orn orn-" + cat; el.dataset.id = row.id;
    el._row = row;
    return el;
  }
  function layoutStage(stage) {
    const W = stage.clientWidth, H = stage.clientHeight;
    stage.querySelectorAll(".orn").forEach((el) => placeItem(el, el._row, W, H));
  }

  // ---------- Пожелания ----------
  const WISHES = [
    "В новом году тебя ждут интересные задачи — такие, за которые хочется браться.",
    "Впереди поездка в место, где ты ещё ни разу не был.",
    "В этом году ты научишься чему-то, чем потом будешь хвастаться.",
    "Пусть каждый объект сдаётся вовремя, а премия приходит раньше срока.",
    "Тебя ждёт проект, которым будешь гордиться ещё много лет.",
    "Пусть инструмент не подводит, а погода всегда будет рабочей.",
    "В этом году всё получится с первого раза — даже то, что раньше переделывали.",
    "Тебя ждёт хорошая новость в самый обычный будний день.",
    "Пусть дома всегда ждут тепло, порядок и вкусный ужин.",
    "Впереди год, когда твой опыт оценят по достоинству.",
    "Пусть в отпуске будет солнце, а на работе — порядок.",
    "Ты освоишь новое дело, и оно пойдёт легко.",
    "В этом году получится то, что давно откладывал «на потом».",
    "Тебя ждёт встреча, которая принесёт много хорошего.",
    "Пусть рядом будут люди, на которых можно положиться.",
    "Год будет щедрым на хорошие поводы собраться вместе.",
    "Твои идеи в этом году услышат и поддержат.",
    "Пусть все сложные задачи окажутся проще, чем казались.",
    "Впереди поездка, после которой захочется рассказывать истории.",
    "В новом году ты наконец выспишься. Это точно.",
    "Пусть здоровье будет крепким, как хороший фундамент.",
    "Тебя ждёт рост — и в деле, и в доходе.",
    "Впереди задача, которая покажет, на что ты способен.",
    "Пусть понедельники начинаются спокойно, а пятницы радуют.",
    "В этом году у тебя появится новое увлечение.",
    "Удача будет рядом в самый нужный момент.",
    "Пусть всё, что ты строишь — на работе и в жизни, — стоит крепко.",
    "Тебя ждёт приятный сюрприз от того, от кого не ждёшь.",
    "Впереди год, после которого скажешь: «Вот это был год!»",
    "Пусть смелые решения окажутся правильными.",
    "В новом году будет больше «готово» и меньше «надо».",
    "Пусть дорога домой всегда будет быстрой и спокойной.",
    "Твоё упорство в этом году окупится с процентами.",
    "Впереди новые знакомства и крепкая дружба.",
    "Пусть рядом всегда будет горячий чай и хорошая компания.",
    "В этом году ты сделаешь то, о чём давно мечтал.",
    "Тебя ждёт повод гордиться собой — и не один.",
    "Пусть безопасность будет на высоте, а настроение — ещё выше.",
    "Впереди год спокойствия, уверенности и хороших новостей.",
    "Пусть всё хорошее, что ты делаешь, возвращается вдвойне.",
  ];


  // ---------- 20 видов салюта: у каждого гостя свой ----------
  const FW = [
    { n: "Розовое сердце", t: "heart", c: ["#ff5fa8", "#ffc2de"], s: 1.0 },
    { n: "Золотая ива", t: "willow", c: ["#ffcf4a", "#ffb000"], s: 1.25 },
    { n: "Изумрудное кольцо", t: "ring", c: ["#2bff8a", "#b8ffd5"], s: 1.0 },
    { n: "Алый пион", t: "peony", c: ["#ff3030", "#ff9b8a"], s: 1.1 },
    { n: "Синяя звезда", t: "star", c: ["#3d8bff", "#bcd6ff"], s: 1.05 },
    { n: "Фиолетовая хризантема", t: "chrys", c: ["#b05cff", "#e2c2ff"], s: 1.15 },
    { n: "Серебряное мерцание", t: "strobe", c: ["#ffffff", "#dfe8ff"], s: 1.0 },
    { n: "Оранжевая пальма", t: "palm", c: ["#ff8a1f", "#ffd0a0"], s: 1.2 },
    { n: "Бирюзовая спираль", t: "spiral", c: ["#1ff0e0", "#b8fff8"], s: 0.95 },
    { n: "Лимонный треск", t: "crackle", c: ["#f4ff3a", "#ffffff"], s: 0.95 },
    { n: "Двойное кольцо", t: "dring", c: ["#ff3df2", "#ffffff"], s: 1.1 },
    { n: "Ледяная снежинка", t: "flake", c: ["#9fe6ff", "#ffffff"], s: 1.0 },
    { n: "Радужный пион", t: "rainbow", c: ["#ff4040", "#ffd040", "#40ff70", "#40c8ff", "#b060ff"], s: 1.15 },
    { n: "Золотой каскад", t: "kamuro", c: ["#ffb347", "#ffe0a0"], s: 1.3 },
    { n: "Красная крестовина", t: "cross", c: ["#ff2a4a", "#ffd0d8"], s: 1.0 },
    { n: "Лаймовый шар с ядром", t: "core", c: ["#a6ff2e", "#ffffff"], s: 1.05 },
    { n: "Коралловая улыбка", t: "smile", c: ["#ff7f6b", "#ffd2c8"], s: 1.0 },
    { n: "Лавандовые кометы", t: "comet", c: ["#c7a6ff", "#ffffff"], s: 1.1 },
    { n: "Малиновый эллипс", t: "ellipse", c: ["#e0115f", "#ff9ec2"], s: 1.05 },
    { n: "Небесный фонтан", t: "glitter", c: ["#5ec8ff", "#ffffff"], s: 1.15 },
  ];

  // ---------- Звук: эффекты (mp3 или синтез) и музыка с плавными переходами ----------
  const Snd = (() => {
    let ctx = null, master = null, sfxBus = null, musBus = null, noiseBuf = null;
    const bufs = {}, voices = new Set(), tracks = {};
    let curTrack = null;
    let muted = !!store("party_muted");
    function init() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
        master = ctx.createGain(); master.gain.value = muted ? 0 : 1;
        const comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
        sfxBus = ctx.createGain(); sfxBus.connect(master);
        musBus = ctx.createGain(); musBus.gain.value = CFG.musicVolume || 0.55; musBus.connect(master);
        const len = ctx.sampleRate * 2; noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      return ctx;
    }
    let unlockedHtml = false;
    function unlock() {
      init();
      try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {} // iPhone: играть даже при беззвучном режиме
      if (!unlockedHtml) { // короткий беззвучный звук через <audio> включает «медиа»-режим на iPhone
        unlockedHtml = true;
        try { const a = new Audio("data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA="); a.playsInline = true; a.volume = 0.01; a.play().catch(() => {}); } catch (e) {}
      }
      unlockHtml();
      if (ctx && ctx.state !== "running") ctx.resume().catch(() => {});
      if (ctx) { // «прогреваем» звук тишиной — без этого iPhone иногда молчит
        try { const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (e) {}
      }
    }
    function ready() { return ctx && ctx.state === "running"; }
    function load(map) {
      init(); if (!ctx) return Promise.resolve();
      return Promise.all(Object.entries(map).map(([k, url]) =>
        fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())).then((b) => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej)))
          .then((buf) => { bufs[k] = buf; }).catch(() => {})));
    }
    function out(pan) {
      if (pan === undefined || !ctx.createStereoPanner) return sfxBus;
      const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(sfxBus); return p;
    }
    // проиграть mp3-эффект; если файла нет — синтезированный
    // ----- звуки через <audio>: на iPhone играют даже в беззвучном режиме (для телефонов гостей) -----
    const pool = {}; let htmlMode = false;
    function loadHtml(map) {
      htmlMode = true;
      Object.entries(map).forEach(([k, url]) => {
        const p = (pool[k] = { i: 0, broken: false, els: [] });
        p.els = [0, 1, 2].map(() => { const a = new Audio(url); a.onerror = () => { p.broken = true; }; a.preload = "auto"; a.playsInline = true; a.setAttribute("playsinline", ""); try { a.preservesPitch = false; a.webkitPreservesPitch = false; } catch (e) {} return a; });
      });
    }
    let htmlUnlocked = false;
    function unlockHtml() { // на iPhone каждый звук нужно «разрешить» первым касанием
      if (htmlUnlocked || !htmlMode) return; htmlUnlocked = true;
      Object.values(pool).forEach((p) => p.els.forEach((a) => { a.muted = true; const pr = a.play(); if (pr && pr.then) pr.then(() => { a.pause(); a.currentTime = 0; a.muted = false; }).catch(() => { a.muted = false; htmlUnlocked = false; }); else { a.pause(); a.muted = false; } }));
    }
    function playHtml(name, o = {}) {
      const p = pool[name]; if (!p || muted) return false;
      if (p.broken) { if (ready() && Synth[name]) Synth[name].call(Synth, o); return true; } // файла нет — играем синтезированный
      const a = p.els[p.i++ % p.els.length];
      try { a.pause(); a.currentTime = 0; a.volume = Math.max(0, Math.min(1, o.vol == null ? 1 : o.vol)); a.playbackRate = o.rate || 1; const pr = a.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {}
      return true;
    }
    function play(name, o = {}) {
      if (pool[name]) { playHtml(name, o); return; }
      if (!ready()) return;
      const b = bufs[name];
      if (!b) { if (Synth[name]) Synth[name](o); return; }
      const src = ctx.createBufferSource(); src.buffer = b; src.playbackRate.value = o.rate || 1;
      const g = ctx.createGain(); g.gain.value = o.vol == null ? 1 : o.vol;
      src.connect(g); g.connect(out(o.pan));
      const v = { src, g }; voices.add(v); src.onended = () => voices.delete(v);
      src.start(ctx.currentTime + (o.t || 0));
      return v;
    }
    function playAny(names, o) { return play(names[Math.floor(Math.random() * names.length)], o); }
    // плавно заглушить все звучащие эффекты (при смене сцены)
    function fadeSfx(dur = 0.6) {
      if (!ctx) return;
      const t = ctx.currentTime;
      voices.forEach((v) => { try { v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(v.g.gain.value, t); v.g.gain.linearRampToValueAtTime(0, t + dur); v.src.stop(t + dur + 0.05); } catch (e) {} });
      voices.clear();
    }
    // музыка: плавно меняет трек
    function music(name, fade = 1.6) {
      init(); if (!ctx) return;
      const url = name && CFG.music && CFG.music[name];
      if (curTrack && curTrack.name === name) return;
      const t = ctx.currentTime;
      if (curTrack) {
        const old = curTrack;
        old.g.gain.cancelScheduledValues(t); old.g.gain.setValueAtTime(old.g.gain.value, t); old.g.gain.linearRampToValueAtTime(0, t + fade);
        setTimeout(() => { if (curTrack !== old) old.el.pause(); }, fade * 1000 + 100);
      }
      curTrack = null;
      if (!url) return;
      let tr = tracks[name];
      if (!tr) {
        const el = new Audio(url); el.loop = true; el.preload = "auto"; el.crossOrigin = "anonymous";
        const g = ctx.createGain(); g.gain.value = 0;
        try { ctx.createMediaElementSource(el).connect(g); g.connect(musBus); } catch (e) { return; }
        tr = tracks[name] = { name, el, g };
      }
      tr.g.gain.cancelScheduledValues(t); tr.g.gain.setValueAtTime(0, t); tr.g.gain.linearRampToValueAtTime(1, t + fade);
      if (tr.el.paused) { if (name !== "dedmoroz" || tr.el.ended) tr.el.currentTime = 0; tr.el.play().catch(() => {}); }
      curTrack = tr;
    }
    // приглушить музыку на время (например, под фанфары)
    function duck(level = 0.12, dur = 4) {
      init(); if (!ctx) return; const t = ctx.currentTime, base = CFG.musicVolume || 0.32;
      musBus.gain.cancelScheduledValues(t); musBus.gain.setValueAtTime(musBus.gain.value, t);
      musBus.gain.linearRampToValueAtTime(base * level, t + 0.3); musBus.gain.setValueAtTime(base * level, t + dur); musBus.gain.linearRampToValueAtTime(base, t + dur + 1.2);
    }
    function setMuted(v) {
      muted = !!v; store("party_muted", muted); init();
      if (master) { const t = ctx.currentTime; master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(muted ? 0 : 1, t + 0.25); }
    }

    // ----- синтезированные звуки (запасные и те, которых нет в mp3) -----
    function tone({ f = 440, f2 = null, type = "sine", t = 0, dur = 0.3, vol = 0.3, attack = 0.005, pan }) {
      if (!ready()) return;
      const s = ctx.currentTime + t, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, s); if (f2) o.frequency.exponentialRampToValueAtTime(f2, s + dur);
      g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol, s + attack); g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
      o.connect(g); g.connect(out(pan)); o.start(s); o.stop(s + dur + 0.05);
    }
    function noise({ t = 0, dur = 0.2, vol = 0.3, type = "lowpass", freq = 1000, freq2 = null, q = 1, attack = 0.003, pan }) {
      if (!ready()) return;
      const s = ctx.currentTime + t, src = ctx.createBufferSource(); src.buffer = noiseBuf;
      const fl = ctx.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(freq, s);
      if (freq2) fl.frequency.exponentialRampToValueAtTime(freq2, s + dur);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(vol, s + attack); g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
      src.connect(fl); fl.connect(g); g.connect(out(pan)); src.start(s, Math.random()); src.stop(s + dur + 0.05);
    }
    function bell(f, t = 0, vol = 0.15, dur = 1.4) {
      [[1, 1], [2, 0.5], [2.76, 0.35], [5.4, 0.15]].forEach(([m, v]) => tone({ f: f * m, t, dur: dur / Math.sqrt(m), vol: vol * v, attack: 0.002 }));
    }
    const Synth = {
      // запасные варианты, если mp3 не загрузились
      knock0(o) { Synth.knock(o); }, knock1(o) { Synth.knock(o); }, knock2(o) { Synth.knock(o); },
      fwpop() { Synth.pop(); }, crack() { Synth.cookieCrack(); }, dooropen() { Synth.doorMagic(); }, flip() { Synth.swoosh(); },
      tick() { tone({ f: 2400, f2: 1800, dur: 0.03, vol: 0.08, type: "triangle" }); },
      knock(o = {}) { // деревянный «тук»
        noise({ dur: 0.06, vol: 0.55, type: "bandpass", freq: 420, q: 5, pan: o.pan });
        noise({ dur: 0.03, vol: 0.25, type: "bandpass", freq: 1500, q: 3, pan: o.pan });
        tone({ f: 260, f2: 200, dur: 0.07, vol: 0.18, type: "triangle", pan: o.pan });
      },
      tock() { noise({ dur: 0.05, vol: 0.45, type: "bandpass", freq: 480, q: 5 }); tone({ f: 300, f2: 230, dur: 0.06, vol: 0.12, type: "triangle" }); },
      doorMagic() { // волшебное открытие двери: мягкий порыв, колокольчики и бубенцы
        noise({ dur: 1.6, vol: 0.1, type: "bandpass", freq: 300, freq2: 2600, q: 0.6, attack: 0.4 });
        [523, 659, 784, 1046, 1318, 1568, 2093].forEach((f, i) => bell(f, 0.25 + i * 0.09, 0.07, 1.6));
        for (let i = 0; i < 16; i++) noise({ t: 0.6 + i * 0.11, dur: 0.09, vol: 0.05, type: "bandpass", freq: 7200, q: 3 });
      },
      creak() {
        if (!ready()) return; const s = ctx.currentTime, dur = 1.6;
        const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.setValueAtTime(70, s); o.frequency.linearRampToValueAtTime(115, s + 0.8); o.frequency.linearRampToValueAtTime(85, s + dur);
        const lfo = ctx.createOscillator(); lfo.frequency.value = 23; const lg = ctx.createGain(); lg.gain.value = 18; lfo.connect(lg); lg.connect(o.frequency);
        const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 900; bp.Q.value = 6;
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.3, s + 0.15); g.gain.setValueAtTime(0.3, s + dur - 0.3); g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
        o.connect(bp); bp.connect(g); g.connect(sfxBus); o.start(s); lfo.start(s); o.stop(s + dur + 0.05); lfo.stop(s + dur + 0.05);
      },
      hoho() { for (let i = 0; i < 20; i++) noise({ t: i * 0.12, dur: 0.1, vol: 0.06, type: "bandpass", freq: 7000, q: 3 }); [784, 988, 1175, 1568].forEach((f, i) => bell(f, 0.3 + i * 0.18, 0.08, 1.4)); },
      crunch() { noise({ dur: 0.05, vol: 0.35, type: "highpass", freq: 3000 }); noise({ t: 0.04, dur: 0.09, vol: 0.25, type: "bandpass", freq: 5000, q: 2 }); tone({ t: 0.02, f: 2600, f2: 3600, dur: 0.12, vol: 0.06, type: "triangle" }); },
      icicle() { noise({ dur: 0.12, vol: 0.4, type: "highpass", freq: 1800 }); tone({ f: 900, f2: 300, dur: 0.25, vol: 0.15, type: "square" }); },
      coal() { tone({ f: 120, f2: 60, dur: 0.2, vol: 0.4 }); noise({ dur: 0.25, vol: 0.2, type: "lowpass", freq: 400 }); },
      miss() { tone({ f: 500, f2: 420, dur: 0.06, vol: 0.05 }); },
      cookieCrack() { noise({ dur: 0.05, vol: 0.45, type: "highpass", freq: 2500 }); noise({ t: 0.06, dur: 0.05, vol: 0.35, type: "highpass", freq: 3500 }); noise({ t: 0.12, dur: 0.09, vol: 0.3, type: "bandpass", freq: 1800, q: 2 }); },
      slide() { noise({ dur: 0.25, vol: 0.12, type: "bandpass", freq: 1200, freq2: 600, q: 1 }); },
      bump() { tone({ f: 180, f2: 120, dur: 0.06, vol: 0.12 }); },
      match() { noise({ dur: 0.12, vol: 0.35, type: "highpass", freq: 2000 }); noise({ t: 0.08, dur: 0.6, vol: 0.12, type: "bandpass", freq: 600, freq2: 1500, q: 0.7 }); },
      swoosh() { noise({ dur: 0.35, vol: 0.12, type: "bandpass", freq: 600, freq2: 2400, q: 1 }); },
      beep(o = {}) { tone({ f: o.hi ? 1320 : 880, type: "square", dur: o.hi ? 0.45 : 0.18, vol: 0.12 }); },
      launch(o = {}) { tone({ f: 600, f2: 1900, dur: 0.6, vol: 0.05, type: "sine", pan: o.pan }); noise({ dur: 0.55, vol: 0.08, type: "bandpass", freq: 400, freq2: 3000, q: 1.5, pan: o.pan }); },
      boom(o = {}) {
        const k = o.size || 1;
        noise({ dur: 1.0 + k * 0.6, vol: 0.35 + k * 0.2, type: "lowpass", freq: 700 + k * 300, freq2: 110, pan: o.pan });
        tone({ f: 95, f2: 35, dur: 0.5 + k * 0.2, vol: 0.25 + k * 0.15, pan: o.pan });
        for (let i = 0; i < 8 + k * 6; i++) noise({ t: 0.2 + Math.random() * (0.8 + k * 0.5), dur: 0.03, vol: 0.06, type: "highpass", freq: 4000, pan: (o.pan || 0) + (Math.random() - 0.5) * 0.4 });
      },
      squirrel() { for (let i = 0; i < 5; i++) tone({ t: i * 0.09, f: 2400 + Math.random() * 600, f2: 1800, dur: 0.06, vol: 0.1, type: "triangle" }); },
      deer() { for (let i = 0; i < 6; i++) { tone({ t: i * 0.22, f: 220, f2: 140, dur: 0.06, vol: 0.18 }); noise({ t: i * 0.22, dur: 0.05, vol: 0.1, type: "lowpass", freq: 500 }); } for (let i = 0; i < 10; i++) noise({ t: i * 0.13, dur: 0.1, vol: 0.06, type: "bandpass", freq: 7000, q: 3 }); },
      hare() { [0, 0.3, 0.6].forEach((t) => tone({ t, f: 300, f2: 700, dur: 0.15, vol: 0.12, type: "sine" })); },
      bird() { for (let i = 0; i < 3; i++) { tone({ t: i * 0.18, f: 3000, f2: 4200, dur: 0.07, vol: 0.08 }); tone({ t: i * 0.18 + 0.08, f: 4200, f2: 2800, dur: 0.07, vol: 0.07 }); } },
      needles() { for (let i = 0; i < 3; i++) noise({ t: i * 0.03, dur: 0.05, vol: 0.05, type: "highpass", freq: 6000 }); },
      join() { bell(1046, 0, 0.1); bell(1568, 0.1, 0.08); },
      hang() { bell(1400 + Math.random() * 600, 0, 0.1, 0.8); },
      sparkle() { [1046, 1318, 1568, 2093].forEach((f, i) => bell(f, i * 0.07, 0.07, 1)); },
      wish() { this.cookieCrack(); this.sparkle(); },
      fanfare() { [523, 659, 784, 1046].forEach((f, i) => tone({ f, t: i * 0.14, type: "triangle", dur: i === 3 ? 1.2 : 0.3, vol: 0.22 })); },
      good(o = {}) { tone({ f: o.big ? 1046 : 880, f2: o.big ? 1568 : 1320, dur: 0.12, vol: 0.18, type: "triangle" }); },
      pop() { tone({ f: 620, f2: 980, dur: 0.09, vol: 0.18 }); },
    };
    return {
      init, unlock, load, play, playAny, fadeSfx, music, duck, setMuted, Synth, bell, tone, noise,
      get muted() { return muted; }, get ready() { return ready(); },
      s(name, o) { if (pool[name]) return playHtml(name, o || {}); if (!ready()) return; if (bufs[name]) return play(name, o); if (Synth[name]) Synth[name].call(Synth, o || {}); },
      loadHtml,
    };
  })();

  // Кнопка звука: тонкая плоская иконка
  const ICON_ON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/><path d="M15.5 9.2a4 4 0 0 1 0 5.6"/><path d="M18.2 6.6a7.6 7.6 0 0 1 0 10.8"/></svg>';
  const ICON_OFF = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';
  function soundButton(el) {
    const upd = () => { el.innerHTML = Snd.muted ? ICON_OFF : ICON_ON; el.title = Snd.muted ? "Включить звук" : "Выключить звук"; el.classList.toggle("off", Snd.muted); };
    el.addEventListener("click", (e) => { e.stopPropagation(); Snd.unlock(); Snd.setMuted(!Snd.muted); upd(); });
    upd();
  }

  // ---------- Места для гирлянд (зигзаг) и надписей (поля вокруг ёлки) ----------
  function treeEdges(y) {
    if (!treeMask) { const h = 0.47 * Math.min(1, y / TREE_H) + 0.03; return [0.5 - h, 0.5 + h]; }
    const py = Math.min(treeMask.h - 1, Math.max(0, Math.floor((y / TREE_H) * treeMask.h)));
    let l = -1, r = -1;
    for (let x = 0; x < treeMask.w; x++) if (treeMask.d[(py * treeMask.w + x) * 4 + 3] > 40) { if (l < 0) l = x; r = x; }
    return l < 0 ? [0.45, 0.55] : [l / treeMask.w, r / treeMask.w];
  }
  let tracksCache = null;
  function garlandTracks() {
    if (tracksCache) return tracksCache;
    const Y = [[0.16, 0.25], [0.28, 0.37], [0.40, 0.49], [0.52, 0.61], [0.64, 0.72], [0.75, 0.83]];
    const t = Y.map(([a, b], i) => {
      const ea = treeEdges(a), eb = treeEdges(b), ia = (ea[1] - ea[0]) * 0.1, ib = (eb[1] - eb[0]) * 0.1;
      return i % 2 === 0 ? [ea[0] + ia, a, eb[1] - ib, b] : [ea[1] - ia, a, eb[0] + ib, b];
    });
    if (treeMask) tracksCache = t;
    return t;
  }
  const BANNER_SLOTS = [[-0.3, 0.07], [-0.32, 0.3], [-0.34, 0.53], [-0.32, 0.76], [1.3, 0.07], [1.32, 0.3], [1.34, 0.53], [1.32, 0.76]];
  const BANNER_MAX = 0.95; // максимальный размер надписи (доля от ширины поля)
  // Реестр занятых мест: каждая гирлянда и надпись получает своё место, наложений нет
  function slotRegistry() {
    const owner = { garland: new Map(), banner: new Map() };
    const places = (cat) => (cat === "garland" ? garlandTracks().map((t) => [(t[0] + t[2]) / 2, (t[1] + t[3]) / 2]) : BANNER_SLOTS);
    function nearest(cat, x, y, freeOnly) {
      let best = -1, bd = 1e9;
      places(cat).forEach(([px, py], i) => {
        if (freeOnly && owner[cat].has(i)) return;
        const d = Math.hypot((px - x) * (cat === "banner" ? 0.5 : 1), py - y);
        if (d < bd) { bd = d; best = i; }
      });
      return best;
    }
    return {
      free(cat) { return places(cat).map((_, i) => i).filter((i) => !owner[cat].has(i)); },
      nearestFree(cat, x, y) { return nearest(cat, x, y, true); },
      coords(cat, i, row) {
        if (cat === "garland") { const t = garlandTracks()[i]; return { x: t[0], y: t[1], x2: t[2], y2: t[3] }; }
        const [x, y] = BANNER_SLOTS[i]; return { x, y, x2: Math.min(BANNER_MAX, Math.max(0.5, (row && row.x2) || 0.8)) };
      },
      // возвращает строку для показа (с координатами её места)
      take(row) {
        const cat = row.cat;
        if (cat !== "garland") return row;
        const mx = cat === "garland" ? ((row.x + (row.x2 == null ? row.x : row.x2)) / 2) : row.x, my = cat === "garland" ? ((row.y + (row.y2 == null ? row.y : row.y2)) / 2) : row.y;
        let i = nearest(cat, mx, my, false);
        if (!owner[cat].has(i)) { owner[cat].set(i, row.id); return row; } // своё место — показываем как есть
        i = nearest(cat, mx, my, true); // место заняли одновременно — переносим на ближайшее свободное
        if (i < 0) return row;
        owner[cat].set(i, row.id);
        return Object.assign({}, row, this.coords(cat, i, row));
      },
      clear() { owner.garland.clear(); owner.banner.clear(); },
    };
  }

  window.Party = { CFG, ASSETS, makeClient, uuid, store, esc, plural, buzz, STAGE_A, TREE_H, BASE_Y, CATS,
    loadTreeMask, onTree, treeSparkPoints, placeItem, makeItem, layoutStage, WISHES, FW, Snd, soundButton,
    garlandTracks, BANNER_SLOTS, BANNER_MAX, slotRegistry, treeEdges };
})();
