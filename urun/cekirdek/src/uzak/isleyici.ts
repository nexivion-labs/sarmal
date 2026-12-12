// ═══════════════════════════════════════════════════════════════════════════
// uzak/isleyici.ts — Sarmal MCP sunucusunun uzak yüzü (platformdan bağımsız çekirdek)
//
//   Yerel sunucu (src/mcp.ts) stdio üzerinden konuşur ve diskteki çalışma
//   alanını okur. Bu işleyici aynı araçları HTTP üzerinden sunar (MCP
//   "Streamable HTTP" taşıması, durumsuz JSON yanıt kipi):
//
//     POST /mcp  (Authorization: Bearer <anahtar>) → JSON-RPC isteği (tek ya da toplu)
//     GET  /mcp                                     → 405 (sunucu akış açmaz)
//
//   Depoya bağlı araçlar (gezin · etki · sef · graf · karne · iskelet · bul ·
//   denetle { yol }) ön-hesaplı indeksten cevap verir (indeks.ts); depoya
//   bakmayan araçlar motorla canlı koşar. Uzak kip SALT OKUNURDUR: dosya
//   yazan ve alt süreç açan araçlar sunulmaz. Sunucu çalışırken GitHub'a
//   gitmez ve GitHub anahtarı taşımaz.
//
//   Kimlik: dogrulayici.ts. Hiçbir yanıt 401 değildir ve
//   /.well-known/oauth-protected-resource yayımlanmaz; eksik ya da yanlış
//   anahtar 403 alır. Böylece Claude bağlayıcıyı eklerken OAuth akışına girmez.
//
//   İki kabuk işleyiciyi sarar: worker.ts (Cloudflare Workers) ve sunucu.ts (Node).
// ═══════════════════════════════════════════════════════════════════════════

import type { Cevap, Istek } from "../mcp.ts";
import { belirtecAl, dogrulayiciKur, type DogrulamaOrtami, type Dogrulayici } from "./dogrulayici.ts";
import type { AracSonucu, IndeksOkuyucu } from "./indeks.ts";
import { uzakKokleriniAyarla } from "./kip.ts";

/** İstek gövdesinin üst sınırı. */
export const EN_BUYUK_GOVDE = 256 * 1024;

/** Kabuğun işleyiciye bildirdiği düzen. */
export interface UzakDuzen {
  readonly okuyucu: IndeksOkuyucu;
  /** Motorun kanon dosyalarını okuduğu kök; motor uzak kipte yalnız bu kökün içindeki yolları kabul eder. */
  readonly kanonKoku: string;
}

/** Cloudflare'in worker'a verdiği ortam (sırlar ve vars); Node kabuğu da aynısını kurar. */
export type Ortam = DogrulamaOrtami;

/** Uzak kipte hiç sunulmayan araçlar ve nedenleri. */
const KAPALI_ARACLAR: Readonly<Record<string, string>> = {
  "durum-guncelle": "durum-guncelle uzak kipte kapalıdır, çünkü uzak sunucu depoya salt okunur erişir. Adım durumunu yerel Sarmal sunucusuyla ya da VS Code eklentisiyle güncelle.",
  "dogus": "dogus uzak kipte kapalıdır, çünkü uzak sunucu depoya dosya yazmaz. Doğuş paketini yerel Sarmal sunucusuyla üret.",
  "denetle-proje": "denetle-proje uzak kipte kapalıdır, çünkü tam denetim motorun komut satırını alt süreç olarak çalıştırır. Tek dosya için denetle aracını kullan; tam denetim için yerel sunucuyu ya da `node src/sarmal.ts denetle` komutunu kullan.",
};

const ERISIM_HATASI = "Erişim anahtarı eksik ya da yanlış. İstek `Authorization: Bearer <anahtar>` başlığını taşımalı.";

const metinYaniti = (durum: number, metin: string, ek: Record<string, string> = {}): Response =>
  new Response(metin, { status: durum, headers: { "Content-Type": "text/plain; charset=utf-8", ...ek } });
const jsonYaniti = (govde: unknown, durum = 200, ek: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(govde), { status: durum, headers: { "Content-Type": "application/json", ...ek } });

/** 403: JSON-RPC hata gövdesiyle; `WWW-Authenticate` başlığı taşımaz. */
export const erisimYok = (): Response =>
  jsonYaniti({ jsonrpc: "2.0", id: null, error: { code: -32001, message: ERISIM_HATASI } }, 403, { Connection: "close" });

type Motor = (i: Istek) => Cevap | null;
let motorSozu: Promise<Motor> | undefined;
/** Motor ilk istekte içe alınır: kabuk uzak kipi açtıktan SONRA (stdio döngüsü kurulmaz). */
const motor = (): Promise<Motor> => (motorSozu ??= import("../mcp.ts").then((m) => m.isle));

const aracCevabi = (id: Istek["id"], sonuc: AracSonucu): Cevap => ({ jsonrpc: "2.0", id: id ?? null, result: sonuc });

