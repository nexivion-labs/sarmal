// ═══════════════════════════════════════════════════════════════════════════
// uzak/isleyici.ts — Sarmal MCP sunucusunun uzak yüzü (platformdan bağımsız çekirdek)
//
//   Yerel sunucu (src/mcp.ts) stdio üzerinden konuşur ve diskteki çalışma
//   alanını okur. Bu işleyici aynı araç gövdesini HTTP üzerinden sunar
//   (MCP "Streamable HTTP" taşıması, durumsuz JSON yanıt kipi):
//
//     POST /mcp  (Authorization: Bearer <ERISIM_ANAHTARI>) → JSON-RPC isteği (tek ya da toplu)
//     POST /mcp/<ERISIM_ANAHTARI>  → aynısı; başlık gönderemeyen istemciler için
//     GET  /mcp                    → 405 (sunucu akış açmaz)
//
//   İşleyici standart Request → Response işlevidir; iki kabuk onu sarar:
//     - sunucu.ts: sürekli çalışan bir Node HTTP sunucusu (CPU süresi sınırı yok)
//     - worker.ts: Cloudflare Workers (ücretsiz planın 10 ms CPU sınırı bu motora yetmez)
//
//   Çağrının istediği çalışma deposu GitHub'dan anlık görüntü olarak geçici
//   dizine yazılır; motor bu dizini yerel bir çalışma alanı gibi okur. Uzak kip
//   SALT OKUNURDUR: dosya yazan araçlar (durum-guncelle · dogus · iskelet
//   üretimi) sunulmaz ve hiçbir alt süreç açılmaz, bu yüzden denetle-proje kapalıdır.
//
//   Sırlar: GITHUB_TOKEN · ERISIM_ANAHTARI
//   Ayarlar: SARMAL_DEPO · CALISMA_DEPOLARI · VARSAYILAN_DEPO · ONBELLEK_SANIYE
//   GitHub API adresi kodda sabittir; ortam değişkeniyle değiştirilemez, çünkü
//   değiştirilebilseydi GitHub anahtarı başka bir sunucuya gönderilebilirdi.
// ═══════════════════════════════════════════════════════════════════════════

