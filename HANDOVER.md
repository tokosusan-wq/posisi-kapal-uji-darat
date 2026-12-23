# HANDOVER & LOG FORENSIK BUILD — Posisi Kapal Versi Uji Darat (Tahap 1)

- **Tanggal build**: 23 Desember 2026
- **Lokasi proyek**: `C:\Users\useer\posisi-kapal`
- **Versi aplikasi**: `1.0.0` (web) · APK `1.1-tahap1`
- **Skema data**: `posisi-kapal/uji-darat/1`
- **Status**: Tahap 1 selesai diimplementasikan dan diuji lokal (11 unit test + smoke test browser +
  QA GPS live tiruan). APK Android uji darat tersedia. **Belum diuji dengan GPS nyata di
  HP/perjalanan darat.** Dokumen ini menjadi baseline pembanding hasil uji darat dan tidak boleh
  diubah retroaktif; tambahkan addendum bila ada perubahan.
- **APK Android**: `https://github.com/tokosusan-wq/posisi-kapal-uji-darat/releases/tag/android-tahap1`
  (unduh `posisi-kapal-uji-darat-tahap1.apk`; Android 8+; ditandatangani kunci debug untuk uji).
- **Bahasa UI**: Indonesia. **UTF-8**.
- **Ringkasan aplikasi**: aplikasi web statis untuk uji darat navigasi dua titik. Pengguna menentukan
  titik awal dan tujuan (manual, GPS, atau peta), memilih interval target dan peringatan, lalu
  aplikasi merekam posisi GPS, membunyikan pengingat, dan menyimpan hasil (JSON/CSV/GPX). Peta
  Leaflet + OpenStreetMap tampil penuh. APK Android membungkus aset web yang sama untuk dipasang di HP.

> Berkas asli di `C:\Users\useer\Downloads` tidak disentuh. Tidak ada kode/aset All-In-One
> OfflineMaps yang disalin. `C:\Users\useer\Downloads\Y.rte` hanya dibaca sebagai fixture uji unit.

---

## 1. Cara menjalankan & verifikasi

```powershell
cd C:\Users\useer\posisi-kapal
python -m http.server 8080 --bind 127.0.0.1   # atau: npm run serve
# buka http://localhost:8080/
node --test tests\engine.test.mjs             # atau: npm test
```

Hasil unit test terakhir: **11 lulus, 0 gagal**.

APK Android: unduh dari halaman rilis di atas, izinkan instal dari sumber tidak dikenal, buka, lalu
izinkan lokasi **Saat digunakan** dan aktifkan **Lokasi presisi**. APK menahan layar tetap menyala.
Ekspor JSON/CSV/GPX dari APK tersimpan di `Unduhan/PosisiKapal`.

Aplikasi adalah situs statis murni (HTML + CSS + ES module). Tidak ada langkah build untuk versi web.
Leaflet 1.9.4 dan tile OpenStreetMap dimuat online dari CDN; atribusi OSM tampil di peta. APK hanya
membungkus aset web yang sama; peta tetap memerlukan internet.

---

## 2. Aturan Tahap 1 yang diterapkan

| Bidang | Aturan | Nilai/implementasi |
|---|---|---|
| Rute | Dua titik lurus A ↔ B | Mesin `LegEngine` sudah polyline-capable |
| Titik awal | Manual / GPS live / pilih peta | Tombol **Pakai lokasi GPS** mengisi titik awal dari posisi terkini dan mengikutinya sampai Uji dimulai; koordinat bisa dikoreksi manual/di peta kapan saja sebelum Mulai. Rute dan titik awal dikunci saat Uji dimulai |
| Titik akhir | Koordinat / ketuk peta | Pin tujuan dapat digeser |
| Tampilan GPS saat pengaturan | `watchPosition` aktif terus, hanya ditampilkan | Marker kapal + lingkaran akurasi tampil dan bergerak; pil “GPS live”; fix pengaturan tidak dicatat ke sesi. Pencatatan dimulai saat Uji dimulai |
| Interval aktif | 200 m–15 km | Satuan m / km / nmi; preset 200 m, 500 m, 1 km, 2 km; default 1 km |
| Tampilan | Jarak km + nmi; kecepatan km/jam + knot | Pembulatan format Indonesia |
| Aturan ekor | Titik reguler dilewati bila sisa ke tujuan < interval/2 | Tujuan selalu menjadi target terakhir |
| Label target | `Awal` + `T1`, `T2`, … + `Tujuan` | Titik awal berlabel `Awal`; checkpoint mulai `T1`; `Tujuan` untuk titik akhir; rute balik menghitung ulang dari titik awal baru |
| Peringatan | Hanya interval aktif | 20% (default) atau 50% dari interval sebelum target |
| Pola bunyi | 3× berjeda | 1 / 2 / 5 detik, default 2 detik; tanpa tombol konfirmasi |
| Gerbang diam | Tidak memulai episode baru saat diam | Median kecepatan jendela; ambang 2 km/jam; hanya saat bergerak maju |
| Interval analisis | Hanya dianalisis dari log mentah | Dicentang di pengaturan; dikecualikan bila sama dengan interval aktif; tidak dibunyikan |
| Filter akurasi | Tolak `accuracy > 200 m` | Alasan `akurasi`; tetap dicatat mentah |
| Filter lompatan | Tolak lompatan tidak wajar | Kecepatan tersirat > 180 km/jam, jarak minimum 25 m, atau lompatan setelah gap panjang; alasan `lompatan` |
| Anchor ulang | Setelah 2 posisi baru konsisten | Posisi kedua diterima dengan `reanchor: true` |
| Keluar rute | Jarak menyamping > 200 m | Progres ditahan pada posisi terakhir di rute; pengingat baru ditunda; event masuk/keluar |
| Tiba | 2 posisi valid berturut-turut ≤ 50 m dari tujuan | Target `Tujuan` ditandai tercapai saat tiba (`reachedOnArrival: true`) |
| Mode Campuran | Default | Uji 1 A→B mulai otomatis; Uji 2+ B→A menunggu tombol **Mulai Uji N**; simpan otomatis saat tiba |
| Mode Manual | Alternatif | Sesi mulai dalam keadaan siap; mulai & simpan lewat tombol; banner tiba manual |
| Jumlah Uji | 2–4 Uji bergantian arah | Setelah tiap simpan, arah dibalik dan target dihitung ulang |
| Anti-duplikat | Auto-save tidak boleh menggandakan Uji | `finalizeLeg` menandai status bukan `berjalan` dan fase berpindah sebelum lanjut |
| Log mentah | Semua posisi GPS dicatat apa adanya | Termasuk yang ditolak + alasan; tanpa road-snapping |
| Field turunan | Dipisah dari data mentah | Progres, jarak menyamping, target, kecepatan navigasi |
| Kecepatan | `speedKmh` = kecepatan navigasi (median); kecepatan perangkat mentah di `rawSpeedKmh` / `deviceSpeedKmh` / `raw` | CSV: `kecepatan_nav_kmh`, `kecepatan_nav_knot`, `kecepatan_gps_kmh` |
| Perekam | Tiap posisi & kejadian ditulis ke localStorage | Kunci terpisah per record + pointer sesi aktif |
| Kejadian dicatat | Peringatan, tiba, keluar rute, visibilitas, audio, online/offline, siklus Uji, galat | Lihat daftar di §5 |
| Ekspor | JSON lengkap, CSV GPS, CSV kejadian, GPX | CSV memakai `;` + koma desimal + BOM agar nyaman di Excel Indonesia |
| Pemulihan | Sesi aktif ditemukan saat halaman dibuka lagi | Ditandai `terputus`, Uji berjalan menjadi `sebagian`, ringkasan terbuka otomatis |
| Batas aplikasi | Layar menyala, aplikasi di depan, volume media naik, mode senyap mati | Browser: Wake Lock dicoba; APK: layar ditahan native; kegagalan browser dicatat + peringatan `runHint` |
| Di luar Tahap 1 | PWA/offline, peta offline, Starlink, aturan produksi 15 km/3 km/5 menit, start otomatis Uji berikutnya | Tidak diimplementasikan; APK hanya pembungkus WebView, bukan peta offline |

