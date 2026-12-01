<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Akun WebGIS: login memakai username (bukan email), peran admin / editor / tamu.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('username', 50)->unique()->after('id');
            $table->string('email')->nullable()->change();
            $table->string('peran', 10)->default('tamu')->after('password'); // admin | editor | tamu
            $table->boolean('aktif')->default(true)->after('peran');
            $table->timestamp('terakhir_masuk')->nullable()->after('aktif');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['username', 'peran', 'aktif', 'terakhir_masuk']);
        });
    }
};
