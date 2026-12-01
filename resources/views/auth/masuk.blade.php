<!doctype html>
<html lang="id" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Masuk · Dashboard Infrastruktur SDA</title>
  <link rel="icon" href="{{ asset('img/logo-pu.jpg') }}">
  <link rel="stylesheet" href="{{ asset('css/login.css') }}">
  <script>
    try { if (localStorage.getItem("webgis-tema") === "dark") document.documentElement.setAttribute("data-theme", "dark"); } catch (e) {}
  </script>
</head>
<body>
  <main class="wrap">
    <section class="info" aria-hidden="true">
      <div class="peta">
        <svg viewBox="0 0 400 220" class="garis">
          <path d="M20 150 C 70 120, 110 170, 160 140 S 250 90, 300 120 S 360 160, 390 130" />
          <path d="M10 190 C 80 170, 130 200, 190 180 S 290 150, 340 170" />
          <path d="M40 80 C 90 60, 140 100, 200 70 S 300 40, 380 70" />
        </svg>
        <span class="pin" style="left:22%;top:58%"></span>
        <span class="pin" style="left:48%;top:38%"></span>
        <span class="pin" style="left:70%;top:62%"></span>
        <span class="pin" style="left:84%;top:30%"></span>
      </div>
      <h2>Infrastruktur Sumber Daya Air<br>Nusa Tenggara Timur</h2>
      <p>Bendungan, bendung, embung, sumur air baku, sumur JIAT, mata air, serta prasarana pengendali daya rusak air
        kewenangan BBWS Nusa Tenggara II.</p>
    </section>

    <section class="kartu {{ $errors->any() ? 'goyang' : '' }}">
      <div class="brand">
        <img src="{{ asset('img/logo-pu.jpg') }}" alt="Logo Kementerian PU">
        <div>
          <h1>DASHBOARD INFRASTRUKTUR SDA</h1>
          <p>BBWS NUSA TENGGARA II @SISDA</p>
        </div>
      </div>

      <h3>Masuk</h3>
      <p class="sub">Gunakan akun yang diberikan administrator.</p>

      <form id="form" method="POST" action="{{ route('masuk.kirim') }}" autocomplete="on">
        @csrf
        <label for="user">Nama pengguna</label>
        <div class="medan"><span class="ik">👤</span>
          <input id="user" name="username" value="{{ old('username') }}" autocomplete="username" autocapitalize="none"
                 spellcheck="false" required autofocus>
        </div>
        <label for="sandi">Password</label>
        <div class="medan"><span class="ik">🔒</span>
          <input id="sandi" name="password" type="password" autocomplete="current-password" required>
          <button type="button" id="lihat" class="lihat" aria-label="Tampilkan password">Lihat</button>
        </div>
        <label class="ingat"><input type="checkbox" name="ingat" value="1" @checked(old('ingat'))> Ingat saya di perangkat ini</label>
        <div id="pesan" class="pesan" role="alert" @if (! $errors->any()) hidden @endif>{{ $errors->first() }}</div>
        <button type="submit" id="masuk" class="btn">Masuk</button>
      </form>
      <p class="kaki">Lupa password? Hubungi administrator SISDA BBWS NT II.</p>
    </section>
  </main>
  <footer class="ver">WebGIS SDA NTT v0.4 · Kementerian Pekerjaan Umum</footer>

  <script>
    document.getElementById("lihat").addEventListener("click", function () {
      var s = document.getElementById("sandi"), tampil = s.type === "password";
      s.type = tampil ? "text" : "password";
      this.textContent = tampil ? "Sembunyikan" : "Lihat";
      this.setAttribute("aria-label", tampil ? "Sembunyikan password" : "Tampilkan password");
    });
    document.getElementById("form").addEventListener("submit", function () {
      var b = document.getElementById("masuk"); b.disabled = true; b.textContent = "Memeriksa…";
    });
  </script>
</body>
</html>
