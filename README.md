# 銀河メニュー

今日の勉強メニューを、筆で描いた銀河にするサイト。登録もログインもいらない。

- `index.html` 動く銀河、記録、タイマー、夜の街、かけらの瓶と星座
- `menu.html` メニューを決める、連動、iPhoneのウィジェットのURL
- `w.html` [Widget Web](https://apps.apple.com/app/id1522169352) で使うウィジェット
- `sync/galaxy-sync.js` 連動の保存先（Cloudflare Worker + D1。変数名 `DB` でデータベースをバインドする）

記録は端末の中に残る。連動コードを作ったときだけ、保存先にも置かれる。

星座のデータ: [d3-celestial](https://github.com/ofrohn/d3-celestial)（BSD 3-Clause）