### Deferred ke tahap berikutnya
- Aturan produksi: spasi 15 km, peringatan 3 km, ulang 3× tiap 5 menit.
- Start otomatis penuh untuk Uji berikutnya (full-auto next-leg start).
- Dukungan offline/PWA, peta offline, Starlink, rute polyline dari berkas eksternal.

---

## 3. Arsitektur & tanggung jawab berkas

| Berkas | Tanggung jawab |
|---|---|
| `index.html` | Markup 69 ID elemen, ikon SVG kapal, skrip Leaflet CDN, modul `js/app.js` |
| `css/styles.css` | Tata letak peta penuh, topbar, bottom sheet, HUD, riwayat, ringkasan, toast |
| `js/geo.js` | `distanceMeters`, `initialBearingDeg`, interpolasi great-circle, konversi km/m/nmi/knot, format Indonesia, median/persentil, validasi lat/lon |
| `js/route.js` | `buildRoute`, `generateWaypoints`, `pointAtRouteDistance`, `projectPointOnRoute`, `reversedRoute` |
| `js/fix-filter.js` | `FixFilter`: tolak akurasi/lompatan/waktu/koordinat, median kecepatan, konfirmasi anchor ulang 2 posisi |
| `js/engine.js` | `LegEngine`: progres, target saat ini, status target, warning start/cancel, keluar rute, tiba, target tujuan tercapai saat tiba |
| `js/reminders.js` | `ReminderController`: episode 3 bunyi dengan jeda, pembatalan, laporan beep/complete |
| `js/audio.js` | `AudioAlarm`: Web Audio oscillator tanpa file eksternal, getar, unlock/resume/test |
| `js/storage.js` | Kunci localStorage, buat/muat/simpan sesi, append fix/event, daftar/hapus sesi, ukuran penyimpanan |
| `js/summary.js` | `buildSessionReport`: ringkasan sesi, per-Uji, interval analisis log, total |
| `js/export.js` | `buildExportPayload`, ekspor JSON, CSV posisi, CSV kejadian, GPX, unduh blob; di APK memakai jembatan simpan ke Unduhan |
| `js/ui-report.js` | `renderHistoryList`, `renderSummaryReport`: tag status, tombol ekspor, kartu Uji, tabel target |
| `js/app.js` | Pengendali: inisialisasi peta, setup/pick/GPS, mulai sesi, siklus Uji, pemrosesan fix, HUD, audio/wake lock/jaringan/visibilitas, riwayat, ringkasan, pemulihan; deteksi shell Android |
| `tests/engine.test.mjs` | 11 uji unit untuk geo, rute, label `Awal`/`T1…`/`Tujuan`, filter, engine |
| `package.json` | `"type": "module"`, skrip `test` dan `serve` |
| `android/` | Proyek APK WebView: aset web dari dalam APK, izin lokasi, layar menyala native, jembatan simpan ekspor |
| `.github/workflows/android-apk.yml` | Build APK debug di GitHub Actions, terbitkan ke GitHub Releases |

Aliran data utama:

```
navigator.geolocation.watchPosition
  → rawFixFromPosition (nilai mentah dipertahankan)
  → FixFilter.evaluate (accepted / reason / reanchor)
  → record fix (mentah + hasil saring + field turunan) → localStorage
  → LegEngine.processFix (hanya bila fase running)
  → events (warning-start, waypoint-passed, off-route, arrival, ...)
  → app: ReminderController / AudioAlarm / log event / HUD / finalizeLeg
```

---

## 4. Skema data & localStorage

Kunci:
- `pk_uji_darat_v1_active` → id sesi aktif (dihapus saat sesi selesai/dihentikan/terputus).
- `pk_uji_darat_v1_session_<id>` → objek sesi.
- `pk_uji_darat_v1_fix_<id>_<seq7>` → satu record posisi (contoh `_0000001`).
- `pk_uji_darat_v1_evt_<id>_<seq7>` → satu record kejadian.

### Sesi
`schema`, `appVersion`, `id`, `createdAt`, `createdAtIso`, `updatedAt`, `status`
(`aktif` / `selesai` / `dihentikan` / `terputus`), `phase`, `source`, `mode` (`campuran`/`manual`),
`plannedLegs`, `settings`, `startPoint`, `endPoint`, `startMeta`, `endMeta`, `baseRoute`,
`legs[]`, `activeLegIndex`, `nextLegIndex`, `legPhase`, `fixCount`, `eventCount`, `environment`,
`audioUnlockAtStart`, `storageAtStart`, `endedAtMs`, `endedAtIso`, `endReason`.

