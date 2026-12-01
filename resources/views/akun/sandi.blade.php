@extends('layouts.pengaturan')
@section('judul', 'Ganti Password')

@section('isi')
  <h2>Ganti Password</h2>
  <p class="sub">Akun <b>{{ auth()->user()->username }}</b> · {{ auth()->user()->labelPeran() }}. Minimal 8 karakter, berisi huruf dan angka.</p>

  <div class="kartu">
    <form class="form" method="POST" action="{{ route('akun.sandi.simpan') }}">
      @csrf
      <label><span>Password lama</span>
        <input type="password" name="sandi_lama" required autocomplete="current-password">
        @error('sandi_lama')<div class="galat">{{ $message }}</div>@enderror
      </label>
      <label><span>Password baru</span>
        <input type="password" name="sandi_baru" required minlength="8" autocomplete="new-password">
        @error('sandi_baru')<div class="galat">{{ $message }}</div>@enderror
      </label>
      <label><span>Ulangi password baru</span>
        <input type="password" name="sandi_baru_confirmation" required minlength="8" autocomplete="new-password">
      </label>
      <div class="tombol">
        <button class="btn utama" type="submit">💾 Simpan password</button>
        <a class="btn" href="{{ route('peta') }}">Kembali ke peta</a>
      </div>
    </form>
  </div>
@endsection
