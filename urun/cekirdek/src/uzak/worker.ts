// ═══════════════════════════════════════════════════════════════════════════
// uzak/worker.ts — Cloudflare Workers kabuğu (isleyici.ts'i sarar)
//
//   Workers ücretsiz planı istek başına 10 ms CPU tanır. Motoru her istekte
//   tüm depo üzerinde koşturmak bu sınıra sığmaz; bu yüzden depoya bağlı
//   araçların cevapları GitHub Actions'ta önceden üretilir (indeks-uret.ts)
//   ve worker paketine metin modülleri olarak gömülür. Worker çalışırken
//   GitHub'a gitmez, GitHub anahtarı taşımaz ve diske yazmaz.
//
//   Paket worker'ın sanal dosya sisteminde /bundle/dist/uzak-paket altında durur
//   (wrangler.jsonc: base_dir + find_additional_modules). Motor kanonu kendi
//   konumuna göre çözer; wrangler.jsonc'deki import.meta.url tanımı bu
//   konumu /bundle/dist/uzak-paket/kanon/urun/cekirdek/src/ köküne sabitler.
// ═══════════════════════════════════════════════════════════════════════════

import { readFileSync } from "node:fs";
import { uzakKipiAc } from "./kip.ts";
import { IndeksOkuyucu } from "./indeks.ts";
import { uzakIsleyici } from "./isleyici.ts";

// mcp.ts içe alınmadan ÖNCE açılır: stdio döngüsü kurulmaz.
uzakKipiAc();

const PAKET = "/bundle/dist/uzak-paket";

const okuyucu = new IndeksOkuyucu({
  oku(yol) {
    try { return readFileSync(`${PAKET}/${yol}`, "utf8"); } catch { return undefined; }
  },
});
// İki büyük tablo yalıtım açılırken bir kez ayrıştırılır; istekler bu işi tekrarlamaz.
okuyucu.isit();

export default {
  fetch: uzakIsleyici({ okuyucu, kanonKoku: `${PAKET}/kanon` }),
};
