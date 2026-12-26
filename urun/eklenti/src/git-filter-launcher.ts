// ═══════════════════════════════════════════════════════════════════════════
// git-filter-launcher.ts — süzgeci başlatan kabuk betiği / the shell script that starts the filter
//
//   Git bu betiği çağırır; betik çalışan bir Node bulur ve programı onunla açar.
//   Node bulunamazsa ya da program silinmişse git ile konuşmayı kendisi yürütür:
//   depodan gelen dosya olduğu gibi yazılır, çalışma klasöründen gelen dosya ise
//   yalnız dokunulmamışsa kabul edilir. Böylece hiçbir içerik yitmez ve
//   yanlış dil sessizce bir işlemeye girmez.
//   Git calls this script; it finds a working Node and opens the program with it.
//   Without Node, or when the program is gone, the script answers git itself: a file
//   from the repository is written as it is, a file from the working folder is taken
//   only when it is untouched. So no content is lost and the wrong language
//   does not reach a commit in silence.
// ═══════════════════════════════════════════════════════════════════════════

const quote = (text: string): string => `'${text.replaceAll("'", `'\\''`)}'`;

const MESSAGE = {
  en: "Sarmal: the Git helper of this repository cannot run, so changed .sar files are not stored. Open the folder in VS Code with the Sarmal extension, or install Node.js, and try again. Your files are unchanged.",
  tr: "Sarmal: bu deponun Git yardımcısı çalışamıyor; bu yüzden değişen .sar dosyaları saklanmadı. Klasörü Sarmal eklentisi kurulu VS Code ile açın ya da Node.js kurup yeniden deneyin. Dosyalarınız olduğu gibi duruyor.",
} as const;

export function launcherScript(runtimes: readonly string[], language: "tr" | "en"): string {
  return `#!/bin/sh
# Written by the Sarmal extension for VS Code; removed together with the filter.
here=$(dirname "$0")
tree=$(git rev-parse --git-dir 2>/dev/null) || tree=$here/.. # the record of this working tree lives here
unset NODE_OPTIONS NODE_PATH
ELECTRON_RUN_AS_NODE=1; export ELECTRON_RUN_AS_NODE
if [ -f "$here/filter.js" ] && [ -f "$here/package.json" ] && [ -f "$here/settings.json" ]; then
  for node in ${runtimes.map(quote).join(" ") || "''"}; do # checked when the filter was installed
    [ -n "$node" ] && [ -x "$node" ] && exec "$node" "$here/filter.js" "$tree"
  done
  for node in "$(command -v node 2>/dev/null)" /opt/homebrew/bin/node /usr/local/bin/node /usr/bin/node; do
    if [ -n "$node" ] && [ -x "$node" ] && "$node" -e 'process.exit(parseInt(process.versions.node) >= 18 ? 0 : 1)' >/dev/null 2>&1 </dev/null; then
      exec "$node" "$here/filter.js" "$tree"
    fi
  done
fi

# No program: answer git without translating.
message=${quote(MESSAGE[language])}
work=$(mktemp -d "\${TMPDIR:-/tmp}/sarmal.XXXXXX") || exit 1
trap 'rm -rf "$work"' EXIT
LC_ALL=C; export LC_ALL
told=
read_packet() { # sets size; 0 is a flush packet
  head=$(dd bs=1 count=4 2>/dev/null)
  [ \${#head} -eq 4 ] || exit 0
  size=$((0x$head))
}
read_text() { read_packet; if [ "$size" -gt 4 ]; then text=$(dd bs=1 count=$((size - 4)) 2>/dev/null); else text=; fi; }
send() { printf '%04x%s\\n' $((\${#1} + 5)) "$1"; }
flush() { printf 0000; }
read_text; while [ "$size" -ne 0 ]; do read_text; done
send git-filter-server; send version=2; flush
read_text; while [ "$size" -ne 0 ]; do read_text; done
send capability=clean; send capability=smudge; flush
while :; do
  command=; path=
  read_text
  while [ "$size" -ne 0 ]; do
    case "$text" in command=*) command=\${text#command=} ;; pathname=*) path=\${text#pathname=} ;; esac
    read_text
  done
  : >"$work/content"
  read_packet
  while [ "$size" -ne 0 ]; do
    [ "$size" -gt 4 ] && dd bs=1 count=$((size - 4)) 2>/dev/null >>"$work/content"
    read_packet
  done
  if [ "$command" = clean ]; then
    stored=$(git rev-parse -q --verify ":$path" 2>/dev/null)
    mine=$(git hash-object --no-filters --stdin <"$work/content" 2>/dev/null)
    if [ -n "$stored" ] && [ -n "$mine" ] && grep -qxF "$stored $mine" "$here/pairs" 2>/dev/null; then
      git cat-file blob "$stored" >"$work/content" || exit 1 # an untouched translation: the stored bytes
    elif [ -z "$mine" ] || [ "$stored" != "$mine" ]; then
      [ -n "$told" ] || printf '%s\\n' "$message" >&2
      told=1
      send status=error; flush
      continue
    fi
  fi
  send status=success; flush
  bytes=$(wc -c <"$work/content"); at=0
  while [ $((at * 65516)) -lt "$bytes" ]; do
    left=$((bytes - at * 65516)); [ "$left" -gt 65516 ] && left=65516
    printf '%04x' $((left + 4))
    dd if="$work/content" bs=65516 skip="$at" count=1 2>/dev/null
    at=$((at + 1))
  done
  flush; flush
done
`;
}
