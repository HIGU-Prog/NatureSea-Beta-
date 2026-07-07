const state = {
  items: [],
  sources: [],
  category: "Все",
  place: "all",
  kind: "all",
  query: "",
};

const categoryColors = new Map([
  ["Моллюски", "#c77b45"],
  ["Беспозвоночные", "#b95b68"],
  ["Желатиновый планктон", "#6aa9c8"],
  ["Рыбы", "#0c7b83"],
  ["Крупные животные", "#385f89"],
  ["Растения и водоросли", "#597a3e"],
  ["Береговая живность", "#9d7b35"],
  ["Явления", "#d65b45"],
]);

const sceneRadius = new Map([
  ["Моллюски", "50% 50% 16% 16%"],
  ["Беспозвоночные", "40% 60% 58% 42%"],
  ["Желатиновый планктон", "50% 50% 44% 44%"],
  ["Рыбы", "55% 45% 55% 45%"],
  ["Крупные животные", "60% 40% 50% 50%"],
  ["Растения и водоросли", "12% 70% 12% 70%"],
  ["Береговая живность", "48%"],
  ["Явления", "18%"],
]);

const dangerWords = ["яд", "опас", "не купаться", "не трогать", "ожог", "мазут", "топлив", "корнерот", "шип"];

const els = {
  grid: document.querySelector("#cardGrid"),
  rail: document.querySelector("#categoryRail"),
  search: document.querySelector("#searchInput"),
  count: document.querySelector("#resultCount"),
  reset: document.querySelector("#resetFilters"),
  hazards: document.querySelector("#hazardList"),
  dialog: document.querySelector("#detailDialog"),
  dialogContent: document.querySelector("#dialogContent"),
  dialogClose: document.querySelector("#dialogClose"),
};

init();

async function init() {
  const data = window.GUIDE_DATA;
  state.items = data.items.sort((a, b) => Number(a.sort_order) - Number(b.sort_order));
  state.sources = data.sources;

  fillStats(data);
  renderCategories();
  renderHazards();
  render();
  attachEvents();
  revealOnScroll();
}

function fillStats(data) {
  document.querySelector("#statSpecies").textContent = data.items.filter((item) => item.entity_kind === "species").length;
  document.querySelector("#statPhenomena").textContent = data.items.filter((item) => item.entity_kind === "phenomenon").length;
  document.querySelector("#statCategories").textContent = Object.keys(data.meta.categories).length;
}

function renderCategories() {
  const categories = ["Все", ...new Set(state.items.map((item) => item.category))];
  els.rail.innerHTML = categories
    .map((category) => {
      const count = category === "Все" ? state.items.length : state.items.filter((item) => item.category === category).length;
      return `<button class="category-pill ${category === state.category ? "is-active" : ""}" data-category="${escapeAttr(category)}">${category} · ${count}</button>`;
    })
    .join("");
}

function renderHazards() {
  const preferred = ["Морской дракончик", "Цианобактериальная плёнка", "Маслянистая плёнка, топливные шарики, мазут", "Массовое скопление медуз", "Слизистые нити / морская слизь", "Пресноводный шлейф после дождя"];
  const hazards = preferred
    .map((name) => state.items.find((item) => item.common_name_ru === name))
    .filter(Boolean);

  els.hazards.innerHTML = hazards
    .map((item) => `<article class="hazard-chip"><strong>${item.common_name_ru}</strong><span>${item.safety_or_handling}</span></article>`)
    .join("");
}

function render() {
  const filtered = state.items.filter(matchesFilters);
  els.count.textContent = `${filtered.length} из ${state.items.length} карточек`;
  renderCategories();

  if (!filtered.length) {
    els.grid.innerHTML = `<div class="empty-state">Ничего не нашлось. Попробуйте другое слово или сбросьте фильтры.</div>`;
    return;
  }

  els.grid.innerHTML = filtered.map(cardTemplate).join("");
  els.grid.querySelectorAll(".field-card").forEach((card) => card.classList.add("reveal"));
  revealOnScroll();
}

function matchesFilters(item) {
  if (state.category !== "Все" && item.category !== state.category) return false;
  if (state.kind !== "all" && item.entity_kind !== state.kind) return false;

  if (state.place !== "all") {
    const value = state.place === "irakli" ? item.irakli_likelihood : item.sveti_vlas_likelihood;
    if (["нетипично", "редко"].includes(value)) return false;
  }

  if (!state.query) return true;
  const haystack = [
    item.common_name_ru,
    item.scientific_name,
    item.short_description_ru,
    item.habitats,
    item.visibility,
    item.best_time_or_season,
    item.safety_or_handling,
    item.category,
    item.group,
  ]
    .join(" ")
    .toLowerCase();

  return haystack.includes(state.query.toLowerCase());
}

