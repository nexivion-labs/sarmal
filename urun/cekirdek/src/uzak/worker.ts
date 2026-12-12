// ═══════════════════════════════════════════════════════════════════════════
// uzak/worker.ts — Cloudflare Workers kabuğu (isleyici.ts'i sarar)
//
//   Workers'ta /tmp isteğe özeldir ve istek bitince silinir; bu yüzden kanon
//   deposu da her istekte GitHub'dan yazılır ve alt süreç açılamadığı için
//   denetle-proje kapalıdır. Ücretsiz planın 10 ms CPU sınırı bu motora
//   yetmez; ücretli planla çalışır. Ücretsiz barındırma için sunucu.ts kullanılır.
//
//   Kanon kökü wrangler.jsonc'deki import.meta.url tanımıyla aynı olmalıdır.
// ═══════════════════════════════════════════════════════════════════════════

import { uzakKipiAc } from "./kip.ts";
import { uzakIsleyici } from "./isleyici.ts";

// mcp.ts içe alınmadan ÖNCE açılır: stdio döngüsü kurulmaz.
uzakKipiAc();

export default {
  fetch: uzakIsleyici({
    kanonKoku: "/tmp/sarmal",
    depoKoku: "/tmp/depo",
    kanonuIndir: true,
    herIstekteYaz: true,
    altSurecVar: false,
  }),
};
