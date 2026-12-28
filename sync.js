// メニューと連動。サイトとウィジェットの両方の画面で使う
const GX = (() => {
  const API = "https://galaxy-sync.mitsukiochi0925.workers.dev", DAY = 86400000;
  const SAMPLE = [[["単語", "20分"], ["英語 長文", "1題"], ["数学 計算", "20分"]], [["復習", "1h"]], [["数学", "1h"]], [["理科", "1h"]], [["国語", "45分"]], [["数学", "1h"]], [["社会", "45分"]], [["理科", "1h"], ["復習", "30分"]]];
  const read = (k, or) => { try { return JSON.parse(localStorage.getItem(k)) ?? or; } catch { return or; } }, write = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const good = o => Array.isArray(o) && o.length === 8 && o.every(l => Array.isArray(l) && l.every(Array.isArray)), tidy = o => o.map(l => l.slice(0, 9).map(q => [String(q[0] ?? "").slice(0, 40), String(q[1] ?? "").slice(0, 20)]));
  const own = () => { const o = read("gm_draft"); return good(o) ? tidy(o) : null; };
  const idOf = s => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0; return h.toString(36); };
  const itemsOn = (plan, day) => { const seen = new Set(), list = [...plan[0], ...plan[1 + new Date(day * DAY).getUTCDay()]].filter(q => q[0].trim()).slice(0, 9).map(q => { const name = q[0].trim(), time = q[1].trim(); let id = idOf(name); while (seen.has(id)) id += "2"; seen.add(id); return { id, name, time, note: time }; }); return list.length ? list : [{ id: "rest", name: "おやすみ", time: "", note: "" }]; };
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
  const savePlan = p => { write("gm_draft", p); write("gm_plan_at", Date.now()); };
  const connect = c => { write("gx-code", c); write("gx-seen", null); write("gx-rev", null); }, cutOff = () => { write("gx-code", null); write("gx-seen", null); write("gx-rev", null); };
  return { API, SAMPLE, good, tidy, own, plan: () => own() ?? SAMPLE, planAt: () => read("gm_plan_at", 0), idOf, itemsOn, code, newCode, ask, merge, store, savePlan, connect, cutOff, read, write };
})();
