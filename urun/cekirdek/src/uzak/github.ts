// ═══════════════════════════════════════════════════════════════════════════
// uzak/github.ts — GitHub deposundan anlık görüntü (uzak MCP yüzü)
//
//   Motor dosyaları node:fs ile okur. Uzak sunucuda yerel disk yoktur; bu modül
//   istenen deponun tarball arşivini GitHub API'sinden SALT OKUNUR bir anahtarla
//   indirir, açar ve dosyaları geçici dizine (Workers'ta istek başına bellekte
//   yaşayan /tmp) yazar. Motor bu dizini yerel bir çalışma alanı gibi okur.
//
//   - Anahtar koda gömülmez; worker onu Cloudflare sırrından (GITHUB_TOKEN) alır.
//   - Açılmış arşiv aynı yalıtım (isolate) içinde kısa bir süre bellekte tutulur;
//     böylece art arda gelen çağrılar GitHub'a yeniden gitmez.
//   - Çalışma zamanı bağımlılığı sıfırdır (STR-3.1): gzip çözümü platformun
//     DecompressionStream'i ile, tar ayrıştırması elle yapılır.
// ═══════════════════════════════════════════════════════════════════════════

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** Bir deponun kimliği; dal verilmezse GitHub'ın varsayılan dalı kullanılır. */
export interface Depo {
  readonly sahip: string;
  readonly ad: string;
  readonly dal?: string;
}

/** Depo köküne göre yol ve içerik çifti. */
export type Dosyalar = ReadonlyArray<readonly [string, Uint8Array]>;

/** İndirme ayarları. */
export interface IndirmeAyari {
  readonly token: string;
  readonly apiTabani: string;
  readonly onbellekMs: number;
}

/** GitHub'dan anlamlı bir hata döndüğünde atılır; ileti kullanıcıya gösterilebilir. */
export class DepoHatasi extends Error {}

/** "sahip/ad" ya da "sahip/ad@dal" biçimini çözer; biçim tutmazsa undefined döner. */
export function depoCoz(ham: string): Depo | undefined {
  const [yol, dal] = ham.trim().split("@");
  const parca = (yol ?? "").split("/").filter(Boolean);
  if (parca.length !== 2 || !parca.every((p) => /^[A-Za-z0-9_.-]+$/.test(p))) return undefined;
  return { sahip: parca[0]!, ad: parca[1]!, ...(dal ? { dal } : {}) };
}

/** Deponun "sahip/ad" adı (karşılaştırma küçük harfle yapılır). */
export const depoAdi = (d: Depo): string => `${d.sahip}/${d.ad}`;

const onbellek = new Map<string, { zaman: number; dosyalar: Dosyalar }>();

