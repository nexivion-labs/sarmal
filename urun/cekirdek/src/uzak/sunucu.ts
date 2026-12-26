// ═══════════════════════════════════════════════════════════════════════════
// uzak/sunucu.ts — Node HTTP kabuğu (isleyici.ts'i sarar)
//
//   Worker'la aynı işleyiciyi ve aynı indeks paketini kullanır; paketi
//   /bundle yerine diskteki bir klasörden okur. Yerel deneme, CI sınaması ve
//   Workers dışında barındırma içindir.
//
//   Güvenlik sınırları:
//     - kimlik gövde okunmadan ÖNCE denetlenir (isleyici.ts); yanıt 401 değil 403;
//     - açık kipte IP başına sınır süreç belleğinde tutulur;
//     - gövde en çok 256 KB, eşzamanlı istek sayısı ve süreler sınırlıdır;
//     - hiçbir alt süreç açılmaz: child_process işlevleri süreç başında kapatılır;
//     - sırlar okunduktan sonra process.env'den silinir;
//     - yalnız izinli Host başlıkları kabul edilir (IZINLI_HOSTLAR; yoksa yerel adlar).
//
//   Kullanım:
//     node src/uzak/indeks-uret.ts --yerel-deneme        # dist/uzak-paket/ üretir (yayımlanmaz)
//     ERISIM_KIPI=acik node src/uzak/sunucu.ts           # anahtarsız, IP başına dakikada 10 istek
//     ERISIM_ANAHTARI=… node src/uzak/sunucu.ts          # PORT (8787) · UZAK_PAKET (dist/uzak-paket)
// ═══════════════════════════════════════════════════════════════════════════

import cocukSurec from "node:child_process";
import { readFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { resolve } from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { uzakKipiAc } from "./kip.ts";
import { IndeksOkuyucu } from "./indeks.ts";
import { headerLanguage, uzakIsleyici, type Ortam } from "./isleyici.ts";

// mcp.ts içe alınmadan ÖNCE açılır: stdio döngüsü kurulmaz.
uzakKipiAc();

// Alt süreç kilidi: motorun hiçbir yolu (git dahil) bu süreçten komut çalıştıramaz.
// syncBuiltinESMExports, adlı içe aktarımları (import { execFileSync } …) da günceller.
const kapaliSurec = (): never => { throw new Error("Uzak sunucuda alt süreç açılmaz."); };
for (const ad of ["exec", "execFile", "execFileSync", "execSync", "fork", "spawn", "spawnSync"] as const) {
  (cocukSurec as unknown as Record<string, unknown>)[ad] = kapaliSurec;
}
syncBuiltinESMExports();

/** Motor deposunun kökü: bu dosya urun/cekirdek/src/uzak/ altındadır; motor kanonu buradan okur. */
const KANON_KOKU = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/+$/, "");
/** İndeks paketi: UZAK_PAKET verilmezse urun/cekirdek/dist/uzak-paket. */
const PAKET = resolve(fileURLToPath(new URL("../../", import.meta.url)), process.env.UZAK_PAKET ?? "dist/uzak-paket");

const okuyucu = new IndeksOkuyucu({
  oku(yol) {
    try { return readFileSync(resolve(PAKET, yol), "utf8"); } catch { return undefined; }
  },
});
okuyucu.isit();
const isle = uzakIsleyici({ okuyucu, kanonKoku: KANON_KOKU });

const ortam: Ortam = {
  ERISIM_KIPI: process.env.ERISIM_KIPI,
  ERISIM_ANAHTARI: process.env.ERISIM_ANAHTARI,
  DOGRULAMA_ADRESI: process.env.DOGRULAMA_ADRESI,
  DOGRULAMA_ANAHTARI: process.env.DOGRULAMA_ANAHTARI,
  DOGRULAMA_KAPSAMI: process.env.DOGRULAMA_KAPSAMI,
  OAUTH_YAYINCI: process.env.OAUTH_YAYINCI,
  OAUTH_KAYNAK: process.env.OAUTH_KAYNAK,
  OAUTH_KAPSAM: process.env.OAUTH_KAPSAM,
  OAUTH_BICIM: process.env.OAUTH_BICIM,
  OAUTH_JWKS_ADRESI: process.env.OAUTH_JWKS_ADRESI,
  OAUTH_ALGORITMALAR: process.env.OAUTH_ALGORITMALAR,
  OAUTH_JWT_TURLERI: process.env.OAUTH_JWT_TURLERI,
  OAUTH_IC_GOZLEM_ADRESI: process.env.OAUTH_IC_GOZLEM_ADRESI,
  OAUTH_IC_GOZLEM_AUD: process.env.OAUTH_IC_GOZLEM_AUD,
  OAUTH_KULLANICI_SINIRI: process.env.OAUTH_KULLANICI_SINIRI,
  OAUTH_IC_GOZLEM_ANAHTARI: process.env.OAUTH_IC_GOZLEM_ANAHTARI,
};
// Sırlar yalnız bu nesnede yaşar; süreç ortamından silinir.
delete process.env.ERISIM_ANAHTARI;
delete process.env.DOGRULAMA_ANAHTARI;
delete process.env.OAUTH_IC_GOZLEM_ANAHTARI;

