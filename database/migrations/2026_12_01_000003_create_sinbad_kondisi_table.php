<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Kondisi terkini bendungan dari SINBAD (Rekapitulasi Pemantauan Kondisi Bendungan).
 * Satu baris per pengambilan per bendungan -> riwayat TMA/volume tersimpan; tampilan memakai baris terbaru.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sinbad_kondisi', function (Blueprint $table) {
            $table->id();
            $table->foreignId('infrastruktur_id')->constrained('infrastruktur')->cascadeOnDelete();
            $table->unsignedInteger('id_sinbad');
            $table->string('nama_sinbad', 60);
            $table->dateTime('waktu_baca')->nullable();   // waktu pembacaan TMA di SINBAD
            $table->dateTime('diambil_pada');             // waktu salinan diambil dari SINBAD
            $table->decimal('tma', 8, 2)->nullable();
            $table->decimal('tma_normal', 8, 2)->nullable();
            $table->decimal('elev_puncak', 8, 2)->nullable();
            $table->unsignedBigInteger('vol')->nullable();
            $table->unsignedBigInteger('vol_tma_normal')->nullable();
            $table->unsignedBigInteger('sisa_vol')->nullable();
            $table->decimal('sisa_pct', 5, 2)->nullable();
            $table->unsignedBigInteger('vol_efektif_desain')->nullable();
            $table->unsignedBigInteger('vol_efektif_kini')->nullable();
            $table->decimal('inflow', 10, 3)->nullable();
            $table->decimal('outflow', 10, 3)->nullable();
            $table->string('status_operasi', 30)->nullable();
            $table->string('keamanan_hidrolis', 30)->nullable();
            $table->string('keamanan_rembesan', 30)->nullable();
            $table->decimal('selisih_km', 8, 2)->nullable(); // selisih koordinat SINBAD vs SHP
            $table->timestamps();
            $table->unique(['infrastruktur_id', 'diambil_pada']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sinbad_kondisi');
    }
};
