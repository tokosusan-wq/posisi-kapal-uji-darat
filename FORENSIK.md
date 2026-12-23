# FORENSIK BUILD — Posisi Kapal Versi Uji Darat (Tahap 1)

Dokumen ini adalah ringkasan forensik yang berdiri sendiri untuk dibampirkan/dibandingkan dengan
hasil uji darat. Uraian lengkap ada di `HANDOVER.md`.

## 1. Identitas baseline

| Item | Nilai |
|---|---|
| Tanggal baseline | 23 Desember 2026 (revisi 24 Desember 2026) |
| Proyek | `C:\Users\useer\posisi-kapal` |
| Versi aplikasi | `1.0.0` (web) · `1.1-tahap1` (APK) |
| Skema data/ekspor | `posisi-kapal/uji-darat/1` |
| Status build | Tahap 1 selesai; teruji lokal (11 unit test + smoke test browser + QA GPS live tiruan) dan tersedia APK Android |
| Uji GPS nyata | **Belum dilakukan** — data uji darat belum ada saat baseline dibuat |
| URL uji darat (HTTPS) | `https://tokosusan-wq.github.io/posisi-kapal-uji-darat/` (GitHub Pages aktif) |
| APK uji darat | `https://github.com/tokosusan-wq/posisi-kapal-uji-darat/releases/tag/android-tahap1` |
| Asal kode | Ditulis bersih untuk proyek ini; tidak ada salinan kode/aset All-In-One OfflineMaps |
| Referensi eksternal | `C:\Users\useer\Downloads\Y.rte` hanya dibaca sebagai fixture uji unit; tidak disalin |
| Dependensi runtime | Leaflet 1.9.4 dari `unpkg.com` + tile OpenStreetMap online; Web Audio bawaan browser/WebView |
| Dependensi build | Web: tidak ada. APK: JDK 17, Android SDK 34, Gradle 8.7, AGP 8.5.2 (dijalankan di GitHub Actions) |

## 2. Sidik jari berkas (SHA-256, sebelum uji darat)

Dihitung dari isi berkas apa adanya. `FORENSIK.md` sendiri tidak ikut karena tidak dapat memuat
hash dirinya sendiri. Tambahkan hash baru di log addendum bila berkas diubah setelah uji.

| Berkas | Ukuran (byte) | SHA-256 |
|---|---:|---|
| `css/styles.css` | 18940 | `509c6cc67fddf76abaec74b3af00034bd78d20faf11a3fa73effead06ee3af10` |
| `index.html` | 12506 | `18a25834ecdfe4f697298986be72199764cdf2e4e42e7f814a0a9730b92971a0` |
| `js/app.js` | 93424 | `c662d170b74887620750c8d856308dd4a35003993788fad776a6489660f952b1` |
| `js/audio.js` | 3036 | `cbc8d52d04123a64d027d02de0cc812c4075a7b4f79850896dfbf05a4acd568b` |
| `js/engine.js` | 10257 | `880746811923611b8fa216f134b536d495c532906d30163e283dd56dd7ab2e70` |
| `js/export.js` | 8714 | `38e4ece9053a5994fecda3f894e5921a6a866b41abe22e8f3f33243e2ea81551` |
| `js/fix-filter.js` | 5125 | `3c8a570c03aeade5bba7a4ddaa4a850a9f87347c791d0c64bcf051dc62524330` |
| `js/geo.js` | 4829 | `d9aa3ddd3b39fe1c8871d6ded7d55c222b8e7402989eca43788c8bf3144c9b47` |
| `js/reminders.js` | 2489 | `25fe9c8444cecfb9aa160974847c2a0aadd6a0695ffa47790336ad1fc33bbae3` |
| `js/route.js` | 5790 | `e46fefb5a1eca1b8a8685abc4954f3b3dfa709c9a5bbcd636d6231de6ecfa114` |
| `js/storage.js` | 5029 | `874f890fdb92682b11a092c01fcf54522f3a30da5d51a8bc7d0e75c65476b688` |
| `js/summary.js` | 10283 | `00bfdb50a7ec1102ceffcff5018909e826f2921a51cc22d5f766bbe361ff52b1` |
| `js/ui-report.js` | 11702 | `6ed395166ecdf8ab80371ece1f76292e2b4c03343086ba30a7b8ba4afeef71d7` |
| `package.json` | 329 | `26892eb6333a25998b08bfdbf94cd11589f07f71f13e7ec51151d507c4f10404` |
| `tests/engine.test.mjs` | 10035 | `558bf3a62d9a64297607f109f59278ad5bba68674751d5f16d53156037bfa8fe` |
| `README.md` | 6245 | `1d33bc3547ac2f7c1401a4bfe95d71d5b0093c1a3164126471970c37d0173f72` |
| `HANDOVER.md` | 38847 | `add3b04c3cd2555cd3551516ccaf6bd2b6a0086c7b9221cac25d2cce4504d608` |

