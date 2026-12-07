// Letter Grid: find words by chaining neighbouring letter dice.
// The dice sets below are this portal's own. "QU" is a single face.
(function () {
  const DICE = {
    en: [
      "AEIOUE", "AAEIOR", "EEOTNS", "AIRSTL", "ENRSTD", "OUTNLM", "EAHSRT",
      "IOCPMB", "ELNDGS", "AUWYHE", "RTLNSE", "OIAFKV", "ETGRDC", "AEIONT",
      "SHPCRL", ["QU", "B", "J", "X", "Z", "K"], "EIUYMN", "AODTRS", "ELIHWF",
      "NGPBTA", "OEARIS", "SLTDUC", "MHRNEI", "GAVYOE", "CDLPST",
    ],
    es: [
      "AEIOUA", "AAEORS", "EEOSNL", "AIRSTL", "ENRSDC", "OUTNLM", "EAOSRT",
      "IOCPMB", "ELNDGS", "AUOEHI", "RTLNSE", "OIAFJV", "ETGRDC", "AEIONT",
      "SPCRLB", ["QU", "Ñ", "J", "X", "Z", "H"], "EIUYMN", "AODTRS", "ELIHVF",
      "NGPBTA", "OEARIS", "SLTDUC", "MRNEIA", "GAVYOE", "CDLPST",
    ],
  };
  const faces = (d) => (Array.isArray(d) ? d : d.split(""));

  function roll(rng, size, variant, shuffle) {
    const set = DICE[variant] || DICE.en;
    let pool = [];
    while (pool.length < size * size) pool = pool.concat(shuffle(set.slice(), rng));
    return pool.slice(0, size * size).map((d) => {
      const f = faces(d);
      return f[Math.floor(rng() * f.length)];
    });
  }

  // Upper-case, drop accents (but keep Ñ) and anything that is not a letter.
  function trace(text) {
    return text.toUpperCase().replace(/Ñ/g, "\u0001")
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .replace(/\u0001/g, "Ñ").replace(/[^A-ZÑ]/g, "");
  }

  function points(len) {
    if (len <= 4) return 1;
    if (len === 5) return 2;
    if (len === 6) return 3;
    if (len === 7) return 5;
    return 11;
  }

  DiceGrid.create({
    title: "🔤 Letter Grid",
    rulesUrl: "rules.html",
    sizes: [4, 5, 6],
    defaultSize: 4,
    minutes: [1, 2, 3, 4, 5],
    defaultMinutes: 3,
    variants: [{ id: "en", name: "English" }, { id: "es", name: "Español" }],
    variantLabel: "Letters",
    roll,
    trace,
    minLength: (size) => (size >= 5 ? 4 : 3),
    tooShort: (size) => `Words need at least ${size >= 5 ? 4 : 3} letters on this board.`,
    check(text, path, grid) {
      const word = trace(text);
      return { ok: true, key: word, label: word, points: points(word.length) };
    },
    underline: (f) => "MWNZ".includes(f),
    entryLabel: "Type a word",
    entryPlaceholder: "Type a word and press Enter",
    entryHint: "The board checks that the word can be traced. It does not know every word, so the table judges whether it's real.",
  });
})();
