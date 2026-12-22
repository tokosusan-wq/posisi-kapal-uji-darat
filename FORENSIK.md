# FORENSIK BUILD — Posisi Kapal Versi Uji Darat (Tahap 1)

Dokumen ini adalah ringkasan forensik yang berdiri sendiri untuk dibampirkan/dibandingkan dengan
hasil uji darat. Uraian lengkap ada di `HANDOVER.md`.

## 1. Identitas baseline

| Item | Nilai |
|---|---|
| Tanggal baseline | 23 Desember 2026 |
| Proyek | `C:\Users\useer\posisi-kapal` |
| Versi aplikasi | `1.0.0` |
| Skema data/ekspor | `posisi-kapal/uji-darat/1` |
| Status build | Tahap 1 selesai; teruji lokal (unit + browser smoke test) |
| Uji GPS nyata | **Belum dilakukan** — data uji darat belum ada saat baseline dibuat |
| URL uji darat (HTTPS) | `https://tokosusan-wq.github.io/posisi-kapal-uji-darat/` (GitHub Pages aktif) |
| Asal kode | Ditulis bersih untuk proyek ini; tidak ada salinan kode/aset All-In-One OfflineMaps |
| Referensi eksternal | `C:\Users\useer\Downloads\Y.rte` hanya dibaca sebagai fixture uji unit; tidak disalin |
| Dependensi runtime | Leaflet 1.9.4 dari `unpkg.com` + tile OpenStreetMap online; Web Audio bawaan browser |
| Dependensi build | Tidak ada (HTML/CSS/ES module statis) |

## 2. Sidik jari berkas (SHA-256, sebelum uji darat)

Dihitung dari isi berkas apa adanya. `FORENSIK.md` sendiri tidak ikut karena tidak dapat memuat
hash dirinya sendiri. Tambahkan hash baru di log addendum bila berkas diubah setelah uji.

| Berkas | Ukuran (byte) | SHA-256 |
|---|---:|---|
| `css/styles.css` | 18940 | `509c6cc67fddf76abaec74b3af00034bd78d20faf11a3fa73effead06ee3af10` |
| `index.html` | 12450 | `8241badf75babae290cc1fd34d91c6a40c1ccea94d786f9967dd69ba2b853e72` |
| `js/app.js` | 85749 | `7f6d4a943f086be8612c097590646d38919a7800a4cc1003462e809c3ae4d351` |
| `js/audio.js` | 3036 | `cbc8d52d04123a64d027d02de0cc812c4075a7b4f79850896dfbf05a4acd568b` |
| `js/engine.js` | 10133 | `3dd68f94e31919be263bb0c2040d66eb01533aac79ded598c8d19f51c815b961` |
| `js/export.js` | 8350 | `1163e884d68224802e3766a32e53a67d403eb3e9c082208ce7b42ba863231f01` |
| `js/fix-filter.js` | 5125 | `3c8a570c03aeade5bba7a4ddaa4a850a9f87347c791d0c64bcf051dc62524330` |
| `js/geo.js` | 4829 | `d9aa3ddd3b39fe1c8871d6ded7d55c222b8e7402989eca43788c8bf3144c9b47` |
| `js/reminders.js` | 2489 | `25fe9c8444cecfb9aa160974847c2a0aadd6a0695ffa47790336ad1fc33bbae3` |
| `js/route.js` | 5605 | `dd505cda0d9b5b3032788341fbab05a68776a750ac93c5ee9d17586e85e08c53` |
| `js/storage.js` | 5029 | `874f890fdb92682b11a092c01fcf54522f3a30da5d51a8bc7d0e75c65476b688` |
| `js/summary.js` | 10283 | `00bfdb50a7ec1102ceffcff5018909e826f2921a51cc22d5f766bbe361ff52b1` |
| `js/ui-report.js` | 11702 | `6ed395166ecdf8ab80371ece1f76292e2b4c03343086ba30a7b8ba4afeef71d7` |
| `package.json` | 329 | `26892eb6333a25998b08bfdbf94cd11589f07f71f13e7ec51151d507c4f10404` |
| `tests/engine.test.mjs` | 7621 | `000e4a66b35fc2e4b072fdd4df101f3d4878d4023cdc1d6913544853b94cfb90` |
| `README.md` | 4449 | `4c89da5ea633a9064ad768559a23d410067c4b8d46d397eb2ab4d44471d1a3ef` |
| `HANDOVER.md` | 30320 | `c687b74b41e0ce5c4f2be56b532ac0fff26927d6df33be162c597158466e5cb5` |

## 3. Register tahapan build

| # | Tahap | Berkas kunci | Hasil |
|---|---|---|---|
| 0 | Inventarisasi kebutuhan & batasan Tahap 1 | — | Ruang lingkup dan aturan yang ditunda ditetapkan |
| 1 | Utilitas geografi/format | `geo.js` | Jarak, arah, konversi km/nmi/knot, format Indonesia, validasi |
| 2 | Rute, waypoint, aturan ekor | `route.js` | Polyline-capable; `T1…`/`Tujuan`; ekor `< interval/2`; rute terbalik; fixture `Y.rte` |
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
7. `arrival` hanya setelah 2 posisi valid berturut-turut dalam 50 m dari tujuan (fix ditolak tidak
   dihitung).
8. Sesi berstatus `selesai` hanya bila jumlah Uji tersimpan mencapai `plannedLegs`; sesi yang
   diakhiri lebih awal berstatus `dihentikan`; sesi aktif yang ditemukan saat buka kembali menjadi
   `terputus`.
9. `pk_uji_darat_v1_active` kosong setelah sesi selesai/dihentikan/terputus.
10. Ekspor JSON memuat `schema`, `session`, seluruh `fixes`, seluruh `events`, dan `report`.

## 6. Bukti verifikasi saat baseline

- `node --test tests\engine.test.mjs`: **11 lulus, 0 gagal**.
- `node --check js\app.js`: sintaks valid.
- Smoke test browser lokal tanpa galat konsol:
  - Rute sintetis 4083,083346 m; 4 target/5 penanda; 4 Uji Campuran selesai; 648 fix
    (646 diterima = 640 dalam Uji + 6 menunggu; 2 ditolak); 58 event; 4 ekspor terbentuk.
  - Episode peringatan live: 3 beep, `gapMs:2000`, `audioOk:true`, `audioState:'running'`.
  - Anchor ulang: fix lompatan ditolak (`lompatan`), fix konsisten kedua diterima (`reanchor:true`).
  - Mode Manual 2 Uji: mulai manual, banner tiba manual, simpan `selesai`/`sebagian`, sesi
    `dihentikan`.
  - Pemulihan sesi terputus: status `terputus`, Uji `sebagian`, event `sesi_terputus`, ringkasan
    terbuka otomatis, pointer aktif kosong.
  - Offline/online, visibilitas, audio kembali foreground, ambil GPS titik awal, pilih titik peta,
    ekspor & hapus riwayat: terverifikasi lewat DOM/localStorage/event.
- **Tidak diverifikasi**: GPS fisik, layar terkunci, panggilan/multitasking, kenyaringan speaker,
  perilaku Wake Lock nyata, orientasi perangkat, koneksi seluler lapangan.
- Data sintetis smoke test hanya berada di localStorage browser uji dan **tidak** disertakan dalam
  berkas proyek; jangan mencampurnya dengan data uji darat.

## 7. Batas ruang lingkup Tahap 1 (bukan cacat)

PWA/offline, peta offline, APK, integrasi Starlink, aturan produksi 15 km / 3 km / ulang tiap 5 menit,
start otomatis penuh Uji berikutnya, dan simulasi GPS dalam aplikasi tidak diimplementasikan.

## 8. Log addendum (diisi setelah uji darat)

| Tanggal | Sesi/berkas | Perubahan/ temuan | Hash berkas berubah |
|---|---|---|---|
| 23 Des 2026 | Deployment Tahap 1 | GitHub Pages aktif di `https://tokosusan-wq.github.io/posisi-kapal-uji-darat/`; verifikasi HTTPS, Leaflet, tile OSM, geolocation API, aset 200, 0 galat konsol. Hanya `README.md` dan `HANDOVER.md` diperbarui; seluruh kode aplikasi & test tidak berubah | `README.md`, `HANDOVER.md` (hash di §2 sudah diperbarui) |
| — | — | Belum ada uji darat | — |
