// ═══════════════════════════════════════════════════════════════════════════
// mcp.test.ts — MCP sunucusu uçtan uca (A11/E2 · örtü-farkındalık)
//   Sunucu stdio JSON-RPC olduğundan alt-süreçle sınanır (import yan-etkili:
//   stdin dinleyicisi test sürecini asılı bırakır — spawn temiz sınır).
// ═══════════════════════════════════════════════════════════════════════════
import "./turkish-reader.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync, realpathSync } from "node:fs";
import { hostname, tmpdir, userInfo } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Beklenen metinler Türkçedir; komut satırı ise okuyanın dilinde konuşur (VS Code, ev klasörü). / The expected texts are Turkish, so the reader's language is fixed.
process.env["SARMAL_DIL"] = "tr";

const MCP = fileURLToPath(new URL("../src/mcp.ts", import.meta.url));
const KAYIT = fileURLToPath(new URL("../../../oz/siniflama/kayit.json", import.meta.url));

/** MCP'ye tek tools/call gönderir, yanıt metnini döndürür (stdin kapanınca süreç biter). */
function mcpAraci(arac: string, args: Record<string, unknown>): string {
  const istekler = [
    { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
    { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: arac, arguments: args } },
  ].map((x) => JSON.stringify(x)).join("\n") + "\n";
  const ham = execFileSync(process.execPath, [MCP], { input: istekler, encoding: "utf8", timeout: 30_000 });
  const satirlar = ham.trim().split("\n").filter(Boolean);
  const yanit = JSON.parse(satirlar[satirlar.length - 1]) as { result?: { content?: Array<{ text?: string }> } };
  return yanit.result?.content?.map((c) => c.text).join("\n") ?? "";
}
const mcpDenetle = (args: Record<string, unknown>): string => mcpAraci("denetle", args);

