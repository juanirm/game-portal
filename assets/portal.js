// Game Portal: reads games.json and renders a searchable, tag-filterable list.
(async function () {
  const $ = (s) => document.querySelector(s);
  const searchEl = $("#search");
  const tagsEl = $("#tags");
  const gamesEl = $("#games");
  const countEl = $("#count");
  const emptyEl = $("#empty");
  const dialog = $("#rules-dialog");

  const params = new URLSearchParams(location.search);
  let query = params.get("q") || "";
  let activeTag = params.get("tag") || "";
  searchEl.value = query;

  let games = [];
  try {
    const res = await fetch("games.json", { cache: "no-cache" });
    games = (await res.json()).games;
  } catch (e) {
    gamesEl.textContent = "Could not load the game list.";
    return;
  }

  const allTags = [...new Set(games.flatMap((g) => g.tags))].sort();

  function norm(s) {
    return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  }

  function matches(g) {
    if (activeTag && !g.tags.includes(activeTag)) return false;
    if (!query) return true;
    const hay = norm([g.name, g.description, ...g.tags].join(" "));
    return norm(query).split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
  }

  function syncUrl() {
    const p = new URLSearchParams();
    if (query) p.set("q", query);
    if (activeTag) p.set("tag", activeTag);
    const qs = p.toString();
    history.replaceState(null, "", qs ? "?" + qs : location.pathname);
  }

  function tagButton(tag, small) {
    const b = document.createElement("button");
    b.className = "tag";
    b.type = "button";
    b.textContent = tag === "" ? "All" : "#" + tag;
    b.setAttribute("aria-pressed", String(activeTag === tag && !small));
    b.addEventListener("click", () => {
      activeTag = activeTag === tag && small ? activeTag : tag;
      render();
    });
    return b;
  }

  function render() {
    tagsEl.replaceChildren(tagButton(""), ...allTags.map((t) => tagButton(t)));
    const list = games.filter(matches);
    gamesEl.replaceChildren(
      ...list.map((g) => {
        const card = document.createElement("article");
        card.className = "card";
        card.innerHTML = `
          <h2><span class="emoji" aria-hidden="true"></span><span class="name"></span></h2>
          <p class="desc"></p>
          <div class="meta"></div>
          <div class="tags"></div>
          <div class="actions">
            <a class="btn primary play">Play</a>
            <button class="btn rules-btn" type="button">How to play</button>
          </div>`;
        card.querySelector(".emoji").textContent = g.emoji || "🎮";
        card.querySelector(".name").textContent = g.name;
        card.querySelector(".desc").textContent = g.description;
        card.querySelector(".meta").textContent = `👥 ${g.players} players · ⏱ ${g.minutes} min`;
        card.querySelector(".tags").append(...g.tags.map((t) => tagButton(t, true)));
        card.querySelector(".play").href = g.path;
        card.querySelector(".rules-btn").addEventListener("click", () => openRules(g));
        return card;
      })
    );
    countEl.textContent = `${list.length} of ${games.length} game${games.length === 1 ? "" : "s"}`;
    emptyEl.hidden = list.length > 0;
    syncUrl();
  }

  async function openRules(g) {
    $("#rules-title").textContent = `How to play ${g.name}`;
    $("#rules-play").href = g.path;
    const body = $("#rules-body");
    body.textContent = "Loading…";
    dialog.showModal();
    try {
      body.innerHTML = await (await fetch(g.rules)).text();
    } catch (e) {
      body.textContent = "Could not load the instructions.";
    }
  }

  $("#rules-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  searchEl.addEventListener("input", () => { query = searchEl.value.trim(); render(); });

  render();
})();