### 2b. Sidik jari proyek APK & workflow

Berkas Android tidak disalin ke APK; yang masuk ke APK adalah `index.html`, `css/`, dan `js/` di atas.

| Berkas | Ukuran (byte) | SHA-256 |
|---|---:|---|
| `android/settings.gradle` | 337 | `bddeb2c7b620143dfcf145adce224332009e5b81644060468f8933d3edefaefd` |
| `android/build.gradle` | 73 | `71b6a9c52dc703c26c4a234ef9e5ac755ebc1eaa408bf9a4a9eb4b5cee9d7455` |
| `android/gradle.properties` | 109 | `e6b436ff6a08da8b8c05e0e2fc1a7f40f41701bb506cd80fc2ddfd7b6e3b3b2b` |
| `android/app/build.gradle` | 621 | `f83e90f32266d11b4f8fe3e0aceab25b547d6fc403556f35cc02c9d23ebc1554` |
| `android/app/proguard-rules.pro` | 201 | `d1dee6abd9c15f023a7249ecbb966de0f5c97398926e32a91ece9a808eca7543` |
| `android/app/src/main/AndroidManifest.xml` | 1388 | `21be0806f09e5bc23fc9e184f4969c8ebcc79d7cc9e5b86234741b978d49f76b` |
| `android/app/src/main/java/id/posisikapal/ujidarat/MainActivity.java` | 11073 | `b3a4a42336c311371a2a315a5d6ee73d67b609240c795cfeccc2e0898d1774d8` |
| `android/app/src/main/res/drawable/ic_launcher_foreground.xml` | 531 | `1d6c655e7c38509eddace139ab3e39ea26ef124848079b5052865e670ed9ebf8` |
| `android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml` | 270 | `32715ff646f6b9fef7c321138e4a14556c4a1f98a87b06070b56f41643dad718` |
| `android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml` | 270 | `32715ff646f6b9fef7c321138e4a14556c4a1f98a87b06070b56f41643dad718` |
| `android/app/src/main/res/values/colors.xml` | 121 | `333b2776a7f22bdef6524faf48d287c79c26050801ee97c939f48fce8c84c3d4` |
| `android/app/src/main/res/values/strings.xml` | 124 | `49e92e6f31e01ab9daf652f81e6042156793135ce43446634196f99bb21873ce` |
| `android/app/src/main/res/values/styles.xml` | 516 | `4d685a78c4f2190ed6966f241b3f5b50f229418d3eed8956e0b8038c8786a509` |
| `android/README.md` | 1532 | `6cafca8c5e6f55aff9c4937bf73c45bad359778592843a4fbd293ee2e0d1fae7` |
| `.github/workflows/android-apk.yml` | 2974 | `f87fc220291dc060284240f789f96e5ece829c9914a3bac48e0a0c9c9b988b8c` |
| `.gitignore` | 214 | `1e0fdfac32eba7896496dede4f6394340cf1bd328d5847ced21a41a4cd02c91d` |
| `posisi-kapal-uji-darat-tahap1.apk` (aset rilis, bukan berkas repo) | 79079 | `7dd7859492b8f08bdc98b928231e066223e1abc1d71ba258528ab311470845d1` |

