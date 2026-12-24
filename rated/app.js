// The catalogue. Everything shown comes from items.json; see README.md for its fields.
const $ = id => document.getElementById(id);
const state = { items: [], q: "", cat: "", sort: "new" };

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

// lower case, no accents, so "pokemon" finds "Pokémon"
const plain = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, "").toLowerCase();

// a 5 gets the yellow label; anything above 5 also bursts out of it
const label = rating => rating > 5 ? " best over" : rating === 5 ? " best" : "";

function score({ rating, status }) {
  if (rating == null) return el("span", "score unrated", status);
  const [whole, dec] = String(rating).split(".");
  const box = el("span", "score" + label(rating));
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", `${rating} out of 5`);
  const side = el("span");
  if (dec) side.append(el("span", "dec", "." + dec));
  side.append(el("span", "of", "out of 5"));
  box.append(whole, side);
  return box;
}

function photo(item, lazy) {
  const img = el("img");
  if (lazy) img.loading = "lazy";
  img.width = item.w;
  img.height = item.h;
  img.alt = item.alt || item.name;
  img.src = "photos/" + item.photo;
  return img;
}

function shelfItem(item) {
  const li = el("li");
  const a = el("a", "thing");
  a.href = "#" + item.id;
  const stand = el("span", "stand");
  if (item.photo) {
    const frame = el("span", "frame");
    const img = photo(item, true);
    img.classList.toggle("whole", !!item.whole);
    frame.append(img);
    stand.append(frame);
  }
  const tag = el("span", "tag" + label(item.rating));
  const words = el("span");
  words.append(el("span", "name", item.name), el("span", "kind", item.category));
  tag.append(words, score(item));
  a.append(stand, tag);
  li.append(a);
  return li;
}

const byNew = (a, b) => b.date.localeCompare(a.date) || b.order - a.order;
const sorts = {
  new: byNew,
  // things without a score yet go last either way
  high: (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || byNew(a, b),
  low: (a, b) => (a.rating ?? 9) - (b.rating ?? 9) || byNew(a, b),
  az: (a, b) => a.name.localeCompare(b.name, "en", { numeric: true }),
};

const things = n => n === 1 ? "1 thing" : n + " things";

function draw() {
  const words = plain(state.q).split(/\s+/).filter(Boolean);
  const found = state.items.filter(i => words.every(w => i.text.includes(w)));
  const shown = found.filter(i => !state.cat || i.category === state.cat).sort(sorts[state.sort]);
  $("shelves").replaceChildren(...shown.map(shelfItem));

  const total = state.items.length;
  $("aisles").hidden = !total;
  $("sort-wrap").hidden = total < 2;
  $("count").textContent = !total ? "" : shown.length === total ? things(total) : `${shown.length} of ${things(total)}`;

  // counts follow the search, so a kind with no matches says 0
  const kinds = [...new Set(state.items.map(i => i.category))].sort((a, b) => a.localeCompare(b));
  const focused = document.activeElement?.dataset?.cat;
  $("cats").replaceChildren(...(kinds.length < 2 ? [] : ["", ...kinds]).map(kind => {
    const b = el("button", "", kind || "Everything");
    b.type = "button";
    b.dataset.cat = kind;
    b.setAttribute("aria-pressed", kind === state.cat);
    b.append(el("span", "", kind ? found.filter(i => i.category === kind).length : found.length));
    b.onclick = () => { state.cat = kind; draw(); };
    return b;
  }));
  if (focused != null) [...$("cats").children].find(b => b.dataset.cat === focused)?.focus();

  $("notice").hidden = shown.length > 0;
  $("clear").hidden = !total;
  $("notice-text").textContent = !total
    ? "Nothing on the shelves yet. The first ratings are on their way."
    : state.q.trim() ? `Nothing here matches “${state.q.trim()}”${state.cat ? " in " + state.cat : ""}.` : "Nothing here.";
}

/* One item, opened large. Its address is #id, so it can be shared and Back closes it. */
let openedHere = false;

function syncItem() {
  let id = location.hash.slice(1);
  try { id = decodeURIComponent(id); } catch {}
  const item = state.items.find(i => i.id === id);
  const box = $("item");
  if (!item) { if (box.open) box.close(); document.title = "rated.boping.li"; return; }
  $("item-photo").replaceChildren(...(item.photo ? [photo(item)] : []));
  $("item-photo").hidden = !item.photo;
  $("item-score").replaceChildren(score(item));
  $("item-name").textContent = item.name;
  const when = new Date(item.date + "T12:00").toLocaleDateString("en-US", { month: "long", year: "numeric" });
  $("item-meta").textContent = `${item.category}, ${item.rating == null ? "added" : "rated"} ${when}`;
  $("item-words").replaceChildren(...item.words.split(/\n{2,}/).filter(Boolean).map(p => el("p", "", p)));
  document.title = `${item.name}, ${item.rating == null ? item.status.toLowerCase() : item.rating + " out of 5"}`;
  if (!box.open) box.showModal();
  box.scrollTop = 0;
}

function leaveItem() {
  if (openedHere) { openedHere = false; history.back(); }
  else { history.replaceState(null, "", location.pathname + location.search); syncItem(); }
}

$("shelves").addEventListener("click", e => {
  if (e.target.closest("a") && !e.metaKey && !e.ctrlKey && !e.shiftKey) openedHere = true;
});
$("close").onclick = leaveItem;
$("item").addEventListener("cancel", e => { e.preventDefault(); leaveItem(); });
$("item").addEventListener("click", e => { if (e.target === $("item")) leaveItem(); });
addEventListener("hashchange", () => { if (!location.hash) openedHere = false; syncItem(); });

$("q").addEventListener("input", e => { state.q = e.target.value; draw(); });
document.querySelector(".find").addEventListener("submit", e => { e.preventDefault(); $("q").blur(); });
$("sort").onchange = e => { state.sort = e.target.value; draw(); };
$("clear").onclick = () => { state.q = state.cat = $("q").value = ""; draw(); $("q").focus(); };

fetch("items.json").then(r => { if (!r.ok) throw r.status; return r.json(); }).then(items => {
  state.items = items.map((i, order) => ({ ...i, order, text: plain([i.name, i.category, i.words, i.status || "", (i.tags || []).join(" ")].join(" ")) }));
  state.q = $("q").value;
  $("sort").value = state.sort;
  draw();
  syncItem();
}).catch(() => {
  $("notice").hidden = false;
  $("notice-text").textContent = "The catalogue didn’t load. Refresh to try again.";
});
