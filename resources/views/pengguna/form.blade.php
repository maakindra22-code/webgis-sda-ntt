@extends('layouts.pengaturan')
@php($baru = ! $u->exists)
@section('judul', $baru ? 'Tambah Pengguna' : 'Ubah Pengguna')

@section('isi')
  <h2>{{ $baru ? 'Tambah Pengguna' : 'Ubah Pengguna: '.$u->username }}</h2>
  <p class="sub"><a href="{{ route('pengguna.index') }}">← Kembali ke daftar</a></p>

  <div class="kartu">
    <form class="form" method="POST" action="{{ $baru ? route('pengguna.simpan') : route('pengguna.perbarui', $u) }}">
      @csrf
      @unless ($baru) @method('PUT') @endunless

      @if ($baru)
        <label><span>Username</span>
          <input type="text" name="username" value="{{ old('username') }}" required maxlength="50" autocapitalize="none" spellcheck="false" autocomplete="off">
          <div class="catatan">Huruf kecil, angka, titik, garis bawah, atau strip. Tidak bisa diubah setelah dibuat.</div>
          @error('username')<div class="galat">{{ $message }}</div>@enderror
        </label>
      @endif

      <label><span>Nama lengkap</span>
        <input type="text" name="name" value="{{ old('name', $u->name) }}" required maxlength="100">
        @error('name')<div class="galat">{{ $message }}</div>@enderror
      </label>

      <label><span>Email (opsional)</span>
        <input type="email" name="email" value="{{ old('email', $u->email) }}" maxlength="150">
        @error('email')<div class="galat">{{ $message }}</div>@enderror
      </label>

      <label><span>Peran</span>
        <select name="peran">
          @foreach (\App\Models\User::PERAN as $kode => $label)
            <option value="{{ $kode }}" @selected(old('peran', $u->peran) === $kode)>{{ $label }}</option>
          @endforeach
        </select>
        <div class="catatan">Administrator: semua + kelola pengguna · Editor: ubah data &amp; foto · Tamu: hanya melihat.</div>
        @error('peran')<div class="galat">{{ $message }}</div>@enderror
      </label>

      @if ($baru)
        <label><span>Password (opsional)</span>
          <input type="password" name="password" minlength="8" maxlength="100" autocomplete="new-password">
          <div class="catatan">Kosongkan agar dibuatkan password acak (ditampilkan sekali setelah disimpan).</div>
          @error('password')<div class="galat">{{ $message }}</div>@enderror
        </label>
      @else
        <label class="cek"><input type="checkbox" name="aktif" value="1" @checked(old('aktif', $u->aktif))> Akun aktif (boleh masuk)</label>
      @endif

      <div class="tombol">
        <button class="btn utama" type="submit">💾 Simpan</button>
        <a class="btn" href="{{ route('pengguna.index') }}">Batal</a>
      </div>
    </form>
  </div>
@endsection