const PORT = Number(process.env.PORT ?? "8787");
const HOST = process.env.HOST ?? "127.0.0.1";
/**
 * Kabul edilen Host başlıkları (DNS yeniden bağlama saldırısına karşı). IZINLI_HOSTLAR
 * virgülle ayrılmış liste olarak verilebilir; verilmezse yalnız yerel adlar ve HOST.
 */
const IZINLI_HOSTLAR = new Set(
  (process.env.IZINLI_HOSTLAR ?? [HOST, "127.0.0.1", "localhost", "[::1]"].map((h) => `${h}:${PORT}`).join(","))
    .split(",").map((h) => h.trim().toLowerCase()).filter(Boolean),
);

/** Aynı anda işlenen en çok istek; fazlası 503 alır. */
const EN_COK_ES_ZAMANLI = 4;
/** Bir isteğin işlenmesine tanınan en uzun süre (ms); aşılırsa 504 döner. */
const ISLEME_SURESI = 60_000;

let etkin = 0;

function bitir(giden: ServerResponse, durum: number, metin: string, ek: Record<string, string> = {}): void {
  if (giden.headersSent) { giden.end(); return; }
  giden.writeHead(durum, { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff", Connection: "close", ...ek });
  giden.end(metin);
}

/** İşleyiciye varmayan isteğin iletisi, Accept-Language başlığının dilinde. / A message for a request that never reaches the handler. */
const say = (gelen: IncomingMessage, tr: string, en: string): string => (headerLanguage(gelen.headers["accept-language"] ?? null) === "en" ? en : tr);

async function istegiIsle(gelen: IncomingMessage, giden: ServerResponse): Promise<void> {
  const host = (gelen.headers.host ?? "").toLowerCase();
  if (!IZINLI_HOSTLAR.has(host)) { bitir(giden, 421, say(gelen, "Bu sunucu bu adı sunmuyor\n", "This server does not serve that name\n")); if (!gelen.complete) gelen.destroy(); return; }
  const yontem = gelen.method ?? "GET";
  const basliklar = new Headers();
  for (const [ad, deger] of Object.entries(gelen.headers)) {
    if (typeof deger === "string") basliklar.set(ad, deger);
  }
  // IP başına sınırın anahtarı soketten gelir; istemcinin gönderdiği başlık yok sayılır.
  basliklar.set("CF-Connecting-IP", gelen.socket.remoteAddress ?? "bilinmeyen");
  // Gövde akış olarak geçer: işleyici kimliği denetlemeden onu okumaz ve 256 KB'ta keser.
  const govdeli = yontem === "POST" || yontem === "PUT" || yontem === "PATCH";
  const istek = new Request(`http://${host}${gelen.url ?? "/"}`, {
    method: yontem,
    headers: basliklar,
    ...(govdeli ? { body: Readable.toWeb(gelen) as ReadableStream<Uint8Array>, duplex: "half" } : {}),
  } as RequestInit);

  let zamanlayici: ReturnType<typeof setTimeout> | undefined;
  const sure = new Promise<"süre">((coz) => { zamanlayici = setTimeout(() => coz("süre"), ISLEME_SURESI); });
  const yanit = await Promise.race([isle(istek, ortam), sure]).finally(() => clearTimeout(zamanlayici));
  if (yanit === "süre") { bitir(giden, 504, say(gelen, "İstek süre sınırını aştı\n", "The request took too long\n")); return; }
  giden.writeHead(yanit.status, Object.fromEntries(yanit.headers));
  giden.end(Buffer.from(await yanit.arrayBuffer()));
  // Okunmadan bırakılan gövde (ör. 403 ya da 413) bağlantıyı açık tutmasın.
  if (!gelen.complete) gelen.destroy();
}

const sunucu = createServer(async (gelen, giden) => {
  if (etkin >= EN_COK_ES_ZAMANLI) { bitir(giden, 503, say(gelen, "Sunucu meşgul, birazdan yeniden dene\n", "The server is busy, try again soon\n"), { "Retry-After": "2" }); return; }
  etkin++;
  try {
    await istegiIsle(gelen, giden);
  } catch (e) {
    process.stderr.write(`sarmal uzak sunucu: ${(e as Error).stack ?? e}\n`);
    bitir(giden, 500, say(gelen, "Sunucu hatası\n", "Server error\n"));
  } finally {
    etkin--;
  }
});
// Yavaş istemciler bağlantıyı açık tutamaz.
sunucu.headersTimeout = 10_000;
sunucu.requestTimeout = 30_000;
sunucu.keepAliveTimeout = 5_000;

sunucu.listen(PORT, HOST, () => {
  process.stderr.write(`sarmal uzak MCP hazır: http://${HOST}:${PORT}/mcp · ${okuyucu.notu()}\n`);
});