import { existsSync, realpathSync, renameSync, rmSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { DepoHatasi, depoAdi, depoCoz, depoIndir, diskeYaz, type Depo, type Dosyalar, type IndirmeAyari } from "./github.ts";
import type { Cevap, Istek } from "../mcp.ts";
import { uzakKokleriniAyarla } from "./kip.ts";

/** GitHub API'sinin adresi; ortamdan okunmaz. */
export const GITHUB_API_TABANI = "https://api.github.com";

/** Kabuğun işleyiciye bildirdiği düzen. */
export interface UzakDuzen {
  /** Kanon deposunun (yasa · sınıflama · öğreti) diskteki kökü; motorun kendi konumuyla aynı olmalıdır. */
  readonly kanonKoku: string;
  /** Çalışma depolarının anlık görüntülerinin yazıldığı kök. */
  readonly depoKoku: string;
  /** Kanon deposu GitHub'dan indirilsin mi? Yanlışsa motorun yanındaki dosyalar kanondur. */
  readonly kanonuIndir: boolean;
  /** Geçici dizin istek sonunda siliniyorsa (Workers) her istekte yeniden yazılır. */
  readonly herIstekteYaz: boolean;
  /** Kabuk alt süreç açabiliyor mu? Açabiliyorsa denetle-proje sunulur. İki kabuk da yanlış verir. */
  readonly altSurecVar: boolean;
  /** Yalnız sınamalar için: GitHub yerine yerel bir sunucu. Kabuklar bunu vermez. */
  readonly sinamaApiTabani?: string;
}

/** Uzak kipte hiç sunulmayan araçlar: dosya yazarlar. */
const YAZAN_ARACLAR: Readonly<Record<string, string>> = {
  "durum-guncelle": "durum-guncelle uzak kipte kapalıdır, çünkü uzak sunucu depoya salt okunur erişir. Adım durumunu yerel Sarmal sunucusuyla ya da VS Code eklentisiyle güncelle.",
  "dogus": "dogus uzak kipte kapalıdır, çünkü uzak sunucu depoya dosya yazmaz. Doğuş paketini yerel Sarmal sunucusuyla üret.",
};
const ALT_SUREC_NEDENI = "denetle-proje bu sunucuda yoktur, çünkü tam denetim motorun komut satırını alt süreç olarak çalıştırır ve bu platform alt süreç açamaz. Tek dosya için denetle aracını kullan; tam denetim için yerel sunucuyu ya da `node src/sarmal.ts denetle` komutunu kullan.";

/** `dizin` alanını kullanan ve verilmezse varsayılan depoya bakan araçlar. */
const DIZINLI = new Set(["sef", "karne", "graf", "gezin", "iskelet", "etki", "bul", "denetle-proje"]);

/** Cloudflare'in worker'a verdiği ortam (sırlar ve vars). */
export interface Ortam {
  readonly GITHUB_TOKEN?: string;
  readonly ERISIM_ANAHTARI?: string;
  readonly SARMAL_DEPO?: string;
  readonly CALISMA_DEPOLARI?: string;
  readonly VARSAYILAN_DEPO?: string;
  readonly ONBELLEK_SANIYE?: string;
}

interface Ayar {
  readonly duzen: UzakDuzen;
  readonly kapali: Readonly<Record<string, string>>;
  readonly indirme: IndirmeAyari;
  readonly kanon: Depo;
  readonly izinli: readonly Depo[];
  readonly varsayilan: Depo;
}

function ayarOku(ortam: Ortam, duzen: UzakDuzen): Ayar {
  const kanon = depoCoz(ortam.SARMAL_DEPO ?? "nexivion-labs/sarmal");
  if (!kanon) throw new DepoHatasi("✖ SARMAL_DEPO 'sahip/depo' biçiminde olmalı.");
  const izinli: Depo[] = [kanon];
  for (const ham of (ortam.CALISMA_DEPOLARI ?? "").split(",")) {
    const d = ham.trim() ? depoCoz(ham) : undefined;
    if (d && !izinli.some((x) => depoAdi(x).toLowerCase() === depoAdi(d).toLowerCase())) izinli.push(d);
  }
  const varsayilanHam = ortam.VARSAYILAN_DEPO ? depoCoz(ortam.VARSAYILAN_DEPO) : undefined;
  const varsayilan = (varsayilanHam && izinli.find((x) => depoAdi(x).toLowerCase() === depoAdi(varsayilanHam).toLowerCase())) ?? kanon;
  const saniye = Number(ortam.ONBELLEK_SANIYE ?? "60");
  return {
    duzen,
    kapali: duzen.altSurecVar ? YAZAN_ARACLAR : { ...YAZAN_ARACLAR, "denetle-proje": ALT_SUREC_NEDENI },
    indirme: {
      token: ortam.GITHUB_TOKEN ?? "",
      apiTabani: (duzen.sinamaApiTabani ?? GITHUB_API_TABANI).replace(/\/+$/, ""),
      onbellekMs: Number.isFinite(saniye) && saniye >= 0 ? saniye * 1000 : 60_000,
    },
    kanon,
    izinli,
    varsayilan,
  };
}

const ayni = (a: Depo, b: Depo): boolean => depoAdi(a).toLowerCase() === depoAdi(b).toLowerCase();

/** Deponun anlık görüntüsünün diskteki kökü; kanon deposu kanon kökünü paylaşır. */
function depoKoku(d: Depo, ayar: Ayar): string {
  return ayni(d, ayar.kanon) ? ayar.duzen.kanonKoku : `${ayar.duzen.depoKoku}/${d.sahip}/${d.ad}`;
}

type YolCozumu = { depo: Depo; yol: string } | { hata: string };

/**
 * Ajanın verdiği dizini ya da yolu anlık görüntüdeki mutlak yola çevirir.
 * Kabul edilen biçimler: "sahip/depo[/alt/yol]", "depo[/alt/yol]" (izinli depo
 * adı tekse) ve varsayılan depoya göre "alt/yol". Yerel mutlak yollar reddedilir.
 */
function yolCoz(ham: unknown, ayar: Ayar): YolCozumu {
  const izinliMetni = ayar.izinli.map(depoAdi).join(", ");
  if (typeof ham !== "string" || !ham.trim() || ham.trim() === ".") {
    return { depo: ayar.varsayilan, yol: depoKoku(ayar.varsayilan, ayar) };
  }
  const metin = ham.trim();
  if (metin.startsWith("/") || metin.startsWith("~") || /^[A-Za-z]:[\\/]/.test(metin)) {
    return { hata: `✖ Uzak Sarmal sunucusu yerel diski göremez ('${metin}'). Dizin olarak 'sahip/depo' ya da 'sahip/depo/alt/klasör' ver. İzinli depolar: ${izinliMetni}.` };
  }
  const parca = metin.replace(/^\.\//, "").split("/").filter((p) => p && p !== ".");
  if (parca.some((p) => p === "..")) return { hata: "✖ Yol depo dışına çıkamaz ('..' kullanılamaz)." };

  let depo: Depo | undefined;
  let alt: string[] = parca;
  if (parca.length >= 2) {
    depo = ayar.izinli.find((d) => d.sahip.toLowerCase() === parca[0]!.toLowerCase() && d.ad.toLowerCase() === parca[1]!.toLowerCase());
    if (depo) alt = parca.slice(2);
    else if (ayar.izinli.some((d) => d.sahip.toLowerCase() === parca[0]!.toLowerCase())) {
      return { hata: `✖ '${parca[0]}/${parca[1]}' bu sunucuda izinli değil. İzinli depolar: ${izinliMetni}.` };
    }
  }
  if (!depo && parca.length >= 1) {
    const adla = ayar.izinli.filter((d) => d.ad.toLowerCase() === parca[0]!.toLowerCase());
    if (adla.length === 1) { depo = adla[0]; alt = parca.slice(1); }
  }
  depo ??= ayar.varsayilan;
  const kok = depoKoku(depo, ayar);
  return { depo, yol: alt.length ? `${kok}/${alt.join("/")}` : kok };
}

/** Yolun sembolik bağları çözülmüş hâli; yol diskte yoksa normalleştirilmiş mutlak hâli. */
function gercek(yol: string): string {
  const mutlak = resolve(yol);
  try { return realpathSync(mutlak); } catch { return mutlak; }
}

/**
 * Çevrilmiş yolun gerçek hâli deponun kendi kökünde mi? Kanon kökü sunucunun
 * kendi kopyası olduğu için sembolik bağ taşıyabilir; bu denetim bağı çözüp
 * kökün dışına uzanan yolu reddeder.
 */
function kokteMi(yol: string, depo: Depo, ayar: Ayar): boolean {
  const goreli = relative(gercek(depoKoku(depo, ayar)), gercek(yol));
  return goreli === "" || !(goreli === ".." || goreli.startsWith(".." + sep) || isAbsolute(goreli));
}

const KOK_DISI = "✖ Yol izinli depo kökünün dışına çıkamaz.";

/** Her kökün en son yazılan dosya listesi; liste değişmediyse kalıcı diskte yeniden yazılmaz. */
const yazilan = new Map<string, Dosyalar>();
let yazimSayaci = 0;

/** Anlık görüntüyü köke yazar. Kalıcı diskte önce yan dizine yazar, sonra yerine taşır. */
function koke(kok: string, dosyalar: Dosyalar, herIstekteYaz: boolean): void {
  if (!herIstekteYaz && yazilan.get(kok) === dosyalar && existsSync(kok)) return;
  if (herIstekteYaz) {
    diskeYaz(kok, dosyalar);
  } else {
    const yeni = `${kok}.yeni-${++yazimSayaci}`;
    const eski = `${kok}.eski-${yazimSayaci}`;
    diskeYaz(yeni, dosyalar);
    if (existsSync(kok)) renameSync(kok, eski);
    renameSync(yeni, kok);
    rmSync(eski, { recursive: true, force: true });
  }
  yazilan.set(kok, dosyalar);
}

/** Kanon deposunu (gerekiyorsa) ve çağrıların istediği çalışma depolarını diske yazar. */
async function anlikGoruntuHazirla(mesajlar: readonly Istek[], ayar: Ayar): Promise<void> {
  const gerekli: Depo[] = ayar.duzen.kanonuIndir ? [ayar.kanon] : [];
  for (const m of mesajlar) {
    if (m.method !== "tools/call") continue;
    const p = (m.params ?? {}) as { name?: string; arguments?: Record<string, unknown> };
    const arg = p.arguments ?? {};
    const adaylar: unknown[] = [];
    if (DIZINLI.has(p.name ?? "")) adaylar.push(arg.dizin);
    if (p.name === "denetle") { if (arg.yol !== undefined) adaylar.push(arg.yol); if (arg.dizin !== undefined) adaylar.push(arg.dizin); }
    for (const a of adaylar) {
      const c = yolCoz(a, ayar);
      if (!("depo" in c) || gerekli.some((g) => ayni(g, c.depo))) continue;
      if (!ayar.duzen.kanonuIndir && ayni(c.depo, ayar.kanon)) continue;   // kanon zaten motorun yanında
      gerekli.push(c.depo);
    }
  }
  const indirilen = await Promise.all(gerekli.map((d) => depoIndir(d, ayar.indirme)));
  gerekli.forEach((d, i) => koke(depoKoku(d, ayar), indirilen[i]!, ayar.duzen.herIstekteYaz));
}

/** Yanıttaki geçici kök yollarını ajanın tanıdığı "sahip/depo/..." biçimine çevirir. */
function yollariSadelestir(cevap: Cevap, ayar: Ayar): Cevap {
  let metin = JSON.stringify(cevap);
  const degis = (eski: string, yeni: string): void => { metin = metin.split(eski).join(yeni); };
  degis(`${ayar.duzen.depoKoku}/`, "");
  degis(`${ayar.duzen.kanonKoku}/`, `${depoAdi(ayar.kanon)}/`);
  degis(ayar.duzen.kanonKoku, depoAdi(ayar.kanon));
  return JSON.parse(metin) as Cevap;
}

const aracSonucu = (id: Istek["id"], metin: string, isError: boolean): Cevap =>
  ({ jsonrpc: "2.0", id: id ?? null, result: { content: [{ type: "text", text: metin }], isError } });

const UZAK_TALIMATI = (ayar: Ayar): string =>
  "\n\nUzak kip: bu Sarmal sunucusu GitHub depolarını salt okunur okur. `dizin` alanına yerel yol değil " +
  `'sahip/depo' ya da 'sahip/depo/alt/klasör' ver (izinli: ${ayar.izinli.map(depoAdi).join(", ")}; ` +
  `verilmezse ${depoAdi(ayar.varsayilan)}). Burada olmayan araçlar: ${Object.keys(ayar.kapali).join(", ")}.`;

/** Tek JSON-RPC mesajını uzak kip kurallarıyla işler. */
function mesajIsle(m: Istek, isle: (i: Istek) => Cevap | null, ayar: Ayar): Cevap | null {
  if (m.method === "tools/call") {
    const p = (m.params ?? {}) as { name?: string; arguments?: Record<string, unknown> };
    const ad = p.name ?? "";
    const neden = ayar.kapali[ad];
    if (neden) return aracSonucu(m.id, `✖ ${neden}`, true);
    const arg: Record<string, unknown> = { ...(p.arguments ?? {}) };
    let not = "";
    if (DIZINLI.has(ad)) {
      const c = yolCoz(arg.dizin, ayar);
      if ("hata" in c) return aracSonucu(m.id, c.hata, true);
      if (!kokteMi(c.yol, c.depo, ayar)) return aracSonucu(m.id, KOK_DISI, true);
      arg.dizin = c.yol;
    }
    if (ad === "denetle") {
      for (const alan of ["yol", "dizin"] as const) {
        if (arg[alan] === undefined) continue;
        const c = yolCoz(arg[alan], ayar);
        if ("hata" in c) return aracSonucu(m.id, c.hata, true);
        if (!kokteMi(c.yol, c.depo, ayar)) return aracSonucu(m.id, KOK_DISI, true);
        arg[alan] = c.yol;
      }
    }
    if (ad === "iskelet" && arg.uret === true) {
      arg.uret = false;
      not = "ℹ️ Uzak kip salt okunurdur; iskelet yalnız önizleme olarak gösterildi, hiçbir dosya yazılmadı.\n\n";
    }
    const cevap = isle({ ...m, params: { ...p, arguments: arg } });
    if (cevap && not && "result" in cevap) {
      const r = cevap.result as { content?: Array<{ type: string; text?: string }> };
      if (r.content?.[0]?.type === "text") r.content[0].text = not + (r.content[0].text ?? "");
    }
    return cevap ? yollariSadelestir(cevap, ayar) : null;
  }

  const cevap = isle(m);
  if (!cevap || !("result" in cevap)) return cevap;
  if (m.method === "tools/list") {
    const r = cevap.result as { tools: Array<{ name: string; inputSchema?: { properties?: Record<string, { description?: string }> } }> };
    r.tools = r.tools.filter((a) => !(a.name in ayar.kapali));
    for (const a of r.tools) {
      const dizin = a.inputSchema?.properties?.dizin;
      if (dizin) dizin.description = `Uzak kip: 'sahip/depo' ya da 'sahip/depo/alt/klasör'. Verilmezse ${depoAdi(ayar.varsayilan)}. ` + (dizin.description ?? "");
    }
  }
  if (m.method === "initialize") {
    const r = cevap.result as { instructions?: string };
    r.instructions = (r.instructions ?? "") + UZAK_TALIMATI(ayar);
  }
  return cevap;
}

/** Uzunluğu sızdırmayan sabit süreli karşılaştırma. */
function esitMi(a: string, b: string): boolean {
  let fark = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) fark |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return fark === 0;
}

/**
 * Erişim anahtarı doğru mu? Anahtar `Authorization: Bearer …` başlığında ya da
 * `/mcp/<anahtar>` yolunda gelir. Node kabuğu bunu gövdeyi okumadan ÖNCE çağırır.
 */
export function anahtarDogru(yolAdi: string, yetki: string | null | undefined, beklenen: string | undefined): boolean {
  if (!beklenen) return false;
  const parca = yolAdi.split("/").filter(Boolean);
  const basliktan = yetki?.startsWith("Bearer ") ? yetki.slice(7).trim() : "";
  const verilen = basliktan || parca[1] || "";
  return verilen !== "" && esitMi(verilen, beklenen);
}

const metinYaniti = (durum: number, metin: string, ek: Record<string, string> = {}): Response =>
  new Response(metin, { status: durum, headers: { "Content-Type": "text/plain; charset=utf-8", ...ek } });
const jsonYaniti = (govde: unknown, durum = 200): Response =>
  new Response(JSON.stringify(govde), { status: durum, headers: { "Content-Type": "application/json" } });

/** Kabuğun düzeniyle bir Request → Response işleyicisi kurar. */
export function uzakIsleyici(duzen: UzakDuzen): (istek: Request, ortam: Ortam) => Promise<Response> {
  // Motor uzak kipte yalnız bu köklerin içindeki yolları kabul eder (mcp.ts · uzakYolKilidi).
  uzakKokleriniAyarla([duzen.kanonKoku, duzen.depoKoku]);
  return async (istek, ortam) => {
    const url = new URL(istek.url);
    const parca = url.pathname.split("/").filter(Boolean);
    if (parca.length === 0) return metinYaniti(200, "Sarmal uzak MCP sunucusu. Uç nokta: /mcp/<erişim-anahtarı>\n");
    if (parca[0] !== "mcp" || parca.length > 2) return metinYaniti(404, "Bulunamadı\n");
    if (!ortam.ERISIM_ANAHTARI || !ortam.GITHUB_TOKEN) {
      return metinYaniti(503, "Sunucu ayarlanmadı: ERISIM_ANAHTARI ve GITHUB_TOKEN sırları gerekli.\n");
    }
    if (!anahtarDogru(url.pathname, istek.headers.get("Authorization"), ortam.ERISIM_ANAHTARI)) return metinYaniti(401, "Yetkisiz\n");
    if (istek.method !== "POST") return metinYaniti(405, "Yalnız POST desteklenir\n", { Allow: "POST" });

    let govde: unknown;
    try { govde = await istek.json(); }
    catch { return jsonYaniti({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400); }
    const toplu = Array.isArray(govde);
    const mesajlar = (toplu ? govde : [govde]) as Istek[];

    let ayar: Ayar;
    try {
      ayar = ayarOku(ortam, duzen);
      await anlikGoruntuHazirla(mesajlar, ayar);
    } catch (e) {
      const ileti = e instanceof DepoHatasi ? e.message : `✖ Anlık görüntü hazırlanamadı: ${(e as Error).message}`;
      const hatalar = mesajlar.filter((m) => m && m.id !== undefined && m.id !== null)
        .map((m) => ({ jsonrpc: "2.0", id: m.id, error: { code: -32000, message: ileti } }));
      if (hatalar.length === 0) return new Response(null, { status: 202 });
      return jsonYaniti(toplu ? hatalar : hatalar[0]);
    }

    // Motor, anlık görüntü diske indikten SONRA içe alınır: modül düzeyindeki
    // kanon okumaları (sınıflama kaydı, kural rafı) bu dosyaları bulur.
    const { isle } = await import("../mcp.ts");
    const cevaplar: Cevap[] = [];
    for (const m of mesajlar) {
      let c: Cevap | null;
      try { c = mesajIsle(m, isle, ayar); }
      catch (e) { c = m.id === undefined || m.id === null ? null : { jsonrpc: "2.0", id: m.id, error: { code: -32603, message: (e as Error).message } }; }
      if (c) cevaplar.push(c);
    }
    if (cevaplar.length === 0) return new Response(null, { status: 202 });
    return jsonYaniti(toplu ? cevaplar : cevaplar[0]);
  };
}
