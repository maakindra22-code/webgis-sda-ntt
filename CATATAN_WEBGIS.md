# WebGIS SDA NTT — versi Laravel

Versi server dari dashboard statis `D:\02. Kegiatan Perencanaan 2026\01. SISDA\02. WEBGIS\04. Project WEB GIS\WebGIS_SDA_NTT`.
Laravel 13 · PHP 8.5 (XAMPP) · MariaDB/MySQL database `webgis_sda_ntt`. Terpisah dari aplikasi `htdocs\bbws-sda`.
Panduan pasang & perawatan: **DEPLOY.md**.

## Menjalankan (lokal)
1. XAMPP Control Panel → Start **Apache** dan **MySQL**.
2. Buka http://localhost/webgis-sda-ntt/public/  (atau `php artisan serve` → http://localhost:8000)

## Peran
| Peran | Peta & popup | Kelola Data (edit, foto) | Riwayat & rekap CSV | Kelola pengguna |
|---|---|---|---|---|
| admin | ✓ | ✓ | ✓ | ✓ |
| editor | ✓ | ✓ | ✓ | – |
| tamu | ✓ | – | – | – |
Semua peran bisa mengganti password sendiri (menu akun → Ganti password).

## Tabel
| Tabel | Isi |
|---|---|
| `users` | akun: `username`, `peran` (admin / editor / tamu), `aktif`, `terakhir_masuk`, password bcrypt |
| `infrastruktur` | 2.555 titik; kunci `kode_int`; `lon`,`lat` WGS84; `atribut` JSON; `data_asli` (salinan SHP); `diubah_oleh` |
| `infrastruktur_garis` | 20 garis pengaman pantai / pengendali banjir (GeoJSON) |
| `infrastruktur_riwayat` | jejak perubahan (impor, ubah, pindah, kembalikan, foto) per pengguna, nilai sebelum/sesudah |
| `infrastruktur_foto` | foto kondisi (`storage/app/private/foto/<kode_int>/`), `urutan` (0 = utama), keterangan |
| `kamus_field` | label resmi field per kategori (729) |
| `sinbad_kondisi` | kondisi bendungan SINBAD, satu baris per pengambilan (riwayat TMA/volume) |

## Perintah Artisan
| Perintah | Fungsi |
|---|---|
| `webgis:impor [--perbarui]` | impor titik/garis/kamus/SINBAD + salin layer dari `WEBGIS_DATA_SUMBER`; titik lama tidak ditimpa kecuali `--perbarui` |
| `webgis:pengguna-awal` | akun admin/petugas/tamu, password acak → `storage/app/private/AKUN_AWAL_RAHASIA.txt` |
| `webgis:cadangkan [--simpan=N]` | ZIP database + foto → `storage/app/private/cadangan/`; terjadwal 23.30 (butuh `schedule:run`) |
| `test` | 24 uji otomatis (DB `webgis_sda_ntt_test`) |

## Halaman & route
| Route | Isi |
|---|---|
| `GET/POST /masuk`, `POST /keluar` | login username + password (5× gagal → kunci 60 dtk), "Ingat saya" |
| `GET /` | halaman peta (`resources/views/peta.blade.php`) |
| `GET /data/{nama}.js` | data peta: `infrastruktur` (DB, cache file), `sinbad` (DB), `koreksi` (kosong), layer tematik (`storage/app/private/layer`) |
| `GET /foto/{id}` | file foto (privat; dicek isinya JPG/PNG/WEBP, header nosniff) |
| `GET /api/infrastruktur/{kode}` | detail titik + data SHP asli + riwayat titik (semua peran) |
| `PUT /api/infrastruktur/{kode}` | simpan identitas, atribut, lokasi, urutan & keterangan foto — admin/editor |
| `POST /api/infrastruktur/{kode}/kembalikan` | kembalikan ke data SHP (`data_asli`); foto tidak dihapus — admin/editor |
| `POST …/foto`, `DELETE …/foto/{id}` | unggah (maks 10, dikompres di browser, isi diperiksa server) / hapus foto — admin/editor |
| `GET /api/riwayat`, `GET /api/rekap.csv` | 100 perubahan terbaru / rekap CSV (`;`) — admin/editor |
| `/akun/password` | ganti password sendiri; sesi di perangkat lain otomatis keluar (`auth.session`) |
| `/pengaturan/pengguna/…` | kelola pengguna (admin): tambah, ubah peran/status, reset password, hapus |

## Catatan teknis
- Frontend = salinan `webgis/css`, `js`, `img` versi statis di `public/`. `app.js` sama dengan versi statis;
  `edit.js` ditulis ulang untuk API; `js/sesi.js` diganti `window.SESI` yang diisi server di peta.blade.php.
- Semua URL di JS relatif (`data/…`, `api/…`, `img/…`) → aplikasi bisa berjalan di subfolder.
- Cache data titik memakai store **file** (±2 MB > `max_allowed_packet` MySQL XAMPP bila memakai tabel cache).
- Server tidak punya ekstensi GD → foto TIDAK diperkecil di server; browser yang mengompres (sisi 1600 px, JPEG 0,8).
- Pengaman akun: admin tidak bisa menurunkan/menonaktifkan/menghapus diri sendiri, minimal 1 admin aktif,
  akun yang punya riwayat tidak bisa dihapus (nonaktifkan saja).
- `.htaccess` di akar project: tolak dotfile, alihkan semua ke `public/` (melindungi `.env` & `storage/` di htdocs).

## Pos hidrologi
- Layer `pos_curah_hujan`, `pos_duga_air`, `pos_klimatologi` (104 titik) = file di `storage/app/private/layer/`,
  disalin oleh `webgis:impor` dari project statis (dibuat `tools/convert_pos_hidrologi.py`). Simbol & popup di `public/js/app.js`.
  Di server: salin 3 file itu ke `storage/app/private/layer/` server (tidak ikut git).

## Bahaya banjir InaRISK
- Layer `bahaya_banjir` (65 poligon kelas × kab/kota, ±3,4 MB) = file di `storage/app/private/layer/`, disalin oleh
  `webgis:impor` dari project statis (dibuat `tools/convert_bahaya_banjir.py`). Di server: salin file itu (tidak ikut git).

## Cari Koordinat
- `public/js/koordinat.js` = salinan dari project statis (`webgis/js/koordinat.js`), dimuat di `peta.blade.php` setelah app.js;
  tombol `#tKoordinat` di toolbar kanan. Tidak butuh server/API (konversi UTM di browser).

## Tahapan
- [x] Tahap 1–2: project, database, migrasi, impor data & akun awal
- [x] Tahap 3: route data berlogin (titik, garis, kamus, SINBAD, layer tematik)
- [x] Tahap 4: halaman peta + login Laravel (peran admin/editor/tamu dari server)
- [x] Tahap 5: Kelola Data → simpan langsung ke database + upload foto + riwayat + rekap CSV
- [x] Tahap 6: kelola pengguna, ganti password, uji otomatis, cadangan terjadwal, pengamanan Apache, panduan deploy
- [ ] Deploy ke server BBWS (butuh akses server & domain dari pengelola TI) — langkah di DEPLOY.md
