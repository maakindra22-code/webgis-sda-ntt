@php($akun = auth()->user())
<!doctype html>
<html lang="id" data-theme="light" data-peran="{{ $akun->peran }}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="csrf-token" content="{{ csrf_token() }}">
  <title>Dashboard Infrastruktur SDA · BBWS NT II</title>
  <link rel="icon" href="{{ asset('img/logo-pu.jpg') }}">
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
  <link rel="stylesheet" href="https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.css">
  <link rel="stylesheet" href="{{ asset('css/style.css') }}?v={{ filemtime(public_path('css/style.css')) }}">
  <script>
    // Pengganti js/sesi.js versi statis: identitas pengguna kini dari sesi Laravel (server).
    window.SESI = (function () {
      var akun = @json(['u' => $akun->username, 'nama' => $akun->name, 'peran' => $akun->peran]);
      var LABEL = @json(\App\Models\User::PERAN);
      return {
        labelPeran: function (p) { return LABEL[p] || p; },
        ambil: function () { return akun; },
        wajibMasuk: function () { return akun; },
        bolehEdit: function () { return akun.peran === "admin" || akun.peran === "editor"; },
        keluar: function () { document.getElementById("formKeluar").submit(); }
      };
    })();
  </script>
</head>
<body>
  <!-- ================= HEADER ================= -->
  <header class="topbar">
    <div class="brand">
      <img class="logo" src="{{ asset('img/logo-pu.jpg') }}" alt="Logo Kementerian PU">
      <div>
        <h1>DASHBOARD INFRASTRUKTUR SDA</h1>
        <p>BBWS NUSA TENGGARA II @SISDA</p>
      </div>
    </div>
    <div class="top-aksi">
      <button id="btnKelola" class="btn-kelola" aria-label="Kelola data: edit infrastruktur dan foto" aria-expanded="false">
        <span aria-hidden="true">✎</span><span class="tk">KELOLA DATA</span><span id="badgeKoreksi" class="badge-n" hidden>0</span>
      </button>
      <button id="btnTema" class="theme-toggle" aria-label="Ganti tema terang/gelap">
        <span class="sun">☀</span><span class="knob"></span><span id="lblTema">LIGHT</span>
      </button>
      <div class="akun">
        <button id="btnAkun" class="btn-akun" aria-haspopup="true" aria-expanded="false">
          <span class="avatar" id="avatar">?</span><span class="nm-akun"><b id="namaAkun">–</b><small id="peranAkun"></small></span>
        </button>
        <div id="menuAkun" class="menu-akun" hidden>
          <div class="ma-head"><b id="namaAkun2"></b><small id="userAkun"></small></div>
          <a class="ma-link" href="{{ route('akun.sandi') }}">🔑 Ganti password</a>
          @if ($akun->isAdmin())
            <a class="ma-link" href="{{ route('pengguna.index') }}">👥 Kelola pengguna</a>
          @endif
          <button id="btnKeluar">⎋ Keluar</button>
        </div>
      </div>
      <form id="formKeluar" method="POST" action="{{ route('keluar') }}" hidden>@csrf</form>
    </div>
  </header>

  <!-- ================= STRIP STATISTIK ================= -->
  <section id="statStrip" class="stat-strip" aria-label="Ringkasan jumlah infrastruktur"></section>

  <!-- ================= PETA ================= -->
  <main class="map-wrap">
    <div id="map" aria-label="Peta infrastruktur SDA NTT"></div>

    <button id="btnPanel" class="fab-menu" aria-label="Buka panel layer">☰</button>

    <aside id="panel" class="panel hidden" aria-label="Panel layer">
      <div class="panel-head">
        <b>Layer &amp; Data</b>
        <button id="btnTutupPanel" class="close" aria-label="Tutup panel">✕</button>
      </div>
      <div class="panel-body">
        <div class="lbl">Layer infrastruktur</div>
        <ul id="layerList" class="layer-list"></ul>

        <div class="lbl">Layer tematik</div>
        <ul id="tematikList" class="layer-list"></ul>

        <div class="lbl">Peta dasar</div>
        <div id="basemapList" class="basemap-list"></div>

        <div class="lbl">Grafik per jenis</div>
        <div id="bars" class="bars"></div>

        <div class="lbl">Hasil (<span id="jumlah">0</span>)</div>
        <ul id="hasil" class="hasil"></ul>

        <p class="note">Sumber data: SHP Infrastruktur SDA kewenangan BBWS Nusa Tenggara II. <span id="versiData"></span></p>
      </div>
    </aside>

    <div class="toolbar" role="toolbar" aria-label="Alat peta">
      <button id="tZoomIn" title="Perbesar">+</button>
      <button id="tZoomOut" title="Perkecil">−</button>
      <button id="tKoordinat" title="Cari koordinat (DD, DMS, UTM, Google Maps, GeoJSON)" aria-label="Cari koordinat"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg></button>
      <button id="tHome" title="Tampilkan seluruh NTT">⌂</button>
      <button id="tBasemap" title="Ganti peta dasar">▦</button>
      <button id="tFull" title="Layar penuh">⛶</button>
      <button id="tPrint" title="Cetak peta">⎙</button>
    </div>

    <div id="koordinat" class="coord">Lat –, Lon –</div>

    <!-- Panel Kelola Data (diisi oleh js/edit.js) -->
    <aside id="kelola" class="panel kelola hidden" aria-label="Kelola data infrastruktur">
      <div class="panel-head">
        <b id="kelolaJudul">Kelola Data</b>
        <button id="btnTutupKelola" class="close" aria-label="Tutup panel kelola data">✕</button>
      </div>
      <div id="kelolaBody" class="panel-body"></div>
    </aside>
  </main>

  <!-- Penampil foto -->
  <div id="lightbox" class="lightbox" hidden>
    <button class="lb-tutup" aria-label="Tutup foto">✕</button>
    <button class="lb-nav lb-prev" aria-label="Foto sebelumnya">‹</button>
    <figure><img alt=""><figcaption></figcaption></figure>
    <button class="lb-nav lb-next" aria-label="Foto berikutnya">›</button>
  </div>

  <!-- ================= BAR FILTER BAWAH ================= -->
  <footer class="filterbar">
    <span class="flabel">FILTER</span>
    <select id="fKat" aria-label="Jenis infrastruktur"><option value="">Infrastruktur</option></select>
    <select id="fWs" aria-label="Wilayah sungai"><option value="">Wilayah Sungai</option></select>
    <select id="fKab" aria-label="Kabupaten/Kota"><option value="">Kab/Kota</option></select>
    <select id="fStatus" aria-label="Status"><option value="">Status</option></select>
    <button id="btnReset" class="btn-reset">⊘ Bersihkan</button>
    <input id="cari" class="cari" type="search" placeholder="🔍 Cari infrastruktur" aria-label="Cari infrastruktur" autocomplete="off">
    <span class="ver">WebGIS SDA NTT v0.4 · Laravel</span>
  </footer>

  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script src="https://unpkg.com/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js"></script>
  {{-- data hanya bisa diambil setelah login (route data.js) --}}
  <script src="{{ route('data.js', 'kabupaten') }}"></script>
  <script src="{{ route('data.js', 'infrastruktur') }}"></script>
  <script src="{{ route('data.js', 'koreksi') }}"></script>
  <script src="{{ route('data.js', 'sinbad') }}"></script>
  <script src="{{ asset('js/app.js') }}?v={{ filemtime(public_path('js/app.js')) }}"></script>
  <script src="{{ asset('js/koordinat.js') }}?v={{ filemtime(public_path('js/koordinat.js')) }}"></script>
  <script src="{{ asset('js/edit.js') }}?v={{ filemtime(public_path('js/edit.js')) }}"></script>
</body>
</html>