`settings`: `intervalValue`, `intervalUnit`, `intervalM`, `warningFraction`, `warningM`, `warningPct`,
`repeatGapMs`, `maxLegs`, `mode`, `analysisIntervals[]`, `offRouteThresholdM` (200),
`arrivalRadiusM` (50), `stationarySpeedKmh` (2), `maxAccuracyM` (200), `maxSpeedKmh` (180).

### Uji (leg)
`index`, `direction` (`A → B` / `B → A`), `from`, `to`, `startedAtMs`, `startedAt`, `endedAtMs`,
`endedAt`, `status` (`berjalan` / `selesai` / `sebagian`), `endReason`, `arrivalDetected`,
`arrivedAtMs`, `trigger`, `savedTrigger`, `startFixSeq`, `acceptedFixes`, `rejectedFixes`,
`progressAtSaveM`, `furthestProgressM`, `completionPct`, `offRouteAtSave`, `route {vertices, totalDistanceM}`,
`waypoints[]`, `settings`, `engineFinalState`, `targetsFinal[]`.

Nilai `endReason` yang mungkin: `tiba_tujuan`, `simpan_manual`, `sesi_diakhiri`, `terputus`.
`trigger`: `otomatis` (Uji 1 Campuran), `tombol_mulai_awal`, `tombol_mulai_berikutnya`.
`savedTrigger`: `otomatis`, `tombol_simpan`, `tombol_akhiri`, `sistem`.

### Posisi (fix)
Identitas/urutan: `seq`, `timestampMs`, `iso`, `receivedAtMs`, `source`.
Mentah: `lat`, `lon`, `accuracy`, `altitude`, `altitudeAccuracy`, `heading`, `speedMps`,
`rawSpeedKmh`, `deviceSpeedKmh`, `raw {latitude, longitude, accuracy, altitude, altitudeAccuracy,
heading, speedMps, speedKmh, timestampMs}`.
Konteks: `phase` (`leg` / `menunggu`), `legIndex`.
Hasil saring: `accepted`, `rejectReason` (`akurasi` / `lompatan` / `waktu` / `koordinat` / `null`),
`rejectDetail {reason, distanceFromLastM, impliedSpeedKmh}`, `reanchor`, `impliedSpeedKmh`,
`distanceFromLastM`, `speedKmh` (kecepatan navigasi median; `null` bila ditolak).
Turunan Uji (hanya saat fase `leg`): `progressM`, `furthestProgressM`, `crossTrackM`, `offRoute`,
`targetId`, `targetLabel`, `remainingM`, `arrived`, `arrivalHitCount`.
Posisi fase `menunggu` tetap dicatat dan diterima filter; tidak menggerakkan Uji.

### Kejadian
Amplop: `seq`, `timestampMs`, `iso`, `type`, `legIndex`, `data{}`.

| Tipe | Isi pokok |
|---|---|
| `sesi_dimulai` | mode, plannedLegs, settings, titik, meta, environment, audioUnlock, routeDistanceM, waypointCount |
| `uji_dimulai` | trigger, arah, from/to, totalDistanceM, interval/warning/gap, daftar target, startFixSeq |
| `uji_menunggu` | nextLegIndex, arah, from/to, firstLeg, savedLegs, catatan |
| `uji_disimpan` | reason, requestedReason, storedAs, savedTrigger, progressM, completionPct, arrived, durasi, jumlah fix |
| `warning-start` | target/warning, sisa jarak, kecepatan, progres |
| `warning-beep` | repeat 1–3, totalRepeats 3, gapMs, audioOk, audioState, vibrated, konteks target |
| `warning-complete` | target, jumlah beep, gapMs, waktu mulai/selesai episode |
| `warning-cancel` | target, alasan (`terlewati` / `keluar_rute` / `tiba_tujuan` / `uji_disimpan` / dll), beepsPlayed, reminderActive, manualCancel (bila dibatalkan dari app) |
| `waypoint-passed` | target, warningTriggered, warningStarts, missed, progressM, `reachedOnArrival` (bila tiba dalam radius) |
| `off-route-enter` / `off-route-exit` | jarak menyamping, posisi |
| `arrival` | endpointOffsetM, progressM, totalDistanceM |
| `sesi_selesai` | reason, status, legsSaved, plannedLegs, fixesLogged, eventsLogged, durationS |
| `sesi_terputus` | reason `aplikasi_ditutup_sebelum_selesai`, lastLegIndex, fixesLogged, catatan |
| `gps_error` | code, message, source |
| `galat_aplikasi` | message, where (`onWatchPosition` / `engine.processFix`) |
| `audio_berubah` | trigger (`statechange` / `kembali_foreground`), state, ok |
| `wake_lock` | status (`aktif` / `gagal`), trigger atau message |
| `jaringan_berubah` | online, trigger, effectiveType/downlink/rtt/saveData |
| `visibilitas_berubah` | state, hidden |

### Ekspor
Nama berkas memakai cap waktu lokal `YYYYMMDD-HHMMSS` + id sesi, contoh:
`posisi-kapal_uji_20261223-050545_<id>.json`.
- **JSON**: `{exportedAt, app, schema, session, fixes[], events[], report}`.
- **CSV posisi**: `seq; waktu_iso; waktu_ms; uji; fase; sumber; lat; lon; akurasi_m; altitude_m;
  altitude_akurasi_m; kecepatan_nav_kmh; kecepatan_nav_knot; kecepatan_gps_kmh; heading_deg;
  diterima; alasan_tolak; anchor_ulang; progres_m; jarak_menyamping_m; di_luar_rute;
  target_berikut; sisa_ke_target_m`.
- **CSV kejadian**: `seq; waktu_iso; waktu_ms; uji; tipe; target_id; target; repeat; alasan;
  sisa_m; peringatan_m; kecepatan_kmh; progres_m; jarak_menyamping_m; jarak_tujuan_m;
  bunyi_dimainkan; audio_ok; data_json`.