## 3. Register tahapan build

| # | Tahap | Berkas kunci | Hasil |
|---|---|---|---|
| 0 | Inventarisasi kebutuhan & batasan Tahap 1 | — | Ruang lingkup dan aturan yang ditunda ditetapkan |
| 1 | Utilitas geografi/format | `geo.js` | Jarak, arah, konversi km/nmi/knot, format Indonesia, validasi |
| 2 | Rute, waypoint, aturan ekor | `route.js` | Polyline-capable; `Awal`, `T1…`, `Tujuan`; ekor `< interval/2`; rute terbalik; fixture `Y.rte` |
| 3 | Penyaring GPS | `fix-filter.js` | Tolak akurasi >200 m/lompatan/waktu/koordinat; anchor ulang 2 posisi; median kecepatan |
| 4 | Mesin navigasi | `engine.js` | Progres, keluar rute 200 m, episode pengingat, target terlewati, tiba 2× ≤50 m, gerbang diam 2 km/jam |
| 5 | Pengingat & audio | `reminders.js`, `audio.js` | 3 beep jeda 1/2/5 dtk (default 2), tanpa konfirmasi; Web Audio + getar |
| 6 | Penyimpanan | `storage.js` | Kunci terpisah per sesi/fix/event; pointer aktif; hapus tuntas |
| 7 | Ringkasan & analisis log | `summary.js` | Laporan dari data mentah; interval tambahan sebagai analisis log |
| 8 | Ekspor | `export.js` | JSON lengkap, CSV posisi, CSV kejadian, GPX |
| 9 | UI & render laporan | `index.html`, `styles.css`, `ui-report.js` | Peta penuh OSM, bottom sheet, HUD, riwayat, ringkasan |
| 10 | Pengendali aplikasi | `app.js` | Siklus sesi/Uji, Campuran/Manual, anti-duplikat, log lingkungan |
| 11 | Perbaikan bug integrasi | `app.js` | `settingsErrors` → `settingErrors`; halaman bersih dari galat |
| 12 | Penyelesaian handler & `init()` | `app.js` | Riwayat, ringkasan, ekspor, hapus, pemulihan sesi terputus |
| 13 | Smoke test browser pertama | browser lokal | 4 Uji Campuran, Manual, filter, anchor ulang, 3 beep live, 4 ekspor |
| 14 | Perbaikan target `Tujuan` saat tiba | `engine.js`, test | `waypoint-passed` dengan `reachedOnArrival:true`; uji regresi ke-11 |
| 15 | Pemisahan data mentah/turunan | `summary.js`, `export.js`, `ui-report.js` | Total `accepted` dipecah `acceptedInLeg`/`acceptedWaiting`; kolom kecepatan nav vs GPS |
| 16 | Uji pemulihan & event lingkungan | `app.js` | Sesi `terputus`, event offline/online, visibilitas, audio kembali foreground |
| 17 | Pengerasan UX | `app.js` | Peringatan Wake Lock gagal/tidak didukung di `runHint`; toast hapus sesi benar |
| 18 | Dokumentasi & baseline forensik | `README.md`, `HANDOVER.md`, `FORENSIK.md` | Dokumen ini |
| 19 | Perbaikan label target & progres keluar rute | `route.js`, `engine.js`, `tests/engine.test.mjs` | Start `Awal`, checkpoint `T1…`, endpoint `Tujuan`; `targetNumber` terpisah; progres keluar rute benar-benar ditahan; unit test + QA browser ulang |
| 20 | APK Android uji darat | `android/`, workflow APK, `export.js`, `app.js` | WebView memuat aset dari APK, izin lokasi presisi, layar menyala native, ekspor ke `Unduhan/PosisiKapal`; rilis `android-tahap1` |
| 21 | GPS live fase pengaturan, titik awal tidak terkunci | `js/app.js`, `index.html` | Satu `watchPosition` dipakai untuk tampilan live dan sesi; marker kapal + lingkaran akurasi tampil/bergerak, pil “GPS live”; **Pakai lokasi GPS** mengikuti fix sampai Uji dimulai; input manual/pilih peta mematikan mode ikuti; rute & titik awal dikunci saat Mulai; peta awal Indonesia (±2,5 LS, 118 BT, zoom 5) lalu memusat ke fix pertama |

