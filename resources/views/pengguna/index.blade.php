@extends('layouts.pengaturan')
@section('judul', 'Kelola Pengguna')

@section('isi')
  <div class="baris-judul">
    <div>
      <h2>Kelola Pengguna</h2>
      <p class="sub">Admin &amp; Editor boleh mengubah data dan foto; Tamu hanya melihat. Akun nonaktif tidak bisa masuk.</p>
    </div>
    <a class="btn utama" href="{{ route('pengguna.buat') }}">＋ Tambah pengguna</a>
  </div>

  @if (session('sandi_baru') && session('sandi_baru.sandi'))
    <div class="sandi-baru" role="alert">
      Password untuk <b>{{ session('sandi_baru.username') }}</b>: <code>{{ session('sandi_baru.sandi') }}</code><br>
      <span class="kecil">Hanya ditampilkan sekali. Catat dan sampaikan langsung ke pemilik akun; minta diganti setelah login pertama.</span>
    </div>
  @endif

  <div class="kartu tabel-wrap">
    <table>
      <thead>
        <tr><th>Username</th><th>Nama</th><th>Peran</th><th>Status</th><th>Terakhir masuk</th><th>Perubahan data</th><th>Aksi</th></tr>
      </thead>
      <tbody>
        @foreach ($pengguna as $u)
          <tr @class(['nonaktif' => ! $u->aktif])>
            <td><b>{{ $u->username }}</b>@if ($u->is(auth()->user())) <span class="kecil">(Anda)</span>@endif</td>
            <td>{{ $u->name }}@if ($u->email)<br><span class="kecil">{{ $u->email }}</span>@endif</td>
            <td><span class="lencana p-{{ $u->peran }}">{{ $u->labelPeran() }}</span></td>
            <td>{!! $u->aktif ? '<span class="aktif-ya">Aktif</span>' : '<span class="aktif-tidak">Nonaktif</span>' !!}</td>
            <td>{{ $u->terakhir_masuk?->format('d/m/Y H:i') ?? '–' }}</td>
            <td>{{ number_format($jumlahUbah[$u->id] ?? 0, 0, ',', '.') }}</td>
            <td class="aksi"><div class="aksi-isi">
              <a class="btn kecil" href="{{ route('pengguna.ubah', $u) }}">Ubah</a>
              <form method="POST" action="{{ route('pengguna.reset', $u) }}" class="inline"
                    onsubmit="return confirm('Reset password {{ $u->username }}? Password lama langsung tidak berlaku.')">
                @csrf <button class="btn kecil">Reset password</button>
              </form>
              @unless ($u->is(auth()->user()))
                <form method="POST" action="{{ route('pengguna.hapus', $u) }}" class="inline"
                      onsubmit="return confirm('Hapus akun {{ $u->username }}?')">
                  @csrf @method('DELETE') <button class="btn kecil bahaya">Hapus</button>
                </form>
              @endunless
            </div></td>
          </tr>
        @endforeach
      </tbody>
    </table>
  </div>
  <p class="kecil">Akun yang sudah pernah mengubah data tidak bisa dihapus (agar riwayat tetap utuh) — nonaktifkan lewat tombol Ubah.</p>
@endsection
