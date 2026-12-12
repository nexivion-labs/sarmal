// ═══════════════════════════════════════════════════════════════════════════
// uzak/sunucu.ts — Node HTTP kabuğu (isleyici.ts'i sarar · Render ücretsiz planı)
//
//   Sürekli çalışan bir Node süreci olduğu için CPU süresi sınırı yoktur, disk
//   istekler arasında kalır ve alt süreç açılabilir. Bu yüzden:
//     - kanon, sunucunun kendi kopyasıdır (motorun yanındaki dosyalar); Render
//       ana dala her itmede yeniden yayınladığı için kanon depoyla eş kalır;
//     - çalışma depoları ONBELLEK_SANIYE süresince diskte tutulur;
//     - denetle-proje açıktır (motor komut satırı alt süreç olarak koşar).
//
//   Kullanım:  PORT=8787 GITHUB_TOKEN=… ERISIM_ANAHTARI=… node urun/cekirdek/src/uzak/sunucu.ts
// ═══════════════════════════════════════════════════════════════════════════

import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { uzakKipiAc } from "./kip.ts";
import { uzakIsleyici, type Ortam } from "./isleyici.ts";

// mcp.ts içe alınmadan ÖNCE açılır: stdio döngüsü kurulmaz.
uzakKipiAc();

/** Deponun kökü: bu dosya urun/cekirdek/src/uzak/ altındadır. */
const KANON_KOKU = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/+$/, "");

const isle = uzakIsleyici({
  kanonKoku: KANON_KOKU,
  depoKoku: join(tmpdir(), "sarmal-depo"),
  kanonuIndir: false,
  herIstekteYaz: false,
  altSurecVar: true,
});

const ortam: Ortam = {
  GITHUB_TOKEN: process.env.GITHUB_TOKEN,
  ERISIM_ANAHTARI: process.env.ERISIM_ANAHTARI,
  SARMAL_DEPO: process.env.SARMAL_DEPO,
  CALISMA_DEPOLARI: process.env.CALISMA_DEPOLARI,
  VARSAYILAN_DEPO: process.env.VARSAYILAN_DEPO,
  ONBELLEK_SANIYE: process.env.ONBELLEK_SANIYE,
  GITHUB_API: process.env.GITHUB_API,
};

/** İstek gövdesinin üst sınırı (bayt); MCP istekleri küçüktür. */
const EN_BUYUK_GOVDE = 4 * 1024 * 1024;

const sunucu = createServer(async (gelen, giden) => {
  try {
    const parcalar: Buffer[] = [];
    let boyut = 0;
    for await (const parca of gelen) {
      boyut += (parca as Buffer).length;
      if (boyut > EN_BUYUK_GOVDE) { giden.writeHead(413).end(); return; }
      parcalar.push(parca as Buffer);
    }
    const basliklar = new Headers();
    for (const [ad, deger] of Object.entries(gelen.headers)) {
      if (typeof deger === "string") basliklar.set(ad, deger);
    }
    const yontem = gelen.method ?? "GET";
    const istek = new Request(`http://${gelen.headers.host ?? "localhost"}${gelen.url ?? "/"}`, {
      method: yontem,
      headers: basliklar,
      ...(yontem === "GET" || yontem === "HEAD" ? {} : { body: Buffer.concat(parcalar) }),
    });
    const yanit = await isle(istek, ortam);
    giden.writeHead(yanit.status, Object.fromEntries(yanit.headers));
    giden.end(Buffer.from(await yanit.arrayBuffer()));
  } catch (e) {
    process.stderr.write(`sarmal uzak sunucu: ${(e as Error).stack ?? e}\n`);
    if (!giden.headersSent) giden.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    giden.end("Sunucu hatası\n");
  }
});

const PORT = Number(process.env.PORT ?? "8787");
sunucu.listen(PORT, "0.0.0.0", () => {
  process.stderr.write(`sarmal uzak MCP hazır: http://0.0.0.0:${PORT}/mcp/<ERISIM_ANAHTARI> · kanon: ${KANON_KOKU}\n`);
});
