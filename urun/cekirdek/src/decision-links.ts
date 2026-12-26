// ═══════════════════════════════════════════════════════════════════════════
// decision-links.ts — bir kararı hangi düğüm uyguluyor / which node applies a decision (IKD-DIL-A08)
//
//   Bağ, denetlenen klasördeki BÜTÜN projelerden toplanır ve ORK-4 ile çözülür:
//   `PRJ-A::KRR-X` yalnız PRJ-A'nın kararıdır; niteliksiz kod kaynağın kendi
//   projesinin ya da köksüz bir dosyanın kararıdır. Klasörün dışı taranmaz.
//   Links are collected from ALL projects in the audited folder: `PRJ-A::KRR-X`
//   means the decision of PRJ-A only; a bare code means the decision of the own
//   project or of a file without a root. Nothing outside the folder is read.
// ═══════════════════════════════════════════════════════════════════════════

import { adAlaniAyir, projeKapsamlari, sahipProjeKapsami } from "./kimlik.ts";
import type { Deger, Dugum, Program } from "./sozdizim.ts";

/** Kararı hedefleyen kenarlar (ORK-1.2 ters bağ). / The edges that may point at a decision. */
const LINK_FIELDS: ReadonlySet<string> = new Set(["dayanak", "uygular", "referans"]);

/** Bir projenin kararı; köksüz dosyada proje boştur. / A decision of one project; the project is empty for a file without a root. */
const decisionKey = (project: string | undefined, code: string): string => `${project ?? ""}\u0000${code}`;

export interface Decision {
  file: string;
  code: string;
  node: Dugum;
  key: string;
  /** Kilitli ve uygulanması gereken karar. / Locked, and declared as still to be implemented. */
  required: boolean;
}

export interface DecisionScan {
  decisions: Decision[];
  links: Array<{ project: string | undefined; target: string }>;
}

/**
 * Kararları ve onlara giden bağları toplar. Karar DIŞINDAKİ her düğüm türü sayılır (halef zinciri uygulama bağı
 * değildir); adlı yazılan Kural ve bir değerin içine gömülü düğüm de gezilir (BKM-BUG-A12).
 * Collects decisions and the links to them. Every node except a decision counts; a named rule and a node inside a
 * value are visited too.
 */
export function scanDecisions(programs: ReadonlyMap<string, Program>): DecisionScan {
  const decisions: Decision[] = [], links: DecisionScan["links"] = [];
  const scopes = projeKapsamlari(programs);
  for (const [file, program] of programs) {
    const project = sahipProjeKapsami(file, scopes)?.kod;
    const visit = (node: Dugum): void => {
      const fields = [...node.parametreler, ...node.ozellikler];
      const read = (name: string): string | undefined => fields.find((p) => p.ad === name)?.deger.metin;
      if (node.tur === "widget" && node.ad === "Karar") {
        const code = read("kod");
        if (code) decisions.push({ file, code, node, key: decisionKey(project, code), required: read("durum") === "kilitli" && read("uygulama") === "gerekli" });
      } else {
        const collect = (value: Deger): void => {
          if (value.tur === "liste") value.ogeler?.forEach(collect);
          else if (value.metin) links.push({ project, target: value.metin });
        };
        for (const p of fields) if (LINK_FIELDS.has(p.ad)) collect(p.deger);
      }
      node.cocuklar.forEach(visit);
      const inside = (value: Deger): void => {
        if (value.tur === "widget" && value.dugum) visit(value.dugum);
        value.ogeler?.forEach(inside);
        value.ciftler?.forEach((c) => inside(c.deger));
      };
      for (const p of fields) inside(p.deger);
    };
    program.bildirimler.forEach(visit);
  }
  return { decisions, links };
}

/** En az bir bağ alan kararlar; anahtar proje ile koddur. / The decisions with at least one link, keyed by project and code. */
export type LinkedDecisions = ReadonlySet<string>;

export function resolveLinks({ decisions, links }: DecisionScan): LinkedDecisions {
  const declared = new Map<string, Set<string>>(), linked = new Set<string>();   // kod → anahtarlar / code → keys
  for (const { code, key } of decisions) declared.set(code, (declared.get(code) ?? new Set()).add(key));
  for (const { project, target } of links) {
    const { adAlani, yerel } = adAlaniAyir(target);
    if (adAlani !== undefined) { linked.add(decisionKey(adAlani, yerel)); continue; }
    const keys = declared.get(target);
    if (!keys) continue;
    if (project === undefined) { for (const key of keys) linked.add(key); continue; }   // köksüz kaynak sınır çizmez / a source without a root draws no border
    const own = [decisionKey(project, target), decisionKey(undefined, target)].find((key) => keys.has(key));
    if (own) linked.add(own);
  }
  return linked;
}

/** Bütün klasörün bağlanmış kararları; kök devri bunu her projenin koşumuna geçirir. / Linked decisions of the whole folder, handed to the run of each project. */
export function linkedDecisions(programs: ReadonlyMap<string, Program>): LinkedDecisions {
  return resolveLinks(scanDecisions(programs));
}
