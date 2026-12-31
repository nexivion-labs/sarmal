// ═══════════════════════════════════════════════════════════════════════════
// panel-language-fixture.ts — İngilizce yazılmış küçük bir şirket / a small company written in English
//
//   Panellerin bastığı her türü, her durumu ve her kapalı değeri taşır; içerik de
//   İngilizcedir. Bu yüzden İngilizce panelde kalan her Türkçe sözcük bir sızıntıdır.
//   It carries every type, status and closed value the panels print, and its content is
//   English too. Any Turkish word left in an English panel is therefore a leak.
// ═══════════════════════════════════════════════════════════════════════════

import { translateText } from "../../cekirdek/src/translate-text.ts";

export type Files = Readonly<Record<string, string>>;

export const ROOT = "/example/company";
const OFFICE = `${ROOT}/offices/product/shop`;
export const PLAN = `${OFFICE}/work/plan/phase/1_foundation.sar`;

export const ENGLISH_COMPANY: Files = {
  [`${ROOT}/company_main.sar`]: `Workspace( id: WSP-CO, name: "Example Company" ) {
  Library( id: LIB-LAW, name: "Management", path: "management/", what: "Management", floor: 2 )
  Library( id: LIB-PRODUCT, name: "Product Office", path: "offices/product/", what: "Product office", floor: 1 ) {
    Library( id: LIB-SHOP, name: "Shop", path: "shop/", what: "Shop" )
    Library( id: LIB-CLIENTS, name: "Clients", path: "clients/", what: "Clients" ) {
      Library( id: LIB-CLIENT-A, name: "First client", path: "first/", what: "First client" )
    }
  }
  Library( id: LIB-OTHER, name: "Archive room", path: "other/", what: "Loose folders" )
}
`,
  [`${ROOT}/management/rules/rules_main.sar`]: `Project( id: PRJ-RULES, name: "Rules", mode: flexible ) {
  Library( id: LIB-R-LAW, path: "law/", what: "Law" )
}
`,
  [`${ROOT}/management/rules/law/constitution.sar`]: `Constitution( id: CON-ONE, name: "Company Constitution", what: "The first law" ) {
  Rule exactTotals( id: RUL-1, what: "Totals are exact" )
}
`,
  [`${ROOT}/management/rules/law/regulations.sar`]: `Mechanism( id: MEC-1, name: "Review" ) {
  Rule reviewEveryChange( id: RUL-2, authority: policy, scope: Step, layer: structural, what: "Every change is reviewed" )
}
Policy( id: POL-X, name: "Payments", what: "Payment policy" )
`,
  [`${ROOT}/management/rules/law/decisions.sar`]:
    [["locked", 1], ["locked", 2], ["proposed", 3], ["superseded", 4], ["archived", 5]].map(([status, n]) =>
      `Decision( id: DEC-${n}, decision: "accepted", rationale: "because", status: ${status}, what: "Decision number ${n}" )\n`).join(""),
  [`${ROOT}/management/rules/law/theme.sar`]: `Theme( id: THM-1, what: "Interface look" )\n`,
  [`${OFFICE}/shop_main.sar`]: `Project( id: PRJ-SHOP, name: "invoice shop", mode: strict )\n`,
  [`${ROOT}/offices/product/clients/first/first_main.sar`]: `Project( id: PRJ-FIRST, name: "First Client", mode: flexible )\n`,
  [`${OFFICE}/work/team.sar`]: `Rule stepNeedsReview( id: RUL-3, authority: constitution, scope: Step, layer: intent, what: "A Step needs a review" )
Rule everyoneCares( id: RUL-4, authority: preference, scope: global, what: "Everyone cares" )
Team( id: TEM-WEB, name: "Web team" )
Technology( id: TEC-NODE, name: "Node" )
Agent( id: AGT-LEAD, name: "Lead", kind: apex, access: L3, memory: shared, what: "Leads the work", manages: [ AGT-MAN ] )
Agent( id: AGT-MAN, name: "Manager One", kind: manager, access: L2, memory: shared, expertise: "planning", manages: [ AGT-DEV, AGT-AUD ], applies: [ CON-ONE ] ) {
  Skill( id: SKL-1, name: "Read a plan" )
  Memory( id: MEM-1, name: "Notes" )
}
Agent( id: AGT-DEV, name: "Developer", kind: specialist, access: L2, memory: shared, boundary: "Never touches payments" )
Agent( id: AGT-AUD, name: "Auditor", kind: specialist, access: L5, memory: isolated )
Task( id: TSK-1, implements: STP-2, assignee: [ AGT-DEV ] )
`,
  [PLAN]: `Phase( id: PHS-1, name: "first release", dueDate: "2026-07-31", what: "The first release" ) {
  Block( id: BLK-X, name: "checkout", what: "Checkout works" ) {
    Layer( id: LYR-1, name: "Screens", team: TEM-WEB, uses: TEC-NODE ) {
      Sublayer( id: SUB-1, name: "Payment screens", department: coding ) {
        Step( id: STP-1, name: "Draw the screen", status: done, what: "The screen is drawn", acceptance: [ "It opens" ],
          lastRun: Run( id: RUN-1, seal: VERIFIED, decision: accept, date: "2026-07-01", what: "Checked" ) )
        Step( id: STP-2, name: "Connect the API", status: in-progress, dependsOn: [ STP-1 ], what: "The API answers",
          task: "Connect it", acceptance: [ "It answers", "It is fast" ], boundary: "No design work", references: [ DEC-1 ], protected: [ STP-1 ],
          report: "Half done", patch: "Small fix", produces: [ COD-1 ] )
        Step( id: STP-3, name: "Test it", status: pending, dependsOn: [ STP-2 ], acceptance: [ "Tests pass" ] )
        Step( id: STP-4, name: "Measure it", status: unverified, acceptance: [ "Numbers exist" ] )
        Step( id: STP-5, name: "Ship it", status: blocked, acceptance: [ "It is live" ] )
      }
    }
  }
  Block( id: BLK-Y, name: "Loose block", unplanned: "waits for the client" ) {
    Step( id: STP-6, name: "Ask the client", status: pending, acceptance: [ "The client answers" ] )
  }
}
Code( id: COD-1, name: "Checkout code", file: "src/checkout.ts" )
Reminder( id: REM-1, status: open, what: "Look at the prices again", reminds: STP-1 )
`,
};

/** Aynı şirketin Türkçe yazımı. / The same company in the Turkish spelling. */
export const TURKISH_COMPANY: Files = Object.fromEntries(Object.entries(ENGLISH_COMPANY).map(([path, source]) => [path, translateText(source, "tr").text]));