- **GPX**: jejak posisi diterima (titik mentah lengkap tetap di JSON/CSV).
- `report.totals`: `legs`, `fixes`, `accepted`, `acceptedInLeg`, `acceptedWaiting`, `rejected`,
  `accuracy {count, mean, median, min, max, p95}`, `warnings`, `beeps`, `missed`.
- `report.virtualAnalysis[]`: hasil interval tambahan, dilabeli analisis log (bukan bunyi alarm).

---

## 5. Log forensik tahapan build

Catatan: urutan merekonstruksi tahapan aktual pengerjaan. Semua keputusan dan temuan dicatat apa
adanya; tidak ada klaim uji jalan nyata.

| Tahap | Pekerjaan | Berkas | Keputusan / temuan |
|---|---|---|---|
| 0 | Inventarisasi kebutuhan & batasan Tahap 1 | — | Menetapkan ruang lingkup, aturan yang ditunda, larangan menyalin aset aplikasi lain, dan kebutuhan log forensik |
| 1 | Utilitas geografi & format | `js/geo.js` | Jarak great-circle meter; konversi 1 nmi = 1852 m; 1 knot = 1,852 km/jam; format desimal Indonesia; validasi lat/lon |
| 2 | Rute, waypoint, aturan ekor | `js/route.js` | Rute polyline-capable; proyeksi titik; waypoint `Awal`, `T1…`, `Tujuan`; aturan ekor `< interval/2`; rute terbalik menghitung ulang target; fixture `Y.rte` 4 titik = 224,04 km / 120,97 nmi, 16 penanda |
| 3 | Penyaring GPS | `js/fix-filter.js` | Tolak akurasi >200 m, lompatan (kecepatan tersirat >180 km/jam, min 25 m, atau gap panjang), waktu/koordinat tidak valid; konfirmasi anchor ulang 2 posisi; median kecepatan untuk gerbang diam |
| 4 | Mesin navigasi satu Uji | `js/engine.js` | Progres, keluar/masuk rute 200 m, mulai/batal pengingat, target terlewati, tiba 2× dalam 50 m, gerbang diam 2 km/jam |
| 5 | Pengingat & audio | `js/reminders.js`, `js/audio.js` | Episode 3 beep berjeda 1/2/5 dtk, default 2 dtk; tanpa tombol konfirmasi; Web Audio oscillator tanpa file eksternal; getar bila tersedia |
| 6 | Penyimpanan | `js/storage.js` | Kunci per fix/kejadian agar tulis cepat dan tahan refresh; pointer sesi aktif; hapus sesi membersihkan semua kunci terkait |
| 7 | Ringkasan & analisis log | `js/summary.js` | Laporan dari data mentah; metrik akurasi, peringatan, bunyi, target terlewat; analisis interval tambahan terpisah dan tidak dihitung sebagai alarm |
| 8 | Ekspor | `js/export.js` | JSON lengkap, CSV posisi, CSV kejadian, GPX; CSV `;` + koma desimal + BOM; nama berkas berpola |
| 9 | UI & render laporan | `index.html`, `css/styles.css`, `js/ui-report.js` | Peta penuh + bottom sheet, HUD, riwayat, ringkasan; atribusi OSM terlihat; ikon SVG kapal; label analisis log jelas |
| 10 | Pengendali aplikasi | `js/app.js` | Alur setup → sesi → Uji → ringkasan; mode Campuran/Manual; swap endpoint; anti-duplikat penyimpanan; log mentah + field turunan terpisah; hook lingkungan |
| 11 | Perbaikan bug saat integrasi pertama | `js/app.js` | `settingsErrors is not defined` pada `updateSettingsVisuals` → diganti `settingErrors`; setelah perbaikan halaman memuat tanpa galat konsol |
| 12 | Penyelesaian pengendali & pengikatan DOM | `js/app.js` | Menyelesaikan handler riwayat/ringkasan/ekspor/hapus, pemulihan sesi terputus, pengikatan seluruh ID, `init()` |
| 13 | Smoke test browser pertama | browser lokal | Setup/pratinjau 4,08 km → 4 target/5 penanda; sesi Campuran 4 Uji penuh; ekspor 4 berkas; mode Manual; filter lompatan + anchor ulang; episode 3 beep live (jeda 2000 ms, `audioOk:true`, `audioState:'running'`) |
| 14 | Temuan ringkasan setelah Uji selesai | `js/engine.js`, `tests/engine.test.mjs` | Tiba dalam radius 50 m bisa terjadi sebelum progres menyentuh ujung; target `Tujuan` sebelumnya masih tampak "Sedang diberi peringatan". Engine kini menandai target tercapai saat tiba (`waypoint-passed`, `reachedOnArrival:true`); ditambah uji regresi (total 11 uji) |
| 15 | Pemisahan data mentah vs turunan & kejelasan laporan | `js/summary.js`, `js/export.js`, `js/ui-report.js` | `speedKmh` ditegaskan sebagai kecepatan navigasi median; CSV memisahkan kecepatan nav vs GPS; total `accepted` dipecah `acceptedInLeg`/`acceptedWaiting`; UI menampilkan hint posisi diterima saat menunggu |
| 16 | Uji jalur pemulihan & lingkungan | `js/app.js` | Reload saat sesi aktif → status `terputus`, Uji `sebagian`, event `sesi_terputus`, pointer aktif dibersihkan, ringkasan terbuka dengan peringatan; event offline/online dan visibilitas/audio kembali foreground tercatat |
| 17 | Pengerasan UX terakhir | `js/app.js` | Hint `runHint` menampilkan peringatan bila Wake Lock gagal/tidak didukung; toast penghapusan sesi dari ringkasan kini tampil benar setelah reset ke setup |
| 18 | Dokumentasi & handover | `README.md`, `HANDOVER.md`, `FORENSIK.md` | Baseline forensik untuk dibandingkan dengan hasil uji darat |
| 19 | QA label target & keluar rute | `js/route.js`, `js/engine.js`, `tests/engine.test.mjs` | Ditemukan label titik awal `T1` membuat target pertama tampil `T2`. Start kini `Awal`, checkpoint `T1…`, endpoint `Tujuan`, `targetNumber` dihitung terpisah. Progres saat keluar rute juga benar-benar ditahan (sebelumnya mengikuti proyeksi). Unit test diperbarui dengan asersi label dan progres tertahan |
| 20 | APK Android uji darat | `android/`, `.github/workflows/android-apk.yml`, `js/export.js`, `js/app.js` | Pembungkus WebView memuat aset dari dalam APK, meminta izin lokasi presisi, menahan layar dengan `FLAG_KEEP_SCREEN_ON`, dan menyimpan ekspor ke `Unduhan/PosisiKapal` lewat jembatan `saveTextFile`. Build di GitHub Actions dan diterbitkan sebagai rilis `android-tahap1` |
| 21 | GPS live & titik awal tidak dikunci | `js/app.js`, `index.html` | Fase pengaturan kini memakai `watchPosition` terus-menerus: marker kapal dan lingkaran akurasi tampil serta bergerak, pil menunjukkan “GPS live”. Tombol **Pakai lokasi GPS** mengisi titik awal dan mengikutinya hingga Uji dimulai; input manual/pilih peta mematikan mode ikuti; rute dikunci saat Mulai. Peta tidak lagi memakai koordinat demo Jayapura; tampilan awal Indonesia lalu memusat ke posisi pengguna pada fix pertama |

