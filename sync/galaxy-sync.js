// 銀河メニューの記録置き場（Cloudflare Worker + D1）
// 設定するもの: D1 データベースを変数名 DB でバインドする。それだけ。表は自動で作る。
// 連動コードはそのまま保存せず、SHA-256 にしたものだけを置く。名前もメールも受け取らない。
const HEAD = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Cache-Control": "no-store" };
const reply = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...HEAD, "Content-Type": "application/json; charset=utf-8" } });
const ID = /^(\d{4}-\d{2}-\d{2}|week-\d{4}-\d{2}-\d{2}|hw-[a-z0-9]{1,24}|timer|plan)$/, iso = d => new Date(d * 86400000).toISOString().slice(0, 10);
const LIMIT = 24000, MOST = 3000; let ready = false;
const text = (v, n) => String(v ?? "").slice(0, n);

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: HEAD });
    if (request.method !== "POST") return reply({ ok: true, name: "galaxy-sync", db: !!env.DB });
    if (!env.DB) return reply({ error: "no-db" }, 500);
    let q; try { const raw = await request.text(); if (raw.length > 60000) return reply({ error: "too-big" }, 413); q = JSON.parse(raw); } catch { return reply({ error: "bad" }, 400); }
    if (!q || typeof q.code !== "string" || !/^[a-z2-7]{20}$/.test(q.code)) return reply({ error: "code" }, 400);
    try {
      if (!ready) { await env.DB.prepare("CREATE TABLE IF NOT EXISTS docs (who TEXT NOT NULL, id TEXT NOT NULL, at INTEGER NOT NULL, rev INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY (who, id))").run(); ready = true; }
      const who = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("galaxy:" + q.code)))].map(b => b.toString(16).padStart(2, "0")).join("");
      const get = async id => { const r = await env.DB.prepare("SELECT at, body FROM docs WHERE who = ? AND id = ?").bind(who, id).first(); return r && { at: r.at, doc: JSON.parse(r.body) }; };
      // base = 前に見た版の at。ちがっていたら書かずに今のものを返す（ほかの端末のチェックを消さないため）
      const put = async (id, doc, base) => {
        const body = JSON.stringify(doc), at = Math.floor(+doc.at) || 0; if (body.length > LIMIT) throw new Error("too-big"); const now = Date.now();
        if (base === null) { const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM docs WHERE who = ?").bind(who).first("n"); if (n >= MOST) throw new Error("full"); return (await env.DB.prepare("INSERT INTO docs (who, id, at, rev, body) VALUES (?, ?, ?, ?, ?) ON CONFLICT (who, id) DO NOTHING").bind(who, id, at, now, body).run()).meta.changes > 0; }
        return (await env.DB.prepare("UPDATE docs SET at = ?, rev = ?, body = ? WHERE who = ? AND id = ? AND at = ?").bind(at, now, body, who, id, base).run()).meta.changes > 0;
      };
      if (q.op === "pull") {
        const since = Math.max(0, (+q.since || 0) - 5000), { results } = await env.DB.prepare("SELECT id, rev, body FROM docs WHERE who = ? AND rev > ? ORDER BY rev LIMIT 400").bind(who, since).all();
        return reply({ docs: results.map(r => ({ id: r.id, doc: JSON.parse(r.body) })), rev: results.length ? results.at(-1).rev : +q.since || 0, more: results.length === 400 });
      }
      if (q.op === "put") {
        if (!ID.test(q.id) || !q.doc || typeof q.doc !== "object" || Array.isArray(q.doc)) return reply({ error: "bad" }, 400);
        if (await put(q.id, q.doc, q.base ?? null)) return reply({ ok: true }); return reply({ now: (await get(q.id))?.doc ?? null });
      }
      if (q.op === "widget") { // ウィジェットから。チェックを入れて、今日のようすとメニューを返す
        for (const o of (Array.isArray(q.ticks) ? q.ticks : []).slice(0, 40)) {
          if (!Number.isInteger(o?.day) || Math.abs(o.day - Date.now() / 86400000) > 9) continue; const key = text(o.id, 24), id = iso(o.day);
          for (let i = 0; i < 4; i++) {
            const had = await get(id), d = had?.doc ?? { day: o.day, done: [], memo: "", adj: 0, free: [], real: {}, items: (Array.isArray(o.items) ? o.items : []).slice(0, 9).map(m => ({ id: text(m?.id, 24), name: text(m?.name, 40), time: text(m?.time, 20) })) };
            const done = (d.done ?? []).filter(k => k !== key); if (o.on) done.push(key); if (had && done.length === (d.done ?? []).length) break;
            const items = d.items ?? [], item = !items.some(m => m.id === key) && (Array.isArray(o.items) ? o.items : []).find(m => m?.id === key); if (item) items.push({ id: key, name: text(item.name, 40), time: text(item.time, 20) });
            if (await put(id, { ...d, done, items, at: Math.max(Date.now(), (had?.at ?? 0) + 1) }, had?.at ?? null)) break;
          }
        }
        if (!Number.isInteger(q.day)) return reply({ error: "bad" }, 400);
        return reply({ plan: (await get("plan"))?.doc.plan ?? null, done: (await get(iso(q.day)))?.doc.done ?? [] });
      }
      if (q.op === "forget") { await env.DB.prepare("DELETE FROM docs WHERE who = ?").bind(who).run(); return reply({ ok: true }); }
      return reply({ error: "op" }, 400);
    } catch (e) { return reply({ error: ["too-big", "full"].includes(e.message) ? e.message : "server" }, 500); }
  },
};
