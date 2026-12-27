// test-language.ts — sınamalar Türkçe koşar / the tests run in Turkish
//   Seçilmiş bir dil yoksa okuyanın dili ev klasöründen ve sistemden okunur; sınama bunlara bağlı kalmaz.
//   Without a chosen language the reader's language comes from the home folder and the system; a test must not depend on them.
process.env["SARMAL_DIL"] ??= "tr";
