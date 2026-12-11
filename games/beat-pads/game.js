// Beat Pads: a DJ-style soundboard. 16 synthesized pads, a chromatic piano
// octave and a row of pads you record yourself, each with its own effects,
// played by tap, click or keyboard, plus a loop recorder with up to 8
// channels. Loop, tempo and effects travel in the link.
(function () {
  "use strict";
  const t = I18N.t;
  const { voices, pianoKeys, pianoSharps, click } = BeatSounds;
  const BAR = 16;                 // 16th notes per bar
  const LENGTHS = [1, 2, 4];      // channel lengths in bars
  const DEFAULT_BARS = 2;
  const MAX_CHANNELS = 8;
  const CUSTOM = 4;               // recordable pads
  const MAX_REC = 5;              // seconds per recorded sound
  const LOOKAHEAD = 0.12;         // seconds of audio scheduled ahead
  const HAT = 3, OPEN_HAT = 4;    // a closed hat cuts the open hat, like on a real kit

  // Every playable sound has a fixed index (kept stable for old links):
  // 0–15 pads, 16–23 piano white keys, 24–27 your sounds, 28–32 piano black keys.
  const PIANO0 = 16, CUSTOM0 = 24, SHARP0 = 28, NSOUNDS = 33;
  const synth = (i) => i < PIANO0 ? voices[i] : i < CUSTOM0 ? pianoKeys[i - PIANO0] : i >= SHARP0 ? pianoSharps[i - SHARP0] : null;
  const isCustom = (i) => i >= CUSTOM0 && i < SHARP0;
  // Physical keys (KeyboardEvent.code), so the blocks work on any layout.
  // The piano's black keys sit on the row below the white ones, like a tracker.
  const CODES = ["Digit1", "Digit2", "Digit3", "Digit4", "KeyQ", "KeyW", "KeyE", "KeyR",
                 "KeyA", "KeyS", "KeyD", "KeyF", "KeyZ", "KeyX", "KeyC", "KeyV",
                 "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0", "Minus", "Equal",
                 "KeyG", "KeyH", "KeyJ", "KeyK",
                 "KeyT", "KeyY", "KeyI", "KeyO", "KeyP"];
  const DEFAULT_CAPS = { Minus: "-", Equal: "=" };
  const LIVE_CODES = ["KeyB", "KeyN", "KeyM", "Comma", "Period"];
  const ALL_CODES = CODES.concat(LIVE_CODES);
  Object.assign(DEFAULT_CAPS, { Comma: ",", Period: "." });
  const keyLabel = (i) => DEFAULT_CAPS[ALL_CODES[i]] || ALL_CODES[i].replace(/^(Digit|Key)/, "");
  const soundName = (i) => i < PIANO0 ? t("bpPads")[i]
    : i < CUSTOM0 ? `${t("bpPiano")} ${t("bpNotes")[i - PIANO0]}`
    : i < SHARP0 ? t("bpCustomName", i - CUSTOM0 + 1)
    : `${t("bpPiano")} ${t("bpSharps")[i - SHARP0]}`;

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

  // ---- Sound settings per pad/key (set in edit mode) ----
  // Each is stored as a small whole number so it fits one base-32 character in the link.
  const FX = [
    { id: "pitch", label: "bpPitch", min: -12, max: 12, def: 0, fmt: (v) => (v > 0 ? "+" : "") + v },
    { id: "level", label: "bpLevel", min: 0, max: 15, def: 10, fmt: (v) => `${v * 10}%` },
    { id: "pan", label: "bpPan", min: -5, max: 5, def: 0, fmt: (v) => v === 0 ? "C" : (v < 0 ? "L" : "R") + Math.abs(v * 20) },
    { id: "rev", label: "bpReverse", min: 0, max: 1, def: 0, toggle: true },
  ];
  // The previous version's f= links had these 7 fields; only pitch, level, pan and reverse are kept.
  const OLD_FX = ["pitch", "level", "pan", "drive", "verb", "echo", "rev"];
  const fxDefault = () => Object.fromEntries(FX.map((f) => [f.id, f.def]));
  const fxIsDefault = (fx) => FX.every((f) => fx[f.id] === f.def);

  // ---- Channels, tempo, effects come from the link ----
  let nextId = 1;
  const channel = (bars = DEFAULT_BARS, muted = false, hits = []) => ({ id: nextId++, bars, muted, hits });
  const hash = new URLSearchParams(location.hash.slice(1));
  const state = {
    bpm: clamp(Number(hash.get("b")) || 110, 60, 180),
    channels: decodeChannels(hash),
    fx: hash.get("e") != null ? decodeFx(hash.get("e"), FX.map((f) => f.id)) : decodeFx(hash.get("f") || "", OLD_FX),
    sel: 0,
    fxSound: -1,                  // the sound open in the edit popup
    editMode: false,
    stutter: 8,                   // stutter length: 1/4, 1/8 or 1/16 note
    playing: false, recording: false,
    volume: 0.8, filter: 1, echo: false, metronome: true,
    history: [],                  // [{ ch, hit }] for undo
    custom: new Array(CUSTOM).fill(null), // AudioBuffers you recorded
  };
  const sel = () => state.channels[state.sel];
  const steps = (ch) => ch.bars * BAR;
  const fxOf = (i) => state.fx[i] || fxDefault();

  // Link format: k=<channel>.<channel>…, each "<bars><- or x for muted><hits>",
  // a hit being 3 base-32 characters of step*64+sound.
  // Older links: c= (same, step*32+sound) and l= (one 2-bar channel, step*16+pad).
  function encodeChannels() {
    return state.channels.map((ch) => ch.bars + (ch.muted ? "x" : "-") +
      ch.hits.map((h) => (h.step * 64 + h.sound).toString(32).padStart(3, "0")).join("")).join(".");
  }
  function decodeChannels(p) {
    const out = [], mult = p.get("k") != null ? 64 : 32;
    for (const part of (p.get("k") ?? p.get("c") ?? "").split(".").slice(0, MAX_CHANNELS)) {
      const m = /^([0-9])([-x])([0-9a-v]*)$/.exec(part);
      if (!m) continue;
      const bars = LENGTHS.includes(Number(m[1])) ? Number(m[1]) : DEFAULT_BARS;
      const hits = [];
      for (let i = 0; i + 2 < m[3].length; i += 3) {
        const v = parseInt(m[3].slice(i, i + 3), 32), step = Math.floor(v / mult), sound = v % mult;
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
  // e=: per sound, 2 characters of sound index then one character per setting (value - min).
  function encodeFx() {
    return Object.entries(state.fx).filter(([, fx]) => !fxIsDefault(fx)).map(([i, fx]) =>
      Number(i).toString(32).padStart(2, "0") + FX.map((f) => (fx[f.id] - f.min).toString(32)).join("")).join("");
  }
  function decodeFx(s, ids) {
    const out = {}, w = 2 + ids.length;
    for (let k = 0; k + w <= s.length; k += w) {
      const i = parseInt(s.slice(k, k + 2), 32);
      if (!(i >= 0 && i < NSOUNDS)) continue;
      const fx = fxDefault();
      ids.forEach((id, j) => {
        const f = FX.find((x) => x.id === id);
        if (!f) return;
        const v = parseInt(s[k + 2 + j], 32) + f.min;
        if (!Number.isNaN(v)) fx[id] = clamp(v, f.min, f.max);
      });
      if (!fxIsDefault(fx)) out[i] = fx;
    }
    return out;
  }
  function syncHash() {
    const p = new URLSearchParams({ b: state.bpm });
    if (state.channels.some((ch) => ch.hits.length) || state.channels.length > 1) p.set("k", encodeChannels());
    const f = encodeFx();
    if (f) p.set("e", f);
    history.replaceState(null, "", "#" + p.toString());
  }

  // ---- Sounds rendered to buffers once, so every one can be pitched, reversed and shaped ----
  const RATE = 44100, buffers = [], reversed = [];
  let rendered = false;
  async function renderAll() {
    try {
      for (let i = 0; i < NSOUNDS; i++) {
        const v = synth(i);
        if (!v) continue;
        const oc = new OfflineAudioContext(1, RATE * 2, RATE);
        v.play(oc, oc.destination, 0);
        buffers[i] = trimTail(await oc.startRendering());
      }
      rendered = true;
    } catch (e) { /* fall back to live synthesis */ }
  }
  function trimTail(b) {
    const d = b.getChannelData(0);
    let end = d.length;
    while (end > 1 && Math.abs(d[end - 1]) < 1e-4) end--;
    const out = new AudioBuffer({ length: Math.max(1, end), sampleRate: b.sampleRate, numberOfChannels: 1 });
    out.copyToChannel(d.slice(0, end), 0);
    return out;
  }
  function bufferOf(i, rev) {
    const b = isCustom(i) ? state.custom[i - CUSTOM0] : buffers[i];
    if (!b || !rev) return b;
    if (reversed[i] && reversed[i].src === b) return reversed[i].buf;
    const d = b.getChannelData(0).slice().reverse();
    const r = new AudioBuffer({ length: d.length, sampleRate: b.sampleRate, numberOfChannels: 1 });
    r.copyToChannel(d, 0);
    reversed[i] = { src: b, buf: r };
    return r;
  }

  // ---- Audio graph ----
  // sounds -> bus -> bitcrush -> sweep filter -> stutter -> master filter -> tape stop -> volume -> limiter,
  // with the reverb throw sent from after the sweep, and the master echo after tape stop.
  let ctx, bus, lp, echoSend, master, delayNode, openHat = null;
  const live = {};          // live-effect nodes
  const active = new Set(); // buffer sources still playing, so tape stop can slow them down
  // Echo follows the tempo: a dotted eighth, the classic DJ delay.
  const echoTime = () => Math.min(0.99, (60 / state.bpm) * 0.75);
  function audio() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return ctx; }
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "interactive" });
    bus = ctx.createGain();
    lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 6;
    // Bitcrush: a 4-bit staircase, crossfaded with the dry sound.
    const crushDry = ctx.createGain(), crushWet = ctx.createGain(), crusher = ctx.createWaveShaper();
    const steps = new Float32Array(4096);
    for (let i = 0; i < 4096; i++) steps[i] = Math.round((i / 2048 - 1) * 7) / 7;
    crusher.curve = steps; crushWet.gain.value = 0;
    // Filter sweep.
    const sweep = ctx.createBiquadFilter();
    sweep.type = "lowpass"; sweep.frequency.value = 20000; sweep.Q.value = 1;
    bus.connect(crushDry); crushDry.connect(sweep);
    bus.connect(crusher); crusher.connect(crushWet); crushWet.connect(sweep);
    // Stutter: a delay line that captures one slice and loops it with full feedback.
    const stDry = ctx.createGain(), stIn = ctx.createGain(), stDelay = ctx.createDelay(2), stFb = ctx.createGain(), stOut = ctx.createGain();
    stIn.gain.value = 0; stFb.gain.value = 0; stOut.gain.value = 0;
    sweep.connect(stDry); stDry.connect(lp);
    sweep.connect(stIn); stIn.connect(stDelay); stDelay.connect(stFb); stFb.connect(stDelay); stDelay.connect(stOut); stOut.connect(lp);
    // Reverb throw: a convolver with a made-up 3 s room (decaying stereo noise).
    const reverb = ctx.createConvolver(), throwSend = ctx.createGain();
    const len = Math.round(ctx.sampleRate * 3), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5);
    }
    reverb.buffer = ir; throwSend.gain.value = 0;
    sweep.connect(throwSend); throwSend.connect(reverb); reverb.connect(lp);
    // Tape stop.
    const tape = ctx.createGain();
    Object.assign(live, { crushDry, crushWet, sweep, stDry, stIn, stDelay, stFb, stOut, throwSend, tape });
    master = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6; limiter.ratio.value = 12;
    const delay = delayNode = ctx.createDelay(1), fb = ctx.createGain();
    delay.delayTime.value = echoTime();
    echoSend = ctx.createGain();
    fb.gain.value = 0.38;
    lp.connect(tape); tape.connect(master);
    tape.connect(echoSend); echoSend.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(master);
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
    const fx = fxOf(i);
    const buf = rendered || isCustom(i) ? bufferOf(i, fx.rev) : null;
    if (isCustom(i) && !buf) return;
    // Per-sound chain: source (pitch, reverse) -> level -> pan -> bus.
    const out = ctx.createGain();
    out.gain.value = fx.level / 10 * (isCustom(i) ? 0.9 : 1);
    let tail = out;
    if (fx.pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = fx.pan / 5; out.connect(p); tail = p;
    }
    tail.connect(bus);
    if (i === HAT && openHat) { openHat.gain.setTargetAtTime(0, when, 0.01); openHat = null; }
    if (i === OPEN_HAT) openHat = out;
    if (buf) {
      const s = ctx.createBufferSource();
      s.buffer = buf; s.playbackRate.value = Math.pow(2, fx.pitch / 12);
      s.connect(out); s.start(when);
      active.add(s); s.onended = () => active.delete(s);
    } else synth(i).play(ctx, out, when); // buffers not rendered yet
  }

  // ---- Live effects: active while a button (or its key) is held ----
  const stepAt = (time) => state.playing ? t0 + Math.ceil((time - t0) / stepDur() - 0.01) * stepDur() : time;
  function ramp(param, value, time, secs) {
    param.cancelScheduledValues(time);
    param.setValueAtTime(param.value, time);
    param.linearRampToValueAtTime(value, time + secs);
  }
  const LIVE = [
    { id: "sweep", code: "KeyB", label: "bpFxSweep",
      on(t) {
        const f = live.sweep.frequency;
        f.cancelScheduledValues(t); f.setValueAtTime(f.value, t); f.exponentialRampToValueAtTime(300, t + 1.6);
        live.sweep.Q.setTargetAtTime(9, t, 0.3);
      },
      off(t) {
        const f = live.sweep.frequency;
        f.cancelScheduledValues(t); f.setValueAtTime(f.value, t); f.exponentialRampToValueAtTime(20000, t + 0.3);
        live.sweep.Q.setTargetAtTime(1, t, 0.05);
      } },
    { id: "stutter", code: "KeyN", label: "bpFxStutter",
      on(now) {
        // Capture one slice from the next 16th note, then repeat it.
        const L = (60 / state.bpm) * 4 / state.stutter, t = stepAt(now);
        live.stDelay.delayTime.setValueAtTime(L, now);
        ramp(live.stIn.gain, 1, t, 0.003); ramp(live.stIn.gain, 0, t + L - 0.003, 0.003);
        live.stFb.gain.setValueAtTime(1, t);
        ramp(live.stOut.gain, 1, t + L, 0.003); ramp(live.stDry.gain, 0, t + L, 0.003);
      },
      off(t) {
        ramp(live.stIn.gain, 0, t, 0.003); ramp(live.stOut.gain, 0, t, 0.006);
        ramp(live.stFb.gain, 0, t, 0.006); ramp(live.stDry.gain, 1, t, 0.006);
      } },
    { id: "tape", code: "KeyM", label: "bpFxTape",
      on(t) {
        ramp(live.tape.gain, 0, t, 0.9);
        for (const s of active) { ramp(s.playbackRate, 0.05, t, 0.9); s.slowed = true; }
      },
      off(t) {
        ramp(live.tape.gain, 1, t, 0.06);
        for (const s of active) if (s.slowed) try { s.stop(t + 0.04); } catch (e) { /* already stopped */ }
      } },
    { id: "crush", code: "Comma", label: "bpFxCrush",
      on(t) { ramp(live.crushWet.gain, 0.8, t, 0.01); ramp(live.crushDry.gain, 0, t, 0.01); },
      off(t) { ramp(live.crushWet.gain, 0, t, 0.01); ramp(live.crushDry.gain, 1, t, 0.01); } },
    { id: "throw", code: "Period", label: "bpFxThrow",
      on(t) { ramp(live.throwSend.gain, 1.3, t, 0.03); },
      off(t) { ramp(live.throwSend.gain, 0, t, 0.08); } },
  ];
  const liveOn = new Set();
  function liveStart(k) {
    if (liveOn.has(k)) return;
    const c = audio();
    liveOn.add(k); LIVE[k].on(c.currentTime); liveEls[k].classList.add("on");
  }
  function liveStop(k) {
    if (!liveOn.has(k)) return;
    liveOn.delete(k); LIVE[k].off(ctx.currentTime); liveEls[k].classList.remove("on");
  }

  // ---- Markup: pads, your sounds, piano ----
  const soundEls = [];  // the button for each sound index, to light up
  function playable(b, i) {
    let press = null;
    const cancelPress = () => { clearTimeout(press); press = null; };
    b.addEventListener("pointerdown", (e) => {
      if (e.button > 0) return;
      e.preventDefault();
      hit(i, true);
      // Long press opens the sound's settings.
      if (!state.editMode) press = setTimeout(() => { press = null; openEdit(i); }, 500);
    });
    for (const ev of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(ev, cancelPress);
    b.addEventListener("contextmenu", (e) => { e.preventDefault(); cancelPress(); openEdit(i); });
    b.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); hit(i); } });
    b.dataset.sound = i;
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

  const whiteEls = pianoKeys.map((_, k) => playable(el("button", { class: "piano-key", type: "button", "aria-label": t("bpNotes")[k] },
    el("span", { class: "note" }, t("bpNotes")[k]), el("span", { class: "key" }, keyLabel(PIANO0 + k))), PIANO0 + k));
  // Black keys sit between white keys 0|1, 1|2, 3|4, 4|5 and 5|6.
  const blackEls = pianoSharps.map((_, k) => {
    const b = playable(el("button", { class: "piano-key black", type: "button", "aria-label": t("bpSharps")[k] },
      el("span", { class: "key" }, keyLabel(SHARP0 + k))), SHARP0 + k);
    b.style.left = `calc(10px + (100% - 20px) * ${[1, 2, 4, 5, 6][k] / 8} - 3.25%)`;
    return b;
  });
  const piano = el("div", { class: "piano", role: "group", "aria-label": t("bpPiano") },
    el("div", { class: "whites" }, ...whiteEls), ...blackEls);

  // Show the real key caps for this keyboard layout (e.g. A instead of Q on AZERTY).
  if (navigator.keyboard && navigator.keyboard.getLayoutMap) {
    navigator.keyboard.getLayoutMap().then((map) => {
      soundEls.forEach((b, i) => {
        const k = map.get(CODES[i]);
        if (k) b.querySelector(".key").textContent = k.toUpperCase();
      });
      liveEls.forEach((b, k) => {
        const c = map.get(LIVE_CODES[k]);
        if (c) b.querySelector(".key").textContent = c.toUpperCase();
      });
    }).catch(() => {});
  }

  const liveEls = LIVE.map((f, k) => {
    const b = el("button", { class: "live-btn", type: "button", "data-fx": f.id },
      el("span", { class: "name" }, t(f.label)), el("span", { class: "key" }, keyLabel(CODES.length + k)));
    b.addEventListener("pointerdown", (e) => { if (e.button > 0) return; e.preventDefault(); b.setPointerCapture?.(e.pointerId); liveStart(k); });
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, () => liveStop(k));
    b.addEventListener("contextmenu", (e) => e.preventDefault());
    return b;
  });
  const rateEls = [4, 8, 16].map((r) => el("button", { class: "rate", type: "button", "aria-pressed": String(r === state.stutter),
    onclick: () => { state.stutter = r; rateEls.forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.r == r))); } }, `1/${r}`));
  rateEls.forEach((x, k) => (x.dataset.r = [4, 8, 16][k]));
  const liveBar = el("div", { class: "live-bar", role: "group", "aria-label": t("bpLiveFx") },
    ...liveEls, el("div", { class: "rates", role: "group", "aria-label": t("bpFxStutter") }, ...rateEls));

  const lanes = el("div", { class: "lanes" });
  const playBtn = el("button", { class: "btn primary", onclick: togglePlay }, t("bpPlay"));
  const recBtn = el("button", { class: "btn", onclick: toggleRec }, t("bpRec"));
  const undoBtn = el("button", { class: "btn", onclick: undo }, t("bpUndo"));
  const clearBtn = el("button", { class: "btn", onclick: clear }, t("bpClear"));
  const fsBtn = el("button", { class: "btn", onclick: present }, t("fullscreen"));
  const editBtn = el("button", { class: "btn", "aria-pressed": "false", onclick: toggleEdit }, t("bpEditMode"));
  const stageHint = el("p", { class: "hint" }, t("bpTapHint"));
  const stage = el("section", { class: "stage" },
    el("div", { class: "deck" }, grid, customRow, piano),
    liveBar,
    lanes,
    el("div", { class: "buttons" }, playBtn, recBtn, undoBtn, clearBtn, editBtn, fsBtn),
    stageHint);

  function slider(label, min, max, step, value, fmt, onInput) {
    const out = el("output", {}, fmt(value));
    const inp = el("input", { type: "range", min, max, step, value, "aria-label": label });
    inp.addEventListener("input", () => { const v = Number(inp.value); out.textContent = fmt(v); onInput(v); });
    const field = el("label", { class: "field" }, label, el("span", { class: "range" }, inp, out));
    field.set = (v) => { inp.value = v; out.textContent = fmt(v); };
    return field;
  }
  const tempo = slider(t("bpTempo"), 60, 180, 1, state.bpm, (v) => `${v}`, setBpm);
  const vol = slider(t("bpVolume"), 0, 1, 0.01, state.volume, (v) => `${Math.round(v * 100)}%`, (v) => { state.volume = v; applyMix(); });
  const filt = slider(t("bpFilter"), 0, 1, 0.01, state.filter, (v) => `${Math.round(v * 100)}%`, (v) => { state.filter = v; applyMix(); });
  const echoBox = el("input", { type: "checkbox", onchange: () => { state.echo = echoBox.checked; applyMix(); } });
  const clickBox = el("input", { type: "checkbox", checked: true, onchange: () => { state.metronome = clickBox.checked; } });
  const sound = el("div", { class: "panel" }, el("h2", {}, t("bpMaster")),
    vol, filt, el("label", { class: "field" }, t("bpEchoAll"), echoBox),
    el("p", { class: "hint" }, t("bpCustomHint")));

  // Edit popup: the settings of one sound, opened from edit mode, a long press or a right-click.
  const fxFields = FX.map((f) => {
    if (f.toggle) {
      const box = el("input", { type: "checkbox", onchange: () => setFx(f.id, box.checked ? 1 : 0) });
      const field = el("label", { class: "field" }, t(f.label), box);
      field.set = (v) => { box.checked = !!v; };
      return field;
    }
    return slider(t(f.label), f.min, f.max, 1, f.def, f.fmt, (v) => setFx(f.id, v));
  });
  const popTitle = el("h2", {});
  const pop = el("div", { class: "fx-pop", role: "dialog", hidden: true },
    el("div", { class: "pop-head" }, popTitle,
      el("button", { class: "icon-btn", type: "button", "aria-label": t("close"), onclick: closeEdit }, "✕")),
    ...fxFields,
    el("div", { class: "buttons", style: "justify-content:space-between;margin-top:.5rem" },
      el("button", { class: "btn", type: "button", onclick: () => { audio(); playSound(state.fxSound, ctx.currentTime); flash(soundEls[state.fxSound]); } }, "▶"),
      el("button", { class: "btn", type: "button", onclick: resetFx }, t("bpFxReset")),
      el("button", { class: "btn primary", type: "button", onclick: closeEdit }, t("bpFxDone"))));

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
    dialog, pop);
  document.title = t("bpTitle") + " · " + t("portalTitle");

  function say(msg, kind = "") { feedback.className = "feedback " + kind; feedback.textContent = msg; }

  // ---- Effects ----
  function setFx(id, v) {
    const i = state.fxSound, fx = { ...fxOf(i), [id]: v };
    if (fxIsDefault(fx)) delete state.fx[i]; else state.fx[i] = fx;
    markFx(); syncHash();
  }
  function resetFx() { delete state.fx[state.fxSound]; drawFx(); syncHash(); }
  function drawFx() {
    if (state.fxSound >= 0) {
      const fx = fxOf(state.fxSound);
      FX.forEach((f, j) => fxFields[j].set(fx[f.id]));
    }
    soundEls.forEach((b) => b.classList.toggle("editing", !pop.hidden && Number(b.dataset.sound) === state.fxSound));
    markFx();
  }
  function openEdit(i) {
    state.fxSound = i;
    popTitle.textContent = soundName(i);
    pop.hidden = false;
    drawFx();
    // Place the popup next to the pad: below it if there is room, otherwise above.
    const r = soundEls[i].getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight, m = 8;
    const left = clamp(r.left + r.width / 2 - pw / 2, m, innerWidth - pw - m);
    const top = r.bottom + m + ph <= innerHeight ? r.bottom + m : Math.max(m, r.top - ph - m);
    pop.style.left = left + "px"; pop.style.top = top + "px";
  }
  function closeEdit() { pop.hidden = true; drawFx(); }
  function toggleEdit() {
    state.editMode = !state.editMode;
    document.body.classList.toggle("edit-mode", state.editMode);
    editBtn.setAttribute("aria-pressed", String(state.editMode));
    editBtn.textContent = state.editMode ? t("bpEditDone") : t("bpEditMode");
    stageHint.textContent = state.editMode ? t("bpEditHint") : t("bpTapHint");
    if (!state.editMode) closeEdit();
  }
  document.addEventListener("pointerdown", (e) => {
    if (pop.hidden || pop.contains(e.target) || e.target.closest("[data-sound]")) return;
    closeEdit();
  });
  function markFx() { soundEls.forEach((b, i) => b.classList.toggle("has-fx", !!state.fx[i])); }

  // ---- Playing ----
  const flashTimers = new Map();
  function flash(node, ms = 110) {
    node.classList.remove("hit"); void node.offsetWidth; node.classList.add("hit");
    clearTimeout(flashTimers.get(node));
    flashTimers.set(node, setTimeout(() => node.classList.remove("hit"), ms));
  }
  function hit(i, byPointer) {
    const c = audio();
    flash(soundEls[i]);
    const editing = state.editMode && byPointer;
    if (editing) openEdit(i); // edit mode: tapping picks the sound (and previews it), it doesn't record
    if (isCustom(i) && !state.custom[i - CUSTOM0]) { say(t("bpEmptySlot")); return; }
    playSound(i, c.currentTime);
    if (!editing && state.recording && state.playing) record(i, c.currentTime);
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
    drawChannels(); drawLanes(); syncHash();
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
      showPlayhead(v.n);
      v.sounds.forEach((s) => flash(soundEls[s]));
      v.chans.forEach((id) => {
        for (const node of document.querySelectorAll(`[data-ch="${id}"]`)) flash(node, 90);
      });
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
    showPlayhead(-1);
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
    drawChannels(); drawLanes(); syncHash();
  }
  function clear() {
    const ch = sel();
    ch.hits = [];
    state.history = state.history.filter((h) => h.ch !== ch);
    drawChannels(); drawLanes(); syncHash();
    say(t("bpCleared"));
  }

  // ---- Channels ----
  function select(i) { state.sel = i; drawChannels(); drawLanes(); }
  function addChannel() {
    if (state.channels.length >= MAX_CHANNELS) return;
    state.channels.push(channel());
    state.sel = state.channels.length - 1;
    drawChannels(); drawLanes(); syncHash();
  }
  function removeChannel(ch) {
    if (state.channels.length <= 1) return;
    const i = state.channels.indexOf(ch);
    state.channels.splice(i, 1);
    state.history = state.history.filter((h) => h.ch !== ch);
    if (state.sel >= i && state.sel > 0) state.sel--;
    drawChannels(); drawLanes(); syncHash();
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
    drawChannels(); drawLanes(); syncHash();
  }
  function toggleMute(ch) { ch.muted = !ch.muted; drawChannels(); drawLanes(); syncHash(); }
  function drawChannels() {
    channelList.replaceChildren(...state.channels.map((ch, i) => {
      const pick = el("button", { class: "ch-pick", type: "button", "aria-pressed": String(i === state.sel), onclick: () => select(i) },
        el("strong", {}, t("bpChannel", i + 1)), el("span", {}, t("bpSteps", ch.hits.length)));
      const len = el("select", { "aria-label": t("bpLength"), onchange: () => setLength(ch, Number(len.value)) },
        ...LENGTHS.map((b) => el("option", { value: b }, t("bpBars", b))));
      len.value = ch.bars;
      const mute = el("button", { class: "icon-btn ch-mute", type: "button", "aria-pressed": String(ch.muted),
        title: t("bpMute"), "aria-label": t("bpMute"), onclick: () => toggleMute(ch) }, ch.muted ? "🔇" : "🔊");
      const rm = el("button", { class: "icon-btn", type: "button", title: t("bpRemove"), "aria-label": t("bpRemove"),
        disabled: state.channels.length <= 1, onclick: () => removeChannel(ch) }, "✕");
      return el("li", { class: "ch" + (i === state.sel ? " sel" : "") + (ch.muted ? " muted" : ""), "data-ch": ch.id },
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
    lanes.classList.toggle("rec", state.recording);
  }
  // One lane per channel, all on the same time scale (the longest channel).
  // A shorter channel shows its pattern repeating, dimmed, after its first pass.
  let span = BAR, playCol = -1;
  function drawLanes() {
    span = Math.max(...state.channels.map(steps));
    lanes.style.setProperty("--cols", span);
    lanes.replaceChildren(...state.channels.map((ch, i) => {
      const len = steps(ch), used = new Set(ch.hits.map((h) => h.step));
      const cells = el("div", { class: "cells" }, ...Array.from({ length: span }, (_, c) => {
        const cls = [];
        if (used.has(c % len)) cls.push("has");
        if (c >= len) cls.push("echo");
        if (c % BAR === 0) cls.push("bar");
        return el("span", cls.length ? { class: cls.join(" ") } : {});
      }));
      return el("div", { class: "lane" + (i === state.sel ? " sel" : "") + (ch.muted ? " muted" : ""), "data-ch": ch.id,
        title: t("bpChannel", i + 1), onclick: () => select(i) },
        el("button", { class: "lane-mute", type: "button", "aria-label": `${t("bpMute")} ${t("bpChannel", i + 1)}`,
          "aria-pressed": String(ch.muted), onclick: (e) => { e.stopPropagation(); toggleMute(ch); } }, String(i + 1)),
        cells);
    }));
    const c = playCol; playCol = -1; showPlayhead(c);
  }
  function showPlayhead(n) {
    const col = n < 0 ? -1 : n % span;
    if (col === playCol) return;
    lanes.querySelectorAll(".now").forEach((s) => s.classList.remove("now"));
    playCol = col;
    if (col < 0) return;
    for (const lane of lanes.children) lane.lastChild.children[col]?.classList.add("now");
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
    if (e.key === "Escape") { document.body.classList.remove("presenting"); closeEdit(); }
    if (dialog.open || e.ctrlKey || e.metaKey || e.altKey) return;
    const tg = e.target;
    if (tg.tagName === "SELECT" || (tg.tagName === "INPUT" && tg.type !== "checkbox" && tg.type !== "range")) return;
    const lf = LIVE_CODES.indexOf(e.code);
    if (lf >= 0) { e.preventDefault(); liveStart(lf); return; }
    const i = CODES.indexOf(e.code);
    if (i >= 0) {
      e.preventDefault();
      if (held.has(e.code)) return; // ignore key repeat
      held.add(e.code); hit(i);
      return;
    }
    if (e.code === "Space") { e.preventDefault(); togglePlay(); }
  });
  document.addEventListener("keyup", (e) => {
    held.delete(e.code);
    const lf = LIVE_CODES.indexOf(e.code);
    if (lf >= 0) liveStop(lf);
  });
  window.addEventListener("blur", () => { held.clear(); LIVE.forEach((_, k) => liveStop(k)); });
  window.addEventListener("hashchange", () => {
    const h = new URLSearchParams(location.hash.slice(1));
    if ((h.get("k") || "") !== encodeChannels()) {
      state.channels = decodeChannels(h); state.sel = 0; state.history = [];
      drawChannels(); drawLanes();
    }
    if ((h.get("e") || "") !== encodeFx()) { state.fx = decodeFx(h.get("e") || "", FX.map((f) => f.id)); drawFx(); }
  });

  drawTransport();
  drawChannels();
  drawLanes();
  drawSlots();
  drawFx();
  loadSounds();
  renderAll();
})();
