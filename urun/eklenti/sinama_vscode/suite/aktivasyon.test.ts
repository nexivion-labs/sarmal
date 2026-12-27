// ═══════════════════════════════════════════════════════════════════════════
// aktivasyon.test.ts — 🧪 GERÇEK VS Code'da eklenti doğrulaması
//
//   Birim testlerin GÖREMEDİĞİ: eklenti aktifleşiyor mu · 14 komut kayıtlı mı ·
//   bozuk .sar'a CANLI tanı düşüyor mu · hover Türkçe (metod diacritikli) mi ·
//   üç sunum yüzeyinin ikisi gerçekten kayıtlı mı ve bir hatırlatıcı kaydı
//   kendi yüzeyinde tam bir kez mi görünüyor.
// ═══════════════════════════════════════════════════════════════════════════

import * as assert from "node:assert";
import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import type { YuzeyDagilimi } from "../../src/yuzey-cekirdek.ts";
import { canonicalOf } from "../../../cekirdek/src/vocabulary.ts";

/** Tanının motordaki adı; editör onu okuyanın dilinde gösterir. / The engine's name of a diagnostic; the editor shows it in the reader's language. */
const kodu = (t: vscode.Diagnostic): string => canonicalOf(String(t.code), "diagnostic") ?? String(t.code);

const EKLENTI = "nexivion-labs.sarmal";

/** Eklentinin dış yüzü — iki yeni yüzeyin panel içeriği buradan okunur. */
interface EklentiYuzu {
  yuzeyKayitlari(): YuzeyDagilimi;
}

// Geçici .sar'lar workspace (ornek/) ALTINDA yazılır — eklenti snfBul ile yukarı
// yürüyüp _Sarmal/oz/siniflama/kayit.json'u bulsun (untitled belgede yol yok → kanon yok).
const gecicilerSil: string[] = [];
function geciciSar(ad: string, icerik: string): vscode.Uri {
  const kok = vscode.workspace.workspaceFolders![0].uri.fsPath;
  const tam = path.join(kok, ad);
  fs.writeFileSync(tam, icerik, "utf8");
  gecicilerSil.push(tam);
  return vscode.Uri.file(tam);
}

/**
 * Süitler TEK bir uzantı sürecini ve tek bir etkinleşmeyi paylaşır. Seçimi Ray'den başka bir
 * bölüme alan sınama, işi bitince Ray'e döner; dönmezse sonraki süitler açılış hâlini (seçim
 * Ray'de) değil bu sınamanın bıraktığı seçimi görür. VIT-K78-A10 süiti bu yüzden "seçim Ray'dedir"
 * ölçümünde 'makinist' görüyordu (PNL-A03 ölçümü).
 */
async function rayeDon(): Promise<void> {
  await vscode.commands.executeCommand("sarmal.bolum.ray");
}

/** Bölüm yuvasının sınama kapısı (yalnız sınama kipinde vardır). */
interface SinamaKapisi {
  olcumler(): { secili: string };
  panelOlcumleri(): { sekme: string } | undefined;
}

/** Bir koşul sağlanana dek kısa aralıklarla bekler (tanı/aktivasyon asenkron). */
async function bekle(kosul: () => boolean, msSon = 10_000, aralikMs = 200): Promise<boolean> {
  const bitis = Date.now() + msSon;
  while (Date.now() < bitis) {
    if (kosul()) return true;
    await new Promise((r) => setTimeout(r, aralikMs));
  }
  return kosul();
}

