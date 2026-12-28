// メニューと連動。サイトとウィジェットの両方の画面で使う
const GX = (() => {
  const API = "https://galaxy-sync.mitsukiochi0925.workers.dev", DAY = 86400000;
  const EMPTY = Array.from({ length: 8 }, () => []);
  const SAMPLE = [[["単語", "20分"], ["英語 長文", "1題"], ["数学 計算", "20分"]], [["復習", "1h"]], [["数学", "1h"]], [["理科", "1h"]], [["国語", "45分"]], [["数学", "1h"]], [["社会", "45分"]], [["理科", "1h"], ["復習", "30分"]]];
  // 教科は [名前, どの瓶]。しめきりの分け方は [名前, 授業の曜日, どの瓶, 消したら1]。宿題のほうが番号で指すので、消しても番号は詰めない
  // 足した瓶は [番号, 名前, 色, 中身]
  const FILL = { cat: "ねこ", kok: "本と筆", sha: "地球と旗", mus: "音楽", art: "絵の具", spo: "メダル", pc: "パソコン", heart: "ハートと月" }, HUES = ["#FF9DC4", "#C9A2FF", "#FFAA6B", "#5FD6E0", "#FF8A80", "#CBE26A", "#D9AE86", "#C3CCE4"];
  const SUBJ0 = [["数学", "math"], ["数Ⅲ", "math"], ["英語", "eng"], ["物理", "sci"], ["化学", "sci"], ["現代文", "other"], ["古典", "other"], ["地理", "other"], ["情報", "other"]];
  const CLASS0 = [["数学", null, "math"], ["英語", null, "eng"], ["国語", null, "other"], ["理科", null, "sci"], ["社会", null, "other"], ["塾", null, "other"], ["学校", null, "other"], ["ほか", null, "other"]];
  const read = (k, or) => { try { return JSON.parse(localStorage.getItem(k)) ?? or; } catch { return or; } }, write = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  // 計画の形：[毎日, 日〜土] だけか、日づけごとの計画つきの { w: それ, it: [項目], d: { 日: [項目の番号] }, c: [宿題の授業], t: [テスト] }。項目は [名前, めやす, 内容, 終わる宿題, { k: 教科, c: 授業, h: 時間 }]
  const isWeek = o => Array.isArray(o) && o.length === 8 && o.every(l => Array.isArray(l) && l.every(Array.isArray)), good = o => isWeek(o) || !!o && typeof o === "object" && isWeek(o.w), week = o => Array.isArray(o) ? o : o.w;
  const str = (v, n) => String(v ?? "").slice(0, n), plain = (v, n) => str(v, n).replace(/[<>&"]/g, ""), KIND = { includes: k => ["math", "eng", "sci", "other"].includes(k) || typeof k === "string" && /^j[a-z0-9]{1,8}$/.test(k) }, num = v => Number.isInteger(v) ? v : 0;
  const slim = q => { const m = {}; if (KIND.includes(q[4]?.k)) m.k = q[4].k; if (q[4]?.c) m.c = 1; if (+q[4]?.h > 0) m.h = Math.min(16, +q[4].h); const t = [str(q[0], 40), str(q[1], 20), str(q[2], 80), (Array.isArray(q[3]) ? q[3] : []).slice(0, 8).map(k => str(k, 24)), m]; while (t.length > 2 && !Object.keys(t.at(-1)).length) t.pop(); return t; };
  const daysOf = o => { const out = {}; if (!Array.isArray(o) && o?.d) for (const [k, l] of Object.entries(o.d)) if (+k > 0 && Array.isArray(l)) out[+k] = l.map(i => o.it?.[i]).filter(Array.isArray).slice(0, 9).map(slim); return out; };
  const build = (w, days, more = {}) => { const it = [], d = {}, at = new Map(); for (const k of Object.keys(days).sort((a, b) => a - b).slice(0, 400)) d[k] = days[k].filter(q => str(q[0]).trim()).map(q => { const t = slim(q), s = JSON.stringify(t); if (!at.has(s)) { at.set(s, it.length); it.push(t); } return at.get(s); }); const c = (Array.isArray(more.c) ? more.c : []).slice(0, 24).map(q => [plain(q?.[0], 12), Number.isInteger(q?.[1]) ? q[1] : null, KIND.includes(q?.[2]) ? q[2] : "other", ...(q?.[3] ? [1] : [])]), jar = (Array.isArray(more.j) ? more.j : []).filter(q => /^j[a-z0-9]{1,8}$/.test(q?.[0])).slice(0, 5).map(q => [q[0], plain(q[1], 8), Math.max(0, Math.min(7, num(q[2]))), Object.keys(FILL).includes(q[3]) ? q[3] : "cat"]), sub = Array.isArray(more.s) ? more.s.slice(0, 20).map(q => [plain(q?.[0], 12).trim(), KIND.includes(q?.[1]) ? q[1] : "other"]).filter(q => q[0] && q[0] !== "ほか") : [], t = (Array.isArray(more.t) ? more.t : []).slice(0, 6).map(q => [plain(q?.[0], 12), num(q?.[1]), num(q?.[2]), num(q?.[3]), (Array.isArray(q?.[4]) ? q[4] : []).filter(k => KIND.includes(k)), plain(q?.[5], 12), plain(q?.[6], 12)]);
    return it.length || c.length || t.length || sub.length || jar.length ? { w, it, d, ...(c.length && { c }), ...(sub.length && { s: sub }), ...(t.length && { t }), ...(jar.length && { j: jar }) } : w; };
  const tidy = o => build(week(o).map(l => l.slice(0, 9).map(q => [str(q[0], 40), str(q[1], 20)])), daysOf(o), Array.isArray(o) ? {} : o);
  const own = () => { const o = read("gm_draft"); return good(o) ? tidy(o) : null; };
  const idOf = s => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0; return h.toString(36); };
  const itemsOn = (plan, day) => { const seen = new Set(), w = week(plan), own_ = Array.isArray(plan) ? null : plan.d?.[day]?.map(i => plan.it[i]).filter(Boolean), list = (own_ ?? [...w[0], ...w[1 + new Date(day * DAY).getUTCDay()]]).filter(q => q[0].trim()).slice(0, 9).map(q => { const name = q[0].trim(), time = q[1].trim(); let id = idOf(name); while (seen.has(id)) id += "2"; seen.add(id); return { id, name, time, note: q[2] ? time ? time + "・" + q[2] : q[2] : time, ...(q[3]?.length && { ends: q[3] }), ...q[4] }; }); return list.length ? list : [{ id: "rest", name: "おやすみ", time: "", note: "" }]; };
  const code = () => { const c = read("gx-code"); return typeof c === "string" && /^[a-z2-7]{20}$/.test(c) ? c : ""; };
  const newCode = () => [...crypto.getRandomValues(new Uint8Array(20))].map(b => "abcdefghijklmnopqrstuvwxyz234567"[b & 31]).join("");
  // 本文をただの文字として送る（よけいな確認の通信が増えない）
  const ask = async (o, c = code()) => { const stop = new AbortController(), t = setTimeout(() => stop.abort(), 9000); try { const r = await fetch(API, { method: "POST", body: JSON.stringify({ ...o, code: c }), signal: stop.signal }), j = await r.json(); if (!r.ok) throw new Error(j.error ?? "server"); return j; } finally { clearTimeout(t); } };
  // ほかの端末と同時に変えたとき：前に見た形とくらべて、向こうで変わった所だけ取り入れる
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const merge = (was, mine, now) => {
    if (!now || !was && !Array.isArray(mine.done)) return mine; was ??= { done: [], free: [], real: {}, items: [], memo: "", adj: 0, ticks: {} }; const out = { ...mine };
    if (Array.isArray(mine.done)) { const W = new Set(was.done), N = new Set(now.done); out.done = [...mine.done.filter(k => N.has(k) || !W.has(k)), ...now.done.filter(k => !W.has(k) && !mine.done.includes(k))]; }
    const lists = k => { const has = (l, q) => (l ?? []).some(f => f.id === q.id); out[k] = [...(mine[k] ?? []).filter(q => has(now[k], q) || !has(was[k], q)), ...(now[k] ?? []).filter(q => !has(was[k], q) && !has(mine[k], q))]; }; for (const k of ["free", "items"]) if (mine[k] || now[k]) lists(k);
    for (const k of ["real", "ticks"]) if (mine[k] || now[k]) { const o = { ...now[k] }; for (const q of new Set([...Object.keys(mine[k] ?? {}), ...Object.keys(was[k] ?? {})])) if (!same(mine[k]?.[q], was[k]?.[q])) { if (mine[k]?.[q] === undefined) delete o[q]; else o[q] = mine[k][q]; } out[k] = o; }
    for (const k of ["memo", "adj", "name", "poured", "text", "due", "weekly", "gone", "plan"]) if (k in mine && same(mine[k], was[k] ?? mine[k])) out[k] = now[k] ?? mine[k];
    return out;
  };
  const store = () => { // 記録の出し入れ。ページの側からは1つの保存先に見える
    const seen = new Map(Object.entries(read("gx-seen", {}))); let rev = read("gx-rev", 0), tell = null, going = false; const note = () => { write("gx-seen", Object.fromEntries(seen)); write("gx-rev", rev); };
    const give = list => tell?.({ docs: list.map(o => ({ data: () => o })), metadata: { fromCache: false } });
    const takePlan = d => { if (good(d.plan) && +d.at > read("gm_plan_at", 0)) { write("gm_draft", tidy(d.plan)); write("gm_plan_at", +d.at); return true; } };
    const pull = async first => { if (going) return; going = true; try { let got = [], more = true, plan = false; while (more) { const r = await ask({ op: "pull", since: rev }); for (const { id, doc } of r.docs) { if (id === "plan") { plan = takePlan(doc) || plan; seen.set(id, doc); } else if (!same(seen.get(id), doc) || first) { seen.set(id, doc); got.push(doc); } } more = r.more && r.rev > rev; rev = r.rev; } note(); if (plan) dispatchEvent(new Event("gx-plan")); if (first || got.length) give(got); } finally { going = false; } };
    const set = async (id, doc) => { let o = doc; for (let i = 0; i < 5; i++) { const was = seen.get(id), r = await ask({ op: "put", id, doc: o, base: was ? was.at ?? 0 : null }); if (r.ok) { seen.set(id, o); note(); if (o !== doc) id === "plan" ? takePlan(o) && dispatchEvent(new Event("gx-plan")) : give([o]); return; } if (id === "timer") { seen.set(id, r.now); if (+r.now.at > +doc.at) { note(); give([r.now]); return; } continue; } o = { ...merge(was, o, r.now), at: Math.max(Date.now(), +r.now.at + 1) }; seen.set(id, r.now); } throw new Error("busy"); };
    return { pull, doc: id => ({ set: o => set(id, o) }), onSnapshot(f) { tell = f; const go = first => pull(first).catch(() => { if (first) setTimeout(() => go(true), 15000); }); go(true); setInterval(() => { if (!document.hidden) go(); }, 45000); document.addEventListener("visibilitychange", () => { if (!document.hidden) go(); }); addEventListener("pageshow", e => { if (e.persisted) go(); }); } };
  };
  // 計画コード：ぎゅっと縮めた計画と宿題。本人だけが持つもの
  const openPack = async s => { const m = /GXP1\.([\w-]+)/.exec(s.replace(/\s+/g, "")); if (!m) throw new Error("form"); const b = Uint8Array.from(atob(m[1].replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)); const o = JSON.parse(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text()); if (!good(o.plan)) throw new Error("form"); return { plan: tidy(o.plan), hw: Array.isArray(o.hw) ? o.hw : [] }; };
  const savePlan = p => { write("gm_draft", p); write("gm_plan_at", Date.now()); };
  const connect = c => { write("gx-code", c); write("gx-seen", null); write("gx-rev", null); }, cutOff = () => { write("gx-code", null); write("gx-seen", null); write("gx-rev", null); };
  return { API, SAMPLE, SUBJ0, CLASS0, FILL, HUES, good, tidy, week, daysOf, build, openPack, own, EMPTY, plan: () => own() ?? (read("galaxy-days") ? SAMPLE : EMPTY), planAt: () => read("gm_plan_at", 0), idOf, itemsOn, code, newCode, ask, merge, store, savePlan, connect, cutOff, read, write };
})();
