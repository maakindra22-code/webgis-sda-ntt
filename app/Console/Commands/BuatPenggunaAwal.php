<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Str;

/**
 * Membuat akun awal (admin, petugas, tamu) dengan password acak.
 * Password TIDAK dicetak ke layar; ditulis ke storage/app/private/AKUN_AWAL_RAHASIA.txt
 * (di luar folder public, tidak bisa diakses lewat browser). Simpan baik-baik lalu hapus file itu.
 */
class BuatPenggunaAwal extends Command
{
    protected $signature = 'webgis:pengguna-awal';

    protected $description = 'Buat akun awal admin / petugas (editor) / tamu dengan password acak';

    public function handle(): int
    {
        $akun = [
            ['username' => 'admin', 'name' => 'Administrator SISDA', 'peran' => 'admin'],
            ['username' => 'petugas', 'name' => 'Petugas SISDA BBWS NT II', 'peran' => 'editor'],
            ['username' => 'tamu', 'name' => 'Tamu', 'peran' => 'tamu'],
        ];

        $baris = [];
        foreach ($akun as $a) {
            if (User::where('username', $a['username'])->exists()) {
                $this->line("- {$a['username']} sudah ada, dilewati.");

                continue;
            }
            $sandi = Str::password(12, symbols: false);
            User::create($a + ['password' => $sandi, 'aktif' => true]);
            $baris[] = "Username: {$a['username']}   Peran: {$a['peran']}   Password: {$sandi}";
            $this->info("+ {$a['username']} ({$a['peran']}) dibuat.");
        }

        if ($baris) {
            $file = storage_path('app/private/AKUN_AWAL_RAHASIA.txt');
            @mkdir(dirname($file), 0775, true);
            file_put_contents($file, "AKUN AWAL WebGIS SDA NTT (Laravel) - dibuat ".now()->format('d/m/Y H:i')."\n"
                ."RAHASIA: jangan diunggah/disebar. Catat, lalu hapus file ini. Ganti password setelah login pertama.\n\n"
                .implode("\n", $baris)."\n", FILE_APPEND);
            $this->warn('Password ditulis ke: '.$file);
        }

        return self::SUCCESS;
    }
}
