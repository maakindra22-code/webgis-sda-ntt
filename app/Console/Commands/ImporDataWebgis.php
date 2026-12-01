<?php

namespace App\Console\Commands;

use App\Models\Infrastruktur;
use App\Models\InfrastrukturGaris;
use App\Models\InfrastrukturRiwayat;
use App\Models\KamusField;
use App\Models\SinbadKondisi;
use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Impor data dari project WebGIS statis (webgis/data/*.js) ke MySQL.
 *
 *   php artisan webgis:impor                       # tambah titik baru + SINBAD; titik yang sudah ada TIDAK ditimpa
 *   php artisan webgis:impor --perbarui            # timpa juga titik yang sudah ada dengan data SHP (hati-hati: menimpa hasil edit)
 *   php artisan webgis:impor --sumber="D:\...\webgis\data"
 *
 * File infrastruktur.js & sinbad.js tetap dibuat oleh skrip Python (tools/convert_shp.py, tools/convert_sinbad.py).
 */
class ImporDataWebgis extends Command
{
    protected $signature = 'webgis:impor
        {--sumber= : Folder webgis/data dari project statis (default: WEBGIS_DATA_SUMBER di .env)}
        {--perbarui : Timpa titik yang sudah ada di database dengan data dari file}';

    protected $description = 'Impor titik infrastruktur, garis, kamus field & kondisi SINBAD dari webgis/data/*.js ke database';

    public function handle(): int
    {
        $folder = rtrim($this->option('sumber') ?: (string) config('webgis.data_sumber'), '\\/');
        if (! is_dir($folder)) {
            $this->error("Folder sumber tidak ditemukan: {$folder}");

            return self::FAILURE;
        }

        $teks = file_get_contents($folder.DIRECTORY_SEPARATOR.'infrastruktur.js');
        $titik = $this->bacaVariabel($teks, 'DATA_INFRASTRUKTUR')['features'];
        $garis = $this->bacaVariabel($teks, 'DATA_GARIS')['features'] ?? [];
        $kamus = $this->bacaVariabel($teks, 'KAMUS_FIELD') ?? [];
        unset($teks);

        DB::transaction(function () use ($titik, $garis, $kamus) {
            $this->imporTitik($titik);
            $this->imporGaris($garis);
            $this->imporKamus($kamus);
        });

        $this->salinLayer($folder);

        $sinbad = $folder.DIRECTORY_SEPARATOR.'sinbad.js';
        if (is_file($sinbad)) {
            DB::transaction(fn () => $this->imporSinbad($this->bacaVariabel(file_get_contents($sinbad), 'DATA_SINBAD')));
        } else {
            $this->warn('sinbad.js tidak ada, kondisi SINBAD dilewati.');
        }

        $this->newLine();
        $this->table(['Kategori', 'Jumlah titik'], Infrastruktur::query()
            ->selectRaw('kategori, COUNT(*) n')->groupBy('kategori')->orderBy('kategori')->get()
            ->map(fn ($r) => [$r->kategori, $r->n])->push(['TOTAL', Infrastruktur::count()]));

        return self::SUCCESS;
    }

    /**
     * Layer tematik (sungai, DAS, WS, DI, batas) & kabupaten.js tetap berupa file .js statis (window.LAYER_DATA[...]),
     * disalin ke folder privat dan disajikan oleh route /data/{nama}.js yang wajib login.
     */
    private function salinLayer(string $folder): void
    {
        $tujuan = (string) config('webgis.layer_folder');
        @mkdir($tujuan, 0775, true);
        $kecuali = ['infrastruktur.js', 'koreksi.js', 'pengguna.js', 'sinbad.js'];   // dari database / tidak dipakai
        $n = 0;
        foreach (glob($folder.DIRECTORY_SEPARATOR.'*.js') as $file) {
            if (in_array(basename($file), $kecuali, true)) {
                continue;
            }
            copy($file, $tujuan.DIRECTORY_SEPARATOR.basename($file));
            $n++;
        }
        $this->info("Layer: {$n} file disalin ke {$tujuan}.");
    }

    /** Ambil nilai JSON dari baris "window.NAMA = {...};" di file .js buatan skrip Python. */
    private function bacaVariabel(string $teks, string $nama): mixed
    {
        $awal = strpos($teks, 'window.'.$nama);
        if ($awal === false) {
            return null;
        }
        $awal = strpos($teks, '=', $awal) + 1;
        $akhir = strpos($teks, "\nwindow.", $awal);
        $json = rtrim(trim($akhir === false ? substr($teks, $awal) : substr($teks, $awal, $akhir - $awal)), ";");
        $nilai = json_decode($json, true, 512, JSON_THROW_ON_ERROR);
        if ($nilai === null) {
            throw new RuntimeException("Variabel {$nama} kosong / tidak valid");
        }

        return $nilai;
    }

    private function imporTitik(array $fitur): void
    {
        $ada = Infrastruktur::pluck('id', 'kode_int');
        $perbarui = (bool) $this->option('perbarui');
        $baru = $diperbarui = $dilewati = 0;
        $kodeBaru = [];
        $sekarang = now();

        $baris = [];
        foreach ($fitur as $f) {
            $p = $f['properties'];
            [$lon, $lat] = $f['geometry']['coordinates'];
            if ($ada->has($p['id']) && ! $perbarui) {
                $dilewati++;

                continue;
            }
            if ($ada->has($p['id'])) {
                $diperbarui++;
            } else {
                $baru++;
                $kodeBaru[] = $p['id'];
            }
            $baris[] = [
                'kode_int' => $p['id'],
                'kategori' => $p['kategori'],
                'nama' => $p['nama'],
                'kabupaten' => $p['kabupaten'] ?? null,
                'wilayah_sungai' => $p['wilayah_sungai'] ?? null,
                'status' => $p['status'] ?? null,
                'tahun' => $p['tahun'] ?? null,
                'lon' => $lon,
                'lat' => $lat,
                'atribut' => json_encode($p['a'] ?? new \stdClass, JSON_UNESCAPED_UNICODE),
                // salinan data SHP (acuan "kembalikan ke data asli" & penanda kolom yang diubah)
                'data_asli' => json_encode([
                    'p' => array_intersect_key($p, array_flip(['nama', 'kategori', 'kabupaten', 'wilayah_sungai', 'status', 'tahun'])),
                    'a' => $p['a'] ?? new \stdClass,
                    'xy' => [$lon, $lat],
                ], JSON_UNESCAPED_UNICODE),
                'created_at' => $sekarang,
                'updated_at' => $sekarang,
            ];
        }

        $kolom = ['kategori', 'nama', 'kabupaten', 'wilayah_sungai', 'status', 'tahun', 'lon', 'lat', 'atribut', 'data_asli', 'updated_at'];
        foreach (array_chunk($baris, 500) as $potong) {
            Infrastruktur::upsert($potong, ['kode_int'], $kolom);
        }

        // catat asal data untuk titik baru
        $id = Infrastruktur::whereIn('kode_int', $kodeBaru)->pluck('id');
        foreach ($id->chunk(500) as $potong) {
            InfrastrukturRiwayat::insert($potong->map(fn ($i) => [
                'infrastruktur_id' => $i, 'aksi' => 'impor', 'catatan' => 'Impor awal dari SHP BBWS NT II (infrastruktur.js)',
                'created_at' => $sekarang,
            ])->all());
        }

        $this->info("Titik: {$baru} baru, {$diperbarui} diperbarui, {$dilewati} sudah ada (dilewati".($perbarui ? '' : '; pakai --perbarui untuk menimpa').').');
    }

    private function imporGaris(array $fitur): void
    {
        InfrastrukturGaris::query()->delete();
        foreach ($fitur as $f) {
            InfrastrukturGaris::create([
                'kode_int' => $f['properties']['id'] ?? '',
                'kategori' => $f['properties']['kategori'],
                'nama' => $f['properties']['nama'] ?? null,
                'geometri' => $f['geometry'],
            ]);
        }
        $this->info('Garis: '.count($fitur).' fitur.');
    }

    private function imporKamus(array $kamus): void
    {
        $baris = [];
        foreach ($kamus as $kategori => $fields) {
            foreach ($fields as $field => $label) {
                $baris[] = ['kategori' => $kategori, 'field' => $field, 'label' => $label];
            }
        }
        foreach (array_chunk($baris, 500) as $potong) {
            KamusField::upsert($potong, ['kategori', 'field'], ['label']);
        }
        $this->info('Kamus field: '.count($baris).' label.');
    }

    private function imporSinbad(array $sinbad): void
    {
        $diambil = Carbon::createFromFormat('d/m/Y H:i:s', $sinbad['diambil']);
        $idInfra = Infrastruktur::whereIn('kode_int', array_keys($sinbad['data']))->pluck('id', 'kode_int');
        $n = 0;
        foreach ($sinbad['data'] as $kode => $s) {
            if (! $idInfra->has($kode)) {
                $this->warn("SINBAD {$s['nama_sinbad']}: kode {$kode} tidak ada di database, dilewati.");

                continue;
            }
            SinbadKondisi::updateOrCreate(
                ['infrastruktur_id' => $idInfra[$kode], 'diambil_pada' => $diambil],
                [
                    'id_sinbad' => $s['id'],
                    'nama_sinbad' => $s['nama_sinbad'],
                    'waktu_baca' => isset($s['waktu']) ? Carbon::parse($s['waktu']) : null,
                ] + array_intersect_key($s, array_flip([
                    'tma', 'tma_normal', 'elev_puncak', 'vol', 'vol_tma_normal', 'sisa_vol', 'sisa_pct',
                    'vol_efektif_desain', 'vol_efektif_kini', 'inflow', 'outflow',
                    'status_operasi', 'keamanan_hidrolis', 'keamanan_rembesan', 'selisih_km',
                ]))
            );
            $n++;
        }
        $this->info("SINBAD: {$n} bendungan (diambil {$sinbad['diambil']}).");
    }
}
