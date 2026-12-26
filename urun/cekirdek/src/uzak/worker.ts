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

// Sıra önemlidir: kip-ac.ts uzak kipi mcp.ts değerlendirilmeden ÖNCE açar (stdio döngüsü kurulmaz).
import "./kip-ac.ts";
import { readFileSync } from "node:fs";
import { isle } from "../mcp.ts";
import { IndeksOkuyucu } from "./indeks.ts";
import { uzakIsleyici } from "./isleyici.ts";

const PAKET = "/bundle/dist/uzak-paket";

const okuyucu = new IndeksOkuyucu({
  oku(yol) {
    try { return readFileSync(`${PAKET}/${yol}`, "utf8"); } catch { return undefined; }
  },
});
// İki büyük tablo yalıtım açılırken bir kez ayrıştırılır; istekler bu işi tekrarlamaz.
okuyucu.isit();

const fetch = uzakIsleyici({ okuyucu, kanonKoku: `${PAKET}/kanon`, motor: isle, bagBeklenir: true });

// Isınma: canlı araçlar her yalıtımda ilk çağrılarında kanonu ayrıştırır ve kod
// yollarını derler. Bu iş istek başına 10 ms CPU sınırına değil, başlangıcın 1 sn
// sınırına düşsün diye küçük bir örnekle burada bir kez yapılır. Örnek yoksa ya da
// bir çağrı hata verirse ısınma sessizce atlanır; istekler yine çalışır.
const ORNEK = `${PAKET}/kanon/ogreti/ornek/tema_ornek.sar`;
try {
  const kaynak = readFileSync(ORNEK, "utf8");
  const isinma: [string, Record<string, unknown>][] = [
    ["denetle", { kaynak }], ["bicimle", { kaynak }], ["prizma", { kaynak, yuz: "md" }], ["prizma", { kaynak, yuz: "json" }], ["kurallar", {}],
  ];
  isle({ jsonrpc: "2.0", id: 0, method: "tools/list" });
  for (const [name, args] of isinma) isle({ jsonrpc: "2.0", id: 0, method: "tools/call", params: { name, arguments: args } });
} catch { /* ısınma isteğe bağlıdır */ }

export default { fetch };

// Kesin hız sınırı sayacı (Durable Object): wrangler.jsonc'deki SINIR_SAYACI bağı bu sınıfa bağlanır.
export { SayacNesnesi } from "./sayac-nesnesi.ts";
