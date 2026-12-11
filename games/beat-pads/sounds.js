// Beat Pads sounds: every sound is synthesized live with the Web Audio API,
// so there are no sample files and nothing to license.
// Each voice is play(ctx, out, time) and connects to `out`.
(function () {
  "use strict";
  let noiseBuf;
  function noise(ctx) {
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    return s;
  }
  // Gain envelope: quick attack to `peak`, exponential decay over `dur`.
  function env(ctx, t, peak, dur, attack = 0.002) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    return g;
  }
  function filter(ctx, type, freq, q = 1) {
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    return f;
  }
  function osc(ctx, type, freq) {
    const o = ctx.createOscillator();
    o.type = type; o.frequency.value = freq;
    return o;
  }
  function chain(...nodes) { for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes[0]; }
  function run(src, t, dur) { src.start(t); src.stop(t + dur + 0.05); }

  let openHat = null; // a closed hat cuts the open hat, like on a real kit

  const voices = [
    // ---- Drums ----
    { id: "kick", group: "drums", play(ctx, out, t) {
      const o = osc(ctx, "sine", 150), g = env(ctx, t, 1, 0.5);
      o.frequency.setValueAtTime(160, t);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      chain(o, g, out); run(o, t, 0.5);
      const c = noise(ctx), cg = env(ctx, t, 0.25, 0.02);
      chain(c, filter(ctx, "highpass", 3000), cg, out); run(c, t, 0.03);
    } },
    { id: "snare", group: "drums", play(ctx, out, t) {
      const n = noise(ctx), g = env(ctx, t, 0.6, 0.22);
      chain(n, filter(ctx, "highpass", 1200), g, out); run(n, t, 0.22);
      const o = osc(ctx, "triangle", 190), og = env(ctx, t, 0.5, 0.1);
      o.frequency.exponentialRampToValueAtTime(140, t + 0.1);
      chain(o, og, out); run(o, t, 0.1);
    } },
    { id: "clap", group: "drums", play(ctx, out, t) {
      const n = noise(ctx), bp = filter(ctx, "bandpass", 1400, 0.8), g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      for (const k of [0, 0.011, 0.022]) {
        g.gain.setValueAtTime(0.8, t + k);
        g.gain.exponentialRampToValueAtTime(0.1, t + k + 0.009);
      }
      g.gain.setValueAtTime(0.7, t + 0.033);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      chain(n, bp, g, out); run(n, t, 0.25);
    } },
    { id: "hat", group: "drums", play(ctx, out, t) {
      if (openHat) { openHat.gain.cancelScheduledValues(t); openHat.gain.setTargetAtTime(0.0001, t, 0.01); openHat = null; }
      const n = noise(ctx), g = env(ctx, t, 0.35, 0.05);
      chain(n, filter(ctx, "highpass", 7000), g, out); run(n, t, 0.06);
    } },
    // ---- Percussion ----
    { id: "openhat", group: "perc", play(ctx, out, t) {
      const n = noise(ctx), g = env(ctx, t, 0.3, 0.4);
      chain(n, filter(ctx, "highpass", 6500), g, out); run(n, t, 0.4);
      openHat = g;
    } },
    { id: "tomlow", group: "perc", play(ctx, out, t) {
      const o = osc(ctx, "sine", 130), g = env(ctx, t, 0.8, 0.4);
      o.frequency.exponentialRampToValueAtTime(70, t + 0.3);
      chain(o, g, out); run(o, t, 0.4);
    } },
    { id: "tomhigh", group: "perc", play(ctx, out, t) {
      const o = osc(ctx, "sine", 220), g = env(ctx, t, 0.7, 0.3);
      o.frequency.exponentialRampToValueAtTime(130, t + 0.25);
      chain(o, g, out); run(o, t, 0.3);
    } },
    { id: "rim", group: "perc", play(ctx, out, t) {
      const o = osc(ctx, "triangle", 1700), g = env(ctx, t, 0.5, 0.035);
      chain(o, g, out); run(o, t, 0.04);
      const s = osc(ctx, "square", 420), sg = env(ctx, t, 0.15, 0.03);
      chain(s, filter(ctx, "highpass", 300), sg, out); run(s, t, 0.04);
    } },
    // ---- Tones ----
    { id: "cowbell", group: "tone", play(ctx, out, t) {
      const g = env(ctx, t, 0.35, 0.35), bp = filter(ctx, "bandpass", 800, 1.5);
      chain(bp, g, out);
      for (const f of [540, 800]) { const o = osc(ctx, "square", f); o.connect(bp); run(o, t, 0.35); }
    } },
    { id: "bass", group: "tone", play(ctx, out, t) {
      const o = osc(ctx, "sine", 55), g = env(ctx, t, 0.9, 0.9, 0.005);
      o.frequency.setValueAtTime(90, t);
      o.frequency.exponentialRampToValueAtTime(55, t + 0.06);
      const shape = ctx.createWaveShaper(), curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(2.5 * x); }
      shape.curve = curve;
      chain(o, shape, g, out); run(o, t, 0.9);
    } },
    { id: "chord", group: "tone", play(ctx, out, t) {
      const lp = filter(ctx, "lowpass", 2400, 2), g = env(ctx, t, 0.22, 0.45, 0.005);
      lp.frequency.setValueAtTime(3200, t);
      lp.frequency.exponentialRampToValueAtTime(600, t + 0.4);
      chain(lp, g, out);
      for (const f of [261.6, 311.1, 392.0, 466.2]) {
        for (const d of [-6, 6]) { const o = osc(ctx, "sawtooth", f); o.detune.value = d; o.connect(lp); run(o, t, 0.45); }
      }
    } },
    { id: "lead", group: "tone", play(ctx, out, t) {
      const lp = filter(ctx, "lowpass", 3000, 4), g = ctx.createGain();
      g.gain.value = 0.18;
      chain(lp, g, out);
      [523.3, 622.3, 784.0].forEach((f, i) => {
        const ti = t + i * 0.08, o = osc(ctx, "square", f), e = env(ctx, ti, 1, 0.12);
        chain(o, e, lp); run(o, ti, 0.12);
      });
    } },
    // ---- Effects ----
    { id: "laser", group: "fx", play(ctx, out, t) {
      const o = osc(ctx, "sawtooth", 2000), g = env(ctx, t, 0.25, 0.3);
      o.frequency.exponentialRampToValueAtTime(90, t + 0.3);
      chain(o, filter(ctx, "lowpass", 4000), g, out); run(o, t, 0.3);
    } },
    { id: "horn", group: "fx", play(ctx, out, t) {
      // Three blasts: short, short, long.
      const lp = filter(ctx, "lowpass", 2800, 1), g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      for (const [a, b] of [[0, 0.11], [0.15, 0.26], [0.3, 0.85]]) {
        g.gain.setValueAtTime(0.0001, t + a);
        g.gain.exponentialRampToValueAtTime(0.16, t + a + 0.015);
        g.gain.setValueAtTime(0.16, t + b - 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + b);
      }
      chain(lp, g, out);
      const vib = osc(ctx, "sine", 6), vg = ctx.createGain();
      vg.gain.value = 8; vib.connect(vg); run(vib, t, 0.85);
      for (const f of [466, 470, 698, 932]) {
        const o = osc(ctx, "sawtooth", f); vg.connect(o.frequency); o.connect(lp); run(o, t, 0.85);
      }
    } },
    { id: "riser", group: "fx", play(ctx, out, t) {
      const n = noise(ctx), bp = filter(ctx, "bandpass", 300, 3), g = ctx.createGain();
      bp.frequency.setValueAtTime(300, t);
      bp.frequency.exponentialRampToValueAtTime(8000, t + 1.4);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.7, t + 1.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
      chain(n, bp, g, out); run(n, t, 1.5);
    } },
    { id: "scratch", group: "fx", play(ctx, out, t) {
      // A record pushed forward and pulled back: a pitch zig-zag on filtered noise and a saw.
      const n = noise(ctx), bp = filter(ctx, "bandpass", 1000, 4), o = osc(ctx, "sawtooth", 200);
      const g = ctx.createGain(), og = ctx.createGain();
      og.gain.value = 0.25;
      g.gain.setValueAtTime(0.0001, t);
      const pts = [[0, 300, 0.8], [0.09, 1800, 0.9], [0.13, 1800, 0.05], [0.17, 300, 0.9], [0.27, 1400, 0.8], [0.34, 200, 0.0001]];
      for (const [dt, f, v] of pts) {
        bp.frequency.linearRampToValueAtTime(f, t + dt);
        o.frequency.linearRampToValueAtTime(f / 6, t + dt);
        g.gain.linearRampToValueAtTime(v, t + dt);
      }
      chain(n, bp, g, out); chain(o, og, bp); run(n, t, 0.35); run(o, t, 0.35);
    } },
  ];

  // A simple piano: a C major scale, C4 to C5. Struck partials with a fast decay.
  const NOTES = [261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 493.88, 523.25];
  function piano(ctx, out, t, freq) {
    const lp = filter(ctx, "lowpass", 5000, 0.5), g = ctx.createGain();
    lp.frequency.setValueAtTime(5000, t);
    lp.frequency.exponentialRampToValueAtTime(1200, t + 0.6);
    g.gain.value = 0.32;
    chain(lp, g, out);
    [[1, 1, 1.6], [2, 0.45, 1.0], [3, 0.2, 0.6], [4, 0.1, 0.4]].forEach(([h, amp, dur]) => {
      const o = osc(ctx, h === 1 ? "triangle" : "sine", freq * h), e = env(ctx, t, amp, dur, 0.004);
      o.detune.value = h * 1.5; // a touch of inharmonicity, like a real string
      chain(o, e, lp); run(o, t, dur);
    });
    const n = noise(ctx), ng = env(ctx, t, 0.06, 0.03); // hammer
    chain(n, filter(ctx, "bandpass", freq * 4, 1), ng, lp); run(n, t, 0.04);
  }
  const pianoKeys = NOTES.map((f, i) => ({ id: "piano" + i, group: "piano", play: (ctx, out, t) => piano(ctx, out, t, f) }));

  // Metronome click.
  function click(ctx, out, t, accent) {
    const o = osc(ctx, "square", accent ? 1600 : 1000), g = env(ctx, t, accent ? 0.25 : 0.15, 0.03);
    chain(o, g, out); run(o, t, 0.04);
  }

  window.BeatSounds = { voices, pianoKeys, click };
})();