## 4. Register temuan & perbaikan

| ID | Temuan | Dampak | Perbaikan | Bukti |
|---|---|---|---|---|
| F-01 | `settingsErrors is not defined` di `updateSettingsVisuals` | Halaman gagal menyelesaikan inisialisasi | Ganti ke parameter `settingErrors` | Konsol bersih; pratinjau & pengaturan tampil |
| F-02 | `runHint` tidak diperbarui pada fase selesai | Teks lama tertinggal setelah sesi selesai | Teks "Sesi selesai…" di `updateHud` | Smoke 4 Uji |
| F-03 | Tiba dalam radius 50 m sebelum progres menyentuh ujung → target `Tujuan` belum `passed` | Ringkasan bisa menampilkan target tujuan masih diberi peringatan | Engine menandai target tercapai saat tiba (`reachedOnArrival:true`) | Uji regresi ke-11; ringkasan 4 Uji |
| F-04 | `totals.accepted` ambigu (mencakup fix fase menunggu) | Risiko salah banding jumlah fix dalam Uji | Pecah menjadi `acceptedInLeg` dan `acceptedWaiting` + hint UI | Payload ekspor 640 + 6 = 646 |
| F-05 | Kecepatan `speedKmh` mudah disalahartikan sebagai kecepatan GPS mentah | Risiko salah banding dengan speedometer | Dokumentasi + kolom CSV `kecepatan_nav_kmh`, `kecepatan_nav_knot`, `kecepatan_gps_kmh`; nilai mentah di `raw` | Payload fix & CSV |
| F-06 | Pelacakan audio pada CSV kejadian kurang eksplisit | Sulit mengaudit bunyi yang benar-benar diputar | Tambah kolom `bunyi_dimainkan`, `audio_ok` | CSV kejadian |
| F-07 | Wake Lock gagal/tidak didukung hanya tercatat di event | Pengguna bisa tidak sadar layar tidak dikunci | `runHint` menampilkan peringatan agar layar diatur manual | Hint smoke terakhir |
| F-08 | Hapus sesi dari ringkasan tidak menampilkan toast penghapusan | Umpan balik membingungkan | Toast ditampilkan setelah reset ke setup | Smoke hapus sesi |
| F-09 | Titik awal diberi label `T1`, sehingga target pertama tampil `T2` | Pengguna melihat penomoran target tidak sesuai (mulai dari T2) | Start `Awal`; counter target terpisah agar checkpoint pertama `T1`; endpoint `Tujuan`; test label diperbarui | QA 500 m: HUD & peringatan `T1`; peta `Awal/1–7/Tujuan` |
| F-10 | Progres saat keluar rute masih mengikuti proyeksi, padahal banner menyatakan ditahan | Progres bisa maju/mundur saat menyimpang dan tersimpan salah bila sesi diakhiri | `engine.js` tidak memperbarui `progressM` saat di luar rute; hanya `lastProgressM` untuk gerbang gerak | QA menyimpang 210 m: progres tetap 0,70 km; test engine diperluas |
| F-11 | Tekan tombol lokasi tidak menampilkan marker posisi; titik awal terlanjur dikunci dan peta memakai koordinat demo Jayapura | Pengguna tidak melihat posisi sendiri dan tidak bisa menguji di jalur lain | `watchPosition` aktif sejak fase pengaturan (`applyLiveSetupFix`): marker kapal + lingkaran akurasi + pil “GPS live”. **Pakai lokasi GPS** mengikuti fix (`followStartGps`) sampai Uji dimulai; input manual/pilih peta mematikan ikuti; penguncian terjadi di `onStartClick`; peta awal Indonesia lalu memusat ke fix pertama | QA GPS live tiruan §6.4: marker/lingkaran/pil muncul, start mengikuti fix, edit manual menghentikan ikuti, sesi mulai `aktif` |

