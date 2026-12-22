# Posisi Kapal — Versi Uji Darat (Tahap 1)

Aplikasi web statis untuk uji darat posisi, interval titik, pengingat, dan perekam GPS.
Antarmuka berbahasa Indonesia, peta penuh Leaflet + OpenStreetMap, tanpa framework build.

## Aplikasi online (HTTPS)

**https://tokosusan-wq.github.io/posisi-kapal-uji-darat/**

Sudah aktif dan dapat dibuka dari HP untuk uji darat. Sumber: `https://github.com/tokosusan-wq/posisi-kapal-uji-darat`.

## Menjalankan lokal

```powershell
cd C:\Users\useer\posisi-kapal
python -m http.server 8080 --bind 127.0.0.1
```

Buka `http://localhost:8080/`.
Untuk GPS di HP, halaman **wajib** dibuka lewat HTTPS (atau localhost). `file://` dan HTTP biasa
tidak diizinkan browser seluler untuk geolocation. Lihat bagian Deployment di `HANDOVER.md`.

## Uji otomatis

```powershell
node --test tests\engine.test.mjs
# atau: npm test
```

Status terakhir: **11 lulus, 0 gagal**.

## Fitur Tahap 1

- Rute lurus dua titik A → B; titik awal dari koordinat manual, tombol **Pakai lokasi GPS** (sekali ambil
  lalu dikunci), atau pilih di peta. Titik akhir dari koordinat atau ketuk peta (pin dapat digeser).
- Interval titik aktif dapat diisi dalam meter / km / nmi, dibatasi 200 m–15 km, dengan preset
  200 m, 500 m, 1 km, 2 km. Tampilan jarak memakai km + nmi; kecepatan km/jam + knot.
- Aturan ekor: titik reguler dilewati bila tersisa < setengah interval dari tujuan; titik tujuan selalu ada.
- Peringatan hanya untuk **satu interval aktif**: 20% atau 50% sebelum target, dibunyikan 3× dengan jeda
  1 / 2 / 5 detik (default 2 detik), tanpa tombol konfirmasi. Perangkat diam tidak memulai episode baru.
- Interval tambahan yang dicentang hanya dianalisis dari log mentah setelah sesi dan ditandai
  sebagai analisis log, bukan bunyi alarm.
- Penyaring GPS: tolak akurasi >200 m dan lompatan tidak wajar; anchor ulang setelah 2 posisi baru konsisten.
  Keluar rute >200 m menahan progres dan menunda pengingat. Tiba butuh 2 posisi valid berturut-turut ≤50 m
  dari tujuan.
- Mode **Campuran** (default): Uji 1 A→B otomatis; Uji 2+ B→A menunggu tombol **Mulai Uji N**, lalu
  tersimpan otomatis saat tiba. Mode **Manual**: mulai dan simpan lewat tombol.
- 2–4 Uji bergantian arah; titik awal/akhir ditukar tiap Uji; auto-save tidak menggandakan Uji.
- Semua posisi mentah GPS disimpan apa adanya (termasuk yang ditolak beserta alasannya); progres dan
  kecepatan navigasi disimpan terpisah. Tidak ada road-snapping.
- Ringkasan sesi dan ekspor **JSON lengkap, CSV posisi GPS, CSV kejadian, GPX**.
- Pemulihan sesi terputus saat halaman dibuka kembali; data tetap dapat diekspor.
- Peringatan baterai/layar di UI: layar harus menyala, aplikasi di depan, volume media naik, mode senyap mati.

## Yang sengaja belum ada di Tahap 1

PWA/offline, peta offline, APK, integrasi Starlink, peringatan produksi (15 km / 3 km / tiap 5 menit),
mode start-otomatis Uji berikutnya, dan simulasi GPS dalam aplikasi. Tidak ada kode atau aset dari
aplikasi All-In-One OfflineMaps yang disalin.

## Struktur

| Berkas | Peran |
|---|---|
| `index.html` | Markup UI, Leaflet dari CDN, atribusi OSM |
| `css/styles.css` | Tampilan peta penuh, bottom sheet, HUD, ringkasan |
| `js/app.js` | Pengendali utama: sesi, Uji, GPS, HUD, penyimpanan aman, pemulihan |
| `js/engine.js` | Mesin navigasi satu Uji (progres, keluar rute, target, tiba) |
| `js/route.js` | Rute, proyeksi titik, pembuatan waypoint, rute terbalik |
| `js/fix-filter.js` | Penyaring GPS, median kecepatan, anchor ulang |
| `js/reminders.js` | Episode 3 bunyi berjeda |
| `js/audio.js` | Alarm Web Audio + getar |
| `js/storage.js` | Penyimpanan localStorage per posisi/kejadian |
| `js/summary.js` | Perhitungan laporan dan analisis interval tambahan |
| `js/export.js` | Ekspor JSON, CSV GPS, CSV kejadian, GPX |
| `js/ui-report.js` | Render riwayat dan ringkasan |
| `js/geo.js` | Jarak, arah, konversi, format angka Indonesia |
| `tests/engine.test.mjs` | 11 uji unit (`node:test`) |

## Dokumen

- **`HANDOVER.md`** — dokumen handover + forensik build: log setiap tahap, keputusan, skema data,
  hasil pengujian, keterbatasan, deployment HTTPS, checklist uji darat, dan format hasil yang diminta.
- **`FORENSIK.md`** — ringkasan forensik yang dapat dilampirkan saat membandingkan hasil uji jalan.

## Berkas referensi

`C:\Users\useer\Downloads\Y.rte` (rute 4 titik, 224,04 km / 120,97 nmi) hanya dipakai sebagai
fixture uji unit dan tidak disalin ke aplikasi.
