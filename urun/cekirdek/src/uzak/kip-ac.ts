// ═══════════════════════════════════════════════════════════════════════════
// uzak/kip-ac.ts — uzak kipi modül yüklenirken açan yan etkili modül
//
//   ES modülleri içe alma sırasıyla değerlendirilir. worker.ts bu modülü
//   mcp.ts'ten ÖNCE içe alır; böylece mcp.ts değerlendirilirken uzak kip
//   zaten açıktır ve stdio döngüsü kurulmaz. Başka bir iş yapmaz.
// ═══════════════════════════════════════════════════════════════════════════

import { uzakKipiAc } from "./kip.ts";

uzakKipiAc();