### Perubahan/keputusan yang memengaruhi perbandingan hasil
1. **Kecepatan**: `speedKmh` pada fix = kecepatan navigasi dari median filter, bukan kecepatan mentah
   perangkat. Kecepatan perangkat ada di `raw.speedKmh`, `rawSpeedKmh`, `deviceSpeedKmh`, dan CSV
   `kecepatan_gps_kmh`.
2. **Total diterima**: `totals.accepted` mencakup posisi fase `menunggu`; selalu lihat `acceptedInLeg`
   dan `acceptedWaiting` saat membandingkan dengan jumlah posisi di dalam Uji.
3. **Tiba**: `arrival` dan `waypoint-passed` untuk `Tujuan` dapat muncul pada fix yang sama; progres
   saat tiba bisa sedikit di bawah total rute (mis. 4060 m dari 4083 m) karena pemicu tiba adalah
   radius 50 m, bukan ujung garis.
4. **Uji 1 Mode Campuran** memakai `trigger: otomatis`; Uji 2+ dan semua Uji mode Manual menunggu
   tombol. Pada smoke test, `uji_dimulai` Uji 2–4 memiliki trigger tombol mulai, bukan otomatis.
5. **Wake Lock** tidak tersedia di browser headless pengujian sehingga event `wake_lock` berstatus
   `gagal`; ini bukan kegagalan logika aplikasi, tetapi di perangkat nyata perlu dicek manual.
6. **Analisis interval tambahan** hanya muncul di laporan setelah data mentah tersedia dan diberi label
   analisis log; tidak pernah memicu bunyi.

---

## 6. Bukti pengujian lokal

### 6.1 Unit test (`node --test tests\engine.test.mjs`) — 11 lulus
1. Konversi jarak & kecepatan konsisten.
2. `Y.rte`: 224,04 km / 120,97 nmi, 16 penanda berlabel `Awal`, `T1`–`T14`, `Tujuan`.
3. Aturan ekor rute 4,06 km / interval 500 m tidak membuat titik 4,0 km; label `Awal`, `T1`–`T7`, `Tujuan`.
4. Proyeksi titik ke rute dan jarak menyamping.
5. Rute terbalik menghitung titik dari awal baru.
6. `FixFilter` menolak akurasi >200 m dan lompatan mustahil.
7. `FixFilter` anchor ulang setelah dua posisi baru konsisten.
8. Engine: pengingat, titik terlewati, dan tiba; label peringatan `T1…Tujuan`, bukan `Awal`.
9. Engine: kendaraan diam tidak memulai pengingat baru.
10. Engine: tiba dalam radius 50 m menandai target `Tujuan` tercapai (`reachedOnArrival:true`, 4/4 target).
11. Engine: keluar rute menghentikan pengingat baru, menahan progres, lalu menandai target terlewati saat kembali ke rute.

### 6.2 Smoke test browser lokal (Chromium/Electron embedded, `http://localhost:8080/`)
Geolocation dimock di halaman (bukan GPS nyata); tidak ada mode simulasi di dalam aplikasi.
Rute sintetis: A `-4.539346, 136.870504` → B `-4.502626, 136.870504`, panjang
`4083,083346 m` (4,08 km / 2,20 nmi). Kecepatan mock 40 km/jam, akurasi 5–8 m, satu fix per detik
timestamp sintetis.

