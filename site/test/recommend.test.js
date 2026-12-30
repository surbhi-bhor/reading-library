import {test} from "node:test";
import assert from "node:assert/strict";
import {fromSearchDoc, buildRecommendation, asShelfBook, recommendedBy, liveRecommendations} from "../src/components/recommend.js";

test("an Open Library search result becomes a pick with only safe values", () => {
  assert.deepEqual(fromSearchDoc({key: "/works/OL27448W", title: "Circe", author_name: ["Madeline Miller", "x"], cover_i: 8231856, first_publish_year: 2018}),
    {title: "Circe", author: "Madeline Miller", ol_key: "/works/OL27448W", cover_id: 8231856, year: 2018});
  assert.deepEqual(fromSearchDoc({key: "javascript:alert(1)", title: "  Odd  ", cover_i: "9;x"}),
    {title: "Odd", author: null, ol_key: null, cover_id: null, year: null});
});

test("the row sent to Supabase is trimmed, capped and never pre-approved", () => {
  const pick = {title: "Circe", author: "Madeline Miller", ol_key: "/works/OL27448W", cover_id: 8231856, year: 2018};
  const row = buildRecommendation(pick, {name: "  Hu arsh  ", note: "x".repeat(600)});
  assert.deepEqual(Object.keys(row).sort(), ["author", "cover_id", "note", "ol_key", "recommended_by", "title"]);
  assert.equal(row.recommended_by, "Hu arsh");
  assert.equal(row.note.length, 500);
  assert.equal(buildRecommendation(pick, {name: "", note: "  "}).note, null);
});

test("a filled honeypot or a missing title sends nothing", () => {
  assert.equal(buildRecommendation({title: "Circe"}, {website: "http://spam"}), null);
  assert.equal(buildRecommendation({title: "  "}, {}), null);
});

test("an approved recommendation stands on the shelf like a book", () => {
  const b = asShelfBook({rec_id: "a1", title: "Butter", author: "Asako Yuzuki", cover_url: "c", cover_hd_url: "h", url: "u", recommended_by: "Hu arsh", note: "Amazing book", recommended_on: "2026-11-03"});
  assert.equal(b.item_id, "rec:a1");
  assert.equal(b.kind, "recommendation");
  assert.equal(b.summary, "Amazing book");
  assert.equal(recommendedBy(b), "Recommended by Hu arsh");
  assert.equal(recommendedBy({}), "Recommended by a reader");
});

const config = {url: "https://x.supabase.co/", anon_key: "k"};
const built = [{rec_id: "a", title: "Circe", author: "Madeline Miller", cover_url: "c", cover_hd_url: "h", url: "https://openlibrary.org/works/OL1W", recommended_by: null, note: null, recommended_on: "2026-11-03"}];
// Answers each request with the first reply whose key is in the address; a missing reply is a network failure.
function answer(t, replies) {
  t.mock.method(globalThis, "fetch", async (url) => {
    const key = Object.keys(replies).find((k) => String(url).includes(k));
    if (!key) throw new TypeError("network");
    return {ok: true, json: async () => replies[key]};
  });
}

test("live recommendations reuse built books and look up new ones on Open Library", async (t) => {
  answer(t, {
    live_recommendations: [
      {rec_id: "b", ol_key: "/works/OL2W", recommended_by: "Asha", note: "Read it", recommended_on: "2026-12-30"},
      {rec_id: "a", ol_key: "/works/OL1W", recommended_by: "Ravi", note: null, recommended_on: "2026-12-29"},
      {rec_id: "z", ol_key: "/works/OL9W", recommended_by: "Not a real book", note: null, recommended_on: "2026-12-29"}
    ],
    "search.json": {docs: [{key: "/works/OL2W", title: "Butter", author_name: ["Asako Yuzuki"], cover_i: 7}]}
  });
  const [butter, circe, ...rest] = await liveRecommendations(config, built);
  assert.deepEqual(butter, {
    rec_id: "b", title: "Butter", author: "Asako Yuzuki", url: "https://openlibrary.org/works/OL2W",
    cover_url: "https://covers.openlibrary.org/b/id/7-M.jpg",
    cover_hd_url: "https://wsrv.nl/?w=800&q=85&we&output=webp&url=https%3A%2F%2Fcovers.openlibrary.org%2Fb%2Fid%2F7-L.jpg",
    recommended_by: "Asha", note: "Read it", recommended_on: "2026-12-30"
  });
  assert.equal(circe.title, "Circe");
  assert.equal(circe.recommended_by, "Ravi");
  assert.equal(rest.length, 0);
});

test("the built recommendations stand when Supabase is down, and go when their rows are deleted", async (t) => {
  answer(t, {});
  assert.equal(await liveRecommendations(config, built), built);
  assert.equal(await liveRecommendations({}, built), built);
  t.mock.restoreAll();
  answer(t, {live_recommendations: []});
  assert.deepEqual(await liveRecommendations(config, built), []);
});

test("with Open Library down, built books still show and new ones wait", async (t) => {
  answer(t, {live_recommendations: [{rec_id: "b", ol_key: "/works/OL2W"}, {rec_id: "a", ol_key: "/works/OL1W"}]});
  assert.deepEqual((await liveRecommendations(config, built)).map((b) => b.title), ["Circe"]);
});
