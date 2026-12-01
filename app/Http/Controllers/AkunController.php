<?php

namespace App\Http\Controllers;

use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rules\Password;
use Illuminate\View\View;

/** Ganti password akun sendiri (semua peran). Sesi di perangkat lain otomatis keluar. */
class AkunController extends Controller
{
    public function sandi(): View
    {
        return view('akun.sandi');
    }

    public function gantiSandi(Request $request): RedirectResponse
    {
        $request->validate([
            'sandi_lama' => ['required', 'current_password'],
            'sandi_baru' => ['required', 'confirmed', 'different:sandi_lama', Password::min(8)->letters()->numbers()],
        ], [
            'sandi_lama.current_password' => 'Password lama salah.',
            'sandi_baru.different' => 'Password baru harus berbeda dari password lama.',
        ], ['sandi_lama' => 'password lama', 'sandi_baru' => 'password baru']);

        $request->user()->forceFill(['password' => $request->input('sandi_baru')])->save();
        Auth::logoutOtherDevices($request->input('sandi_baru'));
        $request->session()->regenerate();

        return redirect()->route('akun.sandi')->with('pesan', 'Password berhasil diganti. Sesi di perangkat lain sudah dikeluarkan.');
    }
}