## 5. Invarian yang harus tetap benar pada data uji darat

1. `fixes[].raw` menyimpan nilai mentah; nilai turunan tidak menimpa koordinat/akurasi/kecepatan mentah.
2. Setiap fix yang ditolak tetap ada dengan `accepted:false` dan `rejectReason` terisi.
3. Hanya interval aktif yang menghasilkan `warning-start`/`warning-beep`; interval analisis hanya
   muncul di `report.virtualAnalysis` (analisis log, bukan bunyi).
4. Satu episode = maksimal 3 `warning-beep` (`repeat` 1, 2, 3) dengan jeda `gapMs` pilihan; episode
   berakhir dengan `warning-complete` atau `warning-cancel`.
5. Tidak ada penyimpanan ganda satu Uji: jumlah `uji_disimpan` per nomor Uji = 1; auto-save
   mengubah status Uji dari `berjalan` sebelum Uji berikutnya di-arm.
6. Uji ganjil berarah A → B, Uji genap B → A; tiap Uji memiliki `route.vertices` dan `waypoints`
   yang dihitung ulang dari titik awal Uji tersebut.
7. Waypoint selalu berlabel `Awal` (start), `T1…Tn` (target), `Tujuan` (endpoint); `Awal` tidak
   pernah menjadi target peringatan dan `targetNumber` target pertama = 1.
8. `arrival` hanya setelah 2 posisi valid berturut-turut dalam 50 m dari tujuan (fix ditolak tidak
   dihitung).
9. Saat keluar rute, `progressM` tidak bertambah/mundur mengikuti proyeksi; target baru dilewati
   setelah posisi kembali ke rute (atau tetap ditandai saat tiba).
10. Sesi berstatus `selesai` hanya bila jumlah Uji tersimpan mencapai `plannedLegs`; sesi yang
    diakhiri lebih awal berstatus `dihentikan`; sesi aktif yang ditemukan saat buka kembali menjadi
    `terputus`.
11. `pk_uji_darat_v1_active` kosong setelah sesi selesai/dihentikan/terputus.
12. Ekspor JSON memuat `schema`, `session`, seluruh `fixes`, seluruh `events`, dan `report`.
13. Fix yang masuk saat fase pengaturan hanya memperbarui tampilan (marker, lingkaran akurasi, pil
    status, pratinjau); fix tersebut tidak ditulis ke `fixes` sesi. Pencatatan fix dimulai saat sesi
    `aktif` dan Uji pertama dimulai.
14. Titik awal hanya berubah otomatis selama `followStartGps` aktif; input manual, pilih peta, geser
    pin, atau Mulai Uji menghentikannya, dan nilai terakhir dikunci pada saat Mulai.

## 6. Bukti verifikasi saat baseline

- `node --test tests\engine.test.mjs`: **11 lulus, 0 gagal** (termasuk label `Awal/T1/Tujuan`
  dan progres tertahan saat keluar rute).
- `node --check js\app.js`: sintaks valid.
### 6.1 QA ulang label & keluar rute (23 Des 2026)

Rute sintetis 4083,083346 m; interval 500 m; peringatan 50% (250 m); jeda 1000 ms; maks. 3 Uji;
Campuran; analisis log 1 km; server uji tanpa cache.

- Pratinjau: `8 target pengingat · 9 penanda`; peta berlabel `Awal`, `1`–`7`, `Tujuan`; waypoint
  `Awal`, `T1`–`T7`, `Tujuan`.
- Peringatan T1 mulai pada sisa **240 m**; 3 beep dengan selisih timestamp **1001 ms / 998 ms**,
  `audioOk:true`, `audioState:'running'`, lalu `warning-complete`.
