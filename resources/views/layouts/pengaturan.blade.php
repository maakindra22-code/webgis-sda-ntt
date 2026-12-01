@php($akun = auth()->user())
<!doctype html>
<html lang="id" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>@yield('judul') · Dashboard Infrastruktur SDA</title>
  <link rel="icon" href="{{ asset('img/logo-pu.jpg') }}">
  <link rel="stylesheet" href="{{ asset('css/pengaturan.css') }}?v={{ filemtime(public_path('css/pengaturan.css')) }}">
  <script>try { if (localStorage.getItem("webgis-tema") === "dark") document.documentElement.setAttribute("data-theme", "dark"); } catch (e) {}</script>
</head>
<body>
  <header class="atas">
    <div class="isi">
      <img src="{{ asset('img/logo-pu.jpg') }}" alt="Logo Kementerian PU">
      <div>
        <h1>DASHBOARD INFRASTRUKTUR SDA</h1>
        <p>BBWS NUSA TENGGARA II @SISDA</p>
      </div>
      <nav>
        <a href="{{ route('peta') }}">← Peta</a>
        @if ($akun->isAdmin())
          <a href="{{ route('pengguna.index') }}" @class(['on' => request()->routeIs('pengguna.*')])>Kelola Pengguna</a>
        @endif
        <a href="{{ route('akun.sandi') }}" @class(['on' => request()->routeIs('akun.*')])>Ganti Password</a>
        <form method="POST" action="{{ route('keluar') }}" class="inline">@csrf<button type="submit">⎋ Keluar ({{ $akun->username }})</button></form>
      </nav>
    </div>
  </header>
  <main>
    @if (session('pesan'))
      <div class="pesan" role="status">{{ session('pesan') }}</div>
    @endif
    @if ($errors->has('hapus'))
      <div class="pesan salah" role="alert">{{ $errors->first('hapus') }}</div>
    @endif
    @yield('isi')
  </main>
</body>
</html>
