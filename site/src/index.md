---
title: The Reading Room
---

```js
import {Finder, matches} from "./components/shelf.js";
import {GLShelf} from "./components/shelfgl.js";
import {openBook, openFromHash} from "./components/bookPanel.js";
import {topPicks} from "./components/picks.js";
import {RecommendButton, asShelfBook, liveRecommendations} from "./components/recommend.js";

const shelf = await FileAttachment("data/shelf.json").json();
const mainShelf = await FileAttachment("data/bookcase.json").json();
const metrics = await FileAttachment("data/metrics.json").json();
const builtRecommendations = await FileAttachment("data/recommendations.json").json();
const recommendConfig = await FileAttachment("data/recommend_config.json").json();

// Pills count books (spines), so a pill matches what clicking it shows.
const genres = [...metrics.metric_genre_mix].map((d) => ({genre: d.genre, reads: d.books})).sort((a, b) => b.reads - a.reads || a.genre.localeCompare(b.genre));
// The bookcase arrives in shelf order from the warehouse (publish.pub_bookcase):
// reading now first, then books and articles together by newest finish.
// Articles get their pill from metric_genre_mix, like every other shelf.
const articles = mainShelf.filter((d) => d.kind === "article");
const wantShelf = shelf.filter((d) => d.shelf_status === "want_to_read");
const picks = topPicks(shelf);

// A shared link (#book-123) opens that book straight away.
openFromHash([...shelf, ...articles, ...builtRecommendations.map(asShelfBook)]);
```

```js
// The weekly build's recommendations first, so nothing waits, then the live ones:
// on every visit, and again after this visitor sends one.
const recommended = Generators.observe((notify) => {
  let shown = JSON.stringify(builtRecommendations);
  notify(builtRecommendations.map(asShelfBook));
  const refresh = async () => {
    const live = await liveRecommendations(recommendConfig, builtRecommendations);
    if (JSON.stringify(live) === shown) return; // unchanged: leave the shelf as it stands
    shown = JSON.stringify(live);
    notify(live.map(asShelfBook));
  };
  refresh();
  addEventListener("recommendation-sent", refresh);
  return () => removeEventListener("recommendation-sent", refresh);
});
```

```js
// A shared link can point at a book that arrived after the last build.
openFromHash([...shelf, ...articles, ...recommended]);
```

<h1 class="visually-hidden">Everything I’ve read</h1>

```js
// Above the shelf: search and genres to narrow it, or let the shop choose.
const lucky = html`<button type="button" class="surprise">Pick one for me</button>`;
const finderForm = Finder(genres);
display(html`<div class="above-shelf">${finderForm}<div class="above-shelf-actions">${lucky}${RecommendButton(recommendConfig)}</div></div>`);
```

```js
// In its own cell, so recommendations arriving live do not redraw the main shelf.
const recShown = recommended.filter((d) => matches(d, {query: find.query}));
```

```js
// The count describes the main shelf; recommendations that match a search are named separately.
const recNote = find.query && recShown.length ? ` · ${recShown.length} recommended to me` : "";
display(html`<p class="finder-status" aria-live="polite">${
  filtered ? `${shown.length} of ${mainShelf.length} on my shelf${recNote}` : ""
}</p>`);
```

```js
// Genres are my shelf's own; the search box looks through every compartment.
const shown = mainShelf.filter((d) => matches(d, find));
const wantShown = wantShelf.filter((d) => matches(d, {query: find.query}));
const filtered = find.query || find.genre;
```

```js
// Real objects at either end of the shelf (Poly Haven, CC0; packed by scripts/pack_glb.py).
const props = [
  {url: await FileAttachment("models/brass_vase_01.glb").url(), height: 0.8, side: "start"},
  {url: await FileAttachment("models/potted_plant_02.glb").url(), height: 0.95, side: "end"}
];
// Built once; a search or a genre moves its books rather than building it again.
const mainCase = GLShelf(mainShelf, {label: "Books and articles I have read", empty: "Nothing on my shelf matches that.", invalidation, props});
display(mainCase);
```

```js
mainCase.show(shown);
```

```js
// Pick one for me: a favourite or an article, from what stands on the shelf now.
lucky.onclick = async () => {
  const favourites = [...(picks.length ? picks : mainShelf), ...articles];
  const here = favourites.filter((b) => shown.some((s) => s.item_id === b.item_id));
  const pool = here.length ? here : shown.length ? shown : favourites;
  const i = Math.floor(Math.random() * pool.length);
  if (await mainCase.draw(pool[i].item_id)) openBook(pool, i, null);
};
```

```js
// The lower compartments of the same bookcase: books readers sent me (publish.pub_recommendations),
// then the ones I want to read.
// A compartment with nothing matching the search folds away.
const recCase = GLShelf(recommended, {label: "Books readers recommended to me", compartment: "Recommended to me", invalidation});
display(recCase);
```

```js
recCase.show(recShown);
```

```js
const wantCase = GLShelf(wantShelf, {label: "Books I want to read", compartment: "On my list", invalidation});
display(wantCase);
```

```js
wantCase.show(wantShown);
```

```js
const find = Generators.input(finderForm);
```

```js
// The picks on a coverflow (after the 21st.dev 3D Coverflow Carousel). The heading is drawn
// here with it, not as page text, so it cannot flash up before the shelves above have loaded.
import {Coverflow} from "./components/coverflow.js";
display(html`<section class="home-section">
  <h2>Worth reading</h2>
  <p class="section-lede">Books I rated four and a half stars or more.</p>
</section>`);
display(Coverflow(picks));
```


```js
// The tape deck in the corner of every room.
import {mountCassette} from "./components/cassette.js";
import {mountCat} from "./components/cat.js";
mountCassette();
mountCat();
```
