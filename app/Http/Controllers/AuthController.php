<?php

namespace App\Http\Controllers;

use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;

/**
 * Login dengan username + password (bcrypt di tabel users). Akun non-aktif ditolak.
 * Pembatasan: 5 kali gagal per username+IP -> dikunci 60 detik.
 */
class AuthController extends Controller
{
    public function tampil(): View
    {
        return view('auth.masuk');
    }

    public function masuk(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'username' => ['required', 'string', 'max:50'],
            'password' => ['required', 'string'],
        ], [], ['username' => 'nama pengguna']);

        $kunci = Str::lower($data['username']).'|'.$request->ip();
        if (RateLimiter::tooManyAttempts($kunci, 5)) {
            throw ValidationException::withMessages([
                'username' => 'Terlalu banyak percobaan. Coba lagi dalam '.RateLimiter::availableIn($kunci).' detik.',
            ]);
        }

        $kredensial = ['username' => Str::lower(trim($data['username'])), 'password' => $data['password'], 'aktif' => true];
        if (! Auth::attempt($kredensial, $request->boolean('ingat'))) {
            RateLimiter::hit($kunci, 60);
            throw ValidationException::withMessages(['username' => 'Nama pengguna atau password salah.']);
        }

        RateLimiter::clear($kunci);
        $request->session()->regenerate();
        $request->user()->forceFill(['terakhir_masuk' => now()])->save();

        // selalu ke peta (bukan "intended": URL terakhir bisa berupa file data/API yang diminta skrip)
        $request->session()->forget('url.intended');

        return redirect()->route('peta');
    }

    public function keluar(Request $request): RedirectResponse
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('masuk');
    }
}
