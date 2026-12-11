// Beat Pads: a DJ-style soundboard. 16 synthesized pads, a piano scale and a
// row of pads you record yourself, played by tap, click or keyboard, plus a
// loop recorder with up to 8 channels that travel in the link.
(function () {
  "use strict";
  const t = I18N.t;
  const { voices, pianoKeys, click } = BeatSounds;
  const BAR = 16;                 // 16th notes per bar
  const LENGTHS = [1, 2, 4];      // channel lengths in bars
  const DEFAULT_BARS = 2;
  const MAX_CHANNELS = 8;
  const CUSTOM = 4;               // recordable pads
  const MAX_REC = 5;              // seconds per recorded sound
  const LOOKAHEAD = 0.12;         // seconds of audio scheduled ahead

  // Every playable sound has an index: 0–15 pads, 16–23 piano, 24–27 your sounds.
  const PIANO0 = voices.length, CUSTOM0 = PIANO0 + pianoKeys.length, NSOUNDS = CUSTOM0 + CUSTOM;
  // Physical keys (KeyboardEvent.code), so the blocks work on any layout.
  const CODES = ["Digit1", "Digit2", "Digit3", "Digit4", "KeyQ", "KeyW", "KeyE", "KeyR",
                 "KeyA", "KeyS", "KeyD", "KeyF", "KeyZ", "KeyX", "KeyC", "KeyV",
                 "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0", "Minus", "Equal",
                 "KeyG", "KeyH", "KeyJ", "KeyK"];
  const DEFAULT_CAPS = { Minus: "-", Equal: "=" };
  const keyLabel = (i) => DEFAULT_CAPS[CODES[i]] || CODES[i].replace(/^(Digit|Key)/, "");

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
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mod = (a, b) => ((a % b) + b) % b;

  // ---- Channels, tempo and loop come from the link ----
  let nextId = 1;
  const channel = (bars = DEFAULT_BARS, muted = false, hits = []) => ({ id: nextId++, bars, muted, hits });
  const hash = new URLSearchParams(location.hash.slice(1));
  const state = {
    bpm: clamp(Number(hash.get("b")) || 110, 60, 180),
    channels: decodeChannels(hash),
    sel: 0,
    playing: false, recording: false,
    volume: 0.8, filter: 1, echo: false, metronome: true,
    history: [],                  // [{ ch, hit }] for undo
    custom: new Array(CUSTOM).fill(null), // AudioBuffers you recorded
  };
  const sel = () => state.channels[state.sel];
  const steps = (ch) => ch.bars * BAR;

  // Link format: c=<channel>.<channel>…, each "<bars><- or x for muted><hits>",
  // a hit being 3 base-32 characters of step*32+sound. Old links used l= (one 2-bar channel).
  function encodeChannels() {
    return state.channels.map((ch) => ch.bars + (ch.muted ? "x" : "-") +
      ch.hits.map((h) => (h.step * 32 + h.sound).toString(32).padStart(3, "0")).join("")).join(".");
  }
  function decodeChannels(p) {
    const out = [];
    for (const part of (p.get("c") || "").split(".").slice(0, MAX_CHANNELS)) {
      const m = /^([0-9])([-x])([0-9a-v]*)$/.exec(part);
      if (!m) continue;
      const bars = LENGTHS.includes(Number(m[1])) ? Number(m[1]) : DEFAULT_BARS;
      const hits = [];
      for (let i = 0; i + 2 < m[3].length; i += 3) {
        const v = parseInt(m[3].slice(i, i + 3), 32), step = Math.floor(v / 32), sound = v % 32;
        if (step < bars * BAR && sound < NSOUNDS) hits.push({ step, sound });
      }
      out.push(channel(bars, m[2] === "x", hits));
    }
    const legacy = p.get("l");
    if (!out.length && legacy) {
      const hits = [];
      for (let i = 0; i + 1 < legacy.length; i += 2) {
        const v = parseInt(legacy.slice(i, i + 2), 32);
        if (v >= 0 && v < 32 * 16) hits.push({ step: Math.floor(v / 16), sound: v % 16 });
      }
      out.push(channel(2, false, hits));
    }
    return out.length ? out : [channel()];
  }
  function syncHash() {
    const p = new URLSearchParams({ b: state.bpm });
    if (state.channels.some((ch) => ch.hits.length) || state.channels.length > 1) p.set("c", encodeChannels());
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
  function playSound(i, when) {
    if (i < PIANO0) voices[i].play(ctx, bus, when);
    else if (i < CUSTOM0) pianoKeys[i - PIANO0].play(ctx, bus, when);
    else {
      const buf = state.custom[i - CUSTOM0];
      if (!buf) return;
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = buf; g.gain.value = 0.9;
      s.connect(g); g.connect(bus); s.start(when);
    }
  }

  // ---- Markup: pads, your sounds, piano ----
  const soundEls = [];  // the button for each sound index, to light up
  function playable(b, i) {
    b.addEventListener("pointerdown", (e) => { if (e.button > 0) return; e.preventDefault(); hit(i); });
    b.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); hit(i); } });
    return (soundEls[i] = b);
  }
  const padEls = voices.map((v, i) => playable(el("button", { class: "pad", type: "button", "data-group": v.group },
    el("span", { class: "key" }, keyLabel(i)), el("span", { class: "name" }, t("bpPads")[i])), i));
  const grid = el("div", { class: "pad-grid", role: "group", "aria-label": t("bpPadsLabel") }, ...padEls);

  const slots = Array.from({ length: CUSTOM }, (_, k) => {
    const i = CUSTOM0 + k;
    const name = el("span", { class: "name" });
    const pad = playable(el("button", { class: "pad", type: "button", "data-group": "custom" },
      el("span", { class: "key" }, keyLabel(i)), name), i);
    const mic = el("button", { class: "slot-btn mic", type: "button", onclick: () => toggleMic(k) }, "🎙");
    const del = el("button", { class: "slot-btn del", type: "button", title: t("bpDelete"), "aria-label": t("bpDelete"),
      onclick: () => deleteSound(k) }, "✕");
    return { box: el("div", { class: "slot" }, pad, mic, del), pad, name, mic, del };
  });
  const customRow = el("div", { class: "custom-row", role: "group", "aria-label": t("bpCustom") }, ...slots.map((s) => s.box));

  const pianoEls = pianoKeys.map((_, k) => playable(el("button", { class: "piano-key", type: "button", "aria-label": t("bpNotes")[k] },
    el("span", { class: "note" }, t("bpNotes")[k]), el("span", { class: "key" }, keyLabel(PIANO0 + k))), PIANO0 + k));
  const piano = el("div", { class: "piano", role: "group", "aria-label": t("bpPiano") }, ...pianoEls);

  // Show the real key caps for this keyboard layout (e.g. A instead of Q on AZERTY).
  if (navigator.keyboard && navigator.keyboard.getLayoutMap) {
    navigator.keyboard.getLayoutMap().then((map) => {
      soundEls.forEach((b, i) => {
        const k = map.get(CODES[i]);
        if (k) b.querySelector(".key").textContent = k.toUpperCase();
      });
    }).catch(() => {});
  }

  const strip = el("div", { class: "strip", "aria-hidden": "true" });
  const playBtn = el("button", { class: "btn primary", onclick: togglePlay }, t("bpPlay"));
  const recBtn = el("button", { class: "btn", onclick: toggleRec }, t("bpRec"));
  const undoBtn = el("button", { class: "btn", onclick: undo }, t("bpUndo"));
  const clearBtn = el("button", { class: "btn", onclick: clear }, t("bpClear"));
  const fsBtn = el("button", { class: "btn", onclick: present }, t("fullscreen"));
  const stage = el("section", { class: "stage" },
    el("div", { class: "deck" }, grid, customRow, piano),
    strip,
    el("div", { class: "buttons" }, playBtn, recBtn, undoBtn, clearBtn, fsBtn),
    el("p", { class: "hint" }, t("bpTapHint")));

  function slider(label, min, max, step, value, fmt, onInput) {
    const out = el("output", {}, fmt(value));
    const inp = el("input", { type: "range", min, max, step, value, "aria-label": label });
    inp.addEventListener("input", () => { const v = Number(inp.value); out.textContent = fmt(v); onInput(v); });
    return el("label", { class: "field" }, label, el("span", { class: "range" }, inp, out));
  }
  const tempo = slider(t("bpTempo"), 60, 180, 1, state.bpm, (v) => `${v}`, setBpm);
  const vol = slider(t("bpVolume"), 0, 1, 0.01, state.volume, (v) => `${Math.round(v * 100)}%`, (v) => { state.volume = v; applyMix(); });
  const filt = slider(t("bpFilter"), 0, 1, 0.01, state.filter, (v) => `${Math.round(v * 100)}%`, (v) => { state.filter = v; applyMix(); });
  const echoBox = el("input", { type: "checkbox", onchange: () => { state.echo = echoBox.checked; applyMix(); } });
  const clickBox = el("input", { type: "checkbox", checked: true, onchange: () => { state.metronome = clickBox.checked; } });
  const sound = el("div", { class: "panel" }, el("h2", {}, t("bpSound")),
    vol, filt, el("label", { class: "field" }, t("bpEcho"), echoBox),
    el("p", { class: "hint" }, t("bpCustomHint")));

  const channelList = el("ul", { class: "channels" });
  const addBtn = el("button", { class: "btn", onclick: addChannel }, t("bpAddChannel"));
  const feedback = el("p", { class: "feedback", "aria-live": "polite" });
  const loopPanel = el("div", { class: "panel" }, el("h2", {}, t("bpLoop")),
    tempo, el("label", { class: "field" }, t("bpClick"), clickBox),
    el("h3", { class: "sub" }, t("bpChannels")), channelList,
    el("div", { class: "buttons", style: "justify-content:flex-start" }, addBtn),
    el("p", { class: "hint" }, t("bpLoopHint")),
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

  function say(msg, kind = "") { feedback.className = "feedback " + kind; feedback.textContent = msg; }

  // ---- Playing ----
  const flashTimers = new Map();
  function flash(node, ms = 110) {
    node.classList.remove("hit"); void node.offsetWidth; node.classList.add("hit");
    clearTimeout(flashTimers.get(node));
    flashTimers.set(node, setTimeout(() => node.classList.remove("hit"), ms));
  }
  function hit(i) {
    const c = audio();
    flash(soundEls[i]);
    if (i >= CUSTOM0 && !state.custom[i - CUSTOM0]) { say(t("bpEmptySlot")); return; }
    playSound(i, c.currentTime);
    if (state.recording && state.playing) record(i, c.currentTime);
  }

  // ---- Loop transport ----
  // Absolute step n plays at t0 + n * stepDur; each channel is at n % its length.
  let t0 = 0, nextN = 0, timer = null;
  const skip = new Set(), visualQueue = [];
  const stepDur = () => 60 / state.bpm / 4;

  function record(sound, time) {
    const ch = sel(), n = Math.round((time - t0) / stepDur()), step = mod(n, steps(ch));
    if (ch.hits.some((h) => h.step === step && h.sound === sound)) return;
    const h = { step, sound };
    ch.hits.push(h);
    state.history.push({ ch, hit: h });
    // Already heard live: don't play it again if that step hasn't been scheduled yet.
    if (n >= nextN) skip.add(`${n}:${ch.id}:${sound}`);
    drawChannels(); drawStrip(); syncHash();
  }

  function schedule() {
    const now = ctx.currentTime;
    while (t0 + nextN * stepDur() < now + LOOKAHEAD) {
      const n = nextN, when = Math.max(now, t0 + n * stepDur());
      if (state.metronome && n % 4 === 0) click(ctx, master, when, n % BAR === 0);
      const sounds = [], chans = [];
      for (const ch of state.channels) {
        if (ch.muted) continue;
        const s = n % steps(ch);
        for (const h of ch.hits) {
          if (h.step !== s || skip.delete(`${n}:${ch.id}:${h.sound}`)) continue;
          playSound(h.sound, when);
          sounds.push(h.sound); chans.push(ch.id);
        }
      }
      visualQueue.push({ when, n, sounds, chans });
      nextN++;
    }
  }
  function draw() {
    if (!state.playing) return;
    while (visualQueue.length && visualQueue[0].when <= ctx.currentTime) {
      const v = visualQueue.shift();
      strip.querySelector(".now")?.classList.remove("now");
      strip.children[v.n % steps(sel())]?.classList.add("now");
      v.sounds.forEach((s) => flash(soundEls[s]));
      v.chans.forEach((id) => { const row = channelList.querySelector(`[data-id="${id}"]`); if (row) flash(row, 90); });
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
    // Keep the loop where it is: re-anchor t0 so step nextN stays at its time.
    const nextTime = t0 + nextN * stepDur();
    state.bpm = v;
    if (state.playing) t0 = nextTime - nextN * stepDur();
    if (delayNode) delayNode.delayTime.setTargetAtTime(echoTime(), ctx.currentTime, 0.05);
    syncHash();
  }
  function undo() {
    const last = state.history.pop();
    if (last) last.ch.hits = last.ch.hits.filter((x) => x !== last.hit);
    else sel().hits.pop();
    drawChannels(); drawStrip(); syncHash();
  }
  function clear() {
    const ch = sel();
    ch.hits = [];
    state.history = state.history.filter((h) => h.ch !== ch);
    drawChannels(); drawStrip(); syncHash();
    say(t("bpCleared"));
  }

  // ---- Channels ----
  function addChannel() {
    if (state.channels.length >= MAX_CHANNELS) return;
    state.channels.push(channel());
    state.sel = state.channels.length - 1;
    drawChannels(); drawStrip(); syncHash();
  }
  function removeChannel(ch) {
    if (state.channels.length <= 1) return;
    const i = state.channels.indexOf(ch);
    state.channels.splice(i, 1);
    state.history = state.history.filter((h) => h.ch !== ch);
    if (state.sel >= i && state.sel > 0) state.sel--;
    drawChannels(); drawStrip(); syncHash();
  }
  function setLength(ch, bars) {
    const old = steps(ch);
    ch.bars = bars;
    const len = steps(ch);
    if (len > old) {
      // Longer: repeat what's there to fill the new bars.
      const base = ch.hits.slice();
      for (let off = old; off < len; off += old) for (const h of base) ch.hits.push({ step: h.step + off, sound: h.sound });
    } else ch.hits = ch.hits.filter((h) => h.step < len);
    state.history = state.history.filter((h) => h.ch !== ch);
    drawChannels(); drawStrip(); syncHash();
  }
  function drawChannels() {
    channelList.replaceChildren(...state.channels.map((ch, i) => {
      const pick = el("button", { class: "ch-pick", type: "button", "aria-pressed": String(i === state.sel),
        onclick: () => { state.sel = i; drawChannels(); drawStrip(); } },
        el("strong", {}, t("bpChannel", i + 1)), el("span", {}, t("bpSteps", ch.hits.length)));
      const len = el("select", { "aria-label": t("bpLength"), onchange: () => setLength(ch, Number(len.value)) },
        ...LENGTHS.map((b) => el("option", { value: b }, t("bpBars", b))));
      len.value = ch.bars;
      const mute = el("button", { class: "icon-btn ch-mute", type: "button", "aria-pressed": String(ch.muted),
        title: t("bpMute"), "aria-label": t("bpMute"),
        onclick: () => { ch.muted = !ch.muted; drawChannels(); syncHash(); } }, ch.muted ? "🔇" : "🔊");
      const rm = el("button", { class: "icon-btn", type: "button", title: t("bpRemove"), "aria-label": t("bpRemove"),
        disabled: state.channels.length <= 1, onclick: () => removeChannel(ch) }, "✕");
      return el("li", { class: "ch" + (i === state.sel ? " sel" : "") + (ch.muted ? " muted" : ""), "data-id": ch.id },
        pick, len, mute, rm);
    }));
    addBtn.disabled = state.channels.length >= MAX_CHANNELS;
    undoBtn.disabled = !state.history.length && !sel().hits.length;
    clearBtn.disabled = !sel().hits.length;
  }

  function drawTransport() {
    playBtn.textContent = state.playing ? t("bpStop") : t("bpPlay");
    recBtn.textContent = state.recording ? t("bpRecOn") : t("bpRec");
    recBtn.classList.toggle("rec-on", state.recording);
    recBtn.setAttribute("aria-pressed", String(state.recording));
    strip.classList.toggle("rec", state.recording);
  }
  function drawStrip() {
    const ch = sel(), len = steps(ch), used = new Set(ch.hits.map((h) => h.step));
    if (strip.children.length !== len) {
      strip.replaceChildren(...Array.from({ length: len }, () => el("span")));
      strip.style.gridTemplateColumns = `repeat(${len}, 1fr)`;
    }
    [...strip.children].forEach((s, i) => s.classList.toggle("has", used.has(i)));
  }

  // ---- Your sounds: recorded from the microphone, kept in this browser ----
  const DB = "beat-pads", STORE = "sounds";
  function db() {
    return new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  async function store(k, value) {
    try {
      const d = await db();
      const tx = d.transaction(STORE, "readwrite");
      if (value) tx.objectStore(STORE).put(value, k); else tx.objectStore(STORE).delete(k);
    } catch (e) { /* storage is optional */ }
  }
  async function loadSounds() {
    try {
      const d = await db();
      const tx = d.transaction(STORE, "readonly");
      await Promise.all(slots.map((_, k) => new Promise((res) => {
        const r = tx.objectStore(STORE).get(k);
        r.onsuccess = () => { if (r.result) state.custom[k] = toBuffer(r.result.data, r.result.rate); res(); };
        r.onerror = () => res();
      })));
    } catch (e) { /* storage is optional */ }
    drawSlots();
  }
  function toBuffer(data, rate) {
    const b = new AudioBuffer({ length: data.length, sampleRate: rate, numberOfChannels: 1 });
    b.copyToChannel(data, 0);
    return b;
  }

  let mic = null; // the recording in progress
  async function toggleMic(k) {
    if (mic) { const same = mic.k === k; finishMic(); if (same) return; }
    const c = audio();
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (e) { say(t("bpMicError"), "bad"); return; }
    // Capture raw samples (no codecs involved), at most MAX_REC seconds.
    const src = c.createMediaStreamSource(stream), node = c.createScriptProcessor(4096, 1, 1), sink = c.createGain();
    sink.gain.value = 0;
    const max = MAX_REC * c.sampleRate;
    const m = mic = { k, stream, src, node, sink, chunks: [], len: 0, rate: c.sampleRate, started: performance.now() };
    node.onaudioprocess = (e) => {
      if (mic !== m) return;
      const d = e.inputBuffer.getChannelData(0).slice(0, max - m.len);
      m.chunks.push(d); m.len += d.length;
      if (m.len >= max) finishMic();
    };
    src.connect(node); node.connect(sink); sink.connect(c.destination);
    m.timer = setInterval(drawSlots, 100);
    say(t("bpRecording", k + 1));
    drawSlots();
  }
  function finishMic() {
    if (!mic) return;
    const m = mic; mic = null;
    clearInterval(m.timer);
    m.node.onaudioprocess = null;
    m.src.disconnect(); m.node.disconnect(); m.sink.disconnect();
    m.stream.getTracks().forEach((tr) => tr.stop());
    if (m.cancel) return;
    const all = new Float32Array(m.len);
    let o = 0; for (const c of m.chunks) { all.set(c, o); o += c.length; }
    const data = trim(all, m.rate);
    if (!data) { say(t("bpTooQuiet"), "bad"); drawSlots(); return; }
    state.custom[m.k] = toBuffer(data, m.rate);
    store(m.k, { data, rate: m.rate });
    say(t("bpSaved", m.k + 1), "ok");
    drawSlots();
  }
  // Cut silence at both ends, fade the edges and bring the level up.
  function trim(x, rate) {
    let peak = 0; for (const v of x) peak = Math.max(peak, Math.abs(v));
    if (peak < 0.01) return null;
    const th = peak * 0.08;
    let a = 0, b = x.length - 1;
    while (a < b && Math.abs(x[a]) < th) a++;
    while (b > a && Math.abs(x[b]) < th * 0.5) b--;
    a = Math.max(0, a - Math.round(rate * 0.005));
    b = Math.min(x.length, b + Math.round(rate * 0.08));
    const out = x.slice(a, b), gain = Math.min(4, 0.9 / peak), fade = Math.min(out.length >> 1, Math.round(rate * 0.004));
    for (let i = 0; i < out.length; i++) out[i] *= gain;
    for (let i = 0; i < fade; i++) { out[i] *= i / fade; out[out.length - 1 - i] *= i / fade; }
    return out;
  }
  function deleteSound(k) {
    if (mic && mic.k === k) { mic.cancel = true; finishMic(); drawSlots(); return; }
    state.custom[k] = null;
    store(k, null);
    drawSlots();
  }
  function drawSlots() {
    slots.forEach((s, k) => {
      const rec = !!mic && mic.k === k, has = !!state.custom[k];
      s.box.classList.toggle("recording", rec);
      s.box.classList.toggle("empty", !has && !rec);
      s.mic.textContent = rec ? "⏹" : "🎙";
      s.mic.title = rec ? t("bpRecStop") : t("bpRecSound");
      s.mic.setAttribute("aria-label", s.mic.title);
      s.del.hidden = !has && !rec;
      s.name.textContent = rec
        ? `● ${Math.max(0, MAX_REC - (performance.now() - mic.started) / 1000).toFixed(1)} s`
        : has ? t("bpCustomName", k + 1) : t("bpEmpty1");
    });
  }

  // ---- Sharing, fullscreen, rules ----
  async function share() {
    if (!state.channels.some((ch) => ch.hits.length)) { say(t("bpEmpty"), "bad"); return; }
    syncHash();
    try {
      await navigator.clipboard.writeText(location.href);
      say(t("linkCopied"), "ok");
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
    const tg = e.target;
    if (tg.tagName === "SELECT" || (tg.tagName === "INPUT" && tg.type !== "checkbox" && tg.type !== "range")) return;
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
    if ((h.get("c") || "") === encodeChannels()) return;
    state.channels = decodeChannels(h); state.sel = 0; state.history = [];
    drawChannels(); drawStrip();
  });

  drawTransport();
  drawChannels();
  drawStrip();
  drawSlots();
  loadSounds();
})();
