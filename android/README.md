# APK Android — Posisi Kapal Uji Darat

APK ini adalah pembungkus WebView untuk aplikasi yang sama dengan versi web.
Aset `index.html`, `js/`, dan `css/` disalin ke `app/src/main/assets/www`
saat build, sehingga APK selalu memuat versi kode yang dibangun.

## Build otomatis (dipakai untuk rilis uji)

Workflow `.github/workflows/android-apk.yml` dijalankan manual dari GitHub
Actions. Hasilnya diterbitkan sebagai aset GitHub Releases dengan tag
`android-tahap1`:

- APK: `posisi-kapal-uji-darat-tahap1.apk`
- Checksum: `apk-sha256.txt`

## Build lokal

Prasyarat: JDK 17, Android SDK (platform 34, build-tools 34.0.0), Gradle 8.7.

```powershell
cd C:\Users\useer\posisi-kapal
New-Item -ItemType Directory -Force android\app\src\main\assets\www | Out-Null
Copy-Item index.html android\app\src\main\assets\www\
Copy-Item js, css android\app\src\main\assets\www\ -Recurse -Force
cd android
gradle :app:assembleDebug
```

APK dihasilkan di `android\app\build\outputs\apk\debug\app-debug.apk`.

## Perilaku khusus APK

- Aset web dimuat dari `https://appassets.androidplatform.net/assets/www/index.html`.
- Layar ditahan menyala dengan `FLAG_KEEP_SCREEN_ON`; peringatan Wake Lock
  browser tidak ditampilkan saat berjalan di APK.
- Izin lokasi presisi diminta saat aplikasi dibuka.
- Ekspor JSON/CSV/GPX disimpan langsung ke `Unduhan/PosisiKapal` melalui
  jembatan `window.PosisiKapalAndroid.saveTextFile`.
- Tautan luar (mis. atribusi OSM) dibuka di browser.
- APK uji memakai tanda tangan debug; bukan untuk distribusi produksi.
