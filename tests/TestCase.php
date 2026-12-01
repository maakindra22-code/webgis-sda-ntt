<?php

namespace Tests;

use App\Models\Infrastruktur;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /** Titik infrastruktur contoh (lengkap dengan data_asli seperti hasil `webgis:impor`). */
    protected function buatTitik(array $ubah = []): Infrastruktur
    {
        $p = array_merge([
            'kode_int' => '06.03.'.fake()->unique()->numerify('###########'),
            'kategori' => 'bendungan',
            'nama' => 'Bendungan Uji',
            'kabupaten' => 'Kupang',
            'wilayah_sungai' => 'WS Noelmina',
            'status' => 'Beroperasi',
            'tahun' => 2001,
            'lon' => 123.7454,
            'lat' => -10.1709,
            'atribut' => ['thn_selesa' => 2001, 'tinggi' => 45.5, 'tipe' => 'Urugan'],
        ], $ubah);
        $p['data_asli'] = [
            'p' => array_intersect_key($p, array_flip(['nama', 'kategori', 'kabupaten', 'wilayah_sungai', 'status', 'tahun'])),
            'a' => $p['atribut'],
            'xy' => [$p['lon'], $p['lat']],
        ];

        return Infrastruktur::create($p);
    }

    /**
     * Isi file berkepala JPEG (dikenali finfo sebagai image/jpeg). Server tidak punya ekstensi GD,
     * jadi UploadedFile::fake()->image() tidak bisa dipakai.
     */
    protected function jpegPalsu(): string
    {
        return "\xFF\xD8\xFF\xE0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00".str_repeat("\x00", 200)."\xFF\xD9";
    }
}
