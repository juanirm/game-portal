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
    de: [
      "EEAINR", "ENSTRI", "EIADHN", "AEUSTL", "ENRDGM", "EIOSCH", "ULTNRE",
      "BWFKAE", "ZPVENI", ["Ä", "Ö", "Ü", "E", "N", "S"], "EEINRS", "AHLTEN",
      "IGMEDU", "SCHKOE", "NRTEIB", "EAOUIL", "DFGNTR", "WZEIAN", "LRSTEH",
      "EEMNIA", "UOSTRD", "KNAEGI", ["QU", "J", "Y", "X", "V", "P"], "BEHIRN", "CHSTEA",
    ],
    fr: [
      "EEAIUS", "ESTRAN", "AEILNO", "EUTRSL", "DCPMEA", "EEIOSU", "NTRSLE",
      "AOUEIT", "VGFBHE", "EISNRA", "PCMDOU", "LETNSA", ["QU", "X", "J", "Z", "K", "Y"],
      "EEAITU", "RNSTLD", "AOEISC", "UMPEVR", "EEUSNT", "IALRSO", "BGHFAE",
      "ESANTI", "DOULCE", "EEIAUR", "TNRSPM", "AEOLSU",
    ],
  };
  // Letters that are their own die faces in a language; other accents are dropped (É -> E).
  const KEEP = { es: "Ñ", de: "ÄÖÜ" };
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

  // Upper-case, drop accents (except letters that have their own faces) and anything that is not a letter.
  function trace(text, variant) {
    const keep = KEEP[variant] || "";
    let s = text.toUpperCase().replace(/ß/g, "SS");
    [...keep].forEach((c, i) => { s = s.split(c).join(String.fromCharCode(1 + i)); });
    s = s.normalize("NFD").replace(/[̀-ͯ]/g, "");
    [...keep].forEach((c, i) => { s = s.split(String.fromCharCode(1 + i)).join(c); });
    return s.replace(new RegExp(`[^A-Z${keep}]`, "g"), "");
  }

  function points(len) {
    if (len <= 4) return 1;
    if (len === 5) return 2;
    if (len === 6) return 3;
    if (len === 7) return 5;
    return 11;
  }

  DiceGrid.create({
    title: "🔤 " + I18N.t("lgTitle"),
    rulesUrl: "rules.html",
    sizes: [4, 5, 6],
    defaultSize: 4,
    minutes: [1, 2, 3, 4, 5],
    defaultMinutes: 3,
    variants: Object.entries(I18N.langs).map(([id, name]) => ({ id, name })),
    variantLabel: I18N.t("lgDice"),
    roll,
    trace,
    minLength: (size) => (size >= 5 ? 4 : 3),
    tooShort: (size) => I18N.t("lgShort", size >= 5 ? 4 : 3),
    check(text, path, grid, size, found, variant) {
      const word = trace(text, variant);
      return { ok: true, key: word, label: word, points: points(word.length) };
    },
    underline: (f) => "MWNZ".includes(f),
    entryLabel: I18N.t("lgLabel"),
    entryPlaceholder: I18N.t("lgPlaceholder"),
    entryHint: I18N.t("lgHint"),
  });
})();