| Skenario | Hasil yang teramati |
|---|---|
| Muat halaman awal | Tanpa galat konsol; peta Leaflet + atribusi OSM tampil; pengaturan default 1 km, peringatan 200 m (20%), jeda 2 dtk, maks. 4 Uji, Campuran |
| Pratinjau rute | "4,08 km (2,20 nmi)", "4 target pengingat · 5 penanda"; label `Awal` dan `T1…` (sebelum perbaikan F-09, target pertama sempat tampil `T2`) |
| Mulai sesi Campuran | Langsung `running` Uji 1/4 A→B, `trigger: otomatis`, HUD target `T1`, GPS pill "Mencari GPS…" lalu "GPS aktif · ±5 m" |
| Logging mentah | Fix pertama menyimpan `raw {latitude, longitude, accuracy, altitude, altitudeAccuracy, heading, speedMps, speedKmh, timestampMs}`; kecepatan nav median ~40 km/jam, kecepatan GPS ~40 km/jam |
| Penolakan lompatan | Fix lompatan dicatat `accepted:false`, `rejectReason:'lompatan'`; hint menampilkan "terakhir ditolak: lompatan tidak wajar"; total 39 diterima, 1 ditolak |
| Episode pengingat T1 | `warning-start` pada sisa 180 m (ambang 200 m saat bergerak); 3× `warning-beep` dengan `gapMs:2000`, `repeat` 1–3, `audioOk:true`, `audioState:'running'`; lalu `warning-complete`; target terlewati → `warning-cancel`, `waypoint-passed` |
| Uji 1 tiba | `arrival` + `waypoint-passed` Tujuan `reachedOnArrival:true`; `uji_disimpan` `storedAs:'selesai'`, `savedTrigger:'otomatis'`; `uji_menunggu` Uji 2 |
| Uji 2 (Campuran) | Menunggu tombol; 2 fix fase `menunggu` diterima dan dicatat; tombol **Mulai Uji 2** memulai B→A; tiba → auto-save; total 2 Uji selesai |
| Anchor ulang | Dua fix baru konsisten di titik awal Uji 3: fix pertama `accepted:false, rejectReason:'lompatan'`; fix kedua `accepted:true, reanchor:true`, fase `menunggu` |
| Uji 3 parsial | 30 fix diterima, progres 600 m; tombol simpan manual → `uji_disimpan` `storedAs:'sebagian'`, `savedTrigger:'tombol_simpan'`, `requestedReason:'simpan_manual'`; Uji 4 menunggu |
| Uji 4 tiba | Auto-save; `sesi_selesai` `reason:'semua_uji_selesai'`, `status:'selesai'`, `legsSaved:4`, `fixesLogged:648`, `eventsLogged:57` (event selesai menjadi ke-58); pointer `pk_uji_darat_v1_active` = `null` |
| Ringkasan 4 Uji | Total posisi mentah 648 = 646 diterima (640 dalam Uji + 6 menunggu) + 2 ditolak; status "Selesai · 4/4 Uji tersimpan"; 4 kartu Uji; target `Tujuan` tidak lagi "Sedang diberi peringatan" |
| Ekspor | 4 tombol menghasilkan `posisi-kapal_uji_…json`, `posisi-kapal_jejak_…gpx`, `posisi-kapal_gps_…csv`, `posisi-kapal_kejadian_…csv` + toast; payload JSON berisi 648 fix, 58 event, 4 laporan Uji, `schema:'posisi-kapal/uji-darat/1'` |
| Mode Manual (2 Uji) | Sesi mulai `armed`: "Sesi siap", tombol "Mulai Uji 1", tanpa tombol simpan; setelah mulai dan tiba muncul `manualArrivalBanner` + tombol "Simpan Uji & Selesai"; Uji belum tersimpan sampai tombol ditekan; simpan → Uji 1 `selesai` `savedTrigger:'tombol_simpan'`, Uji 2 siap di B; Uji 2 diakhiri di tengah jalan → `sebagian`/`sesi_diakhiri`; ringkasan status `dihentikan`, pointer aktif `null` |
| Pemulihan sesi terputus | Sesi aktif 17 fix di-reload → sesi `terputus`, Uji 1 `sebagian` `endReason:'terputus'`, event `sesi_terputus` dengan `fixesLogged:17`, pointer aktif `null`, ringkasan terbuka + toast peringatan, riwayat bertag "Terputus" |
| Ambil GPS titik awal | Mock `getCurrentPosition` → koordinat terisi, `startMeta.source='gps'`, pill "GPS siap · ±9 m", toast penguncian |
| Pilih titik di peta | Tombol titik akhir aktif, hint "Ketuk peta untuk titik akhir", klik peta → koordinat akhir terisi, pin & pratinjau muncul, mode pilih berakhir |
| Offline/online | Event `offline` → pill "Offline", toast peringatan, event `jaringan_berubah online:false`; event `online` → pill "Online", event `online:true` |
| Visibilitas & audio | `hidden` → event `visibilitas_berubah hidden:true`; kembali `visible` → event `hidden:false`, `audio_berubah` trigger `kembali_foreground` ok, permintaan `wake_lock` baru |
| Riwayat: ekspor & hapus | Tombol ekspor riwayat membuat berkas; hapus sesi aktif ditolak dengan toast; setelah sesi diakhiri, hapus → semua kunci sesi/fix/event hilang, ringkasan kembali ke setup, toast "Sesi dihapus dari perangkat." |

Catatan keterbatasan pengujian:
- Browser uji tidak menampilkan jendela terlihat sehingga `browser.screenshot` gagal; verifikasi
  dilakukan lewat DOM, localStorage, event, dan konsol (0 galat).
- Timestamp fix sintetis tidak sinkron dengan jam dinding, sehingga statistik durasi/ketepatan waktu
  di ringkasan sintetis tidak bermakna (mis. selisih negatif). Ini artefak data uji, bukan rumus aplikasi.
- Wake Lock gagal di lingkungan headless dan tercatat `wake_lock: gagal`; aplikasi menampilkan
  peringatan agar pengguna mengatur layar tetap menyala manual. Di APK, layar ditahan native.
- Web Audio berstatus `running` dan 3 beep tercatat, tetapi kenyaringan fisik tidak dapat dinilai
  dari lingkungan headless.
- Belum ada pengujian GPS nyata, layar terkunci, panggilan telepon, atau perubahan orientasi di HP.

### 6.3 QA ulang setelah perbaikan label (23 Des 2026)

Server uji tanpa cache (`localhost:8081`), rute sintetis sama (4083,083 m), interval 500 m,
peringatan 50% (250 m), jeda 1000 ms, maks. 3 Uji, Campuran, analisis log 1 km.

| Skenario | Hasil |
|---|---|
| Pratinjau | `8 target pengingat · 9 penanda`; penanda peta `Awal`, `1`–`7`, `Tujuan`; waypoint `Awal`, `T1`–`T7`, `Tujuan` |
| Peringatan T1 | `warning-start` pada sisa 240 m (≤250 m), `targetNumber:1`; 3 beep dengan selisih timestamp **1001 ms** dan **998 ms**, `audioOk:true`, `audioState:'running'`; `warning-complete` |
| Keluar rute | Menyimpang bertahap 10 m/dtk sampai 210 m: banner "Di luar rute: 210 m…", progres **tetap 0,70 km**, tanpa pengingat baru walau sisa ke T2 210 m |
| Kembali ke rute | Menyamping 200 m: `off-route-exit`, progres lanjut 0,79 km, `warning-start` T2; 3 beep dengan selisih 1007/994 ms |
| Uji 1 tiba | Auto-save `selesai` `savedTrigger:'otomatis'`; 222 fix diterima, 2 ditolak `lompatan` (artefak lompatan sintetis saat menyimpang), progres 4070 m, offset tiba 13,1 m |
| Uji 2 B→A | Target dihitung ulang `Awal`, `T1`–`T7`, `Tujuan`; 204 fix diterima, 0 ditolak; auto-save saat tiba |
| Ringkasan 2 Uji | Kartu Uji 1 dan Uji 2 menampilkan target `T1`–`T7` + `Tujuan`; blok analisis log 1 km untuk kedua Uji; status `dihentikan` setelah 2/3 Uji |
| Ekspor | JSON/GPX/CSV posisi/CSV kejadian terbentuk; GPX & JSON memuat `Awal`, `T1`, `Tujuan`; CSV posisi memuat `kecepatan_nav_kmh`, `kecepatan_nav_knot`, `kecepatan_gps_kmh`; CSV kejadian memuat `bunyi_dimainkan`, `audio_ok` |
| Konsol | 0 galat |

