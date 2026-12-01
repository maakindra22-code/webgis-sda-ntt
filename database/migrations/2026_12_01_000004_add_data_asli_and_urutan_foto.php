<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * - infrastruktur.data_asli : salinan data SHP saat impor {p:{...}, a:{...}, xy:[lon,lat]}
 *   -> dipakai untuk menandai kolom yang berbeda dari SHP & tombol "Kembalikan ke data SHP asli".
 * - infrastruktur_foto.urutan : urutan tampil (0 = foto utama di popup).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('infrastruktur', function (Blueprint $table) {
            $table->json('data_asli')->nullable()->after('atribut');
        });
        Schema::table('infrastruktur_foto', function (Blueprint $table) {
            $table->unsignedSmallInteger('urutan')->default(0)->after('tanggal_foto');
        });

        // titik yang sudah diimpor (belum pernah diedit) -> data saat ini = data SHP
        DB::statement("UPDATE infrastruktur SET data_asli = JSON_OBJECT(
            'p', JSON_OBJECT('nama', nama, 'kategori', kategori, 'kabupaten', kabupaten,
                             'wilayah_sungai', wilayah_sungai, 'status', status, 'tahun', tahun),
            'a', COALESCE(atribut, JSON_OBJECT()),
            'xy', JSON_ARRAY(lon, lat))
          WHERE data_asli IS NULL AND diubah_oleh IS NULL");
    }

    public function down(): void
    {
        Schema::table('infrastruktur', fn (Blueprint $t) => $t->dropColumn('data_asli'));
        Schema::table('infrastruktur_foto', fn (Blueprint $t) => $t->dropColumn('urutan'));
    }
};