- Keluar rute bertahap sampai **210 m** menyamping: banner tampil, progres tetap **0,70 km**,
  tidak ada pengingat baru walau sisa ke T2 210 m.
- Kembali pada 200 m menyamping: `off-route-exit`, progres 0,79 km, peringatan T2 mulai; 3 beep
  dengan selisih 1007/994 ms.
- Uji 1 auto-save `selesai` (`savedTrigger:'otomatis'`): 222 fix diterima, 2 ditolak `lompatan`
  (artefak lompatan sintetis saat menyimpang), progres 4070 m, offset tiba 13,1 m.
- Uji 2 B→A: target dihitung ulang `Awal/T1–T7/Tujuan`; 204 fix diterima; auto-save.
- Ringkasan 2 Uji: label `T1`–`T7` + `Tujuan`; blok analisis log 1 km untuk kedua Uji.
- Ekspor JSON/GPX/CSV: GPX & JSON memuat `Awal`, `T1`, `Tujuan`; CSV posisi memuat
  `kecepatan_nav_kmh`/`kecepatan_nav_knot`/`kecepatan_gps_kmh`; CSV kejadian memuat
  `bunyi_dimainkan`/`audio_ok`. 0 galat konsol.

### 6.2 Smoke test browser baseline (sebelum perbaikan F-09)

- Rute sintetis 4083,083346 m; 4 target/5 penanda; 4 Uji Campuran selesai; 648 fix
  (646 diterima = 640 dalam Uji + 6 menunggu; 2 ditolak); 58 event; 4 ekspor terbentuk.
- Episode peringatan live: 3 beep, `gapMs:2000`, `audioOk:true`, `audioState:'running'`.
- Anchor ulang: fix lompatan ditolak (`lompatan`), fix konsisten kedua diterima (`reanchor:true`).
- Mode Manual 2 Uji: mulai manual, banner tiba manual, simpan `selesai`/`sebagian`, sesi `dihentikan`.
- Pemulihan sesi terputus: status `terputus`, Uji `sebagian`, event `sesi_terputus`, ringkasan
  terbuka otomatis, pointer aktif kosong.
- Offline/online, visibilitas, audio kembali foreground, ambil GPS titik awal, pilih titik peta,
  ekspor & hapus riwayat: terverifikasi lewat DOM/localStorage/event.
- **Tidak diverifikasi**: GPS fisik, layar terkunci, panggilan/multitasking, kenyaringan speaker,
  perilaku Wake Lock nyata, orientasi perangkat, koneksi seluler lapangan.
- Data sintetis smoke test hanya berada di localStorage browser uji dan **tidak** disertakan dalam
  berkas proyek; jangan mencampurnya dengan data uji darat.

### 6.3 Status APK

- APK dibangun otomatis oleh workflow `Build Android APK`: build pertama run `51284073561` (versi
  `1.0-tahap1`, APK 77.127 byte) dan build GPS live run `51317329603` (versi `1.1-tahap1`, APK
  79.079 byte), keduanya sukses dan diterbitkan di rilis `android-tahap1` (aset ditimpa tiap build).
- Berkas rilis saat ini: `posisi-kapal-uji-darat-tahap1.apk` (79.079 byte) dan `apk-sha256.txt`.
- SHA-256 APK: `7dd7859492b8f08bdc98b928231e066223e1abc1d71ba258528ab311470845d1` (cocok dengan
  checksum rilis).
- Isi APK diverifikasi memuat `assets/www/index.html`, `assets/www/css/styles.css`, dan seluruh
  modul `assets/www/js/*.js` yang sama dengan berkas web di §2.
- Build CI menandatangani dengan kunci debug yang dibuat ulang tiap build; memperbarui APK di HP
  umumnya perlu menghapus aplikasi lama lebih dulu (data localStorage ikut terhapus).
