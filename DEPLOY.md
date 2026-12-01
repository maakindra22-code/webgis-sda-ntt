# Panduan Deploy — WebGIS SDA NTT (Laravel)

## A. Komputer lokal (XAMPP) — sudah berjalan
| Cara | Alamat |
|---|---|
| Apache XAMPP (Start **Apache** + **MySQL** di XAMPP Control Panel) | http://localhost/webgis-sda-ntt/public/ |
| Server pengembangan: `php artisan serve` di folder ini | http://localhost:8000 |

`.htaccess` di folder akar project menolak akses ke `.env`, `storage/` (foto, log, password awal), `vendor/` dll.
dan mengalihkan alamat lain ke `public/`. **Jangan dihapus.**

Agar bisa dibuka komputer lain di jaringan kantor: buka `http://<IP-komputer-ini>/webgis-sda-ntt/public/`
(izinkan Apache di Windows Firewall). Ganti dulu password MySQL `root` (lihat C.4).

## B. Server kantor / BBWS (produksi)
Kebutuhan: PHP 8.3+ (ekstensi pdo_mysql, mbstring, openssl, fileinfo, zip, intl, curl), MySQL/MariaDB 10.6+,
Apache (mod_rewrite) atau Nginx, Composer 2.

1. Salin folder project (tanpa `vendor/`, `.env`, `storage/app/private/*`) ke server, mis. `/var/www/webgis-sda-ntt`.
2. `composer install --no-dev --optimize-autoloader`
3. `cp .env.example .env` lalu isi:
   ```
   APP_ENV=production
   APP_DEBUG=false
   APP_URL=https://webgis.bbwsnt2.go.id      # alamat sebenarnya
   DB_DATABASE=webgis_sda_ntt
   DB_USERNAME=webgis                         # user khusus, bukan root
   DB_PASSWORD=<password kuat>
   SESSION_SECURE_COOKIE=true                 # bila memakai HTTPS
   ```
   lalu `php artisan key:generate`.
4. Database: buat DB + user (lihat C.4), lalu `php artisan migrate --force`.
5. Data:
   - Salin isi `webgis/data` project statis ke server, isi `WEBGIS_DATA_SUMBER`, jalankan `php artisan webgis:impor`, **atau**
   - pindahkan database dari komputer ini: `php artisan webgis:cadangkan` → ekstrak ZIP → `mysql -u webgis -p webgis_sda_ntt < webgis_*.sql`,
     dan salin folder `foto/` dari ZIP ke `storage/app/private/foto/`. Salin juga `storage/app/private/layer/`.
6. Akun: `php artisan webgis:pengguna-awal` (bila DB baru). Password di `storage/app/private/AKUN_AWAL_RAHASIA.txt` → catat → **hapus file**.
7. Hak tulis: `storage/` dan `bootstrap/cache/` harus bisa ditulis user web server (Linux: `chown -R www-data storage bootstrap/cache`).
8. Optimasi: `php artisan optimize` (ulangi setiap kali kode/`.env` berubah; `php artisan optimize:clear` untuk membatalkan).
9. Web server — **DocumentRoot harus folder `public/`**:
   ```apache
   <VirtualHost *:443>
       ServerName webgis.bbwsnt2.go.id
       DocumentRoot /var/www/webgis-sda-ntt/public
       <Directory /var/www/webgis-sda-ntt/public>
           AllowOverride All
           Require all granted
       </Directory>
       # SSLEngine on + sertifikat (Let's Encrypt / sertifikat instansi)
   </VirtualHost>
   ```
10. Jadwal cadangan: cron `* * * * * cd /var/www/webgis-sda-ntt && php artisan schedule:run >> /dev/null 2>&1`
    (Windows: Task Scheduler tiap 1 menit menjalankan `C:\xampp\php\php.exe C:\xampp\htdocs\webgis-sda-ntt\artisan schedule:run`).
    Cadangan harian 23.30 di `storage/app/private/cadangan/` (14 terbaru). **Salin rutin ke media lain.**

## C. Perawatan
1. **Perbarui data dari SHP** (di project statis): `python tools\convert_shp.py …` / `convert_layers.py ..`, lalu di sini
   `php artisan webgis:impor`. Titik yang sudah ada tidak ditimpa (hasil edit aman); titik baru ditambahkan; layer disalin ulang.
   `--perbarui` menimpa semua titik dengan data SHP (hasil edit hilang, riwayat tetap ada).
2. **SINBAD**: ambil ulang tabel ke `tools/sinbad_ntt.json` → `python tools\convert_sinbad.py` → `php artisan webgis:impor`
   (kondisi baru ditambahkan sebagai baris baru; riwayat TMA/volume tersimpan).
3. **Uji otomatis**: `php artisan test` (memakai database `webgis_sda_ntt_test`, data asli tidak tersentuh).
4. **Keamanan MySQL XAMPP**: akun `root` XAMPP tanpa password. Sebelum dibuka ke jaringan:
   ```sql
   CREATE USER 'webgis'@'localhost' IDENTIFIED BY '<password kuat>';
   GRANT ALL PRIVILEGES ON webgis_sda_ntt.* TO 'webgis'@'localhost';
   ALTER USER 'root'@'localhost' IDENTIFIED BY '<password root>';
   ```
   lalu sesuaikan `DB_USERNAME`/`DB_PASSWORD` di `.env` (dan phpMyAdmin `config.inc.php`).
5. **Log**: `storage/logs/laravel.log`. Bila error di produksi, cek di sini (APP_DEBUG tetap false).