/** Deponun arşivini indirir ve açar; taze önbellek varsa ağa çıkmaz. */
export async function depoIndir(depo: Depo, ayar: IndirmeAyari): Promise<Dosyalar> {
  const anahtar = `${depoAdi(depo).toLowerCase()}@${depo.dal ?? ""}`;
  const kayit = onbellek.get(anahtar);
  if (kayit && Date.now() - kayit.zaman < ayar.onbellekMs) return kayit.dosyalar;

  const ref = depo.dal ? `/${encodeURIComponent(depo.dal)}` : "";
  const yanit = await fetch(`${ayar.apiTabani}/repos/${depo.sahip}/${depo.ad}/tarball${ref}`, {
    headers: {
      Authorization: `Bearer ${ayar.token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "sarmal-uzak-mcp",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    redirect: "follow",
    // GitHub yanıt vermezse istek sonsuza dek beklemez.
    signal: AbortSignal.timeout(30_000),
  });
  if (!yanit.ok || !yanit.body) {
    const neden = yanit.status === 404
      ? "depo bulunamadı ya da anahtarın bu depoya okuma izni yok"
      : yanit.status === 401 ? "GitHub anahtarı geçersiz ya da süresi dolmuş"
      : yanit.status === 403 ? "GitHub erişimi reddetti (izin ya da istek sınırı)"
      : `GitHub ${yanit.status} döndürdü`;
    throw new DepoHatasi(`✖ ${depoAdi(depo)} indirilemedi: ${neden}.`);
  }
  const acik = yanit.body.pipeThrough(new DecompressionStream("gzip"));
  const tar = new Uint8Array(await new Response(acik).arrayBuffer());
  const dosyalar = tarAc(tar);
  onbellek.set(anahtar, { zaman: Date.now(), dosyalar });
  return dosyalar;
}

/** Yol depo dışına taşıyorsa ya da mutlaksa güvensizdir. */
function guvensizYol(yol: string): boolean {
  return yol.startsWith("/") || yol.includes("\0") || yol.split("/").some((p) => p === "..");
}

/** Pax uzantı başlığından `path=` kaydını okur. */
function paxYolu(metin: string): string | undefined {
  for (const satir of metin.split("\n")) {
    const bosluk = satir.indexOf(" ");
    const kayit = bosluk >= 0 ? satir.slice(bosluk + 1) : "";
    if (kayit.startsWith("path=")) return kayit.slice(5);
  }
  return undefined;
}

/**
 * GitHub tarball'unu (ustar · pax · GNU uzun ad) açar. Yalnız düz dosyalar döner;
 * dizin, sembolik bağ ve global başlıklar atlanır. Arşivin ilk klasörü
 * (`sahip-ad-sha/`) yoldan çıkarılır, böylece yollar depo köküne göredir.
 */
export function tarAc(tar: Uint8Array): Dosyalar {
  const cozucu = new TextDecoder();
  const alan = (b: Uint8Array, bas: number, uzunluk: number): string => {
    const parca = b.subarray(bas, bas + uzunluk);
    const son = parca.indexOf(0);
    return cozucu.decode(son >= 0 ? parca.subarray(0, son) : parca);
  };
  const cikti: Array<readonly [string, Uint8Array]> = [];
  let konum = 0;
  let uzunAd: string | undefined;
  let paxAd: string | undefined;
  while (konum + 512 <= tar.length) {
    const baslik = tar.subarray(konum, konum + 512);
    if (baslik.every((b) => b === 0)) break;
    const boyut = parseInt(alan(baslik, 124, 12).trim() || "0", 8);
    const tur = String.fromCharCode(baslik[156] ?? 0);
    const veri = tar.subarray(konum + 512, konum + 512 + boyut);
    konum += 512 + Math.ceil(boyut / 512) * 512;

    if (tur === "x") { paxAd = paxYolu(cozucu.decode(veri)); continue; }
    if (tur === "L") { uzunAd = alan(veri, 0, veri.length); continue; }
    if (tur === "g") continue;
    const onek = alan(baslik, 345, 155);
    const ad = paxAd ?? uzunAd ?? (onek ? `${onek}/${alan(baslik, 0, 100)}` : alan(baslik, 0, 100));
    paxAd = undefined;
    uzunAd = undefined;
    if (tur !== "0" && tur !== "\0") continue;
    const kesik = ad.indexOf("/");
    const goreli = kesik >= 0 ? ad.slice(kesik + 1) : "";
    if (!goreli || guvensizYol(goreli)) continue;
    cikti.push([goreli, veri.slice()]);
  }
  return cikti;
}

/** Motorun hiç okumadığı ağır klasörler diske yazılmaz. */
const ATLANAN = /(^|\/)(\.git|node_modules)\//;

/**
 * Dosyaları verilen köke yazar. Kök önce temizlenir; çok büyük dosyalar boş
 * yer tutucu olarak yazılır (yapı denetimi dosyanın varlığını görür, içerik
 * belleği doldurmaz).
 */
export function diskeYaz(kok: string, dosyalar: Dosyalar, enBuyukBayt = 2 * 1024 * 1024): void {
  rmSync(kok, { recursive: true, force: true });
  const kurulan = new Set<string>();
  const bos = new Uint8Array(0);
  for (const [yol, veri] of dosyalar) {
    if (ATLANAN.test(yol)) continue;
    const hedef = join(kok, yol);
    const klasor = dirname(hedef);
    if (!kurulan.has(klasor)) {
      mkdirSync(klasor, { recursive: true });
      kurulan.add(klasor);
    }
    writeFileSync(hedef, veri.length > enBuyukBayt ? bos : veri);
  }
}
