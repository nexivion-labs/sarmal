// ═══════════════════════════════════════════════════════════════════════════
// uzak/sunucu.ts — Node HTTP kabuğu (isleyici.ts'i sarar)
//
//   Sürekli çalışan bir Node süreci olduğu için CPU süresi sınırı yoktur ve
//   disk istekler arasında kalır. Bu yüzden:
//     - kanon, sunucunun kendi kopyasıdır (motorun yanındaki dosyalar);
//       barındırıcı korumalı ana dala her itmede yeniden yayınlar;
//     - çalışma depoları ONBELLEK_SANIYE süresince diskte tutulur.
//
//   Güvenlik sınırları:
//     - erişim anahtarı gövde okunmadan ÖNCE yoldan ya da başlıktan denetlenir;
//     - gövde en çok 256 KB, eşzamanlı istek sayısı ve süreler sınırlıdır;
//     - hiçbir alt süreç açılmaz: child_process işlevleri süreç başında
//       kapatılır, denetle-proje sunulmaz;
//     - sırlar okunduktan sonra process.env'den silinir.
//
//   Kullanım:  PORT=8787 GITHUB_TOKEN=… ERISIM_ANAHTARI=… node urun/cekirdek/src/uzak/sunucu.ts
// ═══════════════════════════════════════════════════════════════════════════

import cocukSurec from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { uzakKipiAc } from "./kip.ts";
import { anahtarDogru, uzakIsleyici, type Ortam } from "./isleyici.ts";

// mcp.ts içe alınmadan ÖNCE açılır: stdio döngüsü kurulmaz.
uzakKipiAc();

// Alt süreç kilidi: motorun hiçbir yolu (git dahil) bu süreçten komut çalıştıramaz.
// syncBuiltinESMExports, adlı içe aktarımları (import { execFileSync } …) da günceller.
const kapaliSurec = (): never => { throw new Error("Uzak sunucuda alt süreç açılmaz."); };
for (const ad of ["exec", "execFile", "execFileSync", "execSync", "fork", "spawn", "spawnSync"] as const) {
  (cocukSurec as unknown as Record<string, unknown>)[ad] = kapaliSurec;
}
syncBuiltinESMExports();

/** Deponun kökü: bu dosya urun/cekirdek/src/uzak/ altındadır. */
const KANON_KOKU = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/+$/, "");

const isle = uzakIsleyici({
  kanonKoku: KANON_KOKU,
  depoKoku: join(tmpdir(), "sarmal-depo"),
  kanonuIndir: false,
  herIstekteYaz: false,
  altSurecVar: false,
});

const ortam: Ortam = {
  GITHUB_TOKEN: process.env.GITHUB_TOKEN,
  ERISIM_ANAHTARI: process.env.ERISIM_ANAHTARI,
  SARMAL_DEPO: process.env.SARMAL_DEPO,
  CALISMA_DEPOLARI: process.env.CALISMA_DEPOLARI,
  VARSAYILAN_DEPO: process.env.VARSAYILAN_DEPO,
  ONBELLEK_SANIYE: process.env.ONBELLEK_SANIYE,
};
// Sırlar yalnız bu nesnede yaşar; süreç ortamından silinir.
delete process.env.GITHUB_TOKEN;
delete process.env.ERISIM_ANAHTARI;

/** İstek gövdesinin üst sınırı (bayt); MCP istekleri küçüktür. */
const EN_BUYUK_GOVDE = 256 * 1024;
/** Aynı anda işlenen en çok istek; fazlası 503 alır. */
const EN_COK_ES_ZAMANLI = 4;
/** Bir isteğin işlenmesine tanınan en uzun süre (ms); aşılırsa 504 döner. */
const ISLEME_SURESI = 60_000;

let etkin = 0;

function bitir(giden: ServerResponse, durum: number, metin: string, ek: Record<string, string> = {}): void {
  if (giden.headersSent) { giden.end(); return; }
  giden.writeHead(durum, { "Content-Type": "text/plain; charset=utf-8", Connection: "close", ...ek });
  giden.end(metin);
}