/** Tek JSON-RPC mesajını uzak kip kurallarıyla işler. */
function mesajIsle(m: Istek, isle: Motor, okuyucu: IndeksOkuyucu): Cevap | null {
  if (m.method === "tools/call") {
    const p = (m.params ?? {}) as { name?: string; arguments?: Record<string, unknown> };
    const ad = p.name ?? "";
    const arg = p.arguments ?? {};
    const neden = KAPALI_ARACLAR[ad];
    if (neden) return aracCevabi(m.id, { content: [{ type: "text", text: `✖ ${neden}` }], isError: true });
    const indeksten = okuyucu.cagir(ad, arg);
    if (indeksten) {
      return aracCevabi(m.id, { ...indeksten, content: [...indeksten.content, { type: "text", text: okuyucu.notu() }] });
    }
    // Canlı araçlar depoya bakmaz; denetle { kaynak } taban kanonla denetlenir (dizin örtüsü uzakta yoktur).
    const canli: Record<string, unknown> = { ...arg };
    delete canli.dizin;
    delete canli.yol;
    return isle({ ...m, params: { ...p, arguments: canli } });
  }

  const cevap = isle(m);
  if (!cevap || !("result" in cevap)) return cevap;
  const depo = okuyucu.meta.depo;
  if (m.method === "tools/list") {
    const r = cevap.result as { tools: Array<{ name: string; inputSchema?: { properties?: Record<string, { description?: string }> } }> };
    r.tools = r.tools.filter((a) => !(a.name in KAPALI_ARACLAR));
    for (const a of r.tools) {
      const ozellik = a.inputSchema?.properties;
      if (ozellik?.dizin) ozellik.dizin.description = `Uzak kip: verilmez ya da "${depo}". ` + (ozellik.dizin.description ?? "");
      if (a.name === "denetle" && ozellik?.yol) ozellik.yol.description = `Uzak kip: ${depo} deposunda köke göre .sar yolu (ör. is/plan/faz/x.sar). ` + (ozellik.yol.description ?? "");
    }
  }
  if (m.method === "initialize") {
    const r = cevap.result as { instructions?: string };
    r.instructions = (r.instructions ?? "") + `\n\nUzak kip: bu Sarmal sunucusu ${depo} deposunun ön-hesaplı indeksini salt okunur sunar `
      + `(işleme ${okuyucu.meta.islem.slice(0, 7)} · ${okuyucu.meta.zaman}). \`dizin\` alanını verme ya da "${depo}" ver. `
      + `Burada olmayan araçlar: ${Object.keys(KAPALI_ARACLAR).join(", ")}.`;
  }
  return cevap;
}

/** Gövdeyi en çok EN_BUYUK_GOVDE bayta kadar okur; sınır aşılırsa okumayı keser ve undefined döner. */
async function govdeOku(istek: Request): Promise<string | undefined> {
  if (!istek.body) return "";
  const okur = istek.body.getReader();
  const parcalar: Uint8Array[] = [];
  let boyut = 0;
  for (;;) {
    const { done, value } = await okur.read();
    if (done) break;
    boyut += value.byteLength;
    if (boyut > EN_BUYUK_GOVDE) { await okur.cancel(); return undefined; }
    parcalar.push(value);
  }
  const tum = new Uint8Array(boyut);
  let i = 0;
  for (const p of parcalar) { tum.set(p, i); i += p.byteLength; }
  return new TextDecoder().decode(tum);
}

/** Kabuğun düzeniyle bir Request → Response işleyicisi kurar. */
export function uzakIsleyici(duzen: UzakDuzen): (istek: Request, ortam: Ortam) => Promise<Response> {
  uzakKokleriniAyarla([duzen.kanonKoku]);
  const dogrulayicilar = new WeakMap<object, Dogrulayici | undefined>();
  return async (istek, ortam) => {
    const url = new URL(istek.url);
    if (url.pathname === "/") return metinYaniti(200, "Sarmal uzak MCP sunucusu. Uç nokta: POST /mcp (Authorization: Bearer <anahtar>)\n");
    if (url.pathname !== "/mcp" && url.pathname !== "/mcp/") return metinYaniti(404, "Bulunamadı\n");

    if (!dogrulayicilar.has(ortam)) dogrulayicilar.set(ortam, dogrulayiciKur(ortam));
    const dogrulayici = dogrulayicilar.get(ortam);
    if (!dogrulayici) return metinYaniti(503, "Sunucu ayarlanmadı: ERISIM_ANAHTARI sırrı ya da DOGRULAMA_ADRESI ayarı gerekli.\n");
    if (!(await dogrulayici.dogrula(belirtecAl(istek.headers.get("Authorization"))))) return erisimYok();
    if (istek.method !== "POST") return metinYaniti(405, "Yalnız POST desteklenir\n", { Allow: "POST" });
    if (Number(istek.headers.get("Content-Length") ?? "0") > EN_BUYUK_GOVDE) return metinYaniti(413, "İstek gövdesi 256 KB sınırını aşıyor\n", { Connection: "close" });

    const ham = await govdeOku(istek);
    if (ham === undefined) return metinYaniti(413, "İstek gövdesi 256 KB sınırını aşıyor\n", { Connection: "close" });
    let govde: unknown;
    try {
      govde = JSON.parse(ham);
    } catch {
      return jsonYaniti({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
    }
    const toplu = Array.isArray(govde);
    const mesajlar = (toplu ? govde : [govde]) as Istek[];
    const isle = await motor();
    const cevaplar: Cevap[] = [];
    for (const m of mesajlar) {
      let c: Cevap | null;
      try { c = mesajIsle(m, isle, duzen.okuyucu); }
      catch (e) { c = m?.id === undefined || m.id === null ? null : { jsonrpc: "2.0", id: m.id, error: { code: -32603, message: (e as Error).message } }; }
      if (c) cevaplar.push(c);
    }
    if (cevaplar.length === 0) return new Response(null, { status: 202 });
    return jsonYaniti(toplu ? cevaplar : cevaplar[0]);
  };
}
