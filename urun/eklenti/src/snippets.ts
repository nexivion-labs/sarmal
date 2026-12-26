// ═══════════════════════════════════════════════════════════════════════════
// snippets.ts — iki dilde kalıplar / snippets in both languages
//
//   Kalıplar package.json bildirimindeydi; bildirilen kalıp dosyanın diline
//   uyamadığı için tamamlama sağlayıcısına taşındı. Türkçe gövdeler ve açıklamalar
//   eskisinin aynısıdır. Adlar sözlükten, örnek metin elle yazılır.
//   Snippets were contributed in package.json. A contributed snippet cannot follow
//   the language of the file, so they are completion items now. The Turkish bodies
//   and descriptions are unchanged.
// ═══════════════════════════════════════════════════════════════════════════

import type { Lang } from "../../cekirdek/src/vocabulary.ts";

export interface Snippet { readonly prefix: string; readonly body: string; readonly description: Readonly<Record<Lang, string>> }

const BLOCK = { tr: "Blok — frontend+backend adımlarını kavuşturan birim (gövde 🪵)", en: "Block with a name and a body" };
const PHASE = { tr: "Faz — aşama (ana dal 🌿)", en: "Phase with a name and a body" };
const LAYER = { tr: "Katman (ufak dal 🍃)", en: "Layer with a name and a body" };
const STEP = { tr: "Adım — en küçük iş birimi (yaprak 🍂; bağlam-konisi)", en: "Step with its links and output" };
const DECISION = { tr: "Karar — ilgili adımların bağlam-konisine girer", en: "Decision that feeds steps" };
const CALL = { tr: "Çağırma (DIL-1.4) — kod-tabanlı içe-aktarma", en: "Bring in a node by its id" };
const TYPE = { tr: "Kullanıcı-tanımlı tip (TIP-1)", en: "A type of your own" };

export const SNIPPETS: Readonly<Record<Lang, readonly Snippet[]>> = {
  tr: [
    { prefix: "blok", description: BLOCK, body: 'Blok( kod: ${1:BLK-X}, ad: "${2:ad}", ne: "${3:...}" ) {\n\t$0\n}' },
    { prefix: "faz", description: PHASE, body: 'Faz( kod: ${1:FAZ-X}, ad: "${2:ad}" ) {\n\t$0\n}' },
    { prefix: "katman", description: LAYER, body: 'Katman( kod: ${1:KAT-X}, ad: "${2:ad}" ) {\n\t$0\n}' },
    { prefix: "adım", description: STEP, body: 'Adım(\n\tkod:      ${1:ADM-X},\n\tad:       "${2:ad}",\n\tbağımlı:  ${3:TEKNOLOJI},\n\türetir:   ${4:URUN-KOD},\n\treferans: ${5:KARAR-KOD},\n)$0' },
    { prefix: "karar", description: DECISION, body: 'Karar(\n\tkod:    ${1:KRR-X},\n\tad:     "${2:ad}",\n\tne:     "${3:...}",\n\tbesler: [ ${4:ADM-X} ],\n)$0' },
    { prefix: "çağır", description: CALL, body: "çağır ${1:KOD}$0" },
    { prefix: "tip", description: TYPE, body: 'Tip ${1:AdıTip}( aile: ${2:yuzey}, içerir: [ ${3:Metin} ], renk: "${4:#14B8A6}" ) {\n\tne: "${5:...}",\n}$0' },
  ],
  en: [
    { prefix: "block", description: BLOCK, body: 'Block( id: ${1:BLK-X}, name: "${2:name}", what: "${3:...}" ) {\n\t$0\n}' },
    { prefix: "phase", description: PHASE, body: 'Phase( id: ${1:PHS-X}, name: "${2:name}" ) {\n\t$0\n}' },
    { prefix: "layer", description: LAYER, body: 'Layer( id: ${1:LYR-X}, name: "${2:name}" ) {\n\t$0\n}' },
    { prefix: "step", description: STEP, body: 'Step(\n\tid:         ${1:STP-X},\n\tname:       "${2:name}",\n\tdependsOn:  ${3:TECHNOLOGY},\n\tproduces:   ${4:PRODUCT-ID},\n\treferences: ${5:DECISION-ID},\n)$0' },
    { prefix: "decision", description: DECISION, body: 'Decision(\n\tid:    ${1:DEC-X},\n\tname:  "${2:name}",\n\twhat:  "${3:...}",\n\tfeeds: [ ${4:STP-X} ],\n)$0' },
    { prefix: "call", description: CALL, body: "call ${1:ID}$0" },
    { prefix: "type", description: TYPE, body: 'Type ${1:TypeName}( family: ${2:surface}, contains: [ ${3:Text} ], color: "${4:#14B8A6}" ) {\n\twhat: "${5:...}",\n}$0' },
  ],
};
