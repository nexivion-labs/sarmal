// turkish-reader.ts — sınamanın okuru Türkçedir / the reader of the test is Turkish
//
//   Motor okuyanın dilini ortamdan bulur: VS Code'un görüntü dili, ev klasöründeki seçim. Türkçe çıktıyı ölçen sınama bu
//   dosyayı İLK sırada içeri alır; böylece sonuç koştuğu makineye bağlı olmaz. Alt süreçler de aynı ortamı görür.
//   The engine finds the reader's language in the environment. A test that measures the Turkish output imports this file
//   FIRST, so the result does not depend on the machine. Child processes see the same environment.
process.env["SARMAL_DIL"] = "tr";
