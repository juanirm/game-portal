// Beat Pads: a DJ-style soundboard. 16 synthesized pads, played by tap, click
// or keyboard, plus a 2-bar loop recorder whose content travels in the link.
(function () {
  "use strict";
  const t = I18N.t;
  const { voices, click } = BeatSounds;
  const STEPS = 32;            // 2 bars of 16th notes
  const LOOKAHEAD = 0.12;      // seconds of audio scheduled ahead
  // Physical keys (KeyboardEvent.code), so the 4×4 block works on any layout.
  const CODES = ["Digit1", "Digit2", "Digit3", "Digit4", "KeyQ", "KeyW", "KeyE", "KeyR",
                 "KeyA", "KeyS", "KeyD", "KeyF", "KeyZ", "KeyX", "KeyC", "KeyV"];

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

  // ---- State (tempo and loop come from the link) ----
  const hash = new URLSearchParams(location.hash.slice(1));
  const state = {
    bpm: clamp(Number(hash.get("b")) || 110, 60, 180),
    loop: decodeLoop(hash.get("l") || ""), // [{ step, pad }]
    playing: false, recording: false,
    volume: 0.8, filter: 1, echo: false, metronome: true,
    history: [],
  };
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

  // Loop in the link: each hit is two base-32 characters of step*16+pad.
  function encodeLoop(loop) {
    return loop.map((h) => (h.step * 16 + h.pad).toString(32).padStart(2, "0")).join("");
  }
  function decodeLoop(s) {
    const out = [];
    for (let i = 0; i + 1 < s.length; i += 2) {
      const v = parseInt(s.slice(i, i + 2), 32);
      if (v >= 0 && v < STEPS * 16) out.push({ step: Math.floor(v / 16), pad: v % 16 });
    }
    return out;
  }
  function syncHash() {
    const p = new URLSearchParams({ b: state.bpm });
    if (state.loop.length) p.set("l", encodeLoop(state.loop));
    history.replaceState(null, "", "#" + p.toString());
  }

  // ---- Audio graph: voices -> filter -> (dry + echo) -> volume -> limiter ----
  let ctx, bus, lp, echoSend, master, delayNode;
  // Echo follows the tempo: a dotted eighth, the classic DJ delay.
  const echoTime = () => Math.min(0.99, (60 / state.bpm) * 0.75);
  function audio() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return ctx; }
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "interactive" });
    bus = ctx.createGain();
    lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 6;
    master = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6; limiter.ratio.value = 12;
    const delay = delayNode = ctx.createDelay(1), fb = ctx.createGain();
    delay.delayTime.value = echoTime();
    echoSend = ctx.createGain();
    fb.gain.value = 0.38;
    bus.connect(lp); lp.connect(master);
    lp.connect(echoSend); echoSend.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(master);
    master.connect(limiter); limiter.connect(ctx.destination);
    applyMix();
    return ctx;
  }
  function applyMix() {
    if (!ctx) return;
    const now = ctx.currentTime;
    master.gain.setTargetAtTime(state.volume, now, 0.02);
    // Filter slider: 0 = muffled (200 Hz) .. 1 = fully open (20 kHz), on a log scale.
    lp.frequency.setTargetAtTime(200 * Math.pow(100, state.filter), now, 0.03);
    lp.Q.setTargetAtTime(state.filter > 0.98 ? 0.7 : 6, now, 0.03);
    echoSend.gain.setTargetAtTime(state.echo ? 0.45 : 0, now, 0.02);
  }

  // ---- Markup ----
  const padEls = voices.map((v, i) => {
    const key = el("span", { class: "key" }, keyLabel(i));
    const b = el("button", { class: "pad", type: "button", "data-group": v.group,
      "aria-label": `${t("bpPads")[i]} (${keyLabel(i)})` }, key, el("span", { class: "name" }, t("bpPads")[i]));
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); hit(i); });
    b.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); hit(i); } });
    return b;
  });
  function keyLabel(i) { return CODES[i].replace(/^(Digit|Key)/, ""); }
  // Show the real key caps for this keyboard layout (e.g. A instead of Q on AZERTY).
  if (navigator.keyboard && navigator.keyboard.getLayoutMap) {
    navigator.keyboard.getLayoutMap().then((map) => {
      padEls.forEach((b, i) => {
        const k = map.get(CODES[i]);
        if (!k) return;
        b.querySelector(".key").textContent = k.toUpperCase();
        b.setAttribute("aria-label", `${t("bpPads")[i]} (${k.toUpperCase()})`);
      });
    }).catch(() => {});
  }

  const grid = el("div", { class: "pad-grid", role: "group", "aria-label": t("bpPadsLabel") }, ...padEls);
  const strip = el("div", { class: "strip", "aria-hidden": "true" },
    ...Array.from({ length: STEPS }, () => el("span")));
  const playBtn = el("button", { class: "btn primary", onclick: togglePlay }, t("bpPlay"));
  const recBtn = el("button", { class: "btn", onclick: toggleRec }, t("bpRec"));
  const undoBtn = el("button", { class: "btn", onclick: undo }, t("bpUndo"));
  const clearBtn = el("button", { class: "btn", onclick: clear }, t("bpClear"));
  const fsBtn = el("button", { class: "btn", onclick: present }, t("fullscreen"));
  const stage = el("section", { class: "stage" }, grid, strip,
    el("div", { class: "buttons" }, playBtn, recBtn, undoBtn, clearBtn, fsBtn),
    el("p", { class: "hint" }, t("bpTapHint")));

  function slider(label, min, max, step, value, fmt, onInput) {
    const out = el("output", {}, fmt(value));
    const inp = el("input", { type: "range", min, max, step, value, "aria-label": label });
    inp.addEventListener("input", () => { const v = Number(inp.value); out.textContent = fmt(v); onInput(v); });
    return { field: el("label", { class: "field" }, label, el("span", { class: "range" }, inp, out)), input: inp, out };
  }
  const tempo = slider(t("bpTempo"), 60, 180, 1, state.bpm, (v) => `${v}`, setBpm);
  const vol = slider(t("bpVolume"), 0, 1, 0.01, state.volume, (v) => `${Math.round(v * 100)}%`, (v) => { state.volume = v; applyMix(); });
  const filt = slider(t("bpFilter"), 0, 1, 0.01, state.filter, (v) => `${Math.round(v * 100)}%`, (v) => { state.filter = v; applyMix(); });
  const echoBox = el("input", { type: "checkbox", onchange: () => { state.echo = echoBox.checked; applyMix(); } });
  const clickBox = el("input", { type: "checkbox", checked: true, onchange: () => { state.metronome = clickBox.checked; } });
  const sound = el("div", { class: "panel" }, el("h2", {}, t("bpSound")),
    vol.field, filt.field, el("label", { class: "field" }, t("bpEcho"), echoBox));

  const countEl = el("p", { class: "hint", "aria-live": "polite" });
  const feedback = el("p", { class: "feedback", "aria-live": "polite" });
  const loopPanel = el("div", { class: "panel" }, el("h2", {}, t("bpLoop")),
    tempo.field, el("label", { class: "field" }, t("bpClick"), clickBox),
    el("p", { class: "hint" }, t("bpLoopHint")), countEl,
    el("p", { class: "hint" }, t("bpShareHint")),
    el("div", { class: "buttons", style: "justify-content:flex-start;margin-top:.5rem" },
      el("button", { class: "btn", onclick: share }, t("bpCopy"))),
    feedback);

  const rulesBody = el("div", { class: "rules" });
  const dialog = el("dialog", { "aria-label": t("howToPlay") },
    el("div", { class: "dialog-head" }, el("h2", {}, t("howToPlay")),
      el("button", { class: "icon-btn", "aria-label": t("close"), onclick: () => dialog.close() }, "✕")),
    rulesBody);
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });

  document.body.append(
    el("header", { class: "topbar" },
      el("a", { href: "../../" }, t("allGames")),
      el("h1", {}, "🎛️ " + t("bpTitle")),
      el("div", { class: "topbar-right" }, I18N.selector(),
        el("button", { class: "btn", onclick: openRules }, "📖 " + t("howToPlay")))),
    el("main", { class: "layout" }, stage, el("aside", { class: "side" }, loopPanel, sound)),
    dialog);
  document.title = t("bpTitle") + " · " + t("portalTitle");

  // ---- Playing pads ----
  const flashTimers = [];
  function flash(i) {
    const b = padEls[i];
    b.classList.remove("hit"); void b.offsetWidth; b.classList.add("hit");
    clearTimeout(flashTimers[i]);
    flashTimers[i] = setTimeout(() => b.classList.remove("hit"), 110);
  }
  function hit(i) {
    const c = audio();
    voices[i].play(c, bus, c.currentTime);
    flash(i);
    if (state.recording && state.playing) record(i, c.currentTime);
  }

  // ---- Loop transport ----
  // Absolute step n plays at t0 + n * stepDur; loop position is n % STEPS.
  let t0 = 0, nextN = 0, timer = null, skip = new Set();
  const visualQueue = [];
  const stepDur = () => 60 / state.bpm / 4;

  function record(pad, time) {
    const n = Math.round((time - t0) / stepDur());
    const step = ((n % STEPS) + STEPS) % STEPS;
    if (state.loop.some((h) => h.step === step && h.pad === pad)) return;
    const h = { step, pad };
    state.loop.push(h);
    state.history.push(h);
    // Already heard live: don't play it again if that step hasn't been scheduled yet.
    if (n >= nextN) skip.add(n + ":" + pad);
    drawStrip(); syncHash();
  }

  function schedule() {
    const now = ctx.currentTime;
    while (t0 + nextN * stepDur() < now + LOOKAHEAD) {
      const n = nextN, when = Math.max(now, t0 + n * stepDur()), step = n % STEPS;
      if (state.metronome && step % 4 === 0) click(ctx, master, when, step % 16 === 0);
      const pads = [];
      for (const h of state.loop) {
        if (h.step !== step) continue;
        if (skip.delete(n + ":" + h.pad)) continue;
        voices[h.pad].play(ctx, bus, when);
        pads.push(h.pad);
      }
      visualQueue.push({ when, step, pads });
      nextN++;
    }
  }
  function draw() {
    if (!state.playing) return;
    while (visualQueue.length && visualQueue[0].when <= ctx.currentTime) {
      const v = visualQueue.shift();
      strip.querySelector(".now")?.classList.remove("now");
      strip.children[v.step].classList.add("now");
      v.pads.forEach(flash);
    }
    requestAnimationFrame(draw);
  }

  function play() {
    const c = audio();
    state.playing = true;
    t0 = c.currentTime + 0.05; nextN = 0; skip.clear(); visualQueue.length = 0;
    schedule();
    timer = setInterval(schedule, 25);
    requestAnimationFrame(draw);
    drawTransport();
  }
  function stop() {
    state.playing = false; state.recording = false;
    clearInterval(timer);
    strip.querySelector(".now")?.classList.remove("now");
    drawTransport();
  }
  function togglePlay() { state.playing ? stop() : play(); }
  function toggleRec() {
    state.recording = !state.recording;
    if (state.recording && !state.playing) play();
    drawTransport();
  }
  function setBpm(v) {
    if (state.playing && ctx) {
      // Keep the loop where it is: re-anchor t0 so step nextN stays at its time.
      const nextTime = t0 + nextN * stepDur();
      state.bpm = v;
      t0 = nextTime - nextN * stepDur();
    } else state.bpm = v;
    if (delayNode) delayNode.delayTime.setTargetAtTime(echoTime(), ctx.currentTime, 0.05);
    syncHash();
  }
  function undo() {
    const h = state.history.pop() || state.loop[state.loop.length - 1];
    if (!h) return;
    state.loop = state.loop.filter((x) => x !== h);
    drawStrip(); syncHash();
  }
  function clear() {
    state.loop = []; state.history = [];
    drawStrip(); syncHash();
    feedback.className = "feedback"; feedback.textContent = t("bpCleared");
  }

  function drawTransport() {
    playBtn.textContent = state.playing ? t("bpStop") : t("bpPlay");
    recBtn.textContent = state.recording ? t("bpRecOn") : t("bpRec");
    recBtn.classList.toggle("rec-on", state.recording);
    recBtn.setAttribute("aria-pressed", String(state.recording));
    strip.classList.toggle("rec", state.recording);
  }
  function drawStrip() {
    const used = new Set(state.loop.map((h) => h.step));
    [...strip.children].forEach((s, i) => s.classList.toggle("has", used.has(i)));
    countEl.textContent = t("bpSteps", state.loop.length);
    undoBtn.disabled = clearBtn.disabled = state.loop.length === 0;
  }

  // ---- Sharing, fullscreen, rules ----
  async function share() {
    if (!state.loop.length) { feedback.className = "feedback bad"; feedback.textContent = t("bpEmpty"); return; }
    syncHash();
    try {
      await navigator.clipboard.writeText(location.href);
      feedback.className = "feedback ok"; feedback.textContent = t("linkCopied");
    } catch (e) { prompt(t("copyPrompt"), location.href); }
  }
  function present() {
    document.body.classList.add("presenting");
    const d = document.documentElement;
    if (d.requestFullscreen) d.requestFullscreen().catch(() => {});
  }
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement) document.body.classList.remove("presenting");
  });
  let rulesLoaded = false;
  async function openRules() {
    dialog.showModal();
    if (rulesLoaded) return;
    rulesBody.textContent = t("loading");
    try { rulesBody.innerHTML = await I18N.fetchLocalized("rules.html"); rulesLoaded = true; }
    catch (e) { rulesBody.textContent = t("rulesError"); }
  }

  // ---- Keyboard ----
  const held = new Set();
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") document.body.classList.remove("presenting");
    if (dialog.open || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.tagName === "INPUT" && e.target.type !== "checkbox" && e.target.type !== "range") return;
    const i = CODES.indexOf(e.code);
    if (i >= 0) {
      e.preventDefault();
      if (held.has(e.code)) return; // ignore key repeat
      held.add(e.code); hit(i);
      return;
    }
    if (e.code === "Space") { e.preventDefault(); togglePlay(); }
  });
  document.addEventListener("keyup", (e) => held.delete(e.code));
  window.addEventListener("blur", () => held.clear());
  window.addEventListener("hashchange", () => {
    const h = new URLSearchParams(location.hash.slice(1));
    const l = h.get("l") || "";
    if (l !== encodeLoop(state.loop)) { state.loop = decodeLoop(l); state.history = []; drawStrip(); }
  });

  drawTransport();
  drawStrip();
})();