Catatan: pada ringkasan sintetis, kolom bunyi bisa tampil `0/3 (+3 lewat)` karena timestamp beep
memakai jam dinding sedangkan fix memakai timestamp sintetis yang bergeser. Pada data GPS nyata
keduanya memakai waktu perangkat yang sama.

### 6.4 QA GPS live & titik awal tidak terkunci (23 Des 2026)

Halaman QA sementara `qa-live.html` memakai `navigator.geolocation.watchPosition` tiruan agar fix
bisa dipancarkan manual; halaman ini **tidak** disertakan dalam paket aplikasi.

| Skenario | Hasil |
|---|---|
| Sebelum fix | 0 marker; pil “Mencari GPS…” |
| Fix live pertama | Marker kapal muncul, lingkaran akurasi tampil, pil **“GPS live · ±12 m”** |
| Tombol lokasi | Peta memusat ke posisi; toast “Lokasi Anda ditampilkan (±12 m). Posisi terus diperbarui.”; marker tetap tampil |
| Pakai lokasi GPS | Kolom titik awal terisi; hint berubah menjadi “Titik awal mengikuti lokasi GPS Anda secara langsung…”; rute pratinjau terbentuk |
| Bergerak ~25 m | Titik awal ikut berubah (−4,539346 → −4,539120) dan pratinjau diperbarui |
| Edit manual | Mode ikuti berhenti; fix berikutnya tidak menimpa nilai manual |
| Mulai Uji | Rute & titik awal terkunci; pane Uji tampil `Uji 1/4 · A → B`; pil “Mencari GPS…” lalu “GPS aktif · ±6 m”; sesi `aktif`, 1 Uji `berjalan`, target `Awal/Tujuan`, start/end sesuai |
| Konsol | 0 galat |

Catatan: pada uji sintetis, satu fix pertama bisa ditolak `lompatan` karena timestamp fix tiruan
sangat rapat; pada GPS nyata jarak/waktu mengikuti perangkat.

---

## 7. Deployment HTTPS & APK untuk uji darat di HP

### 7.1 APK Android (disarankan untuk uji di HP)

**Rilis APK:** `https://github.com/tokosusan-wq/posisi-kapal-uji-darat/releases/tag/android-tahap1`

- Berkas: `posisi-kapal-uji-darat-tahap1.apk` + `apk-sha256.txt` (Android 8+), versi `1.1-tahap1`;
  APK 79.079 byte. SHA-256 build ini: `7dd7859492b8f08bdc98b928231e066223e1abc1d71ba258528ab311470845d1`
  (cocok dengan aset `apk-sha256.txt`).
- APK membungkus aset web yang sama; Leaflet dan tile OSM tetap memerlukan internet.
- Perbedaan dari browser: layar ditahan menyala secara native, izin lokasi Android diminta saat
  dibuka, ekspor disimpan ke `Unduhan/PosisiKapal`, tautan luar dibuka di browser.
- GPS live: saat pengaturan, marker kapal + lingkaran akurasi tampil dan bergerak; tombol
  **Pakai lokasi GPS** mengisi titik awal dan mengikutinya sampai Uji dimulai, lalu rute dikunci.
- Cara pasang: unduh APK di HP → buka → izinkan **Instal aplikasi tidak dikenal** bila diminta →
  instal → buka → izinkan lokasi **Saat digunakan** dan aktifkan **Lokasi presisi**.
- **Penting saat memperbarui APK:** build uji ditandatangani kunci debug yang dibuat ulang di setiap
  build CI. Jika instalasi ditolak karena tanda tangan berbeda, **hapus aplikasi lama lebih dulu**
  (data sesi di localStorage ikut terhapus), lalu pasang APK baru.
- APK ditandatangani dengan kunci debug dan hanya untuk uji darat, bukan distribusi produksi.
- Build ulang: jalankan workflow **Build Android APK** di GitHub Actions (manual), atau ikuti
  `android/README.md` untuk build lokal.

### 7.2 Aplikasi web (GitHub Pages)

**Status deployment (23 Des 2026): AKTIF via GitHub Pages**
- URL aplikasi: **https://tokosusan-wq.github.io/posisi-kapal-uji-darat/**
- Repositori: `https://github.com/tokosusan-wq/posisi-kapal-uji-darat` (branch `main`, Pages dari root)
- Verifikasi online: HTTP 200, `window.isSecureContext === true`, Leaflet + tile OSM termuat,
  `navigator.geolocation` tersedia, atribusi OSM tampil, 0 galat konsol; seluruh aset `js/`/`css/`
  dan dokumen mengembalikan 200.

GPS di browser HP hanya aktif pada konteks aman: **HTTPS** atau `localhost`. Untuk deployment ulang
atau hosting alternatif, pilih salah satu:

1. **GitHub Pages** — unggah seluruh isi folder `posisi-kapal` ke repositori (tanpa `node_modules`;
   tidak ada dependensi build) lalu aktifkan Pages dari branch utama. Hasil: `https://<user>.github.io/<repo>/`.
   Modul ES dan path relatif (`css/…`, `js/…`) langsung bekerja.
2. **Cloudflare Pages** — hubungkan repo atau unggah langsung folder; tidak perlu perintah build,
   output directory = root.
3. **Netlify Drop / Netlify** — seret folder atau hubungkan repo; build command kosong, publish
   directory = root.
4. **Hosting statis lain** (VPS/Nginx, Firebase Hosting, dsb.) — pastikan HTTPS valid dan seluruh
   berkas tersaji apa adanya dengan tipe MIME yang benar untuk `.js` (`text/javascript`).

