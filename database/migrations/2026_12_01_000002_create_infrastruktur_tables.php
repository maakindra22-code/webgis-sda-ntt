<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Data infrastruktur SDA (sumber awal: SHP BBWS NT II lewat webgis/data/infrastruktur.js).
 * - infrastruktur          : satu baris per titik, kunci = Kode Integrasi (kode_int)
 * - infrastruktur_garis    : geometri garis pengaman pantai / pengendali banjir (GeoJSON)
 * - infrastruktur_riwayat  : jejak setiap perubahan (impor, ubah atribut, pindah lokasi, foto)
 * - infrastruktur_foto     : foto kondisi (file di storage/app/public/foto)
 * - kamus_field            : label resmi per field atribut per kategori
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('infrastruktur', function (Blueprint $table) {
            $table->id();
            $table->string('kode_int', 32)->unique();
            $table->string('kategori', 32)->index();
            $table->string('nama');
            $table->string('kabupaten', 60)->nullable()->index();
            $table->string('wilayah_sungai', 60)->nullable()->index();
            $table->string('status', 30)->nullable()->index();
            $table->unsignedSmallInteger('tahun')->nullable();
            $table->decimal('lon', 10, 7);
            $table->decimal('lat', 10, 7);
            $table->json('atribut')->nullable();          // semua atribut asli SHP non-kosong
            $table->foreignId('diubah_oleh')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('infrastruktur_garis', function (Blueprint $table) {
            $table->id();
            $table->string('kode_int', 32)->index();
            $table->string('kategori', 32)->index();
            $table->string('nama')->nullable();
            $table->json('geometri');                     // GeoJSON LineString / MultiLineString, [lon, lat]
            $table->timestamps();
        });

        Schema::create('infrastruktur_riwayat', function (Blueprint $table) {
            $table->id();
            $table->foreignId('infrastruktur_id')->constrained('infrastruktur')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('aksi', 20);                   // impor | ubah | pindah | foto_tambah | foto_hapus
            $table->json('sebelum')->nullable();
            $table->json('sesudah')->nullable();
            $table->string('catatan', 500)->nullable();
            $table->timestamp('created_at')->useCurrent()->index();
        });

        Schema::create('infrastruktur_foto', function (Blueprint $table) {
            $table->id();
            $table->foreignId('infrastruktur_id')->constrained('infrastruktur')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('path');
            $table->string('keterangan', 300)->nullable();
            $table->date('tanggal_foto')->nullable();
            $table->timestamps();
        });

        Schema::create('kamus_field', function (Blueprint $table) {
            $table->id();
            $table->string('kategori', 32);
            $table->string('field', 40);
            $table->string('label');
            $table->unique(['kategori', 'field']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('kamus_field');
        Schema::dropIfExists('infrastruktur_foto');
        Schema::dropIfExists('infrastruktur_riwayat');
        Schema::dropIfExists('infrastruktur_garis');
        Schema::dropIfExists('infrastruktur');
    }
};