- **Belum dipasang/diuji di HP fisik** saat dokumen ini diperbarui; verifikasi APK (izin lokasi,
  layar menyala, penyimpanan ekspor) menjadi bagian dari uji darat pengguna.

### 6.4 QA GPS live & titik awal tidak terkunci (23–24 Des 2026)

Halaman QA sementara `qa-live.html` (tidak disertakan dalam paket) memakai `watchPosition` tiruan
agar fix dapat dipancarkan manual pada browser uji tanpa GPS.

- Sebelum fix: 0 marker; pil “Mencari GPS…”.
- Fix live pertama: marker kapal muncul, lingkaran akurasi tampil, pil **“GPS live · ±12 m”**.
- Tombol lokasi: peta memusat; toast “Lokasi Anda ditampilkan (±12 m). Posisi terus diperbarui.”;
  marker tetap tampil.
- **Pakai lokasi GPS**: kolom titik awal terisi, hint berubah menjadi teks mode ikuti, pratinjau rute
  terbentuk; fix berikutnya (~25 m) menggeser titik awal.
- Edit manual: mode ikuti berhenti; fix berikutnya tidak menimpa nilai manual.
- Mulai Uji: titik awal/rute terkunci; pane `Uji 1/4 · A → B`; pil “Mencari GPS…” lalu
  “GPS aktif · ±6 m”; sesi `aktif`, 1 Uji `berjalan`; setelah fix berikutnya `acceptedFixes:1`.
- 0 galat konsol. Catatan: satu fix sintetis awal dapat ditolak `lompatan` karena timestamp tiruan
  sangat rapat; pada GPS nyata jarak/waktu mengikuti perangkat.

## 7. Batas ruang lingkup Tahap 1 (bukan cacat)

PWA/offline, peta offline, integrasi Starlink, aturan produksi 15 km / 3 km / ulang tiap 5 menit,
start otomatis penuh Uji berikutnya, dan simulasi GPS dalam aplikasi tidak diimplementasikan.
APK Android yang disediakan hanyalah pembungkus WebView untuk uji darat (aset aplikasi di dalam APK),
bukan aplikasi peta offline dan bukan paket produksi.

## 8. Log addendum (diisi setelah uji darat)

| Tanggal | Sesi/berkas | Perubahan/ temuan | Hash berkas berubah |
|---|---|---|---|
| 23 Des 2026 | Deployment Tahap 1 | GitHub Pages aktif di `https://tokosusan-wq.github.io/posisi-kapal-uji-darat/`; verifikasi HTTPS, Leaflet, tile OSM, geolocation API, aset 200, 0 galat konsol. Hanya `README.md` dan `HANDOVER.md` diperbarui; seluruh kode aplikasi & test tidak berubah | `README.md`, `HANDOVER.md` (hash di §2 sudah diperbarui) |
| 23 Des 2026 | Perbaikan F-09/F-10 + APK Tahap 1 | Label target `Awal/T1…/Tujuan`; progres keluar rute ditahan; APK WebView + rilis `android-tahap1` (APK 77.127 byte, SHA-256 `c6d22d2d39d20d34bd067fa5db4b8b643d9264d39baca5b28e5d909aac82bec3`); QA browser ulang lulus | `js/route.js`, `js/engine.js`, `js/app.js`, `js/export.js`, `tests/engine.test.mjs`, `README.md`, `HANDOVER.md`, berkas `android/` dan workflow (hash di §2/§2b) |
| 24 Des 2026 | Perbaikan F-11 + APK `1.1-tahap1` | GPS live fase pengaturan (marker + lingkaran akurasi + pil “GPS live”), titik awal mengikuti GPS sampai Uji dimulai, peta awal Indonesia; APK baru 79.079 byte, SHA-256 `7dd7859492b8f08bdc98b928231e066223e1abc1d71ba258528ab311470845d1`; QA GPS live tiruan lulus | `js/app.js`, `index.html`, `android/app/build.gradle`, `README.md`, `HANDOVER.md` (hash di §2/§2b) |
| — | — | Belum ada uji darat | — |