Setelah terunggah:
- Buka URL HTTPS di HP, izinkan lokasi (dan tetap izinkan saat diminta), naikkan volume media,
  matikan mode senyap, atur layar tetap menyala.
- Uji terlebih dahulu di halaman yang sama: tombol **Pakai lokasi GPS**, **Tes bunyi**, mulai sesi
  pendek, dan pastikan pill GPS menjadi "GPS aktif".
- Koneksi internet tetap dibutuhkan untuk memuat Leaflet/tile OSM saat halaman dibuka; tile yang
  sudah termuat mungkin tetap terlihat sementara bila koneksi putus. Ini bukan peta offline.

---

## 8. Checklist uji darat

Persiapan:
- [ ] Pilih sarana: **APK Android** dari halaman rilis (disarankan) atau browser HTTPS.
- [ ] HP terisi daya, layar disetel tetap menyala, volume media maksimal, mode senyap mati.
- [ ] Browser (disarankan Chrome/Edge Android terbaru) membuka URL HTTPS; izin lokasi diberikan.
      Di APK, izinkan lokasi **Saat digunakan** dan aktifkan **Lokasi presisi**.
- [ ] Aplikasi tetap di depan selama seluruh Uji; jangan mengunci layar atau berpindah aplikasi.
- [ ] Catat merek/tipe HP, versi OS, browser/aplikasi, dan cara HP dipasang.
- [ ] Lakukan **Tes bunyi** dan pastikan terdengar 3×.
- [ ] Tentukan rute lurus/aman untuk uji, titik A dan B, interval aktif, persentase peringatan,
      jeda ulang, mode, dan jumlah Uji.

Skenario minimum yang disarankan:
- [ ] **S1 — Setup**: rute 2 titik dengan koordinat atau peta; cek jarak km + nmi, jumlah target,
      aturan ekor, dan minimal satu interval tambahan (mis. 200 m/500 m) sebagai analisis log.
- [ ] **S2 — Campuran 2 Uji**: Uji 1 A→B mulai otomatis; Uji 2 B→A menunggu tombol **Mulai Uji 2**;
      keduanya tersimpan otomatis saat tiba; tidak ada Uji ganda di ringkasan/riwayat.
- [ ] **S3 — Manual 2 Uji**: sesi siap, mulai manual, tiba menampilkan banner + tombol simpan manual,
      Uji 1 tersimpan `selesai`, Uji 2 dimulai manual. Bila memungkinkan, akhiri Uji 2 di tengah
      untuk menguji simpan `sebagian`/`sesi_diakhiri`.
- [ ] **S4 — Pengingat**: amati dan catat bunyi 3× pada tiap target, jeda aktual (1/2/5 dtk), perilaku
      saat berhenti di dekat target (tidak boleh memulai episode baru), dan saat keluar rute >200 m.
- [ ] **S5 — Variasi interval**: bila aman, ulangi singkat dengan interval 200 m atau 500 m dan
      peringatan 50%; catat noise/sensitivitas GPS.
- [ ] **S6 — Gangguan**: singkat keluar rute lalu kembali; bila ada, catat GPS hilang/tertunda atau
      refresh halaman (akan ditandai `terputus` dan data tetap bisa diekspor).

Setelah tiap sesi:
- [ ] Buka **Ringkasan**, periksa status, jumlah Uji, total posisi, ringkasan per Uji.
- [ ] Ekspor **JSON lengkap**, **CSV posisi GPS**, **CSV kejadian**, dan **GPX**
      (di APK tersimpan di `Unduhan/PosisiKapal`).
- [ ] Catat pengamatan manual (bunyi terdengar/tidak, jeda terasa, layar padam/tidak, GPS melompat,
      perilaku di tikungan/putar balik) dengan waktu relatif terhadap sesi.

---

## 9. Data yang perlu dikembalikan untuk perbandingan

Untuk setiap sesi uji darat, kirim:
1. Berkas ekspor: `.json` (wajib), `.csv` posisi, `.csv` kejadian, `.gpx` (bila memungkinkan).
   Di APK, berkas ada di `Unduhan/PosisiKapal` HP.
2. Catatan singkat: HP/OS/browser atau versi APK, mode, interval aktif, persen peringatan, jeda,
   jumlah Uji, kondisi langit/GPS, dan kejadian tak terduga (layar padam, pindah aplikasi, sinyal hilang).
3. Pengamatan subjektif bunyi: berapa kali terdengar, apakah tepat 3×, perkiraan jeda, apakah ada
   bunyi yang terpotong/tidak terdengar.
4. Foto tangkapan layar bila ada (opsional).

Cara membandingkan dengan log build ini:
- Cocokkan `schema`, `appVersion`, dan daftar event aktual terhadap §4–§5.
- Bandingkan `fixes[].accepted/rejectReason/reanchor` dengan perilaku filter di §2; cari alasan
  penolakan yang tidak terduga atau anchor ulang berlebihan.
- Cocokkan waktu `warning-start`/`warning-beep` dengan jarak sisa (`remainingM`) dan kecepatan;
  periksa apakah selisih antar `warning-beep` mendekati `gapMs` yang dipilih (1/2/5 dtk) dan
  apakah selalu 3 beep sebelum `warning-complete` atau dibatalkan oleh `warning-cancel`.
- Bandingkan `arrival` (offset ≤50 m, 2 posisi) dan `uji_disimpan` dengan ringkasan; pastikan
  tidak ada Uji ganda dan `Tujuan` tercapai pada Uji yang selesai.
- Periksa event `jaringan_berubah`, `visibilitas_berubah`, `audio_berubah`, `wake_lock`, `gps_error`
  untuk menjelaskan anomali bunyi/layar.
- Selisih waktu dapat dipengaruhi zona waktu perangkat vs `iso` UTC di data; gunakan `timestampMs`
  atau `iso` untuk analisis yang konsisten.

---

## 10. Addendum setelah uji darat

Tambahkan di bawah ini tanpa menghapus isi sebelumnya:

### Addendum 1 — [tanggal, sesi, HP/browser]
- Ringkasan temuan:
- Bukti (nama berkas ekspor / event / fix):
- Perbedaan dari baseline build:
- Tindakan lanjutan yang disepakati:
