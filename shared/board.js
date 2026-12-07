// Shared engine for "dice grid" games: shuffled board, timer, share link,
// fullscreen, rules dialog and an optional "check my answer" panel.
//
// A game calls DiceGrid.create({...}) with:
//   title, rulesUrl, sizes [4,5,...], defaultSize, minutes [..], defaultMinutes,
//   roll(rng, size)            -> array of size*size face strings
//   trace(text, variant)       -> the string of faces the answer must follow on the board
//   check(text, path, grid, size, found) -> { ok, msg, points, key, label }
//   minLength(size)            -> shortest valid trace (in characters of the face string)
//   entryLabel, entryPlaceholder, entryHint
//   underline(face)            -> true if the face needs an underline when turned
(function () {
  "use strict";

  // ---- Seeded random numbers, so a link reproduces the same board ----
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  function newSeed() { return Math.floor(Math.random() * 1e9).toString(36); }
  function seedNumber(seed) {
    let h = 2166136261;
    for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return h >>> 0;
  }

  // ---- Find a path of adjacent, unused dice that spells `text` ----
  function findPath(grid, size, text) {
    if (!text) return null;
    const used = new Array(grid.length).fill(false);
    const path = [];
    function dfs(cell, pos) {
      const face = grid[cell];
      if (!text.startsWith(face, pos)) return false;
      used[cell] = true; path.push(cell);
      const next = pos + face.length;
      if (next === text.length) return true;
      const r = Math.floor(cell / size), c = cell % size;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nc < 0 || nr >= size || nc >= size) continue;
        const n = nr * size + nc;
        if (!used[n] && dfs(n, next)) return true;
      }
      used[cell] = false; path.pop();
      return false;
    }
    for (let i = 0; i < grid.length; i++) if (dfs(i, 0)) return path.slice();
    return null;
  }

  // ---- A short beep without audio files ----
  let audio;
  function beep(times = 3) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      for (let i = 0; i < times; i++) {
        const o = audio.createOscillator(), g = audio.createGain();
        const t = audio.currentTime + i * 0.35;
        o.frequency.value = 880; o.connect(g); g.connect(audio.destination);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        o.start(t); o.stop(t + 0.32);
      }
    } catch (e) { /* sound is optional */ }
  }

  function el(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") e.className = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (v === true) e.setAttribute(k, "");
      else if (v !== false && v != null) e.setAttribute(k, v);
    }
    e.append(...kids);
    return e;
  }

  function create(game) {
    const t = I18N.t;
    // ---- State, read from the link so boards can be shared ----
    const hash = new URLSearchParams(location.hash.slice(1));
    const state = {
      seed: hash.get("s") || newSeed(),
      size: Number(hash.get("n")) || game.defaultSize,
      minutes: Number(hash.get("t")) || game.defaultMinutes,
      turn: hash.get("r") === "1",
      variant: hash.get("v") || (game.variants ? (game.variants.find((v) => v.id === I18N.lang) || game.variants[0]).id : ""),
      grid: [], turns: [],
      timeLeft: 0, timerId: null, phase: "ready", // ready | running | paused | done
      found: [],
    };
    if (!game.sizes.includes(state.size)) state.size = game.defaultSize;

    // ---- Markup ----
    const timerEl = el("div", { class: "timer", role: "timer", "aria-live": "off" });
    const boardEl = el("div", { class: "board", "aria-label": t("gameBoard") });
    const coverText = el("div", {}, t("boardHidden"));
    const coverBtn = el("button", { class: "btn primary big", onclick: start }, t("start"));
    const cover = el("div", { class: "cover" }, coverText, coverBtn,
      el("div", { class: "hint" }, t("pressStart")));
    const wrap = el("div", { class: "board-wrap" }, boardEl, cover);
    wrap.style.containerType = "inline-size";

    const startBtn = el("button", { class: "btn primary", onclick: toggle }, t("startBtn"));
    const newBtn = el("button", { class: "btn", onclick: () => newBoard(true) }, t("newBoard"));
    const fsBtn = el("button", { class: "btn", onclick: present }, t("fullscreen"));
    const stage = el("section", { class: "stage" }, timerEl, wrap,
      el("div", { class: "buttons" }, startBtn, newBtn, fsBtn));

    const sizeSel = el("select", { onchange: () => { state.size = Number(sizeSel.value); newBoard(true); } },
      ...game.sizes.map((n) => el("option", { value: n }, `${n} × ${n}`)));
    const minSel = el("select", { onchange: () => { state.minutes = Number(minSel.value); resetTimer(); syncHash(); } },
      ...game.minutes.map((m) => el("option", { value: m }, `${m} ${t("min")}`)));
    const turnBox = el("input", { type: "checkbox", onchange: () => { state.turn = turnBox.checked; render(); syncHash(); } });
    const settings = el("div", { class: "panel" }, el("h2", {}, t("settings")),
      el("label", { class: "field" }, t("boardSize"), sizeSel),
      el("label", { class: "field" }, t("timer"), minSel));
    let variantSel;
    if (game.variants) {
      variantSel = el("select", { onchange: () => { state.variant = variantSel.value; newBoard(true); } },
        ...game.variants.map((v) => el("option", { value: v.id }, v.name)));
      settings.append(el("label", { class: "field" }, game.variantLabel || "Dice", variantSel));
    }
    settings.append(
      el("label", { class: "field" }, t("turnDice"), turnBox),
      el("p", { class: "hint" }, t("shareHint")),
      el("div", { class: "buttons", style: "justify-content:flex-start;margin-top:.5rem" },
        el("button", { class: "btn", onclick: share }, t("copyLink"))));

    const input = el("input", { type: "text", placeholder: game.entryPlaceholder, autocomplete: "off",
      autocapitalize: "characters", spellcheck: "false", "aria-label": game.entryLabel });
    const feedback = el("p", { class: "feedback", "aria-live": "polite" });
    const list = el("ul", { class: "found" });
    const scoreEl = el("span", { class: "score" }, "0");
    const form = el("form", { class: "entry", onsubmit: (e) => { e.preventDefault(); submit(); } },
      input, el("button", { class: "btn primary", type: "submit" }, t("check")));
    input.addEventListener("input", () => highlight(findPath(state.grid, state.size, game.trace(input.value, state.variant))));
    const play = el("div", { class: "panel" },
      el("h2", { style: "display:flex;justify-content:space-between" }, t("playOnline") + " ", el("span", {}, t("score") + ": ", scoreEl)),
      form, feedback, el("p", { class: "hint" }, game.entryHint), list);

    const side = el("aside", { class: "side" }, settings, play);

    const rulesBody = el("div", { class: "rules" });
    const dialog = el("dialog", { "aria-label": t("howToPlay") },
      el("div", { class: "dialog-head" }, el("h2", {}, t("howToPlay")),
        el("button", { class: "icon-btn", "aria-label": t("close"), onclick: () => dialog.close() }, "✕")),
      rulesBody);
    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });

    const topbar = el("header", { class: "topbar" },
      el("a", { href: "../../" }, t("allGames")),
      el("h1", {}, game.title),
      el("div", { class: "topbar-right" }, I18N.selector(),
        el("button", { class: "btn", onclick: openRules }, "📖 " + t("howToPlay"))));

    document.body.append(topbar, el("main", { class: "layout" }, stage, side), dialog);

    // ---- Behaviour ----
    function syncHash() {
      const p = new URLSearchParams({ s: state.seed, n: state.size, t: state.minutes });
      if (state.turn) p.set("r", "1");
      if (game.variants) p.set("v", state.variant);
      history.replaceState(null, "", "#" + p.toString());
    }

    function roll() {
      const rng = mulberry32(seedNumber(state.seed + ":" + state.size + ":" + state.variant));
      state.grid = game.roll(rng, state.size, state.variant, shuffle);
      state.turns = state.grid.map(() => Math.floor(rng() * 4) * 90);
    }

    function render() {
      boardEl.style.gridTemplateColumns = `repeat(${state.size}, 1fr)`;
      boardEl.replaceChildren(...state.grid.map((face, i) => {
        const turned = state.turn && state.turns[i] !== 0;
        const d = el("div", { class: "die" + (state.turn && game.underline && game.underline(face) ? " underline" : ""), "data-i": i },
          el("span", {}, face.length > 1 ? face[0] + face.slice(1).toLowerCase() : face));
        d.style.fontSize = `calc(${(face.length > 1 ? 40 : 52) / state.size}cqw)`;
        if (turned) d.firstChild.style.transform = `rotate(${state.turns[i]}deg)`;
        return d;
      }));
    }

    function highlight(path) {
      boardEl.querySelectorAll(".die").forEach((d) => d.classList.remove("on", "start"));
      if (!path) return;
      path.forEach((i, k) => boardEl.children[i].classList.add(k === 0 ? "start" : "on"));
    }

    function fmt(s) { return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }
    function drawTimer() {
      timerEl.textContent = fmt(state.timeLeft);
      timerEl.classList.toggle("low", state.phase === "running" && state.timeLeft <= 10);
      timerEl.classList.toggle("done", state.phase === "done");
      startBtn.textContent = { ready: t("startBtn"), running: t("pause"), paused: t("resumeBtn"), done: t("restart") }[state.phase];
      cover.hidden = state.phase === "running" || state.phase === "done";
      coverText.textContent = state.phase === "paused" ? t("paused") : t("boardHidden");
      coverBtn.textContent = state.phase === "paused" ? t("resume") : t("start");
    }
    function resetTimer() {
      clearInterval(state.timerId);
      state.phase = "ready";
      state.timeLeft = state.minutes * 60;
      drawTimer();
    }
    function start() {
      if (state.phase === "done") resetTimer();
      if (state.phase === "running") return;
      state.phase = "running";
      clearInterval(state.timerId);
      const end = Date.now() + state.timeLeft * 1000;
      state.timerId = setInterval(() => {
        state.timeLeft = Math.max(0, Math.round((end - Date.now()) / 1000));
        if (state.timeLeft === 0) {
          clearInterval(state.timerId);
          state.phase = "done";
          beep();
          feedback.className = "feedback";
          feedback.textContent = t("timesUp");
        }
        drawTimer();
      }, 250);
      drawTimer();
      if (!matchMedia("(pointer: coarse)").matches) input.focus();
    }
    function pause() {
      clearInterval(state.timerId);
      state.phase = "paused";
      drawTimer();
    }
    function toggle() {
      if (state.phase === "running") pause();
      else if (state.phase === "done") { resetTimer(); start(); }
      else start();
    }

    function newBoard(fresh) {
      if (fresh) state.seed = newSeed();
      roll();
      render();
      boardEl.classList.remove("shaking"); void boardEl.offsetWidth; boardEl.classList.add("shaking");
      state.found = [];
      drawFound();
      feedback.textContent = "";
      input.value = "";
      resetTimer();
      syncHash();
    }

    function submit() {
      const text = input.value.trim();
      if (!text) return;
      const traced = game.trace(text, state.variant);
      const path = findPath(state.grid, state.size, traced);
      const res = path ? game.check(text, path, state.grid, state.size, state.found, state.variant)
                       : { ok: false, msg: t("notOnBoard") };
      if (path && traced.length < game.minLength(state.size) && res.ok) {
        res.ok = false;
        res.msg = game.tooShort(state.size);
      }
      if (res.ok && state.found.some((f) => f.key === res.key)) {
        res.ok = false; res.msg = t("alreadyFound");
      }
      feedback.className = "feedback " + (res.ok ? "ok" : "bad");
      feedback.textContent = res.ok ? `✓ ${res.label} (+${res.points})` : "✗ " + res.msg;
      highlight(path);
      if (res.ok) {
        state.found.unshift({ key: res.key, label: res.label, points: res.points, path });
        drawFound();
        input.value = "";
      }
    }
    function drawFound() {
      scoreEl.textContent = state.found.reduce((s, f) => s + f.points, 0);
      list.replaceChildren(...state.found.map((f) =>
        el("li", { onclick: () => highlight(f.path), title: t("showOnBoard") },
          el("span", {}, f.label), el("span", {}, "+" + f.points))));
    }

    async function share() {
      syncHash();
      try {
        await navigator.clipboard.writeText(location.href);
        feedback.className = "feedback ok";
        feedback.textContent = t("linkCopied");
      } catch (e) {
        prompt(t("copyPrompt"), location.href);
      }
    }

    function present() {
      document.body.classList.add("presenting");
      const elx = document.documentElement;
      if (elx.requestFullscreen) elx.requestFullscreen().catch(() => {});
    }
    // A pasted board link in the same tab only changes the hash: load that board.
    window.addEventListener("hashchange", () => location.reload());
    document.addEventListener("fullscreenchange", () => {
      if (!document.fullscreenElement) document.body.classList.remove("presenting");
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") document.body.classList.remove("presenting");
      if (e.target === input || e.target.tagName === "SELECT") return;
      if (e.key === " ") { e.preventDefault(); toggle(); }
      if (e.key.toLowerCase() === "n") newBoard(true);
      if (e.key.toLowerCase() === "f") present();
    });

    let rulesLoaded = false;
    async function openRules() {
      dialog.showModal();
      if (rulesLoaded) return;
      rulesBody.textContent = t("loading");
      try { rulesBody.innerHTML = await I18N.fetchLocalized(game.rulesUrl); rulesLoaded = true; }
      catch (e) { rulesBody.textContent = t("rulesError"); }
    }

    sizeSel.value = state.size;
    minSel.value = state.minutes;
    turnBox.checked = state.turn;
    if (variantSel) variantSel.value = state.variant;
    newBoard(false);
    document.title = game.title.replace(/^\S+\s/, "") + " · " + t("portalTitle");
  }

  window.DiceGrid = { create, findPath, mulberry32, shuffle };
})();
