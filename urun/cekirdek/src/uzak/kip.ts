// ═══════════════════════════════════════════════════════════════════════════
// uzak/kip.ts — uzak kip bayrağı (Cloudflare Workers üzerindeki MCP yüzü)
//
//   mcp.ts yerel kipte stdio döngüsünü kendiliğinden başlatır. Uzak sunucu aynı
//   modülü içe aldığında bu döngü kurulmamalıdır; çünkü orada stdin yoktur ve
//   istekler HTTP gövdesiyle gelir. Bayrak, worker modülü yüklenirken açılır ve
//   mcp.ts yalnız bu bayrak kapalıyken stdio döngüsünü kurar.
// ═══════════════════════════════════════════════════════════════════════════

const UZAK_KIP_ANAHTARI = "__SARMAL_UZAK_KIP__";

/** Uzak kipi açar; worker modülü yüklenirken bir kez çağrılır. */
export function uzakKipiAc(): void {
  (globalThis as Record<string, unknown>)[UZAK_KIP_ANAHTARI] = true;
}

/** Süreç uzak sunucunun içinde mi çalışıyor? Yerel kipte her zaman yanlıştır. */
export function uzakKipMi(): boolean {
  return (globalThis as Record<string, unknown>)[UZAK_KIP_ANAHTARI] === true;
}
