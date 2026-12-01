<?php

namespace App\Http\Controllers;

use App\Models\InfrastrukturFoto;
use App\Models\InfrastrukturRiwayat;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

/**
 * Kelola akun (khusus admin): tambah, ubah nama/peran/status, reset password, hapus.
 * Pengaman: admin tidak bisa menonaktifkan/menurunkan/menghapus dirinya sendiri, dan minimal satu admin aktif.
 * Akun yang sudah punya riwayat perubahan tidak dihapus (agar jejak tetap utuh) — nonaktifkan saja.
 */
class PenggunaController extends Controller
{
    public function index(): View
    {
        $pengguna = User::query()->orderByRaw("FIELD(peran, 'admin', 'editor', 'tamu')")->orderBy('username')->get();
        $jumlahUbah = InfrastrukturRiwayat::query()->where('aksi', '!=', 'impor')
            ->selectRaw('user_id, COUNT(*) n')->groupBy('user_id')->pluck('n', 'user_id');

        return view('pengguna.index', compact('pengguna', 'jumlahUbah'));
    }

    public function buat(): View
    {
        return view('pengguna.form', ['u' => new User(['peran' => 'editor', 'aktif' => true])]);
    }

    public function simpan(Request $request): RedirectResponse
    {
        $d = $request->validate([
            'username' => ['required', 'string', 'min:3', 'max:50', 'regex:/^[a-z0-9._-]+$/', Rule::unique('users', 'username')],
            'name' => ['required', 'string', 'max:100'],
            'email' => ['nullable', 'email', 'max:150', Rule::unique('users', 'email')],
            'peran' => ['required', Rule::in(array_keys(User::PERAN))],
            'password' => ['nullable', 'string', 'min:8', 'max:100'],
        ], ['username.regex' => 'Username hanya huruf kecil, angka, titik, garis bawah, atau strip.'], $this->namaKolom());

        $diisi = $d['password'] ?? null;
        $sandi = $diisi ?: $this->sandiAcak();
        User::create([...$d, 'password' => $sandi, 'aktif' => true]);

        return redirect()->route('pengguna.index')->with('sandi_baru', [
            'username' => $d['username'], 'sandi' => $diisi ? null : $sandi,
        ])->with('pesan', "Akun {$d['username']} dibuat.");
    }

    public function ubah(User $pengguna): View
    {
        return view('pengguna.form', ['u' => $pengguna]);
    }

    public function perbarui(Request $request, User $pengguna): RedirectResponse
    {
        $d = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'email' => ['nullable', 'email', 'max:150', Rule::unique('users', 'email')->ignore($pengguna->id)],
            'peran' => ['required', Rule::in(array_keys(User::PERAN))],
            'aktif' => ['nullable', 'boolean'],
        ], [], $this->namaKolom());
        $d['aktif'] = $request->boolean('aktif');

        if ($pengguna->is($request->user()) && ($d['peran'] !== 'admin' || ! $d['aktif'])) {
            return back()->withInput()->withErrors(['peran' => 'Anda tidak bisa menurunkan peran atau menonaktifkan akun sendiri.']);
        }
        if ($this->adminTerakhir($pengguna) && ($d['peran'] !== 'admin' || ! $d['aktif'])) {
            return back()->withInput()->withErrors(['peran' => 'Harus ada minimal satu admin aktif.']);
        }

        $pengguna->update($d);

        return redirect()->route('pengguna.index')->with('pesan', "Akun {$pengguna->username} diperbarui.");
    }

    public function resetSandi(Request $request, User $pengguna): RedirectResponse
    {
        $sandi = $this->sandiAcak();
        $pengguna->forceFill(['password' => $sandi, 'remember_token' => Str::random(60)])->save();

        return redirect()->route('pengguna.index')
            ->with('sandi_baru', ['username' => $pengguna->username, 'sandi' => $sandi])
            ->with('pesan', "Password {$pengguna->username} direset. Sesi \"ingat saya\" akun itu dibatalkan.");
    }

    public function hapus(Request $request, User $pengguna): RedirectResponse
    {
        if ($pengguna->is($request->user())) {
            return back()->withErrors(['hapus' => 'Anda tidak bisa menghapus akun sendiri.']);
        }
        if ($this->adminTerakhir($pengguna)) {
            return back()->withErrors(['hapus' => 'Harus ada minimal satu admin aktif.']);
        }
        $adaJejak = InfrastrukturRiwayat::where('user_id', $pengguna->id)->where('aksi', '!=', 'impor')->exists()
            || InfrastrukturFoto::where('user_id', $pengguna->id)->exists();
        if ($adaJejak) {
            return back()->withErrors(['hapus' => "Akun {$pengguna->username} sudah punya riwayat perubahan/foto, jadi tidak dihapus agar jejaknya tetap utuh. Nonaktifkan saja akunnya."]);
        }
        $pengguna->delete();

        return redirect()->route('pengguna.index')->with('pesan', "Akun {$pengguna->username} dihapus.");
    }

    private function adminTerakhir(User $u): bool
    {
        return $u->peran === 'admin' && $u->aktif
            && User::where('peran', 'admin')->where('aktif', true)->where('id', '!=', $u->id)->doesntExist();
    }

    private function sandiAcak(): string
    {
        return Str::password(12, symbols: false);
    }

    private function namaKolom(): array
    {
        return ['username' => 'username', 'name' => 'nama lengkap', 'peran' => 'peran', 'password' => 'password'];
    }
}
