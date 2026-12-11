// Number Dungeon: math problems by age level (0–3) and card tier (1–3).
// Level 0: ages 5–6, 1: ages 7–8, 2: ages 9–10, 3: ages 11+.
(function () {
  "use strict";
  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = R(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // Largest number used in + and − problems, per level and tier.
  const ADD = [[10, 15, 20], [20, 50, 100], [100, 500, 1000], [1000, 5000, 10000]];
  // [aMin, aMax, bMin, bMax] for × (and ÷, read backwards), per level and tier.
  const MUL = [
    [[2, 2, 1, 5], [2, 3, 1, 5], [2, 5, 1, 5]],
    [[2, 10, 1, 10], [2, 5, 2, 10], [2, 10, 2, 10]],
    [[2, 10, 2, 10], [3, 12, 3, 12], [11, 25, 2, 9]],
    [[3, 12, 3, 12], [12, 30, 3, 9], [11, 25, 11, 19]],
  ];
  // Seconds for the quick-answer bonus.
  const QUICK = [20, 17, 14, 14];
  const CRIT_BASE = [14, 12, 10, 10];
  const SIGN = { "+": "+", "-": "−", "*": "×", "/": "÷" };

  function addition(L, T) {
    const S = ADD[L][T - 1], lo = L === 0 ? 1 : Math.floor(S / 10);
    const a = R(lo, S - lo), b = R(Math.max(1, Math.floor(lo / 2)), S - a);
    return { x: a, y: b, op: "+", a: a + b, alt: [a * b, Math.abs(a - b)] };
  }
  function subtraction(L, T) {
    const S = ADD[L][T - 1], lo = L === 0 ? 1 : Math.floor(S / 10);
    let a = R(lo + 1, S), b;
    if (L === 3 && Math.random() < 0.3) b = R(a + 1, a + S / 2 | 0); // negative answers for ages 11+
    else b = R(1, a - (L === 0 ? 0 : 1));
    return { x: a, y: b, op: "-", a: a - b, alt: [a + b, b - a] };
  }
  function factors(L, T) {
    let [a0, a1, b0, b1] = MUL[L][T - 1];
    let a = L === 1 && T === 1 ? pickOne([2, 5, 10]) : R(a0, a1);
    let b = R(b0, b1);
    if (Math.random() < 0.5 && a1 <= b1) [a, b] = [b, a];
    return [a, b];
  }
  function multiplication(L, T) {
    const [a, b] = factors(L, T);
    return { x: a, y: b, op: "*", a: a * b, alt: [a + b, a * (b + 1), (a + 1) * b] };
  }
  function division(L, T) {
    let [a, b] = factors(L, T);
    if (a < 2) a = 2;
    return { x: a * b, y: a, op: "/", a: b, alt: [a, b + a, a * b - a] };
  }
  // "3 + 4 × 2": × before +.
  function orderOfOps() {
    const a = R(2, 30), b = R(2, 9), c = R(2, 9);
    if (Math.random() < 0.5) return { text: `${a} + ${b} × ${c}`, op: "*", a: a + b * c, alt: [(a + b) * c] };
    const big = b * c + R(1, 20);
    return { text: `${big} − ${b} × ${c}`, op: "*", a: big - b * c, alt: [(big - b) * c] };
  }

  function make(level, tier, ops) {
    const L = Math.max(0, Math.min(3, level)), T = Math.max(1, Math.min(3, tier));
    if (!ops || !ops.length) ops = ["+"];
    if (L >= 2 && T === 3 && ops.includes("*") && (ops.includes("+") || ops.includes("-")) && Math.random() < (L === 3 ? 0.35 : 0.15)) {
      const p = orderOfOps();
      return finish(p, L, T, p.text);
    }
    const op = pickOne(ops);
    const p = op === "+" ? addition(L, T) : op === "-" ? subtraction(L, T) : op === "*" ? multiplication(L, T) : division(L, T);
    const s = SIGN[p.op];
    let text = `${p.x} ${s} ${p.y}`;
    // Missing-number problems from age 7: "? + 4 = 9".
    if (L >= 1 && (p.op === "+" || p.op === "-") && p.a >= 0 && Math.random() < 0.2) {
      const result = p.a;
      if (Math.random() < 0.5) { text = `? ${s} ${p.y} = ${result}`; p.a = p.x; }
      else { text = `${p.x} ${s} ? = ${result}`; p.a = p.y; }
      p.alt = [result, p.op === "+" ? result + p.y : Math.abs(p.x - p.y)];
      p.full = text.replace("?", p.a);
    }
    return finish(p, L, T, text);
  }
  function finish(p, L, T, text) {
    return {
      text, answer: p.a, op: p.op, alt: p.alt || [],
      full: (p.full || `${text} = ${p.a}`).replace(/-(\d)/g, "−$1"),
      seconds: QUICK[L] + (T - 1) * 7,
      // The critical window stays as short as it was before the timer got longer.
      critSeconds: 0.2 * (CRIT_BASE[L] + (T - 1) * 5),
    };
  }

  // Four answers to pick from: the right one plus believable mistakes.
  function choices(p) {
    const a = p.answer, near = Math.max(1, Math.round(Math.abs(a) / 20));
    const pool = new Set([...p.alt, a + 1, a - 1, a + 2, a - 2, a + 10, a - 10, a + near * R(2, 5), a - near * R(2, 5)]);
    pool.delete(a);
    const ok = [...pool].filter((n) => Number.isInteger(n) && (a < 0 || n >= 0) && Math.abs(n - a) <= Math.max(20, Math.abs(a)));
    const wrong = shuffle(ok).slice(0, 3);
    for (let k = 3; wrong.length < 3; k++) if (!wrong.includes(a + k)) wrong.push(a + k);
    return shuffle([a, ...wrong]);
  }

  window.NDMath = { make, choices, shuffle, R, pickOne, SIGN };
})();
