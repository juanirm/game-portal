// Number Dungeon: a deck-building dungeon crawl where every card is powered by a math problem.
(function () {
  "use strict";
  const t = I18N.t;
  const { CARDS, STARTER, PRICE, MONSTERS, BIOMES, CHARMS, HEROES } = NDData;
  const { make, choices, shuffle, R, pickOne } = NDMath;
  const SAVE = "nd-run", PREFS = "nd-prefs";
  const ROWS = 9, COLS = 4;                // map rows before the boss
  const HP_MULT = [0.8, 1, 1.2], DMG_MULT = [0.7, 1, 1.25];
  const DEFAULT_OPS = [["+", "-"], ["+", "-", "*"], ["+", "-", "*", "/"], ["+", "-", "*", "/"]];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function el(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") e.className = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (v === true) e.setAttribute(k, "");
      else if (v !== false && v != null) e.setAttribute(k, v);
    }
    e.append(...kids.flat().filter((k) => k != null && k !== false));
    return e;
  }
  // append() turns null into the text "null", so skip empty slots.
  function put(parent, ...kids) { parent.append(...kids.flat().filter((k) => k != null && k !== false)); }
  function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function store(k, v) {
    try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ }
  }

  // ---- Preferences (kept between adventures) ----
  const prefs = Object.assign({ hero: HEROES[0], level: 1, ops: DEFAULT_OPS[1], mode: "choices", quick: true, monsters: 0, sound: true }, load(PREFS) || {});
  const savePrefs = () => store(PREFS, prefs);

  // ---- Sound: tiny Web Audio blips ----
  let ac;
  function audio() {
    if (!prefs.sound) return null;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === "suspended") ac.resume();
      return ac;
    } catch (e) { return null; }
  }
  function tone(f, d, type = "sine", v = 0.12, f2 = 0, delay = 0) {
    const c = audio(); if (!c) return;
    const t0 = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + d);
    g.gain.setValueAtTime(v, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + d);
    o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + d + 0.02);
  }
  function noise(d, v = 0.2) {
    const c = audio(); if (!c) return;
    const buf = c.createBuffer(1, c.sampleRate * d, c.sampleRate), data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = "lowpass"; f.frequency.value = 1200; g.gain.value = v;
    s.buffer = buf; s.connect(f); f.connect(g); g.connect(c.destination); s.start();
  }
  const sfx = {
    hit() { noise(0.15, 0.3); tone(170, 0.15, "square", 0.06, 60); },
    hurt() { noise(0.2, 0.25); tone(120, 0.25, "sawtooth", 0.07, 50); },
    block() { tone(520, 0.12, "triangle", 0.12, 800); },
    right() { tone(660, 0.1, "sine", 0.14); tone(990, 0.16, "sine", 0.14, 0, 0.08); },
    quick() { tone(1200, 0.08, "square", 0.05, 2400); tone(1600, 0.1, "square", 0.05, 3200, 0.07); },
    wrong() { tone(220, 0.28, "sawtooth", 0.07, 150); },
    coin() { tone(988, 0.07, "square", 0.05); tone(1319, 0.2, "square", 0.05, 0, 0.07); },
    heal() { tone(523, 0.25, "sine", 0.12, 1046); },
    card() { tone(900, 0.04, "triangle", 0.06); },
    win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, "triangle", 0.13, 0, i * 0.12)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, "triangle", 0.1, 0, i * 0.22)); },
  };

  // ---- Page frame ----
  const main = el("main", { class: "nd" });
  const rulesBody = el("div", { class: "rules" });
  const rulesDialog = el("dialog", { "aria-label": t("howToPlay") },
    el("div", { class: "dialog-head" }, el("h2", {}, t("howToPlay")),
      el("button", { class: "icon-btn", "aria-label": t("close"), onclick: () => rulesDialog.close() }, "✕")),
    rulesBody);
  const deckBody = el("div", { class: "rules nd-cards" });
  const deckHead = el("h2", {});
  const deckDialog = el("dialog", { class: "wide" },
    el("div", { class: "dialog-head" }, deckHead,
      el("button", { class: "icon-btn", "aria-label": t("close"), onclick: () => deckDialog.close() }, "✕")),
    deckBody);
  for (const d of [rulesDialog, deckDialog]) d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  const soundBtn = el("button", { class: "btn", title: t("ndSound"), "aria-label": t("ndSound"), onclick: () => {
    prefs.sound = !prefs.sound; savePrefs(); soundBtn.textContent = prefs.sound ? "🔊" : "🔇"; if (prefs.sound) sfx.card();
  } }, prefs.sound ? "🔊" : "🔇");

  document.body.append(
    el("header", { class: "topbar" },
      el("a", { href: "../../" }, t("allGames")),
      el("h1", {}, "🗝️ " + t("ndTitle")),
      el("div", { class: "topbar-right" }, I18N.selector(), soundBtn,
        el("button", { class: "btn", onclick: openRules }, "📖 " + t("howToPlay")))),
    main, rulesDialog, deckDialog);
  document.title = t("ndTitle") + " · " + t("portalTitle");

  // ---- Tooltips: hover or focus on desktop, tap on touch screens ----
  const tip = el("div", { class: "nd-tip", role: "tooltip", hidden: true });
  document.body.append(tip);
  let tipFor = null, tipTimer = 0;
  function showTip(target) {
    tipFor = target;
    tip.textContent = target.dataset.tip;
    tip.hidden = false;
    const r = target.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    let x = r.left + r.width / 2 - w / 2, y = r.top - h - 8;
    if (y < 4) y = r.bottom + 8;
    x = clamp(x, 6, window.innerWidth - w - 6);
    tip.style.left = x + "px"; tip.style.top = y + "px";
  }
  function hideTip() { tip.hidden = true; tipFor = null; }
  const tipTarget = (e) => e.target.closest && e.target.closest("[data-tip]");
  document.addEventListener("pointerover", (e) => { if (e.pointerType === "mouse") { const t = tipTarget(e); if (t) showTip(t); } });
  document.addEventListener("pointerout", (e) => { if (e.pointerType === "mouse" && tipFor && !tipFor.contains(e.relatedTarget)) hideTip(); });
  document.addEventListener("focusin", (e) => { const t = tipTarget(e); if (t) showTip(t); else hideTip(); });
  document.addEventListener("focusout", hideTip);
  document.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse") return;
    const t = tipTarget(e);
    clearTimeout(tipTimer);
    if (t) { showTip(t); tipTimer = setTimeout(hideTip, 2500); } else hideTip();
  });
  window.addEventListener("scroll", hideTip, { passive: true });

  let rulesLoaded = false;
  async function openRules() {
    rulesDialog.showModal();
    if (rulesLoaded) return;
    rulesBody.textContent = t("loading");
    try { rulesBody.innerHTML = await I18N.fetchLocalized("rules.html"); rulesLoaded = true; }
    catch (e) { rulesBody.textContent = t("rulesError"); }
  }

  // ---- The adventure ----
  let run = load(SAVE);
  if (!run || run.v !== 1) run = null;
  let screen = "title", room = null, combat = null;

  function newRun() {
    run = {
      v: 1, hero: prefs.hero, hp: 80, maxHp: 80, gold: 60,
      deck: STARTER.map((id) => ({ id, up: false })), charms: [],
      map: genMap(), pos: null, path: [],
      stats: { right: 0, total: 0, quick: 0, streak: 0, best: 0, byOp: {}, missed: [] },
    };
    go("map");
  }
  const has = (charm) => run.charms.includes(charm);
  const floorNo = () => (run.pos ? run.pos.r + 1 : 0);
  const biomeOf = (r) => BIOMES.find((b) => r >= b.rows[0] && r <= b.rows[1]) || BIOMES[0];

  function go(s, r = null) {
    screen = s; room = r;
    if (s === "map") store(SAVE, run);
    render();
    window.scrollTo({ top: 0 });
  }

  // ---- Map: paths of rooms from the entrance down to the boss ----
  function genMap() {
    const nodes = {}, key = (r, c) => r + "," + c;
    const starts = shuffle([0, 1, 2, 3]).slice(0, 3).concat([R(0, COLS - 1)]);
    for (const s of starts) {
      let c = s;
      for (let r = 0; r < ROWS; r++) {
        const n = nodes[key(r, c)] = nodes[key(r, c)] || { r, c, next: [] };
        if (r === ROWS - 1) break;
        let nc = clamp(c + R(-1, 1), 0, COLS - 1);
        // No crossing lines: don't go diagonal past a neighbour going the other way.
        const side = nodes[key(r, nc)];
        if (nc !== c && side && side.next.includes(c)) nc = c;
        if (!n.next.includes(nc)) n.next.push(nc);
        c = nc;
      }
    }
    const list = Object.values(nodes);
    for (const n of list) n.type = roomType(n.r);
    // Not two campfires or shops in a row on the same path.
    for (const n of list) for (const nc of n.next) {
      const m = nodes[key(n.r + 1, nc)];
      if (m.r !== ROWS - 1 && m.type === n.type && (m.type === "rest" || m.type === "shop")) m.type = "fight";
    }
    return list;
  }
  function roomType(r) {
    if (r === 0 || r === 1) return "fight";
    if (r === 4) return "treasure";
    if (r === ROWS - 1) return "rest";
    const x = Math.random();
    if (r >= 3 && x < 0.16) return "elite";
    if (x < 0.30) return "rest";
    if (x < 0.43) return "shop";
    if (x < 0.62) return "event";
    return "fight";
  }
  function reachable() {
    if (!run.pos) return run.map.filter((n) => n.r === 0);
    if (run.pos.r === ROWS) return [];
    if (run.pos.r === ROWS - 1) return [{ r: ROWS, c: 1.5, type: "boss" }];
    const cur = run.map.find((n) => n.r === run.pos.r && n.c === run.pos.c);
    return run.map.filter((n) => n.r === run.pos.r + 1 && cur.next.includes(n.c));
  }
  // Background decorations for each battlefield.
  const SCENERY = {
    forest: ["🌲", "🌳", "🍄", "🌿", "🌲", "🦋"],
    ice: ["🏔️", "🧊", "❄️", "🧊", "❄️", "🏔️"],
    lava: ["🌋", "🔥", "🪨", "🔥", "🌋", "🪨"],
    castle: ["🏰", "🕯️", "👑", "🕯️", "🚩", "🕯️"],
  };
  const ROOM_ART = { fight: "👹", elite: "💀", rest: "🔥", shop: "🛒", event: "❓", treasure: "🎁", boss: "👾" };

  function enterRoom(n) {
    run.pos = { r: n.r, c: n.c };
    run.path.push(n.r + "," + n.c);
    sfx.card();
    const biome = biomeOf(n.r);
    if (n.type === "fight") startCombat(pickOne(biome.fights), "fight");
    else if (n.type === "elite") startCombat(pickOne(biome.elites.length ? biome.elites : BIOMES[1].elites), "elite");
    else if (n.type === "boss") startCombat(biome.fights[0], "boss");
    else if (n.type === "rest") go("rest", { done: false });
    else if (n.type === "shop") go("shop", makeShop());
    else if (n.type === "treasure") go("treasure", { charm: randomCharm() });
    else go("event", { kind: pickOne(["riddle", "well", "lock", "fountain"]), done: false });
  }

  // ---- Cards ----
  function fxOf(c) {
    const d = CARDS[c.id], fx = Object.assign({}, d.fx);
    if (c.up) for (const [k, v] of Object.entries(d.up)) fx[k] = (fx[k] || 0) + v;
    return fx;
  }
  function cardName(c) { return t("ndCards")[c.id] + (c.up ? "+" : ""); }
  // In a fight, attack numbers include the hero's strength and weakness.
  function cardText(c, hero = null) {
    const fx = fxOf(c), F = t("ndFx"), parts = [];
    if (hero && fx.dmg) fx.dmg = Math.max(0, Math.floor((fx.dmg + hero.str) * (hero.weak ? 0.75 : 1)));
    if (fx.answer) parts.push(F.answer(fx.answer));
    if (fx.dmg) parts.push(F.dmg(fx.dmg, fx.hits || 1, fx.all));
    if (fx.block) parts.push(F.block(fx.block));
    if (fx.vuln) parts.push(F.vuln(fx.vuln));
    if (fx.weak) parts.push(F.weak(fx.weak));
    if (fx.poison) parts.push(F.poison(fx.poison, fx.all && !fx.dmg));
    for (const k of ["str", "energy", "draw", "heal", "thorns", "plating"]) if (fx[k]) parts.push(F[k](fx[k]));
    if (fx.exhaust) parts.push(F.exhaust);
    return parts.join(" ");
  }
  function cardEl(c, attrs = {}, hero = null) {
    const d = CARDS[c.id];
    return el("button", Object.assign({ class: `ndcard ${d.type}${c.up ? " up" : ""}`, type: "button" }, attrs),
      el("span", { class: "cost", "data-tip": t("ndEnergy") }, String(d.cost)),
      el("span", { class: "art", "aria-hidden": "true" }, d.art),
      el("span", { class: "name" }, cardName(c)),
      el("span", { class: "type" }, t("ndTypes")[d.type]),
      el("span", { class: "desc" }, cardText(c, hero)));
  }
  function randomCards(n, rareBoost = 0) {
    const pool = Object.keys(CARDS).filter((id) => CARDS[id].rarity !== "start");
    const out = [];
    while (out.length < n) {
      const x = Math.random();
      const rarity = x < 0.08 + rareBoost ? "rare" : x < 0.4 + rareBoost ? "uncommon" : "common";
      const id = pickOne(pool.filter((p) => CARDS[p].rarity === rarity));
      if (!out.some((o) => o.id === id)) out.push({ id, up: false });
    }
    return out;
  }
  function randomCharm() {
    const left = Object.keys(CHARMS).filter((c) => !has(c));
    return left.length ? pickOne(left) : null;
  }
  function gainCharm(id) {
    run.charms.push(id);
    if (id === "heart") { run.maxHp += 12; run.hp += 12; }
    sfx.coin();
  }
  function charmEl(id) {
    const [name, text] = t("ndCharmText")[id];
    return el("div", { class: "charm-card" }, el("span", { class: "art" }, CHARMS[id].art),
      el("div", {}, el("strong", {}, name), el("p", {}, text)));
  }
  function showDeck(cards = run.deck, title = t("ndDeckTitle", run.deck.length)) {
    deckHead.textContent = title;
    deckBody.replaceChildren(...[...cards].sort((a, b) => a.id.localeCompare(b.id)).map((c) => cardEl(c, { tabindex: -1 })));
    deckDialog.showModal();
  }

  // ---- Math problems ----
  const tierOf = (cost) => clamp(cost, 1, 3);
  function record(p, ok, quick) {
    const s = run.stats;
    s.total++;
    const b = s.byOp[p.op] = s.byOp[p.op] || { r: 0, t: 0 };
    b.t++;
    if (ok) {
      s.right++; b.r++; s.streak++; s.best = Math.max(s.best, s.streak);
      if (quick) s.quick++;
    } else {
      s.streak = 0;
      if (!s.missed.includes(p.full)) { s.missed.push(p.full); if (s.missed.length > 12) s.missed.shift(); }
    }
  }
  // Speed bonus: answering inside the critical window (p.critSeconds, a fixed few seconds at the
  // start of the bar) is a critical hit; after that the
  // power slides from 100% down to SLOW_MIN when the bar runs out.
  const SLOW_MIN = 0.6;
  function powerAt(frac, CRIT) {
    if (!prefs.quick) return 1;
    if (frac <= CRIT) return has("ruler") ? 2 : 1.5;
    return Math.max(SLOW_MIN, 1 - (1 - SLOW_MIN) * Math.min(1, (frac - CRIT) / (1 - CRIT)));
  }
  // Shows a problem over the page; resolves with { ok, crit, power } or null if the player backed out.
  function ask(p, { title = "", art = "", cancel = false } = {}) {
    return new Promise((resolve) => {
      const started = performance.now();
      let typed = "", answered = false;
      const display = el("div", { class: "typed", "aria-live": "polite" }, "?");
      const CRIT = p.critSeconds / p.seconds;
      const fill = el("span", { class: "fill" }), powerLabel = el("span", { class: "power" }, "");
      const bar = el("div", { class: "quick-bar", "aria-hidden": "true" }, fill,
        el("span", { class: "crit-zone", style: `width:${CRIT * 100}%` }, "⚡"), powerLabel);
      let raf = 0;
      const frac = () => (performance.now() - started) / 1000 / p.seconds;
      function tick() {
        const f = Math.min(1, frac()), pw = powerAt(f, CRIT);
        fill.style.width = (1 - f) * 100 + "%";
        bar.classList.toggle("crit", f <= CRIT);
        powerLabel.textContent = (f <= CRIT ? "⚡ " : "") + Math.round(pw * 100) + "%";
        if (!answered && f < 1) raf = requestAnimationFrame(tick);
      }
      const msg = el("p", { class: "ask-msg", "aria-live": "assertive" }, t("ndSolve"));
      // Answer modes: "choices" (tap one of 4), "keypad" (type it) or "both".
      const useChoices = prefs.mode !== "keypad", useKeypad = prefs.mode !== "choices";
      const answerBox = el("div", { class: "answers mode-" + prefs.mode });
      if (useChoices) {
        answerBox.append(el("div", { class: "choices" }, choices(p).map((n, i) =>
          el("button", { class: "choice", type: "button", "data-key": String(i + 1), onclick: (e) => submit(n, e.currentTarget) }, fmt(n)))));
      }
      if (useKeypad) {
        const key = (label, fn, cls = "") => el("button", { class: "key " + cls, type: "button", onclick: fn }, label);
        const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => key(String(n), () => type(String(n))));
        keys.push(key("⌫", () => type("back"), "muted"), key("0", () => type("0")), key("✔", () => enter(), "go"));
        answerBox.append(el("div", { class: "typing" }, display, el("div", { class: "keypad" }, keys),
          prefs.level >= 3 ? el("div", { class: "buttons" }, key("−", () => type("-"), "muted wide")) : null));
      }
      const panel = el("div", { class: "ask", role: "dialog", "aria-modal": "true", "aria-label": t("ndSolve") },
        el("div", { class: "ask-head" }, el("span", { class: "ask-art" }, art), el("strong", {}, title),
          cancel ? el("button", { class: "btn small", type: "button", onclick: () => close(null) }, t("ndBack")) : null),
        prefs.quick ? bar : null,
        el("div", { class: "problem" }, p.text.replace(/-(\d)/g, "−$1").replace(/\?/, "□"), p.text.includes("?") ? "" : " = ?"),
        answerBox, msg);
      const overlay = el("div", { class: "overlay" }, panel);
      document.body.append(overlay);
      if (prefs.quick) tick();
      const first = panel.querySelector(".choice, .key");
      if (first) first.focus({ preventScroll: true });

      function fmt(n) { return String(n).replace("-", "−"); }
      function type(k) {
        if (answered) return;
        if (k === "back") typed = typed.slice(0, -1);
        else if (k === "-") typed = typed.startsWith("-") ? typed.slice(1) : "-" + typed;
        else if (typed.replace("-", "").length < 6) typed += k;
        display.textContent = typed ? fmt(typed) : "?";
        sfx.card();
      }
      function enter() { if (typed && typed !== "-") submit(Number(typed)); }
      function submit(n, btn) {
        if (answered) return;
        answered = true;
        panel.querySelector(".ask-head .btn")?.remove();
        cancelAnimationFrame(raf);
        const f = frac(), ok = n === p.answer, crit = ok && prefs.quick && f <= CRIT, power = ok ? powerAt(f, CRIT) : 0.5;
        record(p, ok, crit);
        panel.querySelectorAll(".choice").forEach((b) => {
          if (Number(b.textContent.replace("−", "-")) === p.answer) b.classList.add("right");
        });
        if (btn && !ok) btn.classList.add("wrong");
        display.classList.add(ok ? "right" : "wrong");
        panel.classList.add(ok ? "good" : "bad");
        if (ok) {
          (crit ? sfx.quick : sfx.right)();
          msg.textContent = pickOne(t("ndRight")) + (crit ? " " + t("ndQuickHit", Math.round(power * 100)) : power < 1 ? " " + t("ndPower", Math.round(power * 100)) : "");
          setTimeout(() => close({ ok, crit, power }), crit ? 900 : 800);
        } else {
          sfx.wrong();
          msg.textContent = t("ndWrong", p.full);
          panel.append(el("div", { class: "buttons" }, el("button", { class: "btn primary big", type: "button", onclick: () => close({ ok, crit, power }) }, t("ndOk"))));
          panel.querySelector(".btn.primary").focus();
        }
      }
      function onKey(e) {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (answered) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); panel.querySelector(".btn.primary")?.click(); } return; }
        if (e.key === "Escape" && cancel) { e.preventDefault(); close(null); return; }
        if (!useKeypad) {
          const b = panel.querySelector(`.choice[data-key="${e.key}"]`);
          if (b) { e.preventDefault(); b.click(); }
          return;
        }
        if (/^[0-9]$/.test(e.key)) { e.preventDefault(); type(e.key); }
        else if (e.key === "Backspace") { e.preventDefault(); type("back"); }
        else if (e.key === "-" && prefs.level >= 3) { e.preventDefault(); type("-"); }
        else if (e.key === "Enter") { e.preventDefault(); enter(); }
      }
      document.addEventListener("keydown", onKey, true);
      function close(v) {
        answered = true; cancelAnimationFrame(raf);
        document.removeEventListener("keydown", onKey, true);
        overlay.remove();
        resolve(v);
      }
    });
  }
  const problem = (tier) => make(prefs.level, tier, prefs.ops);

  // ---- Combat ----
  function startCombat(ids, kind) {
    const enemies = ids.map((id, i) => {
      const m = MONSTERS[id], hp = Math.round(R(m.hp[0], m.hp[1]) * HP_MULT[prefs.monsters]);
      return { id, art: m.art, hp, maxHp: hp, block: 0, str: 0, weak: 0, vuln: 0, poison: 0, step: i, last: [], intent: null };
    });
    const cards = run.deck.map((c, i) => ({ id: c.id, up: c.up, k: i }));
    combat = {
      kind, enemies, biome: biomeOf(run.pos ? run.pos.r : 0).id, target: 0, turn: 1, energy: 3 + (has("battery") ? 1 : 0), maxEnergy: 3,
      hero: { block: has("book") ? 8 : 0, str: has("pencil") ? 1 : 0, weak: 0, vuln: 0, poison: 0, thorns: 0, plating: 0 },
      draw: shuffle(cards), hand: [], discard: [], gone: [], busy: false, owlUsed: false, msg: t("ndTapCard"),
    };
    enemies.forEach(chooseIntent);
    drawCards(5 + (has("magnet") ? 2 : 0));
    go("combat");
  }
  function chooseIntent(e) {
    const m = MONSTERS[e.id];
    let i;
    if (m.order === "cycle") i = e.step++ % m.moves.length;
    else {
      do i = R(0, m.moves.length - 1); while (e.last.length >= 2 && e.last.slice(-2).every((x) => x === i));
      e.last.push(i);
    }
    e.intent = m.moves[i];
  }
  function drawCards(n) {
    for (let i = 0; i < n && combat.hand.length < 10; i++) {
      if (!combat.draw.length) { combat.draw = shuffle(combat.discard); combat.discard = []; }
      if (!combat.draw.length) break;
      combat.hand.push(combat.draw.pop());
    }
  }
  const alive = () => combat.enemies.filter((e) => e.hp > 0);
  function heroHit(base, e) {
    let n = base + combat.hero.str;
    if (combat.hero.weak) n *= 0.75;
    if (e.vuln) n *= 1.5;
    return Math.max(0, Math.floor(n));
  }
  function monsterHit(e, base) {
    let n = (base + e.str) * DMG_MULT[prefs.monsters];
    if (e.weak) n *= 0.75;
    if (combat.hero.vuln) n *= 1.5;
    return Math.max(0, Math.floor(n));
  }
  // Applies damage through block. who: "hero" or an enemy object. Returns damage to health.
  function damage(who, n) {
    const tgt = who === "hero" ? combat.hero : who;
    const blocked = Math.min(tgt.block, n);
    tgt.block -= blocked;
    const hurt = n - blocked;
    if (who === "hero") run.hp = Math.max(0, run.hp - hurt); else who.hp = Math.max(0, who.hp - hurt);
    return { hurt, blocked };
  }

  // Visual effects queued until the next render.
  let fxQueue = [];
  const pop = (who, text, cls = "") => fxQueue.push({ who, text, cls });
  function flushFx() {
    for (const f of fxQueue) {
      const target = main.querySelector(`[data-who="${f.who}"]`);
      if (!target) continue;
      if (f.cls === "shake" || f.cls === "lunge") { target.classList.add(f.cls); continue; }
      const s = el("span", { class: "float " + f.cls }, f.text);
      s.style.left = 30 + Math.random() * 40 + "%";
      target.append(s);
      setTimeout(() => s.remove(), 1300);
    }
    fxQueue = [];
  }
  const whoId = (e) => "e" + combat.enemies.indexOf(e);

  async function playCard(i) {
    if (combat.busy) return;
    const c = combat.hand[i], d = CARDS[c.id];
    if (d.cost > combat.energy) {
      combat.msg = t("ndNoEnergy"); sfx.wrong(); render();
      main.querySelectorAll(".hand .ndcard")[i]?.classList.add("shake");
      return;
    }
    if (!alive()[0]) return;
    if (!(combat.enemies[combat.target]?.hp > 0)) combat.target = combat.enemies.indexOf(alive()[0]);
    combat.busy = true;
    sfx.card();
    const p = problem(tierOf(d.cost));
    const res = await ask(p, { title: cardName(c), art: d.art, cancel: true });
    combat.busy = false;
    if (!res) return render();
    // Pay, then resolve.
    combat.energy -= d.cost;
    combat.hand.splice(combat.hand.indexOf(c), 1);
    const fx = fxOf(c);
    if (d.type === "power" || fx.exhaust) combat.gone.push(c); else combat.discard.push(c);

    // Right: power from the speed bar (100% when the bonus is off). Wrong: half power.
    let mult = res.power, missed = !res.ok;
    if (missed && has("owl") && !combat.owlUsed) { combat.owlUsed = true; mult = 1; missed = false; combat.msg = t("ndOwlSave"); }
    else if (missed) combat.msg = t("ndWrong", p.full);
    else if (res.crit) combat.msg = t("ndQuickHit", Math.round(mult * 100));
    else if (mult < 1) combat.msg = t("ndPower", Math.round(mult * 100)) + " " + t("ndStreak", run.stats.streak);
    else combat.msg = t("ndStreak", run.stats.streak);
    const scale = (n) => (mult === 1 ? n : mult < 1 ? Math.floor(n * mult) : Math.ceil(n * mult));
    const half = (n) => (missed ? Math.floor(n / 2) : n);
    const target = combat.enemies[combat.target];
    const targets = fx.all ? alive() : [target];

    if (fx.dmg || fx.answer) {
      const base = fx.answer ? Math.min(Math.abs(p.answer), fx.answer) : fx.dmg;
      pop("hero", "", "lunge");
      for (let h = 0; h < (fx.hits || 1); h++) for (const e of targets) {
        if (e.hp <= 0) continue;
        const r = damage(e, heroHit(scale(base), e));
        pop(whoId(e), r.hurt ? "−" + r.hurt : "🛡️", "dmg"); pop(whoId(e), "", "shake");
      }
      sfx.hit();
    }
    if (fx.block) { const n = scale(fx.block); combat.hero.block += n; pop("hero", "+" + n + " 🛡️", "blk"); sfx.block(); }
    for (const e of targets) {
      if (fx.vuln && half(fx.vuln)) { e.vuln += half(fx.vuln); pop(whoId(e), "💔", "st"); }
      if (fx.weak && half(fx.weak)) { e.weak += half(fx.weak); pop(whoId(e), "🥀", "st"); }
      if (fx.poison && scale(fx.poison) && e.hp > 0) { e.poison += scale(fx.poison); pop(whoId(e), "☠️ " + scale(fx.poison), "st"); }
    }
    for (const k of ["str", "thorns", "plating"]) if (fx[k] && half(fx[k])) { combat.hero[k] += half(fx[k]); pop("hero", "✨", "st"); }
    if (fx.heal) { const n = scale(fx.heal); run.hp = Math.min(run.maxHp, run.hp + n); pop("hero", "+" + n + " ❤️", "heal"); sfx.heal(); }
    if (fx.energy) combat.energy += half(fx.energy);
    if (fx.draw) drawCards(half(fx.draw));
    if (res.ok && has("clover") && run.stats.streak > 0 && run.stats.streak % 5 === 0) { combat.energy++; pop("hero", "🍀 +1⚡", "heal"); }
    render();
    await afterAction();
  }

  async function afterAction() {
    if (!alive().length) { combat.busy = true; await sleep(700); return winCombat(); }
    if (run.hp <= 0) { combat.busy = true; await sleep(800); return lose(); }
  }

  async function endTurn() {
    if (combat.busy) return;
    combat.busy = true;
    const h = combat.hero;
    combat.discard.push(...combat.hand); combat.hand = [];
    if (h.plating) { h.block += h.plating; pop("hero", "+" + h.plating + " 🛡️", "blk"); }
    if (h.weak) h.weak--;
    if (h.vuln) h.vuln--;
    combat.msg = t("ndMonsterTurn");
    render();
    await sleep(450);
    for (const e of combat.enemies) {
      if (e.hp <= 0) continue;
      if (e.poison) { damage(e, 0); e.hp = Math.max(0, e.hp - e.poison); pop(whoId(e), "☠️ −" + e.poison, "dmg"); e.poison--; }
      if (e.hp <= 0) { render(); await sleep(400); continue; }
      e.block = 0;
      const m = e.intent;
      if (m.atk) {
        for (let k = 0; k < (m.hits || 1); k++) {
          const r = damage("hero", monsterHit(e, m.atk));
          pop("hero", r.hurt ? "−" + r.hurt : "🛡️", "dmg"); pop("hero", "", "shake"); pop(whoId(e), "", "lunge");
          r.hurt ? sfx.hurt() : sfx.block();
          if (h.thorns) { damage(e, h.thorns); pop(whoId(e), "🌵 −" + h.thorns, "dmg"); }
          if (run.hp <= 0) break;
          if (m.hits > 1) { render(); await sleep(260); }
        }
      }
      if (m.block) { e.block += Math.round(m.block * HP_MULT[prefs.monsters]); pop(whoId(e), "🛡️", "st"); }
      if (m.str) { e.str += m.str; pop(whoId(e), "💪", "st"); }
      if (m.weak) { h.weak += m.weak; pop("hero", "🥀", "st"); }
      if (m.vuln) { h.vuln += m.vuln; pop("hero", "💔", "st"); }
      if (m.poison) { h.poison += m.poison; pop("hero", "☠️", "st"); }
      if (e.weak) e.weak--;
      if (e.vuln) e.vuln--;
      chooseIntent(e);
      render();
      if (run.hp <= 0) { await sleep(700); return lose(); }
      await sleep(550);
    }
    if (!alive().length) { await sleep(400); return winCombat(); }
    // Back to the hero.
    h.block = 0;
    if (h.poison) { run.hp = Math.max(0, run.hp - h.poison); pop("hero", "☠️ −" + h.poison, "dmg"); h.poison--; if (run.hp <= 0) { render(); await sleep(700); return lose(); } }
    combat.turn++;
    combat.energy = combat.maxEnergy;
    drawCards(5);
    combat.busy = false;
    combat.msg = t("ndTapCard");
    render();
  }

  function winCombat() {
    const kind = combat.kind;
    combat = null;
    if (kind === "boss") return finish(true);
    sfx.win();
    const reward = { gold: Math.round((kind === "elite" ? R(28, 38) : R(12, 20)) * (has("piggy") ? 1.5 : 1)), heal: 0, charm: null };
    run.gold += reward.gold;
    if (has("apple")) { reward.heal = Math.min(4, run.maxHp - run.hp); run.hp += reward.heal; }
    if (kind === "elite") { reward.charm = randomCharm(); if (reward.charm) gainCharm(reward.charm); }
    reward.cards = randomCards(3, kind === "elite" ? 0.15 : 0);
    go("reward", reward);
  }
  function lose() { sfx.lose(); finish(false); }
  function finish(won) {
    combat = null;
    if (won) sfx.win();
    store(SAVE, null);
    go("end", { won, floor: floorNo() || 1 });
  }

  // ---- Rendering ----
  function hud() {
    return el("div", { class: "hud" },
      el("span", { class: "hero-mini" }, run.hero),
      el("span", { class: "pill hp", "data-tip": t("ndHp") }, `❤️ ${run.hp}/${run.maxHp}`),
      el("span", { class: "pill", "data-tip": t("ndGold") }, `💰 ${run.gold}`),
      run.pos ? el("span", { class: "pill" }, biomeOf(run.pos.r).art + " " + t("ndBiomes")[biomeOf(run.pos.r).id] +
        (run.pos.r >= ROWS ? "" : " · " + t("ndFloor", floorNo()))) : null,
      el("span", { class: "charms" }, run.charms.map((c) => {
        const [name, text] = t("ndCharmText")[c];
        return el("span", { class: "charm", "data-tip": `${name}: ${text}`, tabindex: 0 }, CHARMS[c].art);
      })),
      el("button", { class: "btn small", onclick: () => showDeck() }, `🃏 ${t("ndDeck")} ${run.deck.length}`));
  }
  function bar(v, max, cls = "") {
    return el("div", { class: "bar " + cls }, el("span", { style: `width:${(100 * v / max).toFixed(1)}%` }), el("em", {}, `${v}/${max}`));
  }
  function statuses(s) {
    const S = t("ndStatus"), icons = { block: "🛡️", str: "💪", weak: "🥀", vuln: "💔", poison: "☠️", thorns: "🌵", plating: "🐢" };
    return el("div", { class: "statuses" }, Object.keys(icons).filter((k) => s[k]).map((k) =>
      el("span", { class: "status " + k, "data-tip": S[k], tabindex: 0 }, icons[k] + " " + s[k])));
  }

  function render() {
    hideTip();
    main.replaceChildren();
    main.className = "nd screen-" + screen;
    ({ title: renderTitle, map: renderMap, combat: renderCombat, reward: renderReward, rest: renderRest,
       shop: renderShop, event: renderEvent, treasure: renderTreasure, end: renderEnd })[screen]();
    flushFx();
  }

  function renderTitle() {
    const opt = (name, value, label, checked, onchange, type = "radio") =>
      el("label", { class: "opt" }, el("input", { type, name, value, checked, onchange }), el("span", {}, label));
    const heroes = el("div", { class: "heroes", role: "radiogroup", "aria-label": t("ndHero") }, HEROES.map((h) =>
      el("button", { class: "hero-pick", type: "button", role: "radio", "aria-checked": String(prefs.hero === h),
        onclick: () => { prefs.hero = h; savePrefs(); sfx.card(); render(); } }, h)));
    const levels = el("div", { class: "opts" }, t("ndLevels").map((label, i) => opt("level", i, label, prefs.level === i, () => {
      prefs.level = i; prefs.ops = DEFAULT_OPS[i].slice(); prefs.mode = i <= 1 ? "choices" : "keypad"; prefs.monsters = i <= 1 ? 0 : 1; savePrefs(); render();
    })));
    const ops = el("div", { class: "opts row" }, ["+", "-", "*", "/"].map((o) => opt("ops", o, t("ndOpNames")[o], prefs.ops.includes(o), (e) => {
      const set = new Set(prefs.ops);
      if (e.target.checked) set.add(o); else set.delete(o);
      if (!set.size) { e.target.checked = true; return; }
      prefs.ops = ["+", "-", "*", "/"].filter((x) => set.has(x)); savePrefs();
    }, "checkbox")));
    const mode = el("div", { class: "opts row" },
      opt("mode", "choices", t("ndChoices"), prefs.mode === "choices", () => { prefs.mode = "choices"; savePrefs(); }),
      opt("mode", "keypad", t("ndKeypad"), prefs.mode === "keypad", () => { prefs.mode = "keypad"; savePrefs(); }),
      opt("mode", "both", t("ndBoth"), prefs.mode === "both", () => { prefs.mode = "both"; savePrefs(); }));
    const monsters = el("div", { class: "opts row" }, t("ndMonsterLv").map((label, i) =>
      opt("monsters", i, label, prefs.monsters === i, () => { prefs.monsters = i; savePrefs(); })));
    const quick = el("div", { class: "opts row" }, opt("quick", "1", t("ndQuickOpt"), prefs.quick, (e) => { prefs.quick = e.target.checked; savePrefs(); }, "checkbox"));

    put(main, 
      el("section", { class: "title-card" },
        el("div", { class: "title-art", "aria-hidden": "true" }, "🗝️🏰👾"),
        el("h2", {}, t("ndTitle")),
        el("p", { class: "intro" }, t("ndIntro")),
        el("div", { class: "buttons" },
          run ? el("button", { class: "btn primary big", onclick: () => go("map") }, t("ndContinue")) : null,
          el("button", { class: run ? "btn big" : "btn primary big", onclick: () => {
            if (run && !confirm(t("ndGiveUpSure"))) return;
            newRun();
          } }, t("ndNew")))),
      el("section", { class: "panel setup" },
        el("h2", {}, t("ndSetup")),
        el("h3", {}, t("ndHero")), heroes,
        el("h3", {}, t("ndLevel")), levels,
        el("h3", {}, t("ndOps")), ops,
        el("h3", {}, t("ndAnswer")), mode, quick,
        el("h3", {}, t("ndMonsters")), monsters));
  }

  function renderMap() {
    const can = reachable();
    const canKey = new Set(can.map((n) => n.r + "," + n.c));
    const visited = new Set(run.path);
    const W = COLS * 100, H = (ROWS + 1) * 100;
    const pos = (n) => [(n.c + 0.5) * 100, (n.r + 0.5) * 100];
    const lines = [];
    for (const n of run.map) {
      const targets = n.r === ROWS - 1 ? [{ r: ROWS, c: 1.5 }] : n.next.map((c) => ({ r: n.r + 1, c }));
      for (const m of targets) {
        const [x1, y1] = pos(n), [x2, y2] = pos(m);
        const walked = visited.has(n.r + "," + n.c) && (visited.has(m.r + "," + m.c));
        lines.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${walked ? "walked" : ""}"/>`);
      }
    }
    const svg = el("div", { class: "map-lines" });
    svg.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${lines.join("")}</svg>`;
    const boss = { r: ROWS, c: 1.5, type: "boss" };
    const nodes = [...run.map, boss].map((n) => {
      const k = n.r + "," + n.c, open = canKey.has(k), cur = run.pos && run.pos.r === n.r && run.pos.c === n.c;
      const b = el("button", {
        class: `node ${n.type}${open ? " open" : ""}${visited.has(k) ? " done" : ""}${cur ? " here" : ""}`,
        type: "button", disabled: !open, "data-tip": t("ndRoom")[n.type], "aria-label": t("ndRoom")[n.type],
        style: `left:${((n.c + 0.5) / COLS) * 100}%;top:${((n.r + 0.5) / (ROWS + 1)) * 100}%`,
        onclick: () => enterRoom(n),
      }, cur ? run.hero : ROOM_ART[n.type]);
      return b;
    });
    const legend = el("div", { class: "legend" }, Object.keys(ROOM_ART).map((k) => el("span", {}, ROOM_ART[k] + " " + t("ndRoom")[k])));
    put(main, hud(), el("p", { class: "lead" }, t("ndChoosePath")),
      el("div", { class: "map" }, BIOMES.map((b) => el("div", { class: "zone biome-" + b.id,
        style: `top:${(b.rows[0] / (ROWS + 1)) * 100}%;height:${((b.rows[1] - b.rows[0] + 1) / (ROWS + 1)) * 100}%` },
        el("span", {}, b.art + " " + t("ndBiomes")[b.id]))), svg, nodes), legend,
      el("div", { class: "buttons" },
        el("button", { class: "btn small ghost", onclick: () => { if (confirm(t("ndGiveUpSure"))) { store(SAVE, null); run = null; go("title"); } } }, t("ndGiveUp"))));
    const here = main.querySelector(".node.open");
    if (here && run.pos) setTimeout(() => here.scrollIntoView({ block: "center", behavior: "smooth" }), 50);
  }

  function intentEl(e) {
    const m = e.intent, I = t("ndIntent"), S = t("ndStatus"), parts = [], tips = [];
    if (m.atk) {
      const n = monsterHit(e, m.atk), hits = m.hits > 1 ? "×" + m.hits : "";
      parts.push(`🗡️${n}${hits}`); tips.push(`${I.atk}: 🗡️ ${n}${hits ? " " + hits : ""}`);
    }
    if (m.block) { parts.push("🛡️"); tips.push(`${I.block}: 🛡️ +${Math.round(m.block * HP_MULT[prefs.monsters])}`); }
    if (m.str) { parts.push("💪"); tips.push(`${I.buff}: 💪 +${m.str}`); }
    if (m.weak || m.vuln || m.poison) {
      parts.push("🌀");
      const curses = [["weak", "🥀"], ["vuln", "💔"], ["poison", "☠️"]].filter(([k]) => m[k]).map(([k, ic]) => `${ic} ${S[k]}`);
      tips.push(`${I.debuff}:\n${curses.join("\n")}`);
    }
    return el("div", { class: "intent" + (m.atk ? " atk" : ""), "data-tip": tips.join("\n"), tabindex: 0 }, parts.join(" "));
  }

  function renderCombat() {
    const c = combat, N = t("ndMonsterNames");
    const hero = el("div", { class: "fighter hero", "data-who": "hero" },
      el("div", { class: "avatar" }, run.hero), bar(run.hp, run.maxHp, "hp"),
      c.hero.block ? el("div", { class: "block-badge", "data-tip": t("ndStatus").block, tabindex: 0 }, "🛡️ " + c.hero.block) : null, statuses(Object.assign({}, c.hero, { block: 0 })));
    const enemies = c.enemies.map((e, i) => el("button", {
      class: `fighter enemy${e.hp <= 0 ? " dead" : ""}${i === c.target && e.hp > 0 ? " target" : ""}${MONSTERS[e.id].boss ? " boss" : ""}`,
      type: "button", "data-who": "e" + i, disabled: e.hp <= 0, "aria-label": `${N[e.id]} ${e.hp}/${e.maxHp}`,
      onclick: () => { c.target = i; sfx.card(); render(); },
    }, e.hp > 0 ? intentEl(e) : null, el("div", { class: "avatar" }, e.art), el("div", { class: "fname" }, N[e.id]),
      bar(e.hp, e.maxHp, "hp"), e.block ? el("div", { class: "block-badge", "data-tip": t("ndStatus").block }, "🛡️ " + e.block) : null,
      statuses(Object.assign({}, e, { block: 0 }))));
    const hand = el("div", { class: "hand" }, c.hand.map((card, i) => cardEl(card, {
      disabled: c.busy, class: `ndcard ${CARDS[card.id].type}${card.up ? " up" : ""}${CARDS[card.id].cost > c.energy ? " pricey" : ""}`,
      onclick: () => playCard(i),
    }, c.hero)));
    put(main, hud(),
      el("div", { class: "arena biome-" + c.biome },
        el("div", { class: "scenery", "aria-hidden": "true" }, SCENERY[c.biome].map((s, i) => el("span", { class: "deco d" + i }, s))),
        el("span", { class: "biome-name" }, t("ndBiomes")[c.biome]),
        hero, el("div", { class: "enemies" }, enemies)),
      el("p", { class: "combat-msg", "aria-live": "polite" }, c.msg),
      el("div", { class: "controls" },
        el("span", { class: "energy", "data-tip": t("ndEnergy") }, `⚡ ${c.energy}/${c.maxEnergy}`),
        el("button", { class: "pile", type: "button", "data-tip": t("ndDrawPile"), onclick: () => showDeck(c.draw, t("ndDrawPile")) }, `📚 ${c.draw.length}`),
        el("button", { class: "pile", type: "button", "data-tip": t("ndDiscardPile"), onclick: () => showDeck(c.discard, t("ndDiscardPile")) }, `🗑️ ${c.discard.length}`),
        el("button", { class: "btn primary", disabled: c.busy, onclick: endTurn }, t("ndEndTurn"))),
      hand);
  }

  function renderReward() {
    const r = room;
    const items = [el("li", {}, "💰 " + t("ndGoldGain", r.gold))];
    if (r.heal) items.push(el("li", {}, "🍎 " + t("ndHeal", r.heal)));
    put(main, hud(), el("section", { class: "panel center" },
      el("h2", {}, "🏆 " + t("ndVictory")),
      el("ul", { class: "loot" }, items),
      r.charm ? el("div", {}, el("h3", {}, t("ndNewCharm")), charmEl(r.charm)) : null,
      r.picked ? null : el("h3", {}, t("ndPickCard")),
      r.picked ? null : el("div", { class: "nd-cards" }, r.cards.map((c) => cardEl(c, { onclick: () => {
        run.deck.push(c); r.picked = true; sfx.coin(); go("map");
      } }))),
      el("div", { class: "buttons" }, el("button", { class: "btn", onclick: () => go("map") }, t("ndSkip")))));
  }

  function renderRest() {
    const heal = Math.round(run.maxHp * 0.3);
    const box = el("section", { class: "panel center" }, el("div", { class: "big-art" }, "🔥"),
      el("h2", {}, t("ndRest")), el("p", {}, t("ndRestText")));
    if (room.picking) {
      put(box, el("h3", {}, t("ndPickUpgrade")), el("div", { class: "nd-cards" },
        run.deck.filter((c) => !c.up).map((c) => cardEl(Object.assign({}, c, { up: true }), { onclick: () => {
          c.up = true; sfx.heal(); go("map");
        } }))),
      el("div", { class: "buttons" }, el("button", { class: "btn", onclick: () => { room.picking = false; render(); } }, t("ndBack"))));
    } else {
      put(box, el("div", { class: "buttons" },
        el("button", { class: "btn primary big", onclick: () => { run.hp = Math.min(run.maxHp, run.hp + heal); sfx.heal(); go("map"); } }, t("ndRestHeal", heal)),
        el("button", { class: "btn big", disabled: !run.deck.some((c) => !c.up), onclick: () => { room.picking = true; render(); } }, t("ndRestTrain"))));
    }
    put(main, hud(), box);
  }

  function makeShop() {
    return {
      cards: randomCards(4, 0.05).map((c) => ({ card: c, price: Math.round(PRICE[CARDS[c.id].rarity] * (0.9 + Math.random() * 0.2)), sold: false })),
      charm: (() => { const id = randomCharm(); return id ? { id, price: R(130, 150), sold: false } : null; })(),
      removePrice: 50, removed: false, removing: false, msg: "",
    };
  }
  function renderShop() {
    const s = room;
    const buy = (item, fn) => {
      if (item.sold) return;
      if (run.gold < item.price) { s.msg = t("ndPoor"); sfx.wrong(); return render(); }
      run.gold -= item.price; item.sold = true; s.msg = ""; fn(); sfx.coin(); render();
    };
    const box = el("section", { class: "panel center" }, el("div", { class: "big-art" }, "🛒"),
      el("h2", {}, t("ndShop")), el("p", {}, t("ndShopText")));
    if (s.removing) {
      put(box, el("h3", {}, t("ndPickRemove")), el("div", { class: "nd-cards" }, run.deck.map((c) => cardEl(c, { onclick: () => {
        run.deck.splice(run.deck.indexOf(c), 1); run.gold -= s.removePrice; s.removed = true; s.removing = false; sfx.coin(); render();
      } }))), el("div", { class: "buttons" }, el("button", { class: "btn", onclick: () => { s.removing = false; render(); } }, t("ndBack"))));
    } else {
      put(box, 
        el("div", { class: "nd-cards" }, s.cards.map((item) => el("div", { class: "for-sale" + (item.sold ? " sold" : "") },
          cardEl(item.card, { disabled: item.sold, onclick: () => buy(item, () => run.deck.push(item.card)) }),
          el("span", { class: "price" }, item.sold ? t("ndSoldOut") : `💰 ${item.price}`)))),
        s.charm ? el("div", { class: "for-sale charm-sale" + (s.charm.sold ? " sold" : "") },
          el("button", { class: "plain", type: "button", disabled: s.charm.sold, onclick: () => buy(s.charm, () => gainCharm(s.charm.id)) }, charmEl(s.charm.id)),
          el("span", { class: "price" }, s.charm.sold ? t("ndSoldOut") : `💰 ${s.charm.price}`)) : null,
        el("div", { class: "buttons" },
          el("button", { class: "btn", disabled: s.removed || run.deck.length <= 5, onclick: () => {
            if (run.gold < s.removePrice) { s.msg = t("ndPoor"); sfx.wrong(); return render(); }
            s.removing = true; render();
          } }, `${t("ndRemove")} · 💰 ${s.removePrice}`),
          el("button", { class: "btn primary", onclick: () => go("map") }, t("ndLeave"))),
        el("p", { class: "feedback bad" }, s.msg));
    }
    put(main, hud(), box);
  }

  function renderTreasure() {
    const r = room;
    const box = el("section", { class: "panel center" }, el("div", { class: "big-art" }, r.opened ? "✨" : "🎁"), el("h2", {}, t("ndTreasure")));
    if (!r.opened) {
      put(box, el("p", {}, t("ndTreasureText")), el("div", { class: "buttons" }, el("button", { class: "btn primary big", onclick: () => {
        r.opened = true;
        if (r.charm) gainCharm(r.charm); else { r.gold = 50; run.gold += 50; sfx.coin(); }
        render();
      } }, "🗝️")));
    } else {
      put(box, r.charm ? charmEl(r.charm) : el("p", {}, "💰 " + t("ndGoldGain", r.gold)),
        el("div", { class: "buttons" }, el("button", { class: "btn primary big", onclick: () => go("map") }, t("ndNext"))));
    }
    put(main, hud(), box);
  }

  function renderEvent() {
    const r = room, art = { riddle: "🚪", well: "⛲", lock: "🔒", fountain: "🔢" }[r.kind];
    const name = { riddle: "ndEvRiddle", well: "ndEvWell", lock: "ndEvLock", fountain: "ndEvFountain" }[r.kind];
    const box = el("section", { class: "panel center" }, el("div", { class: "big-art" }, art), el("h2", {}, t(name)));
    const next = el("button", { class: "btn primary big", onclick: () => go("map") }, t("ndNext"));
    if (r.done) {
      put(box, el("p", { class: "lead" }, r.result), r.card ? el("div", { class: "nd-cards" }, cardEl(r.card, { tabindex: -1 })) : null,
        r.charm ? charmEl(r.charm) : null, el("div", { class: "buttons" }, next));
      return put(main, hud(), box);
    }
    put(box, el("p", {}, t(name + "Text")));
    const btns = el("div", { class: "buttons" });
    const leave = el("button", { class: "btn", onclick: () => go("map") }, t("ndWalkAway"));
    if (r.kind === "riddle") {
      btns.append(el("button", { class: "btn primary big", onclick: async () => {
        let right = 0;
        for (const tier of [1, 2, 2]) {
          const res = await ask(problem(tier), { title: t("ndEvRiddle"), art });
          if (res && res.ok) { right++; run.gold += 15; sfx.coin(); }
        }
        r.done = true; r.result = t("ndEvRiddleDone", right) + (right ? " " + t("ndGoldGain", right * 15) : "");
        render();
      } }, t("ndEvRiddleGo")));
    } else if (r.kind === "well") {
      btns.append(el("button", { class: "btn primary big", disabled: run.gold < 25, onclick: () => {
        run.gold -= 25; const n = Math.min(20, run.maxHp - run.hp); run.hp += n; sfx.heal();
        r.done = true; r.result = t("ndHeal", n); render();
      } }, t("ndEvWellYes")), el("button", { class: "btn", onclick: () => go("map") }, t("ndEvWellNo")));
    } else if (r.kind === "lock") {
      btns.append(el("button", { class: "btn primary big", onclick: async () => {
        const res = await ask(problem(3), { title: t("ndEvLock"), art });
        r.done = true;
        if (res && res.ok) { r.charm = randomCharm(); if (r.charm) gainCharm(r.charm); else run.gold += 50; r.result = t("ndEvLockWin"); }
        else { run.hp = Math.max(1, run.hp - 5); sfx.hurt(); r.result = t("ndEvLockLose"); }
        render();
      } }, t("ndEvLockGo")), leave);
    } else {
      btns.append(
        el("button", { class: "btn primary big", onclick: () => {
          const n = Math.min(10, run.maxHp - run.hp); run.hp += n; sfx.heal(); r.done = true; r.result = t("ndHeal", n); render();
        } }, t("ndEvDrink")),
        el("button", { class: "btn big", onclick: () => {
          r.card = randomCards(1)[0]; run.deck.push(r.card); sfx.coin(); r.done = true; r.result = t("ndDeck") + " +1"; render();
        } }, t("ndEvReach")));
    }
    put(box, btns);
    put(main, hud(), box);
  }

  function renderEnd() {
    const s = run.stats, won = room.won;
    const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
    const ops = Object.entries(s.byOp).map(([op, b]) => el("div", { class: "op-row" },
      el("span", {}, t("ndOpLabel")[op]), bar(b.r, b.t, pct(b.r, b.t) >= 80 ? "good" : pct(b.r, b.t) >= 50 ? "ok" : "low")));
    put(main, el("section", { class: "panel center end" },
      el("div", { class: "big-art" }, won ? "🏆" + run.hero : "💫"),
      el("h2", {}, won ? t("ndWin") : t("ndDefeat")),
      el("p", {}, won ? t("ndWinText") : t("ndDefeatText", room.floor)),
      el("h3", {}, t("ndStats")),
      el("ul", { class: "loot" },
        el("li", {}, "✅ " + t("ndStatRight", s.right, s.total) + ` (${pct(s.right, s.total)}%)`),
        prefs.quick ? el("li", {}, t("ndStatQuick", s.quick)) : null,
        el("li", {}, t("ndStatBest", s.best))),
      el("div", { class: "ops" }, ops),
      s.missed.length ? el("div", {}, el("h3", {}, t("ndPractice")), el("ul", { class: "missed" }, s.missed.map((m) => el("li", {}, m)))) : null,
      el("div", { class: "buttons" }, el("button", { class: "btn primary big", onclick: () => { run = null; go("title"); } }, t("ndAgain")))));
  }

  render();
})();