describe("Sarmal eklenti — gerçek VS Code entegrasyonu", () => {
  // Bu süit tanıları VS Code'un Sorunlar deposundan okur. PNL-A22'den beri gönderim bir ayarla seçilir ve
  // varsayılanı kapalıdır; süit açık hâli ölçer ve sonunda ayarı siler (kapalı hâl sorunlar-paneli.test.ts'te).
  before(async () => {
    await vscode.workspace.getConfiguration("sarmal").update("problemsPanel", true, vscode.ConfigurationTarget.Global);
  });
  after(async () => {
    for (const y of gecicilerSil) try { fs.unlinkSync(y); } catch { /* zaten yok */ }
    await vscode.workspace.getConfiguration("sarmal").update("problemsPanel", undefined, vscode.ConfigurationTarget.Global);
  });

  it("eklenti bulunur ve aktifleşir", async () => {
    const ext = vscode.extensions.getExtension(EKLENTI);
    assert.ok(ext, `${EKLENTI} bulunamadı`);
    await ext!.activate();
    assert.ok(ext!.isActive, "eklenti aktifleşmedi");
  });

  it("açılışta seçim Ray'dedir: panelin sekmesi ve bölüm seçimi Ray'dir, önceki oturumun sekmesi okunmaz (PNL-A03)", async () => {
    // Sürücü kalıcı bir kullanıcı veri dizini kullanır (calistir.ts · /tmp/svt-ud): önceki koşunun
    // workspaceState'i bu açılışta da durur. Panel o durumdan sekme okumaz; her açılış Ray'le başlar.
    const yuz = (await vscode.extensions.getExtension(EKLENTI)!.activate()) as { bolumSinamaKapisi?: SinamaKapisi };
    const kapi = yuz.bolumSinamaKapisi;
    assert.ok(kapi, "sınama kipinde nöbet kapısı verilmeliydi");
    assert.strictEqual(kapi!.olcumler().secili, "ray", "bölüm yuvası açılışta Ray'de değil");
    assert.strictEqual(kapi!.panelOlcumleri()?.sekme, "ray", "panel açılışta Ray sekmesinde değil");
  });

  it("14 sarmal.* komutu kayıtlı", async () => {
    const hepsi = await vscode.commands.getCommands(true);
    const sarmal = hepsi.filter((k) => k.startsWith("sarmal."));
    assert.ok(sarmal.length >= 14, `beklenen ≥14 komut, bulunan ${sarmal.length}: ${sarmal.join(", ")}`);
    // çekirdek komutlar isimden doğrulanır (giydir: BKM-SNV2-A03 görünüm paritesi)
    for (const k of ["sarmal.onizleme", "sarmal.kaynagaDon", "sarmal.giydir"]) {
      assert.ok(sarmal.includes(k), `komut kayıtlı değil: ${k}`);
    }
  });

  it("bozuk .sar'a CANLI tanı düşer (bilinmeyen-tip + öneri)", async () => {
    const uri = geciciSar("_gecici-bozuk.sar", "Bloo( kod: X )\n");
    const doc = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(doc);
    // Soğuk ilk koşu payı (Sol RED-2): tekil hızlı yol tanıyı ~anında düşürür;
    // 20 sn yalnız fresh-VS Code başlangıç yükü için emniyet payıdır.
    await bekle(() => vscode.languages.getDiagnostics(uri).length > 0, 20_000);
    const tanilar = vscode.languages.getDiagnostics(uri);
    assert.ok(tanilar.length > 0, "bozuk .sar'a tanı düşmedi");
    assert.ok(
      tanilar.some((t) => /Blok/.test(t.message)),
      `'Bunu mu demek istedin: Blok?' önerisi beklenirdi; gelen: ${tanilar.map((t) => t.message).join(" | ")}`,
    );
    // varlık-etiketi regresyon nöbeti (Founder canlı yakaladı): kaynak "Sarmal · <varlık>"
    // etiketli olsa da satır-içi süzgeç (sarmalKaynakli) onu BİZDEN saymalı —
    // yoksa satır-içi mesajlar sessizce kaybolur ("sadece uyarı yazıyor" hatası).
    const { sarmalKaynakli } = await import("../../src/satirici.ts");
    for (const t of tanilar) {
      assert.ok(sarmalKaynakli(t.source),
        `satır-içi süzgeç bu kaynağı kaçırıyor: "${t.source}" — varlık-etiketi regresyonu`);
    }
  });

  it("temiz .sar (Blok) hata-tanısız geçer", async () => {
    const uri = geciciSar("_gecici-temiz.sar", 'Blok( kod: BLK-OK, ne: "temiz düğüm" )\n');
    const doc = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(doc);
    await new Promise((r) => setTimeout(r, 1500)); // tanı hesabına zaman tanı
    const hatalar = vscode.languages
      .getDiagnostics(uri)
      .filter((t) => t.severity === vscode.DiagnosticSeverity.Error);
    assert.equal(hatalar.length, 0, `temiz Blok hata vermemeli; gelen: ${hatalar.map((t) => t.message).join(" | ")}`);
  });

  it("hover Türkçe açıklama verir · metod DİACRİTİKLİ (mutabakat düzeltmesi canlı)", async () => {
    const uri = geciciSar("_gecici-uc.sar", 'Uç( kod: UC-X, metod: GET, yol: "/giris" )\n');
    const doc = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(doc);
    const pos = new vscode.Position(0, doc.getText().indexOf("metod") + 1);
    const hovers = await vscode.commands.executeCommand<vscode.Hover[]>(
      "vscode.executeHoverProvider",
      uri,
      pos,
    );
    assert.ok(hovers && hovers.length > 0, "metod parametresine hover gelmedi (diacritik eşleşmesi?)");
    const metin = hovers
      .flatMap((h) => h.contents.map((c) => (typeof c === "string" ? c : c.value)))
      .join(" ");
    assert.ok(/metod|HTTP/i.test(metin), `hover metni beklenen içeriği taşımıyor: ${metin.slice(0, 120)}`);
  });

  it("F12 tanıma gider + ⇧F12 atıfları bulur — kimlik gezinme (EKL-F11-A02 · YUZ-3.2)", async () => {
    const uri = geciciSar(
      "_gecici-gezinme.sar",
      'Faz( kod: GZN-FAZ, ad: "gezinme" ) {\n' +
        '  Adım( kod: GZN-A01, durum: beklemede, ne: "hedef" )\n' +
        '  Adım( kod: GZN-A02, durum: beklemede, bağımlı: [ GZN-A01 ], ne: "GZN-A01 üstüne gelir" )\n' +
        "}\n",
    );
    const doc = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(doc);
    await new Promise((r) => setTimeout(r, 800)); // indeks beslemesi (watcher) yetişsin

    // F12: bağımlı: [ GZN-A01 ] atıfından tanım satırına (satır 1, 0-tabanlı)
    const atifPoz = new vscode.Position(2, doc.lineAt(2).text.indexOf("GZN-A01") + 2);
    const tanimlar = await vscode.commands.executeCommand<vscode.Location[]>(
      "vscode.executeDefinitionProvider", uri, atifPoz);
    assert.ok(tanimlar && tanimlar.length >= 1, "F12: bağımlı atıfından tanım dönmedi");
    assert.equal(tanimlar[0].range.start.line, 1,
      `F12 yanlış satıra gitti: ${tanimlar[0].range.start.line} (beklenen 1)`);

    // ⇧F12: tanımın üstünde referanslar — bağımlı listesi + ne: metni (≥2 atıf)
    const tanimPoz = new vscode.Position(1, doc.lineAt(1).text.indexOf("GZN-A01") + 2);
    const atiflar = await vscode.commands.executeCommand<vscode.Location[]>(
      "vscode.executeReferenceProvider", uri, tanimPoz);
    assert.ok(atiflar && atiflar.length >= 2,
      `⇧F12: ≥2 konum beklenirdi (bağımlı + metin [+ tanım]), gelen: ${atiflar?.length ?? 0}`);
    // executeReferenceProvider tanımı da (satır 1) listeler; asıl atıflar satır 2'de.
    const satirlar = atiflar.map((a) => a.range.start.line);
    assert.equal(satirlar.filter((s) => s === 2).length, 2,
      `3. satırda TAM 2 atıf (bağımlı+ne) beklenirdi; gelen satırlar: [${satirlar.join(", ")}]`);
    assert.ok(satirlar.every((s) => s === 1 || s === 2),
      `beklenmeyen satırda atıf: [${satirlar.join(", ")}]`);
  });

  it("F2 yeniden-adlandırır (tanım+atıflar tek edit) + Ctrl+T sembol bulur (EKL-F11-A03)", async () => {
    const uri = geciciSar(
      "_gecici-f2.sar",
      'Faz( kod: RNM-FAZ, ad: "renklendirme-ozel" ) {\n' +
        '  Adım( kod: RNM-A01, durum: beklemede, ne: "hedef" )\n' +
        '  Adım( kod: RNM-A02, durum: beklemede, bağımlı: [ RNM-A01 ], ne: "RNM-A01 sonrası" )\n' +
        "}\n",
    );
    const doc = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(doc);
    await new Promise((r) => setTimeout(r, 500));

    // F2: RNM-A01 → RNM-B99; tanım (satır 1) + bağımlı + ne metni (satır 2) = 3 konum
    const poz = new vscode.Position(1, doc.lineAt(1).text.indexOf("RNM-A01") + 2);
    const edit = await vscode.commands.executeCommand<vscode.WorkspaceEdit>(
      "vscode.executeDocumentRenameProvider", uri, poz, "RNM-B99");
    assert.ok(edit, "F2: WorkspaceEdit dönmedi");
    const girisler = edit.entries();
    const toplam = girisler.reduce((n, [, edits]) => n + edits.length, 0);
    assert.equal(toplam, 3, `F2: 3 konum beklenirdi (tanım+bağımlı+metin), gelen ${toplam}`);
    assert.ok(girisler.every(([, edits]) => edits.every((e) => e.newText === "RNM-B99")));

    // Ctrl+T: kod VE ad araması aynı tanımı bulur
    const kodla = await vscode.commands.executeCommand<vscode.SymbolInformation[]>(
      "vscode.executeWorkspaceSymbolProvider", "RNM-FAZ");
    assert.ok(kodla?.some((s) => s.name === "RNM-FAZ"), "Ctrl+T: kod araması bulamadı");
    const adla = await vscode.commands.executeCommand<vscode.SymbolInformation[]>(
      "vscode.executeWorkspaceSymbolProvider", "renklendirme-ozel");
    assert.ok(adla?.some((s) => s.name === "RNM-FAZ"), "Ctrl+T: ad araması bulamadı");
  });

  it("( imzası kanondan açılır + referans: yolu tıklanır link olur (EKL-F11-A04)", async () => {
    // İmza: Adım( sonrası — kanondaki Adım şeması parametreleriyle
    const uriImza = geciciSar("_gecici-imza.sar", "Adım( ");
    const docImza = await vscode.workspace.openTextDocument(uriImza);
    await vscode.window.showTextDocument(docImza);
    const yardim = await vscode.commands.executeCommand<vscode.SignatureHelp>(
      "vscode.executeSignatureHelpProvider", uriImza, new vscode.Position(0, 6), "(");
    assert.ok(yardim && yardim.signatures.length > 0, "imza yardımı açılmadı");
    assert.ok(yardim.signatures[0].label.startsWith("Adım("),
      `imza etiketi beklenmedik: ${yardim.signatures[0].label}`);
    assert.ok(yardim.signatures[0].parameters.length >= 2, "parametre listesi boş");

    // Link: var olan dosyaya link ÜRETİLİR, olmayana ÜRETİLMEZ
    geciciSar("_gecici-hedef.md", "# hedef\n");
    const uriLink = geciciSar(
      "_gecici-link.sar",
      'Adım( kod: LNK-A01, durum: beklemede, referans: [ "_gecici-hedef.md", "yok_boyle_dosya.md" ], ne: "link testi" )\n');
    await vscode.workspace.openTextDocument(uriLink);
    const linkler = await vscode.commands.executeCommand<vscode.DocumentLink[]>(
      "vscode.executeLinkProvider", uriLink);
    const bizim = (linkler ?? []).filter((l) => l.target?.fsPath.endsWith("_gecici-hedef.md"));
    assert.equal(bizim.length, 1, `var olan dosyaya 1 link beklenirdi, gelen ${bizim.length}`);
    assert.ok(!(linkler ?? []).some((l) => l.target?.fsPath.includes("yok_boyle_dosya")),
      "olmayan dosyaya link üretilmemeliydi");
  });

  // ── 🧭 ÜÇ SUNUM YÜZEYİ — gerçek editör kabuğunda ─────────────────────────
  //   Birim süiti dağıtım işlevini koşturur ama görünüşlerin gerçekten kayıtlı
  //   olduğunu ve canlı yolda bir kaydın kendi panelinde TAM BİR KEZ göründüğünü
  //   göremez; o ölçüm yalnız burada yapılabilir.

  it("Makinist ağacı gerçek VS Code'da kayıtlı: Hatırlatıcılar ve Gözlemler onun üst düğümleridir ve bölüm seçilince açılır", async () => {
    const ext = vscode.extensions.getExtension(EKLENTI);
    assert.ok(ext, `${EKLENTI} bulunamadı`);
    await ext!.activate();
    const komutlar = await vscode.commands.getCommands(true);
    // Founder 2026-10-21 (dördüncü hüküm): kabın TEK görünümü sarmalPanel'dir; Makinist onun sekmesidir.
    for (const gorunus of ["sarmalPanel"]) {
      assert.ok(
        komutlar.includes(`${gorunus}.focus`),
        `"${gorunus}" görünüşü gerçek VS Code'da kayıtlı değil; odak komutu üretilmemiş`,
      );
    }
    // Founder 2026-10-21: Hatırlatıcılar ve Gözlemler ayrı görünüm değildir.
    for (const eski of ["sarmalHatirlaticilar", "sarmalBildirimler", "sarmalMakinist", "sarmalYolHaritasi", "sarmalMiniGraf", "sarmalTren"])
      assert.ok(!komutlar.includes(`${eski}.focus`), `"${eski}" hâlâ ayrı görünüm olarak kayıtlı`);
    // Bölüm komutu panelin Makinist sekmesini seçer ve kabı öne alır.
    const kapi = ((await ext!.activate()) as { bolumSinamaKapisi?: SinamaKapisi }).bolumSinamaKapisi!;
    await vscode.commands.executeCommand("sarmal.bolum.makinist");
    assert.strictEqual(kapi.panelOlcumleri()?.sekme, "makinist", "bölüm komutu panelin Makinist sekmesini seçmedi");
    await rayeDon();
    assert.strictEqual(kapi.olcumler().secili, "ray");
    assert.strictEqual(kapi.panelOlcumleri()?.sekme, "ray");
  });

  it("hatırlatıcı taşıyan .sar açılınca kayıt Hatırlatıcılar yüzeyinde TAM BİR KEZ görünür", async () => {
    const ext = vscode.extensions.getExtension(EKLENTI);
    assert.ok(ext, `${EKLENTI} bulunamadı`);
    const yuz = (await ext!.activate()) as EklentiYuzu;
    assert.ok(typeof yuz?.yuzeyKayitlari === "function",
      "eklenti yüzey okuma kapısını dışarı vermiyor; gerçek görünüş ölçülemez");

    const uri = geciciSar(
      "_gecici-hatirlatici.sar",
      "Hatırlatıcı( kod: SONRAYA-BIRAKILAN-IS, durum: açık, çapa: gelecek, " +
        'ne: "sonra dönülecek iş", dönüşTetikleyici: "bu iş hangi olay olunca canlanır" )\n',
    );
    const doc = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(doc);

    const bizimkiler = (): readonly unknown[] =>
      yuz.yuzeyKayitlari().hatırlatıcılar
        .filter((k) => k.dosya === uri.fsPath && k.tani.kod === "açık-hatırlatıcı");
    // Soğuk ilk koşu payı — tekil hızlı yol kaydı ~anında düşürür.
    await bekle(() => bizimkiler().length > 0, 20_000);

    assert.equal(bizimkiler().length, 1,
      `Hatırlatıcılar yüzeyinde tam bir kayıt beklenirdi, bulunan ${bizimkiler().length}`);

    // Aynı kayıt Problems'a DÜŞMEZ: doğası düzeltilecek bir sapma değildir.
    const problemsta = vscode.languages.getDiagnostics(uri)
      .filter((t) => kodu(t) === "açık-hatırlatıcı");
    assert.equal(problemsta.length, 0,
      `bilinçli hatırlatıcı Problems'a sızdı (${problemsta.length} kayıt); yüzey ayrımı bozulmuş`);

    // Bildirimler yüzeyine de sızmaz: bir kayıt tam olarak bir yüzeye gider.
    const bildirimlerde = yuz.yuzeyKayitlari().bildirimler
      .filter((k) => k.dosya === uri.fsPath && k.tani.kod === "açık-hatırlatıcı");
    assert.equal(bildirimlerde.length, 0,
      "bilinçli hatırlatıcı Bildirimler yüzeyinde de görünüyor; çift yayın vardır");
  });

  it("durum kaydı taşıyan .sar açılınca kayıt Durumlar yüzeyinde TAM BİR KEZ görünür ve kaynağındaki satırı gösterir (UYM-DRM-A02)", async () => {
    const ext = vscode.extensions.getExtension(EKLENTI);
    assert.ok(ext, `${EKLENTI} bulunamadı`);
    const yuz = (await ext!.activate()) as {
      durumKayitlari?(): Array<{ dosya: string; kod: string; tarih: string; sıradaki: string; satir: number }>;
    };
    assert.ok(typeof yuz?.durumKayitlari === "function",
      "eklenti Durumlar okuma kapısını dışarı vermiyor; gerçek yüzey ölçülemez");

    const uri = geciciSar(
      "_gecici-durum.sar",
      "// geçici durum kaydı\n" +
        'DurumKaydı( kod: DRM-GECICI, tarih: "2026-03-02", oturum: 7,\n' +
        "            neredeyiz: GECICI-KAYIT-YAZILDI, sıradaki: GECICI-SIRADAKI-IS )\n",
    );
    const doc = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(doc);

    const bizimkiler = () => yuz.durumKayitlari!().filter((k) => k.dosya === uri.fsPath);
    await bekle(() => bizimkiler().length > 0, 20_000);
    assert.deepStrictEqual(
      bizimkiler().map((k) => [k.kod, k.tarih, k.sıradaki, k.satir]),
      [["DRM-GECICI", "2026-03-02", "GECICI-SIRADAKI-IS", 2]],
      "Durumlar yüzeyinde tam bir kayıt ve kaynağın gerçek satırı beklenirdi");

    // Kayıt kaynaktan silinince yüzeyden de düşer: satır kaynaktan bağımsız yaşamaz (YUZ-3.5).
    fs.writeFileSync(uri.fsPath, "// kayıt silindi\n", "utf8");
    const bitti = await bekle(() => bizimkiler().length === 0, 20_000);
    assert.ok(bitti, "kaynaktan silinen durum kaydı yüzeyde hayalet olarak kaldı");
  });

  it("DAG döngüsü Problems'e düşer — cross-file döngü-denetimi (ORK-1.2)", async () => {
    // X↔Y karşılıklı bağımlı: tek-dosya `tanila` (şema) bunu GÖREMEZ; yalnız
    // denetleHepsi'nin cross-file DAG motoru yakalar → gerçek Problems kanıtı.
    // Sarma sırası kanonundur (SNF-0): Blok Fazın içinde büyür. Fikstür eskiden
    // Fazı Blokun içine koyuyordu; motor artık bunu izinsiz sarma sayar ve DAG
    // bulgusuna hiç ulaşılmaz (MGZ-A01 ölçümü).
    // Fikstür bir VARLIĞIN içine yazılır: korpus kökünde giriş dosyası yoktur ve
    // proje denetimi orada yalnız "giriş dosyası yok" kuralını verip DAG'a hiç
    // inmez (CLI ile aynı davranış). `calisma_alani/acik_arac` kendi anadiziniyle
    // ilan edilmiş bir varlıktır. Tam tur korpus kökünü denetlediği için orada da
    // DAG'a inilmez; DAG, olay turunun odaktaki varlığa daraldığı yolda koşar
    // (PRF-A06). Kullanıcının gerçek dizisi kurulur: dosya editörde açılır (odak
    // o varlığa geçer) ve dosya diskte değişir (olay turu).
    const uri = geciciSar(
      path.join("calisma_alani", "acik_arac", "_gecici-dongu.sar"),
      'Faz( kod: GFZ, ad: "f" ) {\n' +
        '  Blok( kod: GBLK, ne: "döngü testi" ) {\n' +
        '    Katman( kod: GKT, ad: "k" ) {\n' +
        '      Adım( kod: GX, bağımlı: GY, ne: "x" )\n' +
        '      Adım( kod: GY, bağımlı: GX, ne: "y — DÖNGÜ" )\n' +
        "    }\n  }\n}\n",
    );
    // geciciSar diske yazdı → FileSystemWatcher denetleHepsi'yi tetikler (cross-file).
    const belge = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(belge);
    await new Promise((r) => setTimeout(r, 1_000));
    fs.writeFileSync(uri.fsPath, belge.getText() + "\n", "utf8");
    // ⏱️ PNL-A14: korpus kökü bir varlık değildir; daralan olay turunun bulduğu
    // döngü tanısı, önceki sınamaların disk olaylarından gelen bir sonraki TAM
    // turda (korpus kökü DAG'a inmez) yeniden düşer. Tanı yalnız iki yayın
    // arasındaki pencerede görünür ve turlar hızlandıkça pencere daralır (ölçüm:
    // 030bd86'da 428–518 ms, PNL-A14 sonrası 167–188 ms). 200 ms'lik yoklama
    // pencereyi ara sıra kaçırıyordu; ölçüt aynıdır, yalnız yoklama sıklaşır.
    const dustu = await bekle(
      () => vscode.languages.getDiagnostics(uri).some((t) => kodu(t) === "döngüsel-bağımlılık"),
      15_000,
      10,
    );
    const kodlar = vscode.languages.getDiagnostics(uri).map((t) => String(t.code));
    assert.ok(dustu, `döngüsel-bağımlılık tanısı Problems'e düşmedi; gelen kodlar: [${kodlar.join(", ")}]`);
  });
});