/** Gövdeyi sınırla okur; sınır aşılırsa undefined döner ve bağlantı kapanır. */
async function govdeOku(gelen: IncomingMessage): Promise<Buffer<ArrayBuffer> | undefined> {
  const parcalar: Buffer[] = [];
  let boyut = 0;
  for await (const parca of gelen) {
    boyut += (parca as Buffer).length;
    if (boyut > EN_BUYUK_GOVDE) return undefined;
    parcalar.push(parca as Buffer);
  }
  return Buffer.concat(parcalar);
}

async function istegiIsle(gelen: IncomingMessage, giden: ServerResponse): Promise<void> {
  const yontem = gelen.method ?? "GET";
  const yolAdi = new URL(gelen.url ?? "/", "http://yerel").pathname;
  const mcpUcu = yolAdi.split("/").filter(Boolean)[0] === "mcp";

  // Anahtar gövdeye dokunmadan denetlenir; sunucu ayarsızsa karar işleyicinindir (503).
  if (mcpUcu && ortam.ERISIM_ANAHTARI && ortam.GITHUB_TOKEN
      && !anahtarDogru(yolAdi, gelen.headers.authorization, ortam.ERISIM_ANAHTARI)) {
    bitir(giden, 401, "Yetkisiz\n");
    return;
  }
  const beyan = Number(gelen.headers["content-length"] ?? "0");
  if (Number.isFinite(beyan) && beyan > EN_BUYUK_GOVDE) { bitir(giden, 413, "İstek gövdesi çok büyük\n"); return; }

  // Yalnız yetkili MCP POST'unun gövdesi okunur; geri kalanı gövdesiz işlenir.
  let govde: Buffer<ArrayBuffer> | undefined;
  if (mcpUcu && yontem === "POST") {
    govde = await govdeOku(gelen);
    if (!govde) { bitir(giden, 413, "İstek gövdesi çok büyük\n"); return; }
  }
  const basliklar = new Headers();
  for (const [ad, deger] of Object.entries(gelen.headers)) {
    if (typeof deger === "string") basliklar.set(ad, deger);
  }
  const istek = new Request(`http://${gelen.headers.host ?? "localhost"}${gelen.url ?? "/"}`, {
    method: yontem,
    headers: basliklar,
    ...(govde ? { body: govde } : {}),
  });

  let zamanlayici: ReturnType<typeof setTimeout> | undefined;
  const sure = new Promise<"süre">((coz) => { zamanlayici = setTimeout(() => coz("süre"), ISLEME_SURESI); });
  const yanit = await Promise.race([isle(istek, ortam), sure]).finally(() => clearTimeout(zamanlayici));
  if (yanit === "süre") { bitir(giden, 504, "İstek süre sınırını aştı\n"); return; }
  giden.writeHead(yanit.status, Object.fromEntries(yanit.headers));
  giden.end(Buffer.from(await yanit.arrayBuffer()));
}

const sunucu = createServer(async (gelen, giden) => {
  if (etkin >= EN_COK_ES_ZAMANLI) { bitir(giden, 503, "Sunucu meşgul, birazdan yeniden dene\n", { "Retry-After": "2" }); return; }
  etkin++;
  try {
    await istegiIsle(gelen, giden);
  } catch (e) {
    process.stderr.write(`sarmal uzak sunucu: ${(e as Error).stack ?? e}\n`);
    bitir(giden, 500, "Sunucu hatası\n");
  } finally {
    etkin--;
  }
});
// Yavaş istemciler bağlantıyı açık tutamaz.
sunucu.headersTimeout = 10_000;
sunucu.requestTimeout = 30_000;
sunucu.keepAliveTimeout = 5_000;

const PORT = Number(process.env.PORT ?? "8787");
sunucu.listen(PORT, "0.0.0.0", () => {
  process.stderr.write(`sarmal uzak MCP hazır: http://0.0.0.0:${PORT}/mcp · kanon: ${KANON_KOKU}\n`);
});
