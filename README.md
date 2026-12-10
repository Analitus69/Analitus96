# DT Analyzer — Penampil Logfile Drive Test Nemo (.nmf)

Aplikasi web 100% sisi browser untuk membuka, mem-parse, memvisualisasikan, dan mengekspor logfile drive test telekomunikasi Nemo (`.nmf`) beserta referensi database BTS (`.csv`, `.xlsx`, `.nbf`).

## Menjalankan Proyek

```bash
npm install
npm run dev
```

Menjalankan unit test parser `.nmf`:

```bash
npm test
```

## Struktur Folder

```text
src/
├── parser/       # Field-map konfigurasi, parser streaming .nmf, Web Worker, merger GPS, & unit test
├── model/        # Tipe domain, konversi EARFCN->Band, Color Set, & katalog parameter 2G/3G/4G/5G
├── bts/          # Parser BTS (CSV/XLSX/.nbf), auto-detect kolom, pencocokan PCI/azimuth, & geometri juring
├── map/          # Komponen peta Leaflet Canvas (plotting, legenda, juring BTS, garis serving/neighbor)
├── charts/       # Grafik profil Recharts (sinkron dua arah dengan marker peta)
├── analysis/     # Persiapan Tahap 2 (hanya interface & stub provider KPI OSS / Elevasi)
└── components/   # Header, Toolbar Playback, Sidebar, Serving Info Panel, LogGrid, Dialog Color Set & Debug
public/samples/
└── bts_sample_gorontalo.csv   # Contoh file BTS CSV siap pakai
```

## Cara Pakai Singkat

1. **Tambah Logfile `.nmf`**: Klik tombol `+` di bagian Logfile sidebar kiri atau seret (drag & drop) satu/lebih file `.nmf`. Parsing berjalan di Web Worker dengan progress bar tanpa memblokir UI.
2. **Import BTS**: Buka tab `BTS` di sidebar kiri, unggah file `.csv`, `.xlsx`, atau `.nbf` (contoh tersedia di `public/samples/bts_sample_gorontalo.csv`). Jika nama kolom tidak dikenali otomatis, dialog pemetaan kolom akan muncul.
3. **Pilih Logfile & Parameter**: Klik sebuah logfile di daftar Logfile (atau centang beberapa logfile sekaligus untuk plotting bersamaan), lalu klik parameter pada pohon `Param` (`4G / 3G / 2G`).
4. **Inspeksi & Playback**: Klik titik pada peta, titik pada grafik, atau baris pada tabel `LogGrid` untuk sinkronisasi tiga arah. Panel Serving Cell menampilkan detail cell, garis cyan ke BTS serving beserta jarak (meter), dan tabel `RSRP detected set`.
5. **Ubah Color Set & Debug Record**: Buka menu `Alat` di toolbar untuk mengedit ambang batas warna (`Color Set`) atau memverifikasi baris mentah `.nmf` terhadap hasil parse (`Debug Record`).
6. **Ekspor CSV**: Klik tombol `Ekspor CSV` di header untuk mengunduh tabel sampel hasil gabungan.

## Cara Mengubah Field-Map Parser (.nmf)

Seluruh indeks kolom (0-based) untuk setiap record Nemo tersimpan terpusat di **`src/parser/fieldMap.ts`** (`DEFAULT_NMF_FIELD_MAP`):

- `gps`: `longitude` (default `3`), `latitude` (default `4`), `altitude` (default `5`).
- `cellmeasLte`: menggunakan deteksi pola dinamis `[integer kecil][carrier 5 digit berawalan 7][EARFCN][PCI]` dengan `offsetsFromCarrier` (`earfcn: 1`, `pci: 2`, `rssi: 3`, `rsrp: 4`, `rsrq: 5`) sehingga aman terhadap perbedaan panjang blok neighbor antar versi Nemo (9 field, 11 field, maupun ekstra kolom kosong).
- `ci.sinr`: default indeks `5`.
- `cqi.phyThroughputDlBps`: default indeks `6` (dikonversi otomatis bps → Mbps).
- `drate.appThroughputDlBps`: default indeks `6` (App. rate DL, bps → Mbps).
- `joinToleranceMs`: default `1000` ms (nearest-time join terhadap timestamp GPS).

Cukup ubah nilai indeks di `src/parser/fieldMap.ts` tanpa mengubah logika parser di `nmfParser.ts`, lalu verifikasi hasilnya melalui modal **Alat → Debug Record** atau jalankan `npm test`.
