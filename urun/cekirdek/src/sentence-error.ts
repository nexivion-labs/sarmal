// sentence-error.ts — iletisi doğrudan kullanıcıya yazılmış hata / an error whose message is written for the user
//   Komut satırı yalnız cümleyi basar, program izini basmaz. / The command line prints the sentence and no trace.
export class SentenceError extends Error {}
