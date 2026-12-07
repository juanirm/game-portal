// Game Portal: reads games.json and renders a searchable, tag-filterable list.
(async function () {
  const $ = (s) => document.querySelector(s);
  const searchEl = $("#search");
  const tagsEl = $("#tags");
  const gamesEl = $("#games");
  const countEl = $("#count");
  const emptyEl = $("#empty");
  const dialog = $("#rules-dialog");
  const { t, tag, pick } = I18N;

  $("#lang").append(I18N.selector());
  $("#portal-title").textContent = t("portalTitle");
  document.title = t("portalTitle");
  $("#tagline").textContent = t("tagline");
  $("#search-label").textContent = t("searchLabel");
  searchEl.placeholder = t("search");
  tagsEl.setAttribute("aria-label", t("filterLabel"));
  emptyEl.textContent = t("empty");
  $("#rules-close").setAttribute("aria-label", t("close"));
  $("#rules-play").textContent = t("play");
  $("#footer-text").textContent = t("footer");

  const params = new URLSearchParams(location.search);
  let query = params.get("q") || "";
  let activeTag = params.get("tag") || "";
  searchEl.value = query;

  let games = [];
  try {
    const res = await fetch("games.json", { cache: "no-cache" });
    games = (await res.json()).games;
  } catch (e) {
    gamesEl.textContent = t("loadError");
    return;
  }

  const allTags = [...new Set(games.flatMap((g) => g.tags))].sort();

  function norm(s) {
    return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  }

  function matches(g) {
    if (activeTag && !g.tags.includes(activeTag)) return false;
    if (!query) return true;
    const hay = norm([pick(g.name), pick(g.description), ...g.tags, ...g.tags.map(tag)].join(" "));
    return norm(query).split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
  }

  function syncUrl() {
    const p = new URLSearchParams();
    if (query) p.set("q", query);
    if (activeTag) p.set("tag", activeTag);
    const qs = p.toString();
    history.replaceState(null, "", qs ? "?" + qs : location.pathname);
  }

  function tagButton(tagId, small) {
    const b = document.createElement("button");
    b.className = "tag";
    b.type = "button";
    b.textContent = tagId === "" ? t("all") : "#" + tag(tagId);
    b.setAttribute("aria-pressed", String(activeTag === tagId && !small));
    b.addEventListener("click", () => {
      activeTag = activeTag === tagId && small ? activeTag : tagId;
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
            <a class="btn primary play"></a>
            <button class="btn rules-btn" type="button"></button>
          </div>`;
        card.querySelector(".emoji").textContent = g.emoji || "🎮";
        card.querySelector(".name").textContent = pick(g.name);
        card.querySelector(".desc").textContent = pick(g.description);
        card.querySelector(".meta").textContent = `👥 ${g.players} ${t("players")} · ⏱ ${g.minutes} ${t("min")}`;
        card.querySelector(".tags").append(...g.tags.map((t) => tagButton(t, true)));
        card.querySelector(".play").href = g.path;
        card.querySelector(".play").textContent = t("play");
        card.querySelector(".rules-btn").textContent = t("howToPlay");
        card.querySelector(".rules-btn").addEventListener("click", () => openRules(g));
        return card;
      })
    );
    countEl.textContent = t("count", list.length, games.length);
    emptyEl.hidden = list.length > 0;
    syncUrl();
  }

  async function openRules(g) {
    $("#rules-title").textContent = t("howToPlayGame", pick(g.name));
    $("#rules-play").href = g.path;
    const body = $("#rules-body");
    body.textContent = t("loading");
    dialog.showModal();
    try {
      body.innerHTML = await I18N.fetchLocalized(g.rules);
    } catch (e) {
      body.textContent = t("rulesError");
    }
  }

  $("#rules-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  searchEl.addEventListener("input", () => { query = searchEl.value.trim(); render(); });

  render();
})();
