// Number Dungeon: cards, monsters, encounters and charms. Names and texts live in strings.js.
(function () {
  "use strict";
  // fx: dmg (per hit), hits, all (every monster), block, vuln, weak, poison, str, draw, energy,
  // heal, thorns, plating, answer (damage = the answer, up to this much), exhaust (once per fight).
  // up: what an upgrade adds. Tier (problem difficulty) follows the cost: 0–1 easy, 2 medium, 3 hard.
  const CARDS = {
    strike:  { type: "attack", cost: 1, art: "🗡️", fx: { dmg: 6 }, up: { dmg: 3 }, rarity: "start" },
    defend:  { type: "skill",  cost: 1, art: "🛡️", fx: { block: 5 }, up: { block: 3 }, rarity: "start" },
    bonk:    { type: "attack", cost: 2, art: "🪨", fx: { dmg: 8, vuln: 2 }, up: { dmg: 3, vuln: 1 }, rarity: "start" },
    twin:    { type: "attack", cost: 1, art: "⚔️", fx: { dmg: 4, hits: 2 }, up: { dmg: 2 }, rarity: "common" },
    fireball:{ type: "attack", cost: 2, art: "🔥", fx: { dmg: 14 }, up: { dmg: 5 }, rarity: "common" },
    storm:   { type: "attack", cost: 1, art: "🌩️", fx: { dmg: 5, all: 1 }, up: { dmg: 3 }, rarity: "common" },
    frost:   { type: "attack", cost: 1, art: "❄️", fx: { dmg: 6, weak: 1 }, up: { dmg: 2, weak: 1 }, rarity: "common" },
    counter: { type: "attack", cost: 1, art: "🤺", fx: { dmg: 5, block: 5 }, up: { dmg: 2, block: 2 }, rarity: "common" },
    dart:    { type: "skill",  cost: 1, art: "🎯", fx: { poison: 5 }, up: { poison: 3 }, rarity: "common" },
    wall:    { type: "skill",  cost: 2, art: "🧱", fx: { block: 13 }, up: { block: 5 }, rarity: "common" },
    think:   { type: "skill",  cost: 0, art: "💡", fx: { draw: 2 }, up: { draw: 1 }, rarity: "common" },
    herb:    { type: "skill",  cost: 1, art: "🌿", fx: { heal: 6, exhaust: 1 }, up: { heal: 3 }, rarity: "uncommon" },
    snack:   { type: "skill",  cost: 0, art: "🍪", fx: { energy: 2, exhaust: 1 }, up: { energy: 1 }, rarity: "uncommon" },
    cloud:   { type: "skill",  cost: 1, art: "☁️", fx: { poison: 3, all: 1 }, up: { poison: 2 }, rarity: "uncommon" },
    muscle:  { type: "power",  cost: 1, art: "💪", fx: { str: 2 }, up: { str: 1 }, rarity: "uncommon" },
    cactus:  { type: "power",  cost: 1, art: "🌵", fx: { thorns: 3 }, up: { thorns: 2 }, rarity: "uncommon" },
    turtle:  { type: "power",  cost: 2, art: "🐢", fx: { plating: 4 }, up: { plating: 2 }, rarity: "uncommon" },
    burst:   { type: "attack", cost: 2, art: "🔢", fx: { answer: 24 }, up: { answer: 8 }, rarity: "rare" },
    mega:    { type: "attack", cost: 3, art: "👊", fx: { dmg: 26 }, up: { dmg: 8 }, rarity: "rare" },
    rocket:  { type: "skill",  cost: 0, art: "🚀", fx: { energy: 2, draw: 2, exhaust: 1 }, up: { draw: 1 }, rarity: "rare" },
  };
  const STARTER = ["strike", "strike", "strike", "strike", "defend", "defend", "defend", "defend", "bonk"];
  const PRICE = { common: 45, uncommon: 70, rare: 110 };

  // Monster moves: atk (per hit), hits, block, str, weak, vuln, poison (on the hero).
  // order "cycle" plays moves in turn; otherwise a random move, never the same one 3 times.
  const MONSTERS = {
    bat:     { art: "🦇", hp: [12, 15], moves: [{ atk: 5 }, { atk: 3, hits: 2 }] },
    toad:    { art: "🐸", hp: [19, 23], moves: [{ atk: 7 }, { block: 6, str: 1 }] },
    shroom:  { art: "🍄", hp: [14, 17], moves: [{ atk: 4, weak: 1 }, { atk: 7 }] },
    spider:  { art: "🕷️", hp: [16, 19], moves: [{ atk: 4, poison: 2 }, { atk: 3, hits: 2 }] },
    ghost:   { art: "👻", hp: [25, 29], moves: [{ atk: 4, vuln: 2 }, { atk: 10 }] },
    wolf:    { art: "🐺", hp: [30, 34], moves: [{ atk: 8 }, { str: 2, block: 6 }, { atk: 5, hits: 2 }] },
    snake:   { art: "🐍", hp: [27, 31], moves: [{ atk: 6, poison: 3 }, { block: 9 }, { atk: 11 }] },
    crab:    { art: "🦀", hp: [29, 33], moves: [{ atk: 4, block: 10 }, { atk: 10 }] },
    golem:   { art: "🗿", hp: [52, 56], order: "cycle", moves: [{ block: 12 }, { atk: 14 }, { atk: 5, hits: 2, str: 2 }] },
    dragon:  { art: "🐉", hp: [46, 50], order: "cycle", moves: [{ str: 2, block: 6 }, { atk: 4, hits: 3 }, { atk: 11, weak: 2 }] },
    robot:   { art: "🤖", hp: [50, 54], order: "cycle", moves: [{ atk: 6, vuln: 2 }, { atk: 13 }, { block: 10, str: 2 }] },
    penguin: { art: "🐧", hp: [15, 18], moves: [{ atk: 4, hits: 2 }, { atk: 3, block: 5 }] },
    snowman: { art: "⛄", hp: [26, 30], moves: [{ atk: 5, weak: 1 }, { block: 8 }, { atk: 9 }] },
    polarbear: { art: "🐻‍❄️", hp: [33, 37], moves: [{ atk: 10 }, { block: 6, str: 2 }, { atk: 4, hits: 2 }] },
    scorpion: { art: "🦂", hp: [28, 32], moves: [{ atk: 5, poison: 3 }, { atk: 10 }, { block: 8 }] },
    imp:     { art: "😈", hp: [15, 18], moves: [{ atk: 3, hits: 3 }, { atk: 4, vuln: 2 }] },
    muncher: { art: "👾", hp: [120, 120], boss: true, order: "cycle",
               moves: [{ atk: 11 }, { atk: 5, hits: 3 }, { block: 16, str: 2 }, { weak: 2, vuln: 2, atk: 6 }, { atk: 18 }] },
  };
  // Each part of the dungeon is its own place with its own monsters. Rows are map rows (0 = top).
  const BIOMES = [
    { id: "forest", art: "🌲", rows: [0, 2],
      fights: [["bat", "bat"], ["toad"], ["shroom", "bat"], ["spider"], ["shroom", "shroom"], ["spider", "bat"]], elites: [] },
    { id: "ice", art: "❄️", rows: [3, 5],
      fights: [["penguin", "penguin"], ["snowman"], ["polarbear"], ["ghost", "bat"], ["wolf"], ["penguin", "snowman"], ["ghost"]],
      elites: [["golem"], ["robot"]] },
    { id: "lava", art: "🌋", rows: [6, 8],
      fights: [["snake"], ["scorpion", "imp"], ["crab", "imp"], ["imp", "imp", "imp"], ["scorpion"], ["snake", "imp"], ["crab"]],
      elites: [["dragon"], ["golem"]] },
    { id: "castle", art: "🏰", rows: [9, 9], fights: [["muncher"]], elites: [] },
  ];

  // Charms: permanent bonuses for the whole adventure.
  const CHARMS = {
    apple:   { art: "🍎" },  // heal 4 after each fight
    pencil:  { art: "✏️" },  // start each fight with 1 strength
    book:    { art: "📕" },  // start each fight with 8 block
    battery: { art: "🔋" },  // +1 energy on the first turn
    owl:     { art: "🦉" },  // once per fight a wrong answer works at full power
    piggy:   { art: "🐷" },  // +50% gold
    heart:   { art: "💖" },  // +12 max HP
    ruler:   { art: "📏" },  // quick answers double instead of +50%
    magnet:  { art: "🧲" },  // draw 2 more on the first turn
    clover:  { art: "🍀" },  // every 5 right answers in a row: +1 energy
  };

  const HEROES = ["🧙", "🦸", "🧝", "🥷", "🤖", "🦊", "🐱", "🦄"];

  window.NDData = { CARDS, STARTER, PRICE, MONSTERS, BIOMES, CHARMS, HEROES };
})();