function cardTemplate(item) {
  const color = categoryColors.get(item.category) || "#0c7b83";
  const radius = sceneRadius.get(item.category) || "50%";
  const danger = isDanger(item);
  const latin = item.scientific_name ? `<p class="latin">${item.scientific_name}</p>` : "";
  const kind = item.entity_kind === "phenomenon" ? "явление" : "вид";

  return `
    <article class="field-card" style="--card-color: ${color}; --scene-radius: ${radius}" data-id="${escapeAttr(item.id)}" tabindex="0" role="button" aria-label="Открыть ${escapeAttr(item.common_name_ru)}">
      <div class="field-card__top">
        <div>
          <div class="tags">
            <span class="tag">${item.category}</span>
            <span class="tag">${kind}</span>
            ${danger ? `<span class="tag danger">осторожно</span>` : ""}
          </div>
          <h3>${item.common_name_ru}</h3>
          ${latin}
        </div>
        <div class="mini-scene" aria-hidden="true"><span></span></div>
      </div>
      <p class="field-card__body">${item.short_description_ru}</p>
      <div class="likelihoods">
        <span class="chance">Иракли: ${item.irakli_likelihood}</span>
        <span class="chance">Влас: ${item.sveti_vlas_likelihood}</span>
      </div>
    </article>
  `;
}

function attachEvents() {
  els.search.addEventListener("input", () => {
    state.query = els.search.value.trim();
    render();
  });

  document.addEventListener("click", (event) => {
    const category = event.target.closest("[data-category]");
    if (category) {
      state.category = category.dataset.category;
      render();
      return;
    }

    const placeMode = event.target.closest("[data-place-mode]");
    if (placeMode) {
      state.place = placeMode.dataset.placeMode;
      setActive("[data-place-mode]", placeMode);
      render();
      return;
    }

    const kind = event.target.closest("[data-kind]");
    if (kind) {
      state.kind = kind.dataset.kind;
      setActive("[data-kind]", kind);
      render();
      return;
    }

    const placeFilter = event.target.closest("[data-place]");
    if (placeFilter) {
      state.place = placeFilter.dataset.place;
      setActive("[data-place-mode]", document.querySelector(`[data-place-mode="${state.place}"]`));
      document.querySelector("#explore").scrollIntoView({ behavior: "smooth" });
      render();
      return;
    }

    const card = event.target.closest(".field-card");
    if (card) openDialog(card.dataset.id);
  });

  els.grid.addEventListener("keydown", (event) => {
    if ((event.key === "Enter" || event.key === " ") && event.target.closest(".field-card")) {
      event.preventDefault();
      openDialog(event.target.closest(".field-card").dataset.id);
    }
  });

  els.reset.addEventListener("click", () => {
    state.category = "Все";
    state.place = "all";
    state.kind = "all";
    state.query = "";
    els.search.value = "";
    setActive("[data-place-mode]", document.querySelector('[data-place-mode="all"]'));
    setActive("[data-kind]", document.querySelector('[data-kind="all"]'));
    render();
  });

  els.dialogClose.addEventListener("click", () => els.dialog.close());
}

function openDialog(id) {
  const item = state.items.find((entry) => entry.id === id);
  if (!item) return;

  const color = categoryColors.get(item.category) || "#0c7b83";
  const safetyClass = isDanger(item) ? "danger" : "";
  els.dialogContent.innerHTML = `
    <div class="detail-hero" style="--card-color: ${color}">
      <p>${item.category} · ${item.group}</p>
      <h3>${item.common_name_ru}</h3>
      ${item.scientific_name ? `<p>${item.scientific_name}</p>` : ""}
    </div>
    <div class="detail-body">
      <p>${item.short_description_ru}</p>
      <dl>
        <dt>Где искать</dt>
        <dd>${item.habitats || "Не указано"}</dd>
        <dt>Как заметить</dt>
        <dd>${item.visibility || "Не указано"}</dd>
        <dt>Лучшее время</dt>
        <dd>${item.best_time_or_season || "Не указано"}</dd>
        <dt>Иракли</dt>
        <dd>${item.irakli_likelihood}</dd>
        <dt>Святой Влас</dt>
        <dd>${item.sveti_vlas_likelihood}</dd>
        <dt>Безопасность</dt>
        <dd><span class="tag ${safetyClass}">${item.safety_or_handling || "Обычная осторожность"}</span></dd>
        <dt>Статус</dt>
        <dd>${item.local_status || "Не указано"}</dd>
      </dl>
      <div class="source-links">
        ${item.photo_search_url ? `<a href="${item.photo_search_url}" target="_blank" rel="noreferrer">Commons</a>` : ""}
        ${item.wikipedia_search_url ? `<a href="${item.wikipedia_search_url}" target="_blank" rel="noreferrer">Wikipedia</a>` : ""}
        ${item.worms_search_url ? `<a href="${item.worms_search_url}" target="_blank" rel="noreferrer">WoRMS</a>` : ""}
      </div>
    </div>
  `;
  els.dialog.showModal();
}

function setActive(selector, activeButton) {
  document.querySelectorAll(selector).forEach((button) => button.classList.toggle("is-active", button === activeButton));
}

function isDanger(item) {
  return dangerWords.some((word) => String(item.safety_or_handling || "").toLowerCase().includes(word));
}

function revealOnScroll() {
  const nodes = document.querySelectorAll(".field-card.reveal, .place-card:not(.reveal), .hazard-chip:not(.reveal)");
  nodes.forEach((node) => node.classList.add("reveal"));

  if (!("IntersectionObserver" in window)) {
    nodes.forEach((node) => node.classList.add("is-visible"));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.08 }
  );

  nodes.forEach((node) => observer.observe(node));
}

function escapeAttr(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