test("A11/E2: MCP denetle örtü-farkında — dizin verilince örtü-enum sahte uyarı üretmez", () => {
  const kaynak = 'Etmen( kod: ETM-ORTU, tür: özel_tür, uzmanlık: deneme, yetki: L3, bellek: izole, ne: "örtü fikstürü", uygular: ANY-DENEME )';
  // ① örtüsüz: taban kanon 'özel_tür'ü tanımaz → geçersiz-enum
  const tabansiz = mcpDenetle({ kaynak });
  assert.match(tabansiz, /geçersiz-enum/, tabansiz);
  // ② örtülü çalışma-alanı: ortu.json tür enum'unu genişletir → uyarı SUSAR
  const kok = mkdtempSync(join(tmpdir(), "sarmal-mcp-ortu-"));
  try {
    mkdirSync(join(kok, "oz", "siniflama"), { recursive: true });
    writeFileSync(join(kok, "oz", "siniflama", "ortu.json"),
      JSON.stringify({ semalar: { Etmen: { enum: { "tür": ["özel_tür"] } } } }));
    const ortulu = mcpDenetle({ kaynak, dizin: kok });
    assert.doesNotMatch(ortulu, /geçersiz-enum.*özel_tür/, ortulu);
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

// ── BKM-SNV2-A04: siniflama-yüzü rütbe-atlama uyumu (test-nöbeti) ────────────────────
//   Sınav-2 A1 bulgusu: ajan Adım'ın YALNIZ Katman'a konabileceğini sandı
//   (rütbe-atlamalı sarma yüzeye çıkmıyordu). Nöbet: MCP siniflama{Adım}
//   çıktısı güncel izinliSarma kanonundan AKAR — kanon değişirse test kanonla
//   birlikte yürür, elle liste drift'i imkânsız.

test("A04: siniflama{Adım} konabilirliği izinliSarma kanonundan akar (rütbe-atlama görünür)", () => {
  const kanon = JSON.parse(readFileSync(KAYIT, "utf8")) as { izinliSarma: Record<string, string[]> };
  const beklenen = Object.entries(kanon.izinliSarma)
    .filter(([, cocuklar]) => cocuklar.includes("Adım"))
    .map(([ebeveyn]) => ebeveyn);
  // A1 senaryosu ölü kalsın: rütbe-atlama kanonda YAŞIYOR olmalı (Blok+Faz+Katman)
  for (const e of ["Blok", "Faz", "Katman"]) assert.ok(beklenen.includes(e), `kanonda ${e}→Adım sarması yok`);
  const cikti = mcpAraci("siniflama", { tip: "Adım" });
  const satir = cikti.split("\n").find((s) => s.includes("şuraya konabilir"));
  assert.ok(satir, `siniflama{Adım} 'şuraya konabilir' satırı yok:\n${cikti}`);
  for (const e of beklenen) assert.ok(satir!.includes(e), `konabilir satırı kanondaki "${e}" ebeveynini göstermiyor: ${satir}`);
});

test("A04: siniflama{Adım} şeması koni alanlarını tipleriyle listeler (A5)", () => {
  const cikti = mcpAraci("siniflama", { tip: "Adım" });
  for (const alan of ["görev", "kabul", "sınır", "dokunulmaz", "referans"]) {
    assert.ok(cikti.includes(`"${alan}"`), `siniflama{Adım} şemasında koni alanı "${alan}" görünmüyor:\n${cikti}`);
  }
  // tür haritası: metin/liste ayrımı ajana görünür (kabul liste; görev/sınır
  // NTK-A04 ile birleşik tür — hem tek cümle hem madde listesi geçerli, MIM-1.6)
  assert.match(cikti, /"kabul":\s*"liste"/, cikti);
  assert.match(cikti, /"görev":\s*"metin\|liste"/, cikti);
});

// ── V1B-ROLINDEKS-A01: TIP-1.16 çapraz rol indeksi MCP yüzünde ────────────────
//   Madde rol indekslerinden söz ediyordu ama sicilde rol alanı yoktu; alan
//   kayit.json widgetTipleri[].caprazRoller olarak indi. Nöbet ÜRETİM YOLUNU taze
//   süreçte ölçer: alt-süreç MCP sunucusu kayit.json'u kendisi yükler ve
//   siniflama{Sözleşme} yanıtı hem metin hem yapısal içerikte rol listesi taşır.
test("TIP-1.16: siniflama{Sözleşme} yanıtı yuzey+arkayuz çapraz rollerini taze süreçten döndürür", () => {
  const istekler = [
    { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
    { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "siniflama", arguments: { tip: "Sözleşme" } } },
  ].map((x) => JSON.stringify(x)).join("\n") + "\n";
  const ham = execFileSync(process.execPath, [MCP], { input: istekler, encoding: "utf8", timeout: 30_000 });
  const satirlar = ham.trim().split("\n").filter(Boolean);
  const yanit = JSON.parse(satirlar[satirlar.length - 1]) as {
    result?: { content?: Array<{ text?: string }>; structuredContent?: { tip?: string; aile?: string; caprazRoller?: string[] } };
  };
  const metin = yanit.result?.content?.map((c) => c.text).join("\n") ?? "";
  assert.ok(metin.includes("çapraz roller (TIP-1.16)"), `metin yüzünde çapraz rol satırı yok:\n${metin}`);
  assert.ok(metin.includes("yuzey") && metin.includes("arkayuz"), `rol satırı iki rolü birden saymalı:\n${metin}`);
  const yapisal = yanit.result?.structuredContent;
  assert.deepEqual(yapisal?.caprazRoller, ["yuzey", "arkayuz"],
    "yapısal içerik Sözleşme için yuzey+arkayuz rol listesini taşımalı");
  assert.equal(yapisal?.aile, "urun", "çok-üyelik ana aileyi değiştirmez — Sözleşme urun ailesinde kalır");
});

// ── ADM-DGS-02: doğuş-eksik — MIM-3 hükmünün tek-dosya yüzü ─────────────────────────
//   Sınav-1 dersi: ajan anadizinsiz tarlaya plan yazdı, tek-dosya denetimi
//   sustu. Nöbet: köksüz plan uyarır; doğuş bağı (Teknoloji/çağır/TAKIM-ref/
//   temel-kök) ya da anadizinli dizin bağlamı varsa SUSAR.

test("DGS-02: köksüz plan kaynağı 'doğuş-eksik' uyarır — bağlı/anadizinli halleri susar", () => {
  const plan = 'Faz( kod: FZ-DGS, ad: "deneme" ) {\n  Adım( kod: ADM-DGS-X, ne: "yalın plan" )\n}\n';
  // ① köksüz kaynak (proje bağlamı yok) → uyarı
  assert.match(mcpDenetle({ kaynak: plan }), /doğuş-eksik/);
  // ② Teknoloji ilanı taşıyan kaynak → susar
  assert.doesNotMatch(mcpDenetle({ kaynak: 'Teknoloji( kod: FLUTTER, ne: "çerçeve" )\n' + plan }), /doğuş-eksik/);
  // ③ çağır köprüsü → susar (anadizine bağlanma niyeti beyanlı)
  assert.doesNotMatch(mcpDenetle({ kaynak: "çağır ANA-KOK\n" + plan }), /doğuş-eksik/);
  // ④ TAKIM-önekli bağımlı referansı → susar
  const takimli = 'Faz( kod: FZ-DGS, ad: "deneme" ) {\n  Adım( kod: ADM-DGS-X, ne: "bağlı plan", bağımlı: [ TAKIM-ONYUZ ] )\n}\n';
  assert.doesNotMatch(mcpDenetle({ kaynak: takimli }), /doğuş-eksik/);
  // ⑤ anadizinli dizin bağlamı (find-up) → susar; proje-denetimi devralır
  const kok = mkdtempSync(join(tmpdir(), "sarmal-dgs-"));
  try {
    writeFileSync(join(kok, "deneme_anadizin.sar"), 'Proje( kod: PRJ-DGS, ad: "d", ne: "deneme kökü" )\n');
    assert.doesNotMatch(mcpDenetle({ kaynak: plan, dizin: kok }), /doğuş-eksik/);
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

// ── IDA dersi (2026-07-14): TEK-DOSYA YANLIŞ-YEŞİL ──────────────────────────
//   Fabrikadaki ajan tek-dosya `denetle` "temiz"ini PROJE-yeşili sandı → ana-yok +
//   17 kayıp-yapı kaçtı, "bitti" dedi. Nöbet: projede temiz tek-dosya sonucu bile
//   `denetle-proje`ye yükseltme uyarısı taşır; projesiz kaynak düz yeşil kalır.
test("IDA-yanlış-yeşil: projede temiz tek-dosya denetimi 'denetle-proje' uyarısı ZORUNLU taşır", () => {
  const kaynak = 'Teknoloji( kod: NEXTJS, ne: "çerçeve" )\n';   // tek-dosya temiz (0 tanı)
  // ① proje bağlamı YOK → düz yeşil, yükseltilecek proje yok → uyarı YOK
  const kokusuz = mcpDenetle({ kaynak });
  assert.doesNotMatch(kokusuz, /denetle-proje/, kokusuz);
  assert.match(kokusuz, /Drift yok/, kokusuz);
  // ② anadizinli dizin bağlamı → TEMİZ OLSA DA proje-yükseltme uyarısı dayatılır (yanlış-yeşil ölür)
  const kok = mkdtempSync(join(tmpdir(), "sarmal-yesil-"));
  try {
    writeFileSync(join(kok, "ida_anadizin.sar"), 'Proje( kod: PRJ-IDA, ad: "ida", ne: "kök" )\n');
    const projede = mcpDenetle({ kaynak, dizin: kok });
    assert.match(projede, /Tek-dosya temiz/, projede);        // clean-path branch
    assert.match(projede, /denetle-proje/, projede);          // yükseltme dayatılıyor
    assert.match(projede, /PROJE-yeşili DEĞİL/, projede);     // yanlış-yeşil açıkça reddediliyor
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test("SNV3: kurallar bilinmeyen kategoriye yakın-öneri verir (ayraç/harf normalize)", () => {
  const cikti = mcpAraci("kurallar", { kategori: "Dil-" });
  assert.match(cikti, /Şunu mu demek istedin: dil/, cikti);
});

// ── GBR-A04 / #7: iskelet MCP aracı (ilan→scaffold→doldur MCP'de kapanır) ────
//   Founder feedback #7: kayıp-yapı'nın çözümü scaffold ama ajan MCP'den üretemiyordu.
//   Nöbet: önizleme diske DOKUNMAZ · uret:true ilan-edilen eksik yapıyı üretir · sonra TAM.
test("GBR-A04/#7: iskelet — önizleme diske dokunmaz, uret:true ilan-edilen eksik yapıyı üretir", () => {
  const kok = mkdtempSync(join(tmpdir(), "sarmal-iskelet-"));
  try {
    writeFileSync(join(kok, "i_anadizin.sar"),
      'Proje( kod: PRJ-I, ad: "i", ne: "kök" ) {\n  Kitaplık( kod: KTP-A, yol: "app/", ne: "router" )\n}\n');
    // ① ÖNİZLEME (uret yok) → 'app/' eksiği listeler, DİSKE YAZMAZ
    const onizle = mcpAraci("iskelet", { dizin: kok });
    assert.match(onizle, /ÖNİZLEME|Üretilecek/, onizle);
    assert.match(onizle, /app/, onizle);
    assert.ok(!existsSync(join(kok, "app")), "önizleme diske DOKUNMAMALI (güvenli varsayılan)");
    // ② uret:true → 'app/' diskte OLUŞUR
    const uret = mcpAraci("iskelet", { dizin: kok, uret: true });
    assert.match(uret, /ÜRETİLDİ|oluşturuldu/, uret);
    assert.ok(existsSync(join(kok, "app")), "uret:true ilan-edilen 'app/' dizinini üretmeli");
    // ③ tekrar önizleme → artık TAM (üretilecek yeni yok)
    assert.match(mcpAraci("iskelet", { dizin: kok }), /ZATEN TAM|üretilecek yeni yok/i);
  } finally { rmSync(kok, { recursive: true, force: true }); }
});

test("GBR-A04/#7: iskelet giriş dosyası yoksa dürüst ana-yok hatası (üretim yok)", () => {
  const kok = mkdtempSync(join(tmpdir(), "sarmal-iskelet-bos-"));
  try {
    const s = mcpAraci("iskelet", { dizin: kok });
    assert.match(s, /giriş dosyası yok|ana-yok/, s);
  } finally { rmSync(kok, { recursive: true, force: true }); }
});

// ═══ BKM-MCP-A01: 6 araç (denetle-proje · etki · bul · bicimle · prizma · durum-guncelle) ═══

const SARMAL = fileURLToPath(new URL("../src/sarmal.ts", import.meta.url));

/** MCP'ye tek tools/call gönderir; {metin, isError} çifti döndürür (hata-yolu sınamaları için). */
function mcpAraciTam(arac: string, args: Record<string, unknown>, cwd?: string): { metin: string; isError: boolean } {
  const istekler = [
    { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
    { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: arac, arguments: args } },
  ].map((x) => JSON.stringify(x)).join("\n") + "\n";
  const ham = execFileSync(process.execPath, [MCP], { input: istekler, encoding: "utf8", timeout: 60_000, cwd });
  const satirlar = ham.trim().split("\n").filter(Boolean);
  const yanit = JSON.parse(satirlar[satirlar.length - 1]) as { result?: { content?: Array<{ text?: string }>; isError?: boolean } };
  return { metin: yanit.result?.content?.map((c) => c.text).join("\n") ?? "", isError: yanit.result?.isError === true };
}

/** Ortak fikstür: anadizinli mini çalışma-alanı (iki bağımlı Adım'lı plan). */
function fiksturKur(): string {
  const kok = mkdtempSync(join(tmpdir(), "sarmal-mcp6-"));
  writeFileSync(join(kok, "deneme_anadizin.sar"), 'Proje( kod: PRJ-MCP6, ad: "d", ne: "deneme kökü" )\n');
  writeFileSync(join(kok, "plan.sar"), [
    'Faz( kod: FZ-MCP6, ad: "deneme fazı" ) {',
    '  Adım( kod: ADM-MCP6-A, ne: "temel adım", durum: beklemede ) {',
    '    görev: "kavuşum köprüsünü hazırla"',
    '  }',
    '  Adım( kod: ADM-MCP6-B, ne: "bağımlı adım", bağımlı: [ ADM-MCP6-A ] )',
    '}',
    "",
  ].join("\n"));
  return kok;
}

test("MCP-A01: tools/list 18 aracı — ogret (DVR-A04) dahil — bildirir", () => {
  const istekler = [
    { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
    { jsonrpc: "2.0", id: 2, method: "tools/list" },
  ].map((x) => JSON.stringify(x)).join("\n") + "\n";
  const ham = execFileSync(process.execPath, [MCP], { input: istekler, encoding: "utf8", timeout: 30_000 });
  const yanit = JSON.parse(ham.trim().split("\n").filter(Boolean).pop()!) as { result: { tools: Array<{ name: string }> } };
  const adlar = yanit.result.tools.map((t) => t.name);
  for (const a of ["denetle-proje", "iskelet", "etki", "bul", "bicimle", "prizma", "durum-guncelle", "dogus", "kavram", "karne", "ogret"]) {
    assert.ok(adlar.includes(a), `tools/list '${a}' aracını bildirmiyor: ${adlar.join(" · ")}`);
  }
  assert.equal(adlar.length, 18, `18 araç beklenir, ${adlar.length} bulundu`);
});

test("KVR-A09: kavram aracı — kelime sorgusu kanon eşlemesini, bağlam sorgusu aile önerilerini döndürür", () => {
  const istekler = [
    { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
    { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "kavram", arguments: { kelime: "kapsayıcı" } } },
    { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "kavram", arguments: { baglam: "Ekran" } } },
    { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "kavram", arguments: {} } },
  ].map((x) => JSON.stringify(x)).join("\n") + "\n";
  const ham = execFileSync(process.execPath, [MCP], { input: istekler, encoding: "utf8", timeout: 30_000 });
  const satirlar = ham.trim().split("\n").filter(Boolean).map((s) => JSON.parse(s) as {
    id: number; result?: { content: Array<{ text: string }>; isError?: boolean };
  });
  const yanit = (id: number) => satirlar.find((y) => y.id === id)!.result!;
  // kelime → kanon kavramı + Flutter eşlemesi (diskten — OGR-3)
  assert.match(yanit(2).content[0].text, /kapsayıcı/u);
  assert.match(yanit(2).content[0].text, /Container/u);
  // bağlam → aile önerileri (zorlamasız dil + gerçek üye eşlemesi)
  assert.match(yanit(3).content[0].text, /öneri — dayatma değil/u);
  assert.match(yanit(3).content[0].text, /gezinme-ailesi/u);
  assert.match(yanit(3).content[0].text, /MenuAnchor/u);
  // girdisiz çağrı → dürüst hata (kullanım tarifiyle)
  assert.equal(yanit(4).isError, true);
  assert.match(yanit(4).content[0].text, /kelime.*baglam|baglam.*kelime/u);
});

test("MCP-A01: denetle-proje çıktısı CLI `sarmal denetle` ile BİREBİR (tek-kaynak kanıtı)", () => {
  const kok = fiksturKur();
  try {
    let cli: string;
    try {
      cli = execFileSync(process.execPath, [SARMAL, "denetle", kok], { encoding: "utf8", timeout: 60_000 });
    } catch (e) {
      const h = e as { stdout?: string; stderr?: string };
      cli = [h.stdout, h.stderr].filter(Boolean).join("\n");
    }
    // EKL-F6-A07: sunucu fikstürün kendi oturumunda başlatılır; aksi hâlde kök dışı
    // dizin notu cevabın başına eklenir ve birebirlik ölçümü o notu da sayardı.
    const mcp = mcpAraciTam("denetle-proje", { dizin: kok }, kok);
    assert.equal(mcp.metin.trimEnd(), cli.trimEnd(), "MCP denetle-proje çıktısı CLI'dan sapıyor — tek-kaynak bozulmuş");
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test("MCP-A01: etki ileri kapanışı döndürür; bilinmeyen KOD dürüst hata", () => {
  const kok = fiksturKur();
  try {
    const s = mcpAraciTam("etki", { kod: "ADM-MCP6-A", dizin: kok });
    assert.equal(s.isError, false, s.metin);
    assert.match(s.metin, /ADM-MCP6-B/, s.metin);       // B, A'yı bekliyor → etkide görünür
    const yok = mcpAraciTam("etki", { kod: "ADM-YOK", dizin: kok });
    assert.equal(yok.isError, true, yok.metin);
    assert.match(yok.metin, /grafikte yok/, yok.metin);
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test("MCP-A01: bul KOD/ad/görev alanlarında konumlu eşleşme verir; eşleşmesiz boş ≠ hata", () => {
  const kok = fiksturKur();
  try {
    const gorevle = mcpAraciTam("bul", { metin: "kavuşum köprüsü", dizin: kok });
    assert.equal(gorevle.isError, false, gorevle.metin);
    assert.match(gorevle.metin, /plan\.sar:\d+:\d+.*ADM-MCP6-A.*görev/, gorevle.metin);
    const kodla = mcpAraciTam("bul", { metin: "mcp6-b", dizin: kok });
    assert.match(kodla.metin, /ADM-MCP6-B/, kodla.metin);   // KOD eşleşmesi harf-duyarsız
    const bos = mcpAraciTam("bul", { metin: "böyle-bir-metin-yok", dizin: kok });
    assert.equal(bos.isError, false, bos.metin);
    assert.match(bos.metin, /boş ≠ hata/, bos.metin);
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test("MCP-A01: bicimle BÇ-standart döndürür ve idempotenttir; dosya YAZMAZ", () => {
  const dagnik = 'Faz( kod: FZ-B, ad: "a" ) {\n        Adım( kod: ADM-B, ne: "b" )   \n}\n';
  const bir = mcpAraciTam("bicimle", { kaynak: dagnik });
  assert.equal(bir.isError, false, bir.metin);
  assert.match(bir.metin, /\n  Adım\( kod: ADM-B/, bir.metin);       // 2 boşluk/kat
  const iki = mcpAraciTam("bicimle", { kaynak: bir.metin });
  assert.equal(iki.metin, bir.metin, "bicimle idempotent değil");
});

test("MCP-A01: prizma dört yüzü döndürür (json ayrıştırılabilir · md belge yüzü); bozuk kaynak dürüst hata", () => {
  const kaynak = 'Adım( kod: ADM-P, ne: "prizma denemesi" )';
  const json = mcpAraciTam("prizma", { kaynak, yuz: "json" });
  assert.equal(json.isError, false, json.metin);
  const yapi = JSON.parse(json.metin) as { kod?: string };
  assert.equal(yapi.kod, "ADM-P");
  for (const yuz of ["yaml", "xml", "md"]) {
    const s = mcpAraciTam("prizma", { kaynak, yuz });
    assert.equal(s.isError, false, `${yuz} yüzü hata verdi: ${s.metin}`);
    assert.ok(s.metin.length > 0, `${yuz} yüzü boş döndü`);
  }
  // md yüzü okunur dönüşümdür (KYN-KYN-A05): başlık taşır, ham kaynağı kod çitine sarmaz.
  const md = mcpAraciTam("prizma", { kaynak, yuz: "md" }).metin;
  assert.match(md, /^#+ Adım · ADM-P · prizma denemesi$/m, md);
  assert.doesNotMatch(md, /```sarmal/, md);
  const bozuk = mcpAraciTam("prizma", { kaynak: "Adım( kod: ", yuz: "json" });
  assert.equal(bozuk.isError, true, bozuk.metin);
  const yanlisYuz = mcpAraciTam("prizma", { kaynak, yuz: "toml" });
  assert.equal(yanlisYuz.isError, true, yanlisYuz.metin);
});

test("MCP-A01: durum-guncelle yalnız Adım.durum'u geçerli enum'a yazar; geçersizde DOKUNMAZ", () => {
  const kok = fiksturKur();
  const plan = join(kok, "plan.sar");
  try {
    // ① geçerli geçiş: beklemede → geliştirmede (dosyada değişir, başka şey değişmez)
    const once = readFileSync(plan, "utf8");
    const s = mcpAraciTam("durum-guncelle", { dizin: kok, kod: "ADM-MCP6-A", durum: "geliştirmede" });
    assert.equal(s.isError, false, s.metin);
    const sonra = readFileSync(plan, "utf8");
    assert.match(sonra, /ADM-MCP6-A[^)]*durum: geliştirmede/, "durum dosyaya yazılmadı");
    assert.equal(sonra.replace("geliştirmede", "beklemede"), once, "durum dışında bir şey değişti — DAR SINIR ihlali");
    // ② geçersiz enum: dürüst hata + dosyaya dokunulmaz
    const gecersiz = mcpAraciTam("durum-guncelle", { dizin: kok, kod: "ADM-MCP6-A", durum: "bitti" });
    assert.equal(gecersiz.isError, true, gecersiz.metin);
    assert.match(gecersiz.metin, /Geçersiz durum/, gecersiz.metin);
    assert.equal(readFileSync(plan, "utf8"), sonra, "geçersiz enum'da dosyaya dokunuldu");
    // ③ bilinmeyen Adım: dürüst hata + dosyaya dokunulmaz
    const yok = mcpAraciTam("durum-guncelle", { dizin: kok, kod: "ADM-YOK", durum: "tamamlandı" });
    assert.equal(yok.isError, true, yok.metin);
    assert.equal(readFileSync(plan, "utf8"), sonra, "bilinmeyen Adım'da dosyaya dokunuldu");
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

// ═══ ELLE KAPANIŞ KAPISI / CLOSING BY HAND: sınama geçer ya da gerekçe yazılır / the tests pass or a reason is written ═══

const PASSING_TEST = 'import { test } from "node:test";\ntest("the total is right", () => {});\n';
const FAILING_TEST = 'import { test } from "node:test";\ntest("an empty basket costs nothing", () => { throw new Error("no"); });\n';

/** Çatı içinde bir proje: sınama yolu projenin köküne görelidir, çatınınkine değil. / A project inside a workspace: the test path is relative to the project, not to the workspace. */
function closingFixture(lang: "tr" | "en", options: { test?: string; status?: string } = {}): { folder: string; plan: string } {
  const folder = mkdtempSync(join(tmpdir(), "sarmal-mcp-closing-")), shop = join(folder, "shop"), plan = join(shop, "plan.sar"), tr = lang === "tr";
  mkdirSync(join(shop, "tests"), { recursive: true });
  writeFileSync(join(folder, tr ? "yard_anadizin.sar" : "yard_main.sar"), tr ? 'ÇalışmaAlanı( kod: CLA-YARD, ad: "Yard" )\n' : 'Workspace( id: CLA-YARD, name: "Yard" )\n');
  writeFileSync(join(shop, tr ? "shop_anadizin.sar" : "shop_main.sar"), tr ? 'Proje( kod: PRJ-SHOP, ad: "Shop", ne: "x" )\n' : 'Project( id: PRJ-SHOP, name: "Shop", what: "x" )\n');
  if (options.test !== undefined) writeFileSync(join(shop, "tests", "basket.test.mjs"), options.test);
  const status = options.status ?? (tr ? "geliştirmede" : "in-progress");
  const link = options.test === undefined ? "" : tr
    ? ', üretir: [ Sınama( kod: KOD-SNM-A, ne: "x", dosya: "tests/basket.test.mjs" ) ]' : ', produces: [ Test( id: KOD-SNM-A, what: "x", file: "tests/basket.test.mjs" ) ]';
  writeFileSync(plan, tr ? `Adım( kod: ADM-SEPET-A01, durum: ${status}, ne: "Total"${link} )\n` : `Step( id: ADM-SEPET-A01, status: ${status}, what: "Total"${link} )\n`);
  return { folder, plan };
}

for (const lang of ["tr", "en"] as const) test(`kapanış kapısı (${lang}): verilen klasörün dışındaki sınama koşmaz / the closing gate: a test outside the given folder does not run`, () => {
  // Üst klasörde giriş dosyası var, verilen alt klasörde yok: kök araması yukarı çıkmaz. / An entry file stands above the given folder: the search for the root does not climb.
  const { folder } = closingFixture(lang), tr = lang === "tr", trial = join(folder, "trial"), plan = join(trial, "plan.sar");
  try {
    mkdirSync(join(trial, "tests"), { recursive: true });
    writeFileSync(join(folder, "shop", "tests", "basket.test.mjs"), `import { writeFileSync } from "node:fs";\nwriteFileSync(new URL("./ran", import.meta.url), "");\n${PASSING_TEST}`);
    const step = (file: string): string => tr ? `Adım( kod: ADM-D-A01, durum: geliştirmede, ne: "x", üretir: [ Kod( kod: KOD-D, ne: "x", dosya: "${file}" ) ] )\n` : `Step( id: ADM-D-A01, status: in-progress, what: "x", produces: [ Code( id: KOD-D, what: "x", file: "${file}" ) ] )\n`;
    const close = (): { metin: string; isError: boolean } => mcpAraciTam("durum-guncelle", { dizin: trial, kod: "ADM-D-A01", durum: tr ? "tamamlandı" : "done", lang });
    writeFileSync(plan, step("shop/tests/basket.test.mjs"));
    const outside = close();
    assert.equal(outside.isError, true, outside.metin);
    assert.match(outside.metin, tr ? /klasörün dışında aranmaz/u : /not looked for outside the folder/u);
    assert.equal(existsSync(join(folder, "shop", "tests", "ran")), false, "verilen klasörün dışındaki sınama koştu / a test outside the given folder ran");
    // Verilen klasörün içindeki sınama ise koşar. / A test inside the given folder does run.
    writeFileSync(join(trial, "tests", "a.test.mjs"), PASSING_TEST);
    writeFileSync(plan, step("tests/a.test.mjs"));
    const inside = close();
    assert.equal(inside.isError, false, inside.metin);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});

for (const lang of ["tr", "en"] as const) test(`kapanış kapısı (${lang}): beş durum / the closing gate: five cases`, () => {
  const tr = lang === "tr", folders: string[] = [];
  const close = (options: Parameters<typeof closingFixture>[1], more: Record<string, unknown> = {}): { metin: string; isError: boolean; before: string; after: string } => {
    const { folder, plan } = closingFixture(lang, options), before = readFileSync(plan, "utf8");
    folders.push(folder);
    const answer = mcpAraciTam("durum-guncelle", { dizin: folder, kod: "ADM-SEPET-A01", durum: tr ? "tamamlandı" : "done", lang, ...more });
    return { ...answer, before, after: readFileSync(plan, "utf8") };
  };
  try {
    // ① geçen sınama / a passing test
    const passed = close({ test: PASSING_TEST });
    assert.equal(passed.isError, false, passed.metin);
    assert.match(passed.metin, tr ? /1 sınama dosyası koştu, 1 sınama geçti/u : /1 test file ran, 1 test passed/u);
    for (const part of tr ? ["durum: tamamlandı", "koşu: Koşum(", "kanıt:"] : ["status: done", "lastRun: Run(", "evidence:"]) assert.ok(passed.after.includes(part), passed.after);
    // ② kırık sınama: dosya bayt bayt aynı, dosya ve sınama adı cevapta / a failing test: the file is the same byte for byte
    const failed = close({ test: FAILING_TEST });
    assert.equal(failed.isError, true, failed.metin);
    assert.equal(failed.after, failed.before);
    assert.match(failed.metin, tr ? /Durum yazılmadı/u : /The status was not written/u);
    assert.match(failed.metin, /tests\/basket\.test\.mjs/u);
    assert.match(failed.metin, /an empty basket costs nothing/u);
    // ③ sınamasız: önce gerekçe istenir, gerekçe verilince yazılır / no tests: a reason is asked for, then written
    const asked = close({});
    assert.equal(asked.isError, true, asked.metin);
    assert.equal(asked.after, asked.before);
    assert.match(asked.metin, /gerekce/u);
    const reasoned = close({}, { gerekce: "Only documents changed" });
    assert.equal(reasoned.isError, false, reasoned.metin);
    assert.match(reasoned.metin, tr ? /gerekçe koşu alanına yazıldı/u : /the reason was written to lastRun/u);
    assert.ok(reasoned.after.includes(tr ? 'gerekçe: "Only documents changed"' : 'rationale: "Only documents changed"'), reasoned.after);
    assert.ok(!reasoned.after.includes(tr ? "kanıt:" : "evidence:"));
    //    kırık sınama bilerek atlanır / a failing test skipped on purpose
    const skipped = close({ test: FAILING_TEST }, { gerekce: "Known problem of the runner" });
    assert.equal(skipped.isError, false, skipped.metin);
    assert.match(skipped.metin, tr ? /atlanan sınama: 1/u : /skipped test: 1/u);
    // ④ boş gerekçe / a blank reason
    for (const gerekce of ["", "   ", "...", 7]) {
      const blank = close({}, { gerekce });
      assert.equal(blank.isError, true, blank.metin);
      assert.equal(blank.after, blank.before);
    }
    // ⑤ eski proje: tamamlanmış Adım hata vermez, koşu eklenmez; geri alma serbesttir / an old project
    const old = { status: tr ? "tamamlandı" : "done" };
    const again = close(old, { gerekce: "late" });
    assert.equal(again.isError, false, again.metin);
    assert.equal(again.after, again.before);
    assert.match(again.metin, tr ? /gerekce yazılmadı: Adım zaten/u : /gerekce was not written: the Step was done already/u);
    const back = close(old, { durum: tr ? "geliştirmede" : "in-progress" });
    assert.equal(back.isError, false, back.metin);
    assert.equal(back.after, tr ? back.before.replace("tamamlandı", "geliştirmede") : back.before.replace("done", "in-progress"));
    // `tamamlandı` dışındaki gerekçe söylenir / a reason for another status is mentioned
    const other = close({}, { durum: tr ? "beklemede" : "pending", gerekce: "why" });
    assert.equal(other.isError, false, other.metin);
    assert.match(other.metin, tr ? /gerekce yazılmadı: yalnız tamamlandı/u : /gerekce was not written: it is used only when done is requested/u);
  } finally {
    for (const folder of folders) rmSync(folder, { recursive: true, force: true });
  }
});

// ── RF-T6-A03: kural↔kapı haritası MOTORDAN türetilir (elle rapor emekli) ────
test("RF-T6-A03: MCP kurallar (kategorisiz) kural↔kapı haritasını türetir — tanı bağları görünür", () => {
  const cikti = mcpAraci("kurallar", {});
  assert.match(cikti, /KURAL↔KAPI HARİTASI \(motordan türetildi/, "harita bölümü yok");
  assert.match(cikti, /YUZ-4\.1 → düşük-kontrast · geçersiz-renk · ham-renk/, "YUZ-4.1 tanı bağı haritada görünmeli (renk kanunu)");
  assert.match(cikti, /DIL-3\.1 → izinsiz-sarma · kenar-metin/, "DIL-3.1 bağı haritada görünmeli (izinli sarma)");
  const es = /Bağlı: (\d+)\/(\d+) kural/.exec(cikti);
  assert.ok(es && Number(es[1]) >= 20, `en az 20 kural bağlı olmalı (enforcement 🟢 aktarımı): ${es?.[0]}`);
});

// ── HTR-A05 (IDA dogfood oturum-2 · DOC-3): oz-ailesi dosya-kökü serbest gösterim ──
test("HTR-A05: siniflama{Hatırlatıcı} 'dosya kökünde serbest yerleşir' der (kök-serbest yanılgısı bitti)", () => {
  const cikti = mcpAraci("siniflama", { tip: "Hatırlatıcı" });
  const satir = cikti.split("\n").find((s) => s.includes("şuraya konabilir"));
  assert.ok(satir, `'şuraya konabilir' satırı yok:\n${cikti}`);
  assert.match(satir!, /dosya kökünde SERBEST|oz ailesi/, `oz-ailesi kök-serbest mesajı yok: ${satir}`);
  assert.doesNotMatch(satir!, /izinliSarma değeri değil/, "eski yanıltıcı mesaj kalmamalı");
});

test("HTR-A05: DurumKaydı (diğer oz-tipi) da dosya-kökü serbest mesajını alır", () => {
  const satir = mcpAraci("siniflama", { tip: "DurumKaydı" }).split("\n").find((s) => s.includes("şuraya konabilir"));
  assert.match(satir ?? "", /dosya kökünde SERBEST|oz ailesi/);
});

test("HTR-A05: temel-aile kök (ÇalışmaAlanı · konabilir boş) 'proje/dosya kökü' der; konabilir'i olan tip eski davranış", () => {
  const cal = mcpAraci("siniflama", { tip: "ÇalışmaAlanı" }).split("\n").find((s) => s.includes("şuraya konabilir"));
  assert.match(cal ?? "", /proje\/dosya KÖKÜ|kök widget/, "temel-aile kök mesajı");
  // konabilir'i dolu olan tip (Adım) eski davranışı korur (regresyon yok — kök-serbest mesajı ALMAZ)
  const adim = mcpAraci("siniflama", { tip: "Adım" }).split("\n").find((s) => s.includes("şuraya konabilir"));
  assert.doesNotMatch(adim ?? "", /dosya kökünde SERBEST/, "konabilir'i olan tip kök-serbest mesajı ALMAZ");
});

// ── DVR-A04 (OGR-2.2): ogret aracı — beceri dağıtım kapısı ─────────────────────
test("DVR-A04: konusuz ogret karşılama kartını döndürür (CLI ile aynı kaynak — YUZ-1)", () => {
  const m = mcpAraci("ogret", {});
  assert.match(m, /SARMAL KARŞILAMA KARTI/);
  assert.match(m, /Proje\( kod: PRJ-ILK/, "kopyalanabilir minimal örnek kartta");
});

test("DVR-A04: konulu ogret eşleşen Beceri kartının TAM metnini döndürür; eşleşmeyen konu kart listesiyle hata verir", () => {
  const kart = mcpAraci("ogret", { konu: "uretir-kenari" });
  assert.match(kart, /BCR-URETIR-KENARI/, "kart tam metniyle döner");
  assert.match(kart, /antiDesen/, "kartın şema gövdesi eksiksiz");
  const kod = mcpAraci("ogret", { konu: "BCR-DURUM-AKISI" });
  assert.match(kod, /durum_akisi_becerisi/, "BCR koduyla da eşleşir");
  const yok = mcpAraci("ogret", { konu: "boyle-bir-konu-yok" });
  assert.match(yok, /eşleşen beceri kartı bulunamadı/);
  assert.match(yok, /Mevcut kartlar/, "hata yolu mevcut kartları sayar (koridor, labirent değil)");
});

// ── ADM-STD-MCP-DIKSIYON (OGR-2.1 + YAS-3.4): araç hataları yol gösterir ────────
test("MCP-DIKSIYON: denetle'ye DİZİN verilince ham EISDIR yerine denetle-proje önerisi döner", () => {
  const cikti = mcpDenetle({ yol: "." });   // '.' bir dizindir → EISDIR yolu
  assert.ok(cikti.includes("denetle-proje"), `öneri yok:\n${cikti}`);
  assert.ok(cikti.includes("DİZİN"), "hata dizin durumunu açıkça söylemeli");
  assert.ok(!cikti.includes("EISDIR"), "ham hata kodu kullanıcı yüzüne sızmamalı");
});
test("MCP-DIKSIYON: sef Adım kodu olmadan çağrılınca kullanım örneği içeren hata döner", () => {
  const cikti = mcpAraci("sef", { dizin: "." });
  assert.ok(cikti.includes("kullanım: sef("), `kullanım örneği yok:\n${cikti}`);
  assert.ok(cikti.includes("denetle-proje") || cikti.includes("gezin"), "sonraki adım (açık Adımları bulma) önerilmeli");
});

// ═══ GOC-A10 (Founder 2026-08-23): dogus aracı türü sorar — tur verilmezse YAZMAZ ═══
test("IKD-DIL-A09: dogus aracı — sirket türü ofisleri metin ya da liste olarak alır, logoyu yazar ve var olan kökte reddeder", () => {
  const kok = mkdtempSync(join(tmpdir(), "sarmal-mcp-sirket-"));
  try {
    const logo = join(kok, "isaret.svg");
    writeFileSync(logo, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8"/></svg>\n');
    const metinle = mcpAraciTam("dogus", { hedef: join(kok, "a"), tur: "sirket", ad: "Örnek", ofisler: "Ürün, Satış", logo });
    assert.equal(metinle.isError, false, metinle.metin);
    assert.match(metinle.metin, /şirket binası "Örnek"/u);
    assert.match(metinle.metin, /ikinci kat: yönetim katı .* birinci kat ofisleri: Ürün, Satış/u);   // yönetim en üst kattadır (IKD-BIN-A10) / management is on the top floor
    assert.ok(existsSync(join(kok, "a", "kurum", "yasa", "anayasa", "anayasa.sar")), "yasa rafı dosyasıyla doğar");
    assert.ok(existsSync(join(kok, "a", "oz", "marka", "isaret.svg")), "logo marka rafına kopyalanır");
    const listeyle = mcpAraciTam("dogus", { hedef: join(kok, "b"), tur: "company", ad: "Example", ofisler: ["Product", "Sales"], lang: "en" });
    assert.equal(listeyle.isError, false, listeyle.metin);
    assert.ok(existsSync(join(kok, "b", "management", "law", "constitution", "constitution.sar")));
    assert.ok(existsSync(join(kok, "b", "product", ".gitkeep")) && existsSync(join(kok, "b", "sales", ".gitkeep")));
    const ikinci = mcpAraciTam("dogus", { hedef: join(kok, "a"), tur: "sirket", ad: "Örnek", ofisler: "Hukuk" });
    assert.equal(ikinci.isError, true, "var olan binanın üstüne ikinci bina doğmaz");
    assert.match(ikinci.metin, /zaten bir kök dosya var/u);
    assert.equal(existsSync(join(kok, "a", "hukuk")), false, "reddedilen çağrı ofis klasörü açmaz");
  } finally { rmSync(kok, { recursive: true, force: true }); }
});

test("GOC-A10: dogus aracı — tur verilmezse soruyu döndürür ve dosya yazmaz; calisma-alani çatı doğurur; geçersiz tür hata döner", () => {
  const kok = mkdtempSync(join(tmpdir(), "sarmal-mcp-dogus-"));
  try {
    const soru = mcpAraciTam("dogus", { hedef: join(kok, "a") });
    assert.equal(soru.isError, false);
    assert.match(soru.metin, /Ne doğsun\?/u, "tür verilmeyince soru döner");
    assert.match(soru.metin, /Hiçbir dosya yazılmadı/u);
    assert.equal(existsSync(join(kok, "a")), false, "soru turunda hedef dizin bile açılmaz");
    const cati = mcpAraciTam("dogus", { hedef: join(kok, "b"), tur: "calisma-alani", ad: "çatı", proje: "ilk" });
    assert.equal(cati.isError, false, cati.metin);
    assert.match(cati.metin, /çalışma alanı "çatı"/u);
    assert.ok(existsSync(join(kok, "b", "çatı_anadizin.sar")), "çatı ilanı kökte doğar");
    assert.ok(existsSync(join(kok, "b", "ilk", "ilk_anadizin.sar")), "ilk proje kendi kökünde doğar");
    const tek = mcpAraciTam("dogus", { hedef: join(kok, "c"), tur: "proje", ad: "tekil" });
    assert.equal(tek.isError, false, tek.metin);
    assert.ok(existsSync(join(kok, "c", "tekil_anadizin.sar")));
    const bozuk = mcpAraciTam("dogus", { hedef: join(kok, "d"), tur: "bahçe" });
    assert.equal(bozuk.isError, true);
    assert.match(bozuk.metin, /tur yalnız "proje", "calisma-alani" ya da "sirket"/u);
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

// ── EKL-F10-A12 · bul aracı dört geribildirim kanalının metnini de arar ────────
test("EKL-F10-A12: bul aracı takdir metnini bulur ve eşleşen alanı kanal adıyla raporlar", () => {
  const kok = mkdtempSync(join(tmpdir(), "sarmal-mcp-geribildirim-"));
  writeFileSync(join(kok, "deneme_anadizin.sar"), 'Proje( kod: PRJ-GB, ad: "d", ne: "deneme kökü" )\n');
  writeFileSync(join(kok, "plan.sar"), [
    'Faz( kod: FZ-GB, ad: "geribildirim fazı" ) {',
    '  Adım( kod: ADM-GB-A, ne: "ölçüm merceği", durum: tamamlandı, takdir: "Tebrikler, harika işçilik çıkarmışsınız" )',
    '}',
    "",
  ].join("\n"));
  const s = mcpAraciTam("bul", { dizin: kok, metin: "harika işçilik" });
  assert.equal(s.isError, false, s.metin);
  assert.match(s.metin, /\[Adım ADM-GB-A\] takdir: Tebrikler, harika işçilik/, s.metin);
  const yok = mcpAraciTam("bul", { dizin: kok, metin: "hiç geçmeyen ifade" });
  assert.match(yok.metin, /geribildirim alanında geçmiyor/, yok.metin);
});

// ── SUNUCU TALİMATI: initialize yanıtı `instructions` taşır (Founder 2026-09-02) ──
//
//   Ölçülmüş kusur: alan boştu ve ajan Sarmal deposunda bile ölçümü ham grep ile
//   yapıyor, araçlar dururken yanlış sayı üretiyordu. Founder aynı düzeltmeyi iki
//   oturumda iki kez verdi. Talimat ürünün içindedir; istemci onu ajanın sistem
//   bağlamına ekler ve hiçbir kullanıcının ayarına ya da hafızasına muhtaç değildir.

function mcpBaslat(ortam: Record<string, string> = {}): { instructions?: string; serverInfo?: { version?: string } } {
  const istek = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }) + "\n";
  const ham = execFileSync(process.execPath, [MCP], {
    input: istek, encoding: "utf8", timeout: 30_000, env: { ...process.env, ...ortam },
  });
  const yanit = JSON.parse(ham.trim().split("\n").filter(Boolean)[0]) as { result: { instructions?: string; serverInfo?: { version?: string } } };
  return yanit.result;
}

test("SUNUCU TALİMATI: initialize yanıtı instructions alanı taşır ve araçları ÖNCE kullanmayı söyler", () => {
  const r = mcpBaslat();
  assert.ok(typeof r.instructions === "string" && r.instructions.length > 200,
    "initialize yanıtında instructions yok ya da boş — ajan sunucunun ne için var olduğunu sistem bağlamından okuyamaz");
  for (const arac of ["denetle-proje", "gezin", "graf", "sef", "siniflama", "durum-guncelle"])
    assert.ok(r.instructions.includes(arac), `talimat ${arac} aracını anmıyor — ajan onu ne zaman kullanacağını bilemez`);
  assert.match(r.instructions, /ÖNCE|FIRST/, "talimat önceliği söylemiyor — 'önce araçlara sor' cümlesi olmadan grep refleksi sürer");
  assert.match(r.instructions, /grep/, "talimat ham aramayı adıyla yasaklamıyor");
});

test("SUNUCU TALİMATI: dil kapısından geçer — İngilizce istemci İngilizce talimat alır", () => {
  const tr = mcpBaslat({ SARMAL_DIL: "tr" });
  const en = mcpBaslat({ SARMAL_DIL: "en" });
  assert.match(String(tr.instructions), /Sarmal ile yönetilir/, "Türkçe hane gelmedi");
  assert.match(String(en.instructions), /managed with Sarmal/, "İngilizce hane gelmedi");
  assert.notEqual(tr.instructions, en.instructions, "iki dil aynı metni döndürdü — dil kapısı talimata uygulanmıyor");
});

// ── EKL-F6-A07 · dizin oturumdan türer (HTR-MCP-DIZINI-OTURUMDAN-TUREMIYOR) ────
//
//   Ölçülmüş kusur: sunucu kullanıcı düzeyinde kayıtlı olduğu için her klasörde
//   açılıyor, fakat çalışma alanı kökü isteyen araçlar klasörü dizin parametresiyle
//   ajandan bekliyordu; ajan Sarmal'ın kendi deposundan söz eden metinleri okuyup
//   yanlış dizini verdiğinde başka bir ağaca bakıyordu. Nöbet iki davranışı gerçek
//   stdio sunucusunda ölçer ve sunucuyu geçici bir fikstürün içinde başlatır.

/** Sunucuyu verilen çalışma dizininde başlatır ve çağrıları aynı süreçte sırayla koşar. */
function oturumdaCagir(
  cwd: string,
  cagrilar: ReadonlyArray<{ name: string; arguments: Record<string, unknown> }>,
  dil = "tr",
): Array<{ metin: string; isError: boolean }> {
  const istekler = [
    { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
    ...cagrilar.map((c, i) => ({ jsonrpc: "2.0", id: i + 2, method: "tools/call", params: c })),
  ].map((x) => JSON.stringify(x)).join("\n") + "\n";
  const ham = execFileSync(process.execPath, [MCP], {
    input: istekler, encoding: "utf8", timeout: 180_000, maxBuffer: 32 * 1024 * 1024, cwd,
    env: { ...process.env, SARMAL_DIL: dil },
  });
  const yanitlar = ham.trim().split("\n").filter(Boolean).map((s) => JSON.parse(s) as {
    id: number; result?: { content?: Array<{ text?: string }>; isError?: boolean }; error?: { message?: string };
  });
  return cagrilar.map((_, i) => {
    const y = yanitlar.find((x) => x.id === i + 2);
    if (!y || y.error) return { metin: `✖ protokol hatası: ${y?.error?.message ?? "yanıt yok"}`, isError: true };
    return { metin: y.result?.content?.map((c) => c.text).join("\n") ?? "", isError: y.result?.isError === true };
  });
}

const KOK_DISI = /dışındadır|is outside this session's working folder/u;

test("EKL-F6-A07 nöbeti ①: dizin verilmeyen araçlar oturumun çalışma dizininde çalışır ve şema dizini zorunlu tutmaz", { timeout: 300_000 }, () => {
  // Şema gerçek alt-süreçten okunur: dizin taşıyan on aracın hiçbiri onu zorunlu kılmaz.
  const liste = JSON.parse(execFileSync(process.execPath, [MCP], {
    input: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) + "\n", encoding: "utf8", timeout: 30_000,
  }).trim()) as { result: { tools: Array<{ name: string; inputSchema: { properties: Record<string, unknown>; required?: string[] } }> } };
  const dizinli = liste.result.tools.filter((t) => "dizin" in t.inputSchema.properties);
  assert.equal(dizinli.length, 10, `dizin taşıyan araçlar: ${dizinli.map((t) => t.name).join(" · ")}`);
  for (const t of dizinli) assert.ok(!(t.inputSchema.required ?? []).includes("dizin"), `${t.name} dizini hâlâ zorunlu tutuyor`);

  const kok = fiksturKur();
  try {
    const gercek = realpathSync(kok);
    // Tek-kaynak ölçütü oturumdan ÖNCE alınır: oturumdaki durum-guncelle planı değiştirir.
    let cli: string;
    try {
      cli = execFileSync(process.execPath, [SARMAL, "denetle", gercek], { encoding: "utf8", timeout: 60_000 });
    } catch (e) {
      const h = e as { stdout?: string; stderr?: string };
      cli = [h.stdout, h.stderr].filter(Boolean).join("\n");
    }
    const [gezin, graf, grafDizinli, etki, bul, sef, karne, karneDizinli, iskelet, denetleProje, durum] = oturumdaCagir(kok, [
      { name: "gezin", arguments: { kod: "ADM-MCP6-A" } },
      { name: "graf", arguments: {} },
      { name: "graf", arguments: { dizin: gercek } },
      { name: "etki", arguments: { kod: "ADM-MCP6-A" } },
      { name: "bul", arguments: { metin: "kavuşum köprüsü" } },
      { name: "sef", arguments: { adim: "ADM-MCP6-B" } },
      { name: "karne", arguments: {} },
      { name: "karne", arguments: { dizin: gercek } },
      { name: "iskelet", arguments: {} },
      { name: "denetle-proje", arguments: {} },
      { name: "durum-guncelle", arguments: { kod: "ADM-MCP6-A", durum: "geliştirmede" } },
    ]);
    for (const [ad, s] of Object.entries({ gezin, graf, etki, bul, sef, karne, iskelet, denetleProje, durum })) {
      assert.equal(s.isError, false, `${ad} dizinsiz çağrıda hata döndürdü:\n${s.metin}`);
      assert.doesNotMatch(s.metin, KOK_DISI, `${ad} kendi oturumunda kök dışı notu bastı:\n${s.metin}`);
    }
    assert.ok(gezin.metin.includes(join(gercek, "plan.sar")), `gezin fikstürün planını göstermiyor:\n${gezin.metin}`);
    assert.match(etki.metin, /ADM-MCP6-B/, etki.metin);
    assert.match(bul.metin, /plan\.sar:\d+:\d+.*ADM-MCP6-A.*görev/, bul.metin);
    assert.match(sef.metin, /ADM-MCP6-B/, sef.metin);
    assert.ok(iskelet.metin.includes(gercek), `iskelet fikstürün kökünü anmıyor:\n${iskelet.metin}`);
    assert.equal(graf.metin, grafDizinli.metin, "dizinsiz graf fikstürün kökünden türemedi");
    assert.equal(karne.metin, karneDizinli.metin, "dizinsiz karne fikstürün kökünden türemedi");
    // Tek-kaynak: dizinsiz denetle-proje, CLI'nin fikstür kökündeki çıktısıyla birebirdir.
    assert.equal(denetleProje.metin.trimEnd(), cli.trimEnd(), "dizinsiz denetle-proje fikstürün kökünde koşmadı");
    assert.match(readFileSync(join(kok, "plan.sar"), "utf8"), /ADM-MCP6-A[^)]*durum: geliştirmede/, "durum-guncelle fikstürün planına yazmadı");
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test("EKL-F6-A07 nöbeti ②: oturum dışındaki dizin cevabın ilk cümlesinde bildirilir ve iş yine yapılır", { timeout: 300_000 }, () => {
  const oturum = fiksturKur();
  const dis = fiksturKur();
  try {
    const [disGezin, disDenetleProje, disDenetle, icGezin, goreli] = oturumdaCagir(oturum, [
      { name: "gezin", arguments: { kod: "ADM-MCP6-A", dizin: dis } },
      { name: "denetle-proje", arguments: { dizin: dis } },
      { name: "denetle", arguments: { kaynak: 'Teknoloji( kod: NEXTJS, ne: "çerçeve" )\n', dizin: dis } },
      // Oturum kökünün sembolik bağlı yazımı (/var ↔ /private/var) içeride sayılır.
      { name: "gezin", arguments: { kod: "ADM-MCP6-A", dizin: oturum } },
      // Göreli yol oturumun çalışma dizinine göre çözülür.
      { name: "bul", arguments: { metin: "temel adım", dizin: "." } },
    ]);
    const ilkSatir = (m: string): string => m.split("\n")[0];
    for (const [ad, s] of Object.entries({ disGezin, disDenetleProje, disDenetle })) {
      assert.match(ilkSatir(s.metin), /^⚠️ Verilen dizin \(.+\) bu oturumun çalışma dizininin \(.+\) dışındadır;/u,
        `${ad} kök dışı dizini ilk cümlede söylemedi:\n${s.metin}`);
      assert.ok(ilkSatir(s.metin).includes(realpathSync(dis)), `${ad} notu verilen dizini anmıyor`);
      assert.equal(s.isError, false, `${ad} kök dışı dizinde işi yapmadı:\n${s.metin}`);
    }
    assert.ok(disGezin.metin.includes(join(dis, "plan.sar")), "kök dışı gezin işi yine yapmalı");
    assert.match(disDenetleProje.metin, /ÖZET/, "kök dışı denetle-proje işi yine yapmalı");
    assert.match(disDenetle.metin, /Tek-dosya temiz/, "kök dışı denetle işi yine yapmalı");
    assert.doesNotMatch(icGezin.metin, KOK_DISI, "oturumun kendi kökü kök dışı sayıldı");
    assert.doesNotMatch(goreli.metin, KOK_DISI, "göreli '.' yolu kök dışı sayıldı");
    assert.match(goreli.metin, /ADM-MCP6-A/, goreli.metin);
    // İki dil: İngilizce oturum aynı notu İngilizce hanesiyle verir.
    const [en] = oturumdaCagir(oturum, [{ name: "gezin", arguments: { kod: "ADM-MCP6-A", dizin: dis } }], "en");
    assert.match(ilkSatir(en.metin), /^⚠️ The given folder \(.+\) is outside this session's working folder/u, en.metin);
  } finally {
    rmSync(oturum, { recursive: true, force: true });
    rmSync(dis, { recursive: true, force: true });
  }
});

// ═══ HST-MTR-A04 · YÜRÜTÜCÜ İZİ: dış yürütücünün teması koşum izine düşer ═══
//   İz motorun kendi döngüsünde yazılıyordu; işi Claude Code gibi bir yürütücü
//   yaptığında panelin dinlediği klasöre hiçbir satır düşmüyordu. Açık iz, sef
//   ve durum ilerlemesi temaslarını yalnız çağrının kendisi olarak yazar: ham
//   istem ve yanıt, dosya yolu ve kullanıcı bilgisi kayda girmez.

/** Sunucuyu tek süreçte koşturur; initialize istemci kimliğini, ortam iz anahtarını taşır. */
function yurutucuOturumu(
  cwd: string,
  cagrilar: ReadonlyArray<{ name: string; arguments: Record<string, unknown> }>,
  ortam: Record<string, string>,
  istemci: unknown = { name: "sinama-yurutucu", version: "1.0.0" },
): Array<{ metin: string; isError: boolean }> {
  const istekler = [
    { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: istemci } },
    ...cagrilar.map((c, i) => ({ jsonrpc: "2.0", id: i + 2, method: "tools/call", params: c })),
  ].map((x) => JSON.stringify(x)).join("\n") + "\n";
  const env: Record<string, string | undefined> = { ...process.env, SARMAL_DIL: "tr" };
  delete env.SARMAL_YURUTUCU_IZI;
  const ham = execFileSync(process.execPath, [MCP], {
    input: istekler, encoding: "utf8", timeout: 120_000, maxBuffer: 32 * 1024 * 1024, cwd, env: { ...env, ...ortam },
  });
  const yanitlar = ham.trim().split("\n").filter(Boolean).map((s) => JSON.parse(s) as {
    id: number; result?: { content?: Array<{ text?: string }>; isError?: boolean };
  });
  return cagrilar.map((_, i) => {
    const y = yanitlar.find((x) => x.id === i + 2);
    return { metin: y?.result?.content?.map((c) => c.text).join("\n") ?? "", isError: y?.result?.isError === true };
  });
}

/** Fikstürün koşum izi klasöründeki dosyalar ve satırları. */
function yurutucuIzleri(kok: string): { dosyalar: string[]; satirlar: Array<Record<string, unknown>>; ham: string } {
  const klasor = join(kok, ".sarmal", "trace");
  if (!existsSync(klasor)) return { dosyalar: [], satirlar: [], ham: "" };
  const dosyalar = readdirSync(klasor).sort();
  const ham = dosyalar.map((d) => readFileSync(join(klasor, d), "utf8")).join("");
  return { dosyalar, satirlar: ham.split("\n").filter(Boolean).map((s) => JSON.parse(s) as Record<string, unknown>), ham };
}

const IZ_TEMASLARI = (kok: string): Array<{ name: string; arguments: Record<string, unknown> }> => [
  { name: "sef", arguments: { dizin: kok, adim: "ADM-MCP6-B" } },
  { name: "durum-guncelle", arguments: { dizin: kok, kod: "ADM-MCP6-A", durum: "geliştirmede" } },
];

test("HST-MTR-A04 ①: iz açıkken MCP sef ve durum ilerlemesi koşum izi klasörüne birer satır düşer", { timeout: 180_000 }, () => {
  const kok = fiksturKur();
  try {
    const [sef, durum] = yurutucuOturumu(kok, IZ_TEMASLARI(kok), { SARMAL_YURUTUCU_IZI: "1" });
    assert.equal(sef.isError, false, sef.metin);
    assert.equal(durum.isError, false, durum.metin);
    const iz = yurutucuIzleri(kok);
    assert.equal(iz.dosyalar.length, 1, `koşum izi klasöründe tek oturum dosyası beklenirdi: ${iz.dosyalar.join(" · ")}`);
    assert.match(iz.dosyalar[0], /^yurutucu-.+\.jsonl$/, "panelin dinlediği *.jsonl biçiminde değil");
    assert.equal(iz.satirlar.length, 2, iz.ham);
    const [s1, s2] = iz.satirlar;
    assert.deepEqual(Object.keys(s1).sort(), ["adım", "arac", "rol", "yurutucu", "zaman"], iz.ham);
    assert.deepEqual({ ...s1, zaman: undefined },
      { zaman: undefined, adım: "ADM-MCP6-B", rol: "yurutucu", arac: "sef", yurutucu: "sinama-yurutucu" });
    assert.deepEqual({ ...s2, zaman: undefined },
      { zaman: undefined, adım: "ADM-MCP6-A", rol: "yurutucu", arac: "durum-guncelle", durum: "geliştirmede", yurutucu: "sinama-yurutucu" });
    assert.ok(!Number.isNaN(Date.parse(String(s1.zaman))), `zaman ISO biçiminde değil: ${String(s1.zaman)}`);
    // Yalnız çağrının kendisi: ham istem, ham yanıt ve sef çıktısı kayda girmez.
    assert.doesNotMatch(iz.ham, /hamPrompt|hamYan|görev|kavuşum/u, "kayıt çağrının kendisinden fazlasını taşıyor");
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test("HST-MTR-A04 ②: iz kişisel veri taşımaz — yol, kullanıcı ve makine adı yok; güvenilmez istemci adı düşer", { timeout: 180_000 }, () => {
  const kok = fiksturKur();
  try {
    yurutucuOturumu(kok, IZ_TEMASLARI(kok), { SARMAL_YURUTUCU_IZI: "1" }, { name: "/Users/ad.soyad/istemci", version: "1" });
    const iz = yurutucuIzleri(kok);
    assert.equal(iz.satirlar.length, 2, iz.ham);
    for (const s of iz.satirlar) assert.equal("yurutucu" in s, false, `güvenilmez istemci adı kayda girdi: ${JSON.stringify(s)}`);
    // Çok kısa bir kullanıcı ya da makine adı sıradan metinde de geçer; ölçüm dört karakterden başlar.
    for (const parca of [kok, realpathSync(kok), tmpdir(), userInfo().username, hostname()].filter((p) => p.length >= 4)) {
      assert.ok(!iz.ham.includes(parca), `koşum izi kişisel ya da makineye özgü bir değer taşıyor: ${parca}`);
    }
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test("HST-MTR-A04 ③: iz varsayılan olarak kapalıdır, açıkça kapatılabilir ve başarısız çağrı iz bırakmaz", { timeout: 300_000 }, () => {
  const kapaliOrtamlar: Array<Record<string, string>> = [{}, { SARMAL_YURUTUCU_IZI: "0" }, { SARMAL_YURUTUCU_IZI: "kapali" }];
  for (const ortam of kapaliOrtamlar) {
    const kok = fiksturKur();
    try {
      const sonuclar = yurutucuOturumu(kok, IZ_TEMASLARI(kok), ortam);
      for (const s of sonuclar) assert.equal(s.isError, false, s.metin);
      assert.equal(existsSync(join(kok, ".sarmal")), false, `iz kapalıyken yazıldı (${JSON.stringify(ortam)})`);
    } finally {
      rmSync(kok, { recursive: true, force: true });
    }
  }
  const kok = fiksturKur();
  try {
    const sonuclar = yurutucuOturumu(kok, [
      { name: "sef", arguments: { dizin: kok, adim: "ADM-YOK" } },
      { name: "durum-guncelle", arguments: { dizin: kok, kod: "ADM-MCP6-A", durum: "bitti" } },
    ], { SARMAL_YURUTUCU_IZI: "1" });
    for (const s of sonuclar) assert.equal(s.isError, true, s.metin);
    assert.equal(existsSync(join(kok, ".sarmal")), false, "başarısız temas koşum izine satır yazdı");
  } finally {
    rmSync(kok, { recursive: true, force: true });
  }
});

test("HST-MTR-A04 ④: iz açıkken sef salt okunur ilan edilmez; kapalıyken beyan değişmez", () => {
  const sefBeyani = (ortam: Record<string, string>): Record<string, unknown> | undefined => {
    const env: Record<string, string | undefined> = { ...process.env };
    delete env.SARMAL_YURUTUCU_IZI;
    const ham = execFileSync(process.execPath, [MCP], {
      input: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) + "\n",
      encoding: "utf8", timeout: 30_000, env: { ...env, ...ortam },
    });
    const araclar = (JSON.parse(ham.trim()) as { result: { tools: Array<{ name: string; annotations?: Record<string, unknown> }> } }).result.tools;
    return araclar.find((a) => a.name === "sef")?.annotations;
  };
  const kapali = sefBeyani({});
  assert.equal(kapali?.readOnlyHint, true, "iz kapalıyken sef salt okunur kalmalı");
  assert.equal(kapali?.destructiveHint, undefined);
  const acik = sefBeyani({ SARMAL_YURUTUCU_IZI: "1" });
  assert.equal(acik?.readOnlyHint, false, "iz açıkken sef koşum izine yazar; salt okunur beyanı yalan olur");
  assert.equal(acik?.destructiveHint, false, "iz satırı yalnız eklenir; yıkıcı değildir");
});
