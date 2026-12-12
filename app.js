import {readChoices, encodeChoices, shoppingList} from "./choices.mjs";

const days = [
  ["MONDAY", "Segunda", "Massas"],
  ["TUESDAY", "Terça", "Bovinos"],
  ["WEDNESDAY", "Quarta", "Frango"],
  ["THURSDAY", "Quinta", "Peixe"],
  ["FRIDAY", "Sexta", "Suínos"],
  ["SNACKS", "Lanches", ""],
];
const number = new Intl.NumberFormat("pt-BR");
const catalog = document.querySelector("#catalog");
const detail = document.querySelector("#detail");
const recipesTarget = document.querySelector("#recipes");
const loading = document.querySelector("#loading");
const nav = document.querySelector("#days");
const choicesLink = document.querySelector("#choices-link");
const choicesCount = document.querySelector("#choices-count");
const today = days.slice(0, 5)[new Date().getDay() - 1]?.[0];
const choiceKey = "ipedro-choices-v1";
let choices = new Map();
const search = document.querySelector("#recipe-search");
const favoritesFilter = document.querySelector("#favorite-filter");
const searchStatus = document.querySelector("#search-status");
const favoritesKey = "ipedro-favorites-v1";
let favorites = new Set();
try {
  const saved = JSON.parse(localStorage.getItem(favoritesKey) ?? "[]");
  if (Array.isArray(saved)) favorites = new Set(saved.filter(id => typeof id === "string"));
} catch (_) {}
let onlyFavorites = false;
let currentDay = days.find(day => day[0] === today) ?? days[0];
let hasBrowsed = false;
let browseScroll = 0;
const normalize = text => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
let recipes = [];
let byId = new Map();
let installPrompt;
let noticeTimeout;

