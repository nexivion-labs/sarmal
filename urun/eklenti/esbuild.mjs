// esbuild.mjs — Sarmal eklentisini tek CJS dosyasına paketler.
// Çekirdeği (../cekirdek/src/*.ts) doğrudan bundle'lar; "vscode" dış bırakılır.
import * as esbuild from "esbuild";

const production = process.argv.includes("--production");
const watch = process.argv.includes("--watch");

const shared = {
  bundle: true,
  format: "cjs",
  platform: "node",
  target: "node18",
  sourcemap: !production,
  minify: production,
  logLevel: "info",
};

const contexts = await Promise.all([
  esbuild.context({ ...shared, entryPoints: ["src/eklenti.ts"], outfile: "dist/eklenti.js", external: ["vscode"] }),
  // Git süzgeci ayrı bir programdır: kopyanın .git klasöründe VS Code olmadan çalışır; harita dosyası oraya taşınmaz.
  // The git filter is a program of its own: it runs in the .git folder of a clone without VS Code; no source map goes there.
  esbuild.context({ ...shared, entryPoints: ["src/git-filter-program.ts"], outfile: "dist/git-filter-program.js", sourcemap: false, define: { SARMAL_FILTER_PROGRAM: "true" } }),
]);

if (watch) {
  await Promise.all(contexts.map((c) => c.watch()));
  console.log("👀 izleniyor…");
} else {
  await Promise.all(contexts.map((c) => c.rebuild()));
  await Promise.all(contexts.map((c) => c.dispose()));
  console.log("✅ dist/eklenti.js ve dist/git-filter-program.js paketlendi.");
}
