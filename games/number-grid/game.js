// Number Grid: chain neighbouring 0–9 dice into true equations using + − × ÷.
(function () {
  const t = I18N.t;
  function roll(rng, size) {
    return Array.from({ length: size * size }, () => String(Math.floor(rng() * 10)));
  }

  const trace = (text) => text.replace(/[^0-9]/g, "");

  // ---- Exact arithmetic with fractions, so 7 ÷ 2 × 2 = 7 works ----
  const gcd = (a, b) => (b === 0 ? Math.abs(a) : gcd(b, a % b));
  function frac(n, d = 1) {
    if (d === 0) throw new Error(t("ngDivZero"));
    if (d < 0) { n = -n; d = -d; }
    const g = gcd(n, d) || 1;
    return { n: n / g, d: d / g };
  }
  const ops = {
    "+": (a, b) => frac(a.n * b.d + b.n * a.d, a.d * b.d),
    "-": (a, b) => frac(a.n * b.d - b.n * a.d, a.d * b.d),
    "*": (a, b) => frac(a.n * b.n, a.d * b.d),
    "/": (a, b) => frac(a.n * b.d, a.d * b.n),
  };

  function tokenize(text) {
    const s = text.replace(/[×xX·]/g, "*").replace(/[÷:]/g, "/").replace(/[−–]/g, "-").replace(/\s+/g, "");
    const out = [];
    for (let i = 0; i < s.length;) {
      if (/[0-9]/.test(s[i])) {
        let j = i; while (j < s.length && /[0-9]/.test(s[j])) j++;
        out.push({ t: "num", v: s.slice(i, j) }); i = j;
      } else if ("+-*/=()".includes(s[i])) { out.push({ t: s[i] }); i++; }
      else throw new Error(t("ngBadChar", s[i]));
    }
    return out;
  }

  // expr := term (("+"|"-") term)* ; term := factor (("*"|"/") factor)* ; factor := num | "(" expr ")"
  function parseSide(tokens, pos) {
    function factor() {
      const tk = tokens[pos.i];
      if (!tk) throw new Error(t("ngEnds"));
      if (tk.t === "num") { pos.i++; return frac(Number(tk.v)); }
      if (tk.t === "(") {
        pos.i++; const v = expr();
        if (!tokens[pos.i] || tokens[pos.i].t !== ")") throw new Error(t("ngBracket"));
        pos.i++; return v;
      }
      throw new Error(t("ngNumber"));
    }
    function term() {
      let v = factor();
      while (tokens[pos.i] && (tokens[pos.i].t === "*" || tokens[pos.i].t === "/")) { const o = tokens[pos.i++].t; v = ops[o](v, factor()); }
      return v;
    }
    function expr() {
      let v = term();
      while (tokens[pos.i] && (tokens[pos.i].t === "+" || tokens[pos.i].t === "-")) { const o = tokens[pos.i++].t; v = ops[o](v, term()); }
      return v;
    }
    return expr();
  }

  function evaluate(text) {
    const tokens = tokenize(text);
    const pos = { i: 0 };
    const sides = [parseSide(tokens, pos)];
    while (pos.i < tokens.length) {
      if (tokens[pos.i].t !== "=") throw new Error(t("ngPlace"));
      pos.i++;
      sides.push(parseSide(tokens, pos));
    }
    if (sides.length < 2) throw new Error(t("ngEquals"));
    return sides.every((v) => v.n === sides[0].n && v.d === sides[0].d);
  }

  function points(dice) {
    if (dice <= 3) return 1;
    if (dice === 4) return 2;
    if (dice === 5) return 3;
    if (dice === 6) return 5;
    return 8;
  }

  const pretty = (text) => text.replace(/\s+/g, "").replace(/[×xX·]|\*/g, " × ").replace(/[÷:]|\//g, " ÷ ")
    .replace(/[−–]|-/g, " − ").replace(/\+/g, " + ").replace(/=/g, " = ");

  DiceGrid.create({
    title: "🔢 " + t("ngTitle"),
    rulesUrl: "rules.html",
    sizes: [4, 5, 6],
    defaultSize: 4,
    minutes: [1, 2, 3, 4, 5],
    defaultMinutes: 3,
    roll,
    trace,
    minLength: () => 3,
    tooShort: () => t("ngShort"),
    check(text, path) {
      let ok;
      try { ok = evaluate(text); } catch (e) { return { ok: false, msg: e.message }; }
      if (!ok) return { ok: false, msg: t("ngNotEqual") };
      const label = pretty(text);
      return { ok: true, key: label, label, points: points(path.length) };
    },
    underline: (f) => f === "6" || f === "9",
    entryLabel: t("ngLabel"),
    entryPlaceholder: t("ngPlaceholder"),
    entryHint: t("ngHint"),
  });
})();