function element(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function photo(recipe, description = "") {
  const img = element("img");
  img.src = "./" + recipe.photo;
  img.alt = description;
  img.width = 250;
  img.height = 250;
  return img;
}

function card(recipe) {
  const container = element("div", "", "recipe-card");
  const link = element("a", "", "recipe");
  link.href = "#receita/" + encodeURIComponent(recipe.id);
  if (recipe.photo) {
    const image = photo(recipe);
    image.loading = "lazy";
    link.append(image);
  } else {
    link.classList.add("recipe-text");
  }
  const text = element("div");
  text.append(element("strong", recipe.title), element("small", `Cerca de ${recipe.minutes} min`));
  link.append(text);
  container.append(link, choiceButton(recipe, true));
  return container;
}

function choiceButton(recipe, compact = false) {
  const button = element("button", "", compact ? "card-choice" : "primary");
  button.type = "button";
  function refresh() {
    const selected = choices.has(recipe.id);
    button.textContent = selected ? "Retirar das escolhas" : compact ? "Escolher" : "Escolher este prato";
    if (compact) {
      button.classList.toggle("is-chosen", selected);
      button.setAttribute("aria-label", `${button.textContent}: ${recipe.title}`);
    }
  }
  button.addEventListener("click", () => {
    const removed = choices.delete(recipe.id);
    if (!removed) choices.set(recipe.id, recipe.servings ?? 4);
    refresh();
    saveChoices(removed ? `${recipe.title} saiu das escolhas.` : `${recipe.title} entrou nas escolhas.`);
  });
  refresh();
  return button;
}

function group(title, list) {
  const section = element("section", "", "group");
  const grid = element("div", "", "grid");
  grid.append(...list.map(card));
  section.append(element("h3", title), grid);
  return section;
}

function showDay(day) {
  const [key, label, category] = day;
  currentDay = day;
  hasBrowsed = true;
  const terms = normalize(search.value).split(/\s+/).filter(Boolean);
  const filtering = onlyFavorites || terms.length > 0;
  detail.hidden = true;
  catalog.hidden = false;
  document.title = "Ipedro — Cardápio da semana";
  document.querySelector("#day-title").textContent =
    onlyFavorites ? "Suas receitas favoritas" : terms.length ? "Resultados da busca" : category ? `${label} · ${category}` : label;
  document.querySelector("#today").textContent = !filtering && key === today ? "Hoje" : "";
  for (const link of nav.children) {
    if (!filtering && link.hash === "#dia/" + key) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  const selection = filtering ? recipes.filter(recipe => {
    if (onlyFavorites && !favorites.has(recipe.id)) return false;
    const description = normalize([recipe.title, ...recipe.ingredients.map(item => item.name)].join(" "));
    return terms.every(term => description.includes(term));
  }) : recipes.filter(recipe => recipe.day === key);
  searchStatus.hidden = !filtering;
  if (filtering) searchStatus.textContent = selection.length === 1 ? "1 receita encontrada." : `${selection.length} receitas encontradas.`;
  if (!selection.length) {
    recipesTarget.replaceChildren(element("p", onlyFavorites && favorites.size === 0
      ? "Abra uma receita e toque em Salvar nos favoritos."
      : "Nenhuma receita corresponde à busca."));
    return;
  }
  const groups = [
    ["Pratos principais", selection.filter(recipe => !recipe.side && recipe.day !== "SNACKS")],
    ["Lanches", selection.filter(recipe => recipe.day === "SNACKS")],
    ["Acompanhamentos", selection.filter(recipe => recipe.side)],
  ];
  recipesTarget.replaceChildren(...groups.filter(([, items]) => items.length).map(([title, items]) => group(title, items)));
}

function showRecipe(recipe) {
  catalog.hidden = true;
  detail.hidden = false;
  document.title = `${recipe.title} — Ipedro`;
  const back = element("a", "Continuar escolhendo", "back");
  back.href = hasBrowsed ? "#resultados" : "#dia/" + recipe.day;
  const title = element("h1", recipe.title);
  title.tabIndex = -1;
  const head = element("div", "", "detail-head");
  const text = element("div");
  text.append(title, element("p", `4 porções · cerca de ${recipe.minutes} min`, "meta"));
  const favorite = element("button", "", "favorite-action");
  favorite.type = "button";
  function refreshFavorite() {
    const saved = favorites.has(recipe.id);
    favorite.textContent = saved ? "Remover dos favoritos" : "Salvar nos favoritos";
    favorite.setAttribute("aria-pressed", String(saved));
  }
  favorite.addEventListener("click", () => {
    const next = new Set(favorites);
    if (!next.delete(recipe.id)) next.add(recipe.id);
    try {
      localStorage.setItem(favoritesKey, JSON.stringify([...next]));
      favorites = next;
      refreshFavorite();
      notify(favorites.has(recipe.id) ? "Receita salva." : "Receita removida dos favoritos.");
    } catch (_) {
      notify("Seu navegador não permitiu salvar os favoritos.");
    }
  });
  refreshFavorite();
  const actions = element("div", "", "recipe-actions");
  actions.append(choiceButton(recipe), favorite);
  text.append(actions);
  head.append(text);
  if (recipe.photo) head.append(photo(recipe, `Imagem ilustrativa de ${recipe.title}`));
  const body = element("div", "", "detail-body");
  const ingredients = element("ul");
  for (const item of recipe.ingredients) {
    ingredients.append(element("li", `${number.format(item.amount)} ${item.unit} de ${item.name} (${item.household})`));
  }
  const steps = element("ol");
  steps.append(...recipe.steps.map(step => element("li", step)));
  const alerts = element("aside", "", "alert");
  alerts.append(element("h2", "Alergênicos e segurança"),
    ...recipe.allergens.map(alert => element("p", alert)), element("p", recipe.safety));
  body.append(element("h2", "Ingredientes"), ingredients, element("h2", "Preparo"), steps, alerts);
  detail.replaceChildren(back, head, body);
  const sides = recipe.suggestions.map(id => byId.get(id)).filter(Boolean);
  if (sides.length) detail.append(group("Acompanhamentos sugeridos", sides));
  title.focus({preventScroll: true});
}

function refreshChoicesCount() {
  choicesCount.textContent = `(${number.format(choices.size)})`;
}

function saveChoices(message) {
  refreshChoicesCount();
  try {
    localStorage.setItem(choiceKey, encodeChoices(choices));
    if (message) notify(message);
  }
  catch (_) { notify("As escolhas ficam disponíveis até você fechar esta página."); }
}

function showChoices(entries, received = false) {
  catalog.hidden = true;
  detail.hidden = false;
  document.title = received ? "Lista de compras — Ipedro" : "Minhas escolhas — Ipedro";
  const back = element("a", received ? "Voltar ao cardápio" : "Continuar escolhendo", "back");
  back.href = received ? "#dia/" + currentDay[0] : "#resultados";
  const title = element("h1", received ? "Lista de compras recebida" : "Minhas escolhas");
  title.tabIndex = -1;
  const body = element("div", "", "detail-body");
  detail.replaceChildren(back, title, body);
  title.focus({preventScroll: true});
  if (!entries.size) {
    body.append(element("p", received ? "Este link não contém receitas reconhecidas." :
      "Toque em Escolher em um prato do cardápio para montar seu pedido."));
    return;
  }
  const picked = element("ul", "", "picked");
  for (const [id, servings] of entries) {
    const recipe = byId.get(id);
    const row = element("li");
    const link = element("a", recipe.title);
    link.href = "#receita/" + id;
    row.append(link);
    if (received) {
      row.append(element("span", ` · ${servings} porções`));
    } else {
      const input = element("select");
      input.setAttribute("aria-label", `Porções de ${recipe.title}`);
      for (let count = 1; count <= 24; count++) {
        const option = element("option", count === 1 ? "1 porção" : `${count} porções`);
        option.value = String(count);
        input.append(option);
      }
      input.value = String(servings);
      input.addEventListener("change", () => {
        choices.set(id, Number(input.value));
        saveChoices();
        updateShopping();
      });
      const remove = element("button", "Retirar");
      remove.type = "button";
      remove.setAttribute("aria-label", `Retirar ${recipe.title}`);
      remove.addEventListener("click", () => {
        choices.delete(id);
        saveChoices(`${recipe.title} saiu das escolhas.`);
        showChoices(choices);
      });
      row.append(input, remove);
    }
    picked.append(row);
  }
  const list = element("ul");
  const amountText = item => `${number.format(item.amount)} ${item.unit} de ${item.name}`;
  function updateShopping() {
    list.replaceChildren(...shoppingList(entries, byId).map(item => element("li", amountText(item))));
  }
  updateShopping();
  body.append(picked);
  if (!received) {
    const whatsapp = element("button", "Enviar escolhas pelo WhatsApp", "primary");
    whatsapp.type = "button";
    whatsapp.addEventListener("click", () => {
      const url = new URL("./", location.href);
      url.hash = "compras/" + encodeChoices(entries);
      const message = [
        "Minhas escolhas no Ipedro", "",
        ...[...entries].map(([id, count]) => `• ${byId.get(id).title} (${count} porções)`),
        "", "Abra a lista de ingredientes e quantidades:", url.href,
      ].join("\n");
      const withQuantities = [
        message, "", "O que comprar:",
        ...shoppingList(entries, byId).map(item => `• ${amountText(item)}`),
      ].join("\n");
      const fullText = encodeURIComponent(withQuantities);
      location.href = "https://wa.me/?text=" + (fullText.length <= 4000 ? fullText : encodeURIComponent(message));
    });
    body.append(whatsapp);
  }
  const shopping = element("section", "", "shopping");
  shopping.append(element("h2", "O que comprar"), list);
  body.append(shopping);
}

function route() {
  if (!recipes.length) return;
  const [kind, id] = location.hash.slice(1).split("/");
  const dayKey = kind === "dia" ? id : kind === "SNACKS" ? "SNACKS" : today;
  const recipe = kind === "receita" ? byId.get(id) : undefined;
  if (hasBrowsed && !catalog.hidden && (kind === "escolhas" || kind === "compras" || recipe)) browseScroll = window.scrollY;
  if (kind === "escolhas") choicesLink.setAttribute("aria-current", "page");
  else choicesLink.removeAttribute("aria-current");
  if (kind === "escolhas") showChoices(choices);
  else if (kind === "compras") showChoices(readChoices(id ?? "", byId), true);
  else if (recipe) showRecipe(recipe);
  else if (kind === "resultados") showDay(currentDay);
  else showDay(days.find(day => day[0] === dayKey) ?? days[0]);
  window.scrollTo(0, kind === "resultados" ? browseScroll : 0);
}

for (const [key, label] of days) {
  const link = element("a", label);
  link.href = "#dia/" + key;
  nav.append(link);
}
for (const link of [document.querySelector("#snacks-link"), ...nav.children]) {
  link.addEventListener("click", () => {
    search.value = "";
    onlyFavorites = false;
    favoritesFilter.setAttribute("aria-pressed", "false");
    if (location.hash === link.hash) route();
  });
}
search.addEventListener("input", () => {
  if (recipes.length) showDay(currentDay);
});
favoritesFilter.addEventListener("click", () => {
  onlyFavorites = !onlyFavorites;
  favoritesFilter.setAttribute("aria-pressed", String(onlyFavorites));
  if (recipes.length) showDay(currentDay);
});
window.addEventListener("hashchange", route);
try {
  const response = await fetch("./catalog.json");
  if (!response.ok) throw new Error("Catálogo indisponível");
  recipes = (await response.json()).recipes;
  byId = new Map(recipes.map(recipe => [recipe.id, recipe]));
  try { choices = readChoices(localStorage.getItem(choiceKey) ?? "", byId); }
  catch (_) {}
  refreshChoicesCount();
  loading.hidden = true;
  route();
} catch (error) {
  loading.textContent = "Não foi possível carregar o catálogo. Confira sua conexão e tente atualizar a página.";
  console.error(error);
}

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  installPrompt = event;
});
document.querySelector("#install").addEventListener("click", async () => {
  if (installPrompt) {
    const prompt = installPrompt;
    installPrompt = undefined;
    await prompt.prompt();
  } else {
    document.querySelector("#install-guide").showModal();
  }
});

function notify(text) {
  const notice = document.querySelector("#notice");
  notice.textContent = text;
  notice.hidden = false;
  clearTimeout(noticeTimeout);
  noticeTimeout = setTimeout(() => { notice.hidden = true; }, 3500);
}

document.querySelector("#share").addEventListener("click", async () => {
  const url = new URL("./", location.href).href;
  try {
    if (navigator.share) await navigator.share({title: "Ipedro", url});
    else {
      await navigator.clipboard.writeText(url);
      notify("Link copiado.");
    }
  } catch (error) {
    if (error.name !== "AbortError") notify("Copie o endereço na barra do navegador.");
  }
});

if ("serviceWorker" in navigator) {
  try {
    await navigator.serviceWorker.register("./sw.js", {updateViaCache: "none"});
    await navigator.serviceWorker.ready;
    document.querySelector("#offline-state").textContent = "· Catálogo pronto para usar offline";
  } catch (error) {
    console.error("O catálogo offline está indisponível.", error);
  }
}
