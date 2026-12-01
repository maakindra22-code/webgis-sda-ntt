<?php

use App\Http\Controllers\AkunController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\PenggunaController;
use App\Http\Middleware\KhususAdmin;
use App\Http\Controllers\DataController;
use App\Http\Controllers\KelolaDataController;
use App\Http\Middleware\BolehEdit;
use App\Http\Middleware\PastikanAkunAktif;
use Illuminate\Support\Facades\Route;

// Belum login: halaman masuk
Route::middleware('guest')->group(function () {
    Route::get('/masuk', [AuthController::class, 'tampil'])->name('masuk');
    Route::post('/masuk', [AuthController::class, 'masuk'])->name('masuk.kirim');
});

// Sudah login & akun aktif. auth.session: sesi lama batal bila password diganti/direset.
Route::middleware(['auth', 'auth.session', PastikanAkunAktif::class])->group(function () {
    Route::post('/keluar', [AuthController::class, 'keluar'])->name('keluar');

    // Ganti password sendiri (semua peran)
    Route::get('/akun/password', [AkunController::class, 'sandi'])->name('akun.sandi');
    Route::post('/akun/password', [AkunController::class, 'gantiSandi'])->middleware('throttle:10,1')->name('akun.sandi.simpan');

    // Kelola pengguna (khusus admin)
    Route::middleware(KhususAdmin::class)->prefix('pengaturan/pengguna')->name('pengguna.')
        ->whereNumber('pengguna')->group(function () {
            Route::get('/', [PenggunaController::class, 'index'])->name('index');
            Route::get('/tambah', [PenggunaController::class, 'buat'])->name('buat');
            Route::post('/', [PenggunaController::class, 'simpan'])->name('simpan');
            Route::get('/{pengguna}/ubah', [PenggunaController::class, 'ubah'])->name('ubah');
            Route::put('/{pengguna}', [PenggunaController::class, 'perbarui'])->name('perbarui');
            Route::post('/{pengguna}/reset-password', [PenggunaController::class, 'resetSandi'])->name('reset');
            Route::delete('/{pengguna}', [PenggunaController::class, 'hapus'])->name('hapus');
        });

    // Halaman peta (tampilan dashboard)
    Route::view('/', 'peta')->name('peta');

    // File data peta: infrastruktur.js, sinbad.js, koreksi.js, layer tematik (sungai, DAS, WS, DI, batas, kabupaten)
    Route::get('/data/{nama}.js', [DataController::class, 'tampil'])
        ->where('nama', '[a-z0-9_]+')->name('data.js');

    // Foto infrastruktur (file privat)
    Route::get('/foto/{foto}', [KelolaDataController::class, 'tampilFoto'])->whereNumber('foto')->name('foto');

    // Kelola Data — baca (semua pengguna yang login)
    Route::prefix('api')->name('api.')->group(function () {
        Route::get('/infrastruktur/{infrastruktur:kode_int}', [KelolaDataController::class, 'detail'])->name('detail');

        // ubah data — admin & editor
        Route::middleware(BolehEdit::class)->group(function () {
            Route::get('/riwayat', [KelolaDataController::class, 'riwayat'])->name('riwayat');
            Route::get('/rekap.csv', [KelolaDataController::class, 'rekapCsv'])->name('rekap');
            Route::put('/infrastruktur/{infrastruktur:kode_int}', [KelolaDataController::class, 'simpan'])->name('simpan');
            Route::post('/infrastruktur/{infrastruktur:kode_int}/kembalikan', [KelolaDataController::class, 'kembalikan'])->name('kembalikan');
            Route::post('/infrastruktur/{infrastruktur:kode_int}/foto', [KelolaDataController::class, 'unggahFoto'])
                ->middleware('throttle:30,1')->name('foto.unggah');
            Route::delete('/infrastruktur/{infrastruktur:kode_int}/foto/{foto}', [KelolaDataController::class, 'hapusFoto'])
                ->whereNumber('foto')->name('foto.hapus');
        });
    });
});
