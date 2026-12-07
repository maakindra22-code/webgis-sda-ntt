/* WebGIS Infrastruktur SDA NTT - logika utama (Leaflet 1.9.4)
 * Data: webgis/data/infrastruktur.js (dibuat oleh tools/convert_shp.py dari SHP BBWS NT II)
 */
(function () {
  "use strict";

  // ---------- Konfigurasi kategori (sumber tunggal warna/ikon) ----------
  // Simbol marker: img/simbol/<kategori>.png (disiapkan oleh tools/siapkan_simbol.py dari "SIMBOLOGI ICON PETA").
  // warna = garis/grafik/judul popup (diambil dari warna badan pin), terang = teks strip statistik (latar navy),
  // s = ukuran simbol (px) pada zoom >= 10, z = prioritas tumpukan (simbol besar di atas sumur).
  var KATEGORI = {
    bendungan:          { label: "Bendungan",          warna: "#2f9e7e", terang: "#8dd2bc", s: 28, z: 900 },
    bendung:            { label: "Bendung",            warna: "#e0567a", terang: "#ff8fa8", s: 24, z: 800 },
    embung:             { label: "Embung",             warna: "#d9a300", terang: "#fece27", s: 22, z: 500 },
    sumur_air_baku:     { label: "Sumur Air Baku",     warna: "#8e6bbf", terang: "#c7a6ef", s: 18, z: 0 },
    sumur_jiat:         { label: "Sumur JIAT",         warna: "#d0462f", terang: "#ff8a6e", s: 18, z: 100 },
    mata_air:           { label: "Mata Air",           warna: "#1c8fc8", terang: "#5cc8ff", s: 22, z: 600 },
    pengaman_pantai:    { label: "Pengaman Pantai",    warna: "#4a7fb5", terang: "#8ab8e6", s: 24, z: 700 },
    pengendali_banjir:  { label: "Pengendali Banjir",  warna: "#d9a21b", terang: "#f9cc71", s: 24, z: 700 },
    pengendali_sedimen: { label: "Pengendali Sedimen", warna: "#e8732e", terang: "#f7a26b", s: 24, z: 700 }
  };
  function simbol(k) { return "img/simbol/" + k + ".png"; }

  var WARNA_STATUS = { "Beroperasi": "#2e8b57", "Tidak Beroperasi": "#b03a3a", "Tidak Diketahui": "#6c7a89" };

  // Field ringkas yang tampil di atas popup (label diambil dari Kamus Field)
  var RINGKAS = ["kondisi", "das", "kecamatan", "kelurahan", "kewenangan", "cat", "fungsu", "debiop", "luasdairsa", "manf_jiwa", "tagging"];
  var LABEL_CADANGAN = {
    kondisi: "Kondisi", das: "DAS", kecamatan: "Kecamatan", kelurahan: "Kelurahan", kewenangan: "Kewenangan",
    cat: "Cekungan Air Tanah", fungsu: "Fungsi Sumur", debiop: "Debit Operasi (L/dt)", luasdairsa: "Luas Daerah Irigasi (ha)", manf_jiwa: "Manfaat (jiwa)",
    tagging: "Tagging Project", kode_int: "Kode Integrasi"
  };

  var NTT_BOUNDS = L.latLngBounds([-11.1, 118.9], [-8.0, 125.2]);
  var DATA = window.DATA_INFRASTRUKTUR;
  var fitur = DATA.features;
  var garisData = (window.DATA_GARIS || { features: [] }).features;
  var KAMUS = window.KAMUS_FIELD || {};
  var kabupaten = window.DATA_KABUPATEN;
  var MAKS_DAFTAR = 300;
  var $ = function (id) { return document.getElementById(id); };

  // ---------- Peta & basemap ----------
  var map = L.map("map", { zoomControl: false, minZoom: 6, maxBounds: NTT_BOUNDS.pad(0.5), preferCanvas: true, renderer: L.canvas({ tolerance: 2 }) });
  // Server ubin OpenStreetMap menolak (403) permintaan tanpa header Referer, dan halaman file:// tidak pernah
  // mengirimnya. Karena itu basemap utama = Peta Jalan Esri; OSM hanya ditawarkan bila dibuka lewat http(s).
  var LEWAT_SERVER = /^https?:$/.test(location.protocol);
  var BASEMAP = {
    "Peta Jalan": L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 19, attribution: "Tiles &copy; Esri" }),
    "Citra Satelit": L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 19, attribution: "Tiles &copy; Esri" }),
    "Topografi": L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", {
      maxZoom: 17, attribution: "&copy; OpenTopoMap (CC-BY-SA)" }),
    "Gelap": L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 16, attribution: "Tiles &copy; Esri" })
  };
  if (LEWAT_SERVER) {
    BASEMAP.OpenStreetMap = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" });
  }
  var namaBasemap = Object.keys(BASEMAP);
  var basemapAktif = null;

  function setBasemap(nama) {
    if (basemapAktif) map.removeLayer(BASEMAP[basemapAktif]);
    BASEMAP[nama].addTo(map).bringToBack();
    basemapAktif = nama;
    Array.prototype.forEach.call($("basemapList").children, function (b) {
      b.classList.toggle("on", b.dataset.nama === nama);
    });
  }
  namaBasemap.forEach(function (n) {
    var b = document.createElement("button");
    b.textContent = n; b.dataset.nama = n;
    b.addEventListener("click", function () { setBasemap(n); });
    $("basemapList").appendChild(b);
  });
  setBasemap("Peta Jalan");
  map.fitBounds(NTT_BOUNDS);
  L.control.scale({ imperial: false, position: "bottomright" }).addTo(map);

  var legend = L.control({ position: "bottomleft" });
  legend.onAdd = function () {
    var div = L.DomUtil.create("div", "legend");
    div.innerHTML = "<b>Legenda</b><br>" + Object.keys(KATEGORI).map(function (k) {
      return swatch(k) + KATEGORI[k].label;
    }).join("<br>");
    return div;
  };
  legend.addTo(map);

  map.on("mousemove", function (e) {
    $("koordinat").textContent = "Lat " + e.latlng.lat.toFixed(5) + ", Lon " + e.latlng.lng.toFixed(5);
  });

  // ---------- Helper ----------
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function swatch(k) {
    return '<img class="sym" src="' + simbol(k) + '" alt="">';
  }
  // Angka bulat < 10.000 (mis. tahun) tidak diberi pemisah ribuan
  function fmt(n) {
    if (typeof n !== "number") return n;
    if (Number.isInteger(n) && Math.abs(n) < 10000) return String(n);
    return n.toLocaleString("id-ID");
  }
  function jml(n) { return n.toLocaleString("id-ID"); }  // jumlah: selalu pakai pemisah ribuan
  function label(kat, field) { return (KAMUS[kat] && KAMUS[kat][field]) || LABEL_CADANGAN[field] || field; }
  function isiSelect(el, nilai) {
    nilai.forEach(function (v) {
      var o = document.createElement("option");
      o.value = v[0]; o.textContent = v[1]; o.dataset.label = v[1]; el.appendChild(o);
    });
  }

  // ---------- Kondisi terkini bendungan dari SINBAD (data/sinbad.js, dibuat tools/convert_sinbad.py) ----------
  var SINBAD = window.DATA_SINBAD || { data: {} };
  function tglSinbad(s) {   // "2026-11-30 06:40:00" atau "30/11/2026 23:58:02" -> Date
    var m = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)/.exec(s || "") || null;
    if (m) return new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]);
    m = /^(\d\d)\/(\d\d)\/(\d{4}) (\d\d):(\d\d)/.exec(s || "");
    return m ? new Date(+m[3], m[2] - 1, +m[1], +m[4], +m[5]) : null;
  }
  function tglTeks(d) {
    return d ? d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) + " " +
      d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "–";
  }
  function kondisiSinbad(p) {
    var s = SINBAD.data[p.id];
    if (!s) return "";
    var angka = function (v, d) { return v == null ? "–" : v.toLocaleString("id-ID", { maximumFractionDigits: d == null ? 0 : d }); };
    var baris = function (l, v) { return "<tr><td>" + l + "</td><td>" + v + "</td></tr>"; };
    var lencana = function (v) {
      if (!v) return "–";
      var w = /normal/i.test(v) ? "#2e8b57" : /waspada/i.test(v) ? "#d9a400" : /siaga/i.test(v) ? "#e07b00" : /awas|bahaya/i.test(v) ? "#b03a3a" : "#6c7a89";
      return '<span class="badge" style="background:' + w + '">' + esc(v) + "</span>";
    };
    var baca = tglSinbad(s.waktu), ambil = tglSinbad(SINBAD.diambil);
    var umurHari = baca && ambil ? Math.floor((ambil - baca) / 864e5) : null;
    var terisi = s.sisa_pct != null ? Math.max(0, Math.min(100, 100 - s.sisa_pct)) : null;
    var selisihTma = s.tma != null && s.tma_normal != null ? s.tma - s.tma_normal : null;
    return '<div class="sinbad"><div class="sb-judul">Kondisi Terkini <span>· SINBAD</span></div>' +
      '<div class="sb-waktu">Pembacaan terakhir: <b>' + tglTeks(baca) + "</b>" +
      (umurHari != null && umurHari > 7 ? ' <span class="sb-lama">data ' + angka(umurHari) + " hari lalu</span>" : "") + "</div>" +
      (terisi != null ? '<div class="sb-bar" title="Keterisian tampungan = 100% − sisa volume tampungan (SINBAD)"><i style="width:' + terisi.toFixed(1) +
        '%"></i><span>Terisi ±' + angka(terisi, 1) + "%</span></div>" : "") +
      "<table>" +
      baris("TMA saat ini", angka(s.tma, 2) + " mdpl" + (selisihTma != null ? ' <small>(' + (selisihTma >= 0 ? "+" : "") + angka(selisihTma, 2) + " m dari TMA normal)</small>" : "")) +
      baris("TMA normal / El. puncak", angka(s.tma_normal, 2) + " / " + angka(s.elev_puncak, 2) + " mdpl") +
      baris("Volume tampungan", angka(s.vol) + " m³") +
      baris("Volume pada TMA normal", angka(s.vol_tma_normal) + " m³") +
      baris("Sisa volume tampungan", angka(s.sisa_vol) + " m³ (" + angka(s.sisa_pct, 2) + "%)") +
      baris("Vol. efektif desain / kini", angka(s.vol_efektif_desain) + " / " + angka(s.vol_efektif_kini) + " m³") +
      baris("Inflow / Outflow", angka(s.inflow, 2) + " / " + angka(s.outflow, 2)) +
      baris("Rekomendasi operasi", lencana(s.status_operasi)) +
      baris("Keamanan hidrolis", lencana(s.keamanan_hidrolis)) +
      baris("Keamanan rembesan", lencana(s.keamanan_rembesan)) + "</table>" +
      (s.selisih_km > 1 ? '<div class="sb-catatan">⚠ Koordinat bendungan ini di SINBAD berbeda ±' + angka(s.selisih_km, 1) + " km dari data SHP.</div>" : "") +
      '<div class="src">Salinan SINBAD (' + esc(s.nama_sinbad) + ") per " + esc(tglTeks(ambil)) + " — bukan data waktu-nyata</div></div>";
  }

  function popupHTML(p) {
    var k = KATEGORI[p.kategori], a = p.a || {};
    var baris = function (l, v) { return "<tr><td>" + esc(l) + "</td><td>" + v + "</td></tr>"; };
    var rows = baris("Kode Integrasi", esc(p.id)) +
      baris("Kabupaten/Kota", esc(p.kabupaten)) +
      baris("Wilayah Sungai", esc(p.wilayah_sungai)) +
      baris("Status Operasi", '<span class="badge" style="background:' + (WARNA_STATUS[p.status] || "#777") + '">' + esc(p.status) + "</span>") +
      baris("Tahun", p.tahun ? esc(p.tahun) : "–");
    RINGKAS.forEach(function (f) { if (a[f] != null) rows += baris(label(p.kategori, f), esc(fmt(a[f]))); });

    var detail = Object.keys(a).filter(function (f) { return RINGKAS.indexOf(f) === -1 && f !== "kode_int"; })
      .map(function (f) { return baris(label(p.kategori, f), esc(fmt(a[f]))); }).join("");

    // APP.popupAtas / APP.popupBawah diisi oleh js/edit.js (foto, tombol edit, info koreksi)
    return '<div class="pp"><div class="kat" style="color:' + k.warna + '">' + swatch(p.kategori) + " " + k.label + "</div>" +
      "<h3>" + esc(p.nama) + "</h3>" + (APP.popupAtas ? APP.popupAtas(p) : "") + "<table>" + rows + "</table>" +
      kondisiSinbad(p) + (detail ? '<details><summary>Detail teknis lengkap (' + (detail.split("<tr>").length - 1) + ' atribut)</summary><table>' + detail + "</table></details>" : "") +
      '<div class="src">Sumber: SHP BBWS Nusa Tenggara II</div>' + (APP.popupBawah ? APP.popupBawah(p) : "") + "</div>";
  }
  // Objek bersama untuk modul lain (js/edit.js)
  var APP = window.WEBGIS = {};

  // ---------- Marker (cluster) & garis ----------
  var aktif = {}, markers = [], garisLayers = {};
  Object.keys(KATEGORI).forEach(function (k) {
    garisLayers[k] = L.layerGroup().addTo(map);
    aktif[k] = true;
  });

  // Semua titik masuk SATU grup cluster (Leaflet.markercluster). Ikon cluster = jumlah titik
  // + cincin warna sesuai komposisi kategori di dalamnya. Pada zoom >= ZOOM_LEPAS titik tampil satu per satu.
  // Bila pustaka cluster gagal dimuat (offline), otomatis kembali ke layerGroup biasa.
  var ZOOM_LEPAS = 13;
  function ikonCluster(c) {
    var anak = c.getAllChildMarkers(), n = anak.length, hit = {}, stop = [], acc = 0;
    anak.forEach(function (m) { hit[m.options.kat] = (hit[m.options.kat] || 0) + 1; });
    Object.keys(KATEGORI).forEach(function (k) {
      if (!hit[k]) return;
      var a = acc / n * 360; acc += hit[k];
      stop.push(KATEGORI[k].warna + " " + a.toFixed(1) + "deg " + (acc / n * 360).toFixed(1) + "deg");
    });
    var d = n < 10 ? 30 : n < 100 ? 36 : n < 500 ? 44 : 52;
    return L.divIcon({
      className: "klaster",
      html: '<div style="width:' + d + "px;height:" + d + "px;background:conic-gradient(" + stop.join(",") + ')"><span>' + jml(n) + "</span></div>",
      iconSize: [d, d]
    });
  }
  var klaster = L.markerClusterGroup
    ? L.markerClusterGroup({
        chunkedLoading: true, maxClusterRadius: 55, disableClusteringAtZoom: ZOOM_LEPAS,
        showCoverageOnHover: false, spiderfyOnMaxZoom: true, iconCreateFunction: ikonCluster
      })
    : L.layerGroup();
  klaster.addTo(map);

  // Satu ikon per kategori (dipakai bersama semua titik). Ujung pin = titik koordinat.
  // Ukuran tampil diskalakan lewat CSS (--sk) sesuai zoom, lihat skalaSimbol().
  var IKON = {};
  Object.keys(KATEGORI).forEach(function (k) {
    var s = KATEGORI[k].s;
    IKON[k] = L.divIcon({
      className: "simbol", html: '<img src="' + simbol(k) + '" alt="">',
      iconSize: [s, s], iconAnchor: [s / 2, s], popupAnchor: [0, -s * 0.8], tooltipAnchor: [0, -s * 0.8]
    });
  });

  fitur.forEach(function (f) {
    var p = f.properties, c = f.geometry.coordinates, kat = KATEGORI[p.kategori];
    if (!kat) { console.warn("Kategori tidak dikenal:", p.kategori); return; }
    var m = L.marker([c[1], c[0]], { icon: IKON[p.kategori], zIndexOffset: kat.z, keyboard: false, kat: p.kategori })
      .bindPopup(function () { return popupHTML(p); }, { maxWidth: 340, maxHeight: 420 })
      .bindTooltip(p.nama, { direction: "top" });
    m.cari = teksCari(p);
    markers.push({ f: f, m: m });
  });
  function teksCari(p) {
    var a = p.a || {};
    return (p.nama + " " + p.id + " " + p.kabupaten + " " + (a.kecamatan || "") + " " +
      (a.kelurahan || "") + " " + (a.das || "") + " " + KATEGORI[p.kategori].label).toLowerCase();
  }
  // Perbarui tampilan marker setelah properti/koordinat fitur diubah (dipakai js/edit.js)
  function segarkanMarker(o) {
    var p = o.f.properties, c = o.f.geometry.coordinates, kat = KATEGORI[p.kategori];
    o.m.setLatLng([c[1], c[0]]);
    o.m.options.kat = p.kategori;
    o.m.setIcon(IKON[p.kategori]);
    o.m.setZIndexOffset(kat.z);
    o.m.setTooltipContent(p.nama);
    o.m.cari = teksCari(p);
  }

  // Ukuran simbol sedikit menyesuaikan zoom (hanya CSS, tanpa membuat ulang marker)
  function skalaSimbol() {
    var z = map.getZoom();
    var sk = z <= 9 ? 0.85 : z <= 12 ? 0.95 : z <= 14 ? 1 : 1.2;
    map.getContainer().style.setProperty("--sk", sk);
  }
  map.on("zoomend", skalaSimbol);
  skalaSimbol();

  garisData.forEach(function (g) {
    var kat = KATEGORI[g.properties.kategori];
    if (!kat) return;
    L.polyline(g.geometry.coordinates.map(function (c) { return [c[1], c[0]]; }), {
      color: kat.warna, weight: 4, opacity: 0.9
    }).bindTooltip(g.properties.nama || kat.label).addTo(garisLayers[g.properties.kategori]);
  });

  // ---------- Layer tematik (dimuat saat dicentang) ----------
  // File data dibuat oleh tools/convert_layers.py. Dimuat lewat <script> agar tetap jalan di file://
  var TEMATIK = [
    // aktif: true = dicentang & dimuat saat halaman dibuka; cnt = teks jumlah tetap
    // tambah = tambahan tebal garis batas (px), dash = pola garis
    { key: "batas_negara",    label: "Batas Negara RI – Timor Leste", jenis: "batas", warna: "#000000", aktif: true, cnt: "RI–TL", tambah: 1.2, dash: "12 4 2 4" },
    { key: "batas_kabupaten", label: "Batas Kabupaten/Kota",     jenis: "batas", warna: "#000000", aktif: true, cnt: "22", tambah: 0, dash: "8 5" },
    // Pos hidrologi BBWS NT II (tools/convert_pos_hidrologi.py dari Excel "Jurnal Data Infrastruktur Pos ...")
    { key: "pos_curah_hujan", label: "Pos Curah Hujan (PCH)",     jenis: "pos",  warna: "#1f6fd1", ikon: "ch" },
    { key: "pos_duga_air",    label: "Pos Duga Air (PDA)",        jenis: "pos",  warna: "#00897b", ikon: "da" },
    { key: "pos_klimatologi", label: "Pos Klimatologi",           jenis: "pos",  warna: "#e07b00", ikon: "kl" },
    // Bahaya banjir InaRISK BNPB (tools/convert_bahaya_banjir.py: vektorisasi raster Indeks Bahaya Banjir)
    { key: "bahaya_banjir",   label: "Bahaya Banjir (InaRISK BNPB)", jenis: "bahaya", warna: "#e65100" },
    { key: "wilayah_sungai",  label: "Wilayah Sungai (5 WS)",     jenis: "ws",   warna: "#6a3d9a" },
    { key: "das_noelmina",    label: "DAS WS Noelmina",           jenis: "das",  warna: "#d62f6f" },
    { key: "das_benanain",    label: "DAS WS Benanain",           jenis: "das",  warna: "#7b4fc9" },
    { key: "das_flores",      label: "DAS WS Flores",             jenis: "das",  warna: "#0f8f8f" },
    { key: "das_sumba",       label: "DAS WS Sumba",              jenis: "das",  warna: "#c77700" },
    { key: "das_flotim",      label: "DAS WS Flotim-Lembata-Alor", jenis: "das", warna: "#3a6fd8" },
    { key: "di_fungsional",   label: "Daerah Irigasi Fungsional", jenis: "poly", warna: "#2e9e5b" },
    { key: "di_baku",         label: "Daerah Irigasi Baku",       jenis: "poly", warna: "#d9a400" },
    { key: "di_potensial",    label: "Daerah Irigasi Potensial",  jenis: "poly", warna: "#c0562b", dash: "5 4" },
    { key: "sungai_noelmina", label: "Sungai WS Noelmina",        jenis: "line", warna: "#2b7bd6" },
    { key: "sungai_benanain", label: "Sungai WS Benanain",        jenis: "line", warna: "#2b7bd6" },
    { key: "sungai_flores",   label: "Sungai WS Flores",          jenis: "line", warna: "#2b7bd6" },
    { key: "sungai_sumba",    label: "Sungai WS Sumba",           jenis: "line", warna: "#2b7bd6" },
    { key: "sungai_flotim",   label: "Sungai WS Flotim-Lembata-Alor", jenis: "line", warna: "#2b7bd6" }
  ];
  // Warna tiap Wilayah Sungai (layer poligon WS) = warna layer DAS-nya
  var WARNA_WS = { "WS Noelmina": "#d62f6f", "WS Benanain": "#7b4fc9", "WS Flores": "#0f8f8f",
    "WS Sumba": "#c77700", "WS Flotim Kepulauan-Lembata-Alor": "#3a6fd8" };
  // Poligon DI & sungai memakai satu canvas bawaan peta; simbol titik ada di markerPane (selalu di atasnya).
  var rendererTematik = null;   // null = pakai renderer canvas bawaan peta
  var tematikLayer = {};
  function titikKeAtas() {
    // urutan gambar di canvas: Wilayah Sungai (bawah) -> DAS -> poligon DI -> sungai -> batas kab/kota
    // -> garis pengaman pantai/pengendali banjir
    ["ws", "das", "bahaya", "poly", "line", "batas"].forEach(function (jenis) {
      TEMATIK.forEach(function (t) {
        if (t.jenis === jenis && tematikLayer[t.key] && map.hasLayer(tematikLayer[t.key])) {
          tematikLayer[t.key].eachLayer(function (l) { if (l.bringToFront) l.bringToFront(); });
        }
      });
    });
    Object.keys(garisLayers).forEach(function (k) { garisLayers[k].eachLayer(function (l) { l.bringToFront(); }); });
  }
  var ZOOM_DETAIL = 10;

  function muatScript(key, cb) {
    if (window.LAYER_DATA && window.LAYER_DATA[key]) return cb();
    var s = document.createElement("script");
    s.src = "data/" + key + ".js";
    s.onload = function () { cb(); };
    s.onerror = function () { cb(new Error("File data/" + key + ".js tidak ditemukan")); };
    document.head.appendChild(s);
  }

  function popupDI(p, label) {
    var baris = function (l, v) { return v != null ? "<tr><td>" + l + "</td><td>" + esc(v) + "</td></tr>" : ""; };
    return '<div class="pp"><div class="kat" style="color:#2e9e5b">' + esc(label) + "</div><h3>" + esc(p.n) + "</h3><table>" +
      baris("Luas", p.luas_ha != null ? p.luas_ha.toLocaleString("id-ID") + " ha" : null) +
      baris("Kewenangan", p.kewenangan) + baris("Status", p.status) + baris("No. Permen", p.permen) +
      '</table><div class="src">Sumber: Data IGT DI kewenangan Pusat (BBWS Nusa Tenggara II)</div></div>';
  }

  // ---- Popup Wilayah Sungai & DAS: luas + rekap infrastruktur di dalamnya ----
  function dalamRing(x, y, ring) {
    var di = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) di = !di;
    }
    return di;
  }
  function dalamPoligon(lon, lat, geom) {
    var polys = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
    return polys.some(function (p) {
      if (!dalamRing(lon, lat, p[0])) return false;
      for (var h = 1; h < p.length; h++) if (dalamRing(lon, lat, p[h])) return false;
      return true;
    });
  }
  // daftar marker {f, m} yang berada di dalam poligon (cek bbox dulu agar cepat)
  function titikDalam(layer, geom) {
    var b = layer.getBounds();
    return markers.filter(function (o) {
      var ll = o.m.getLatLng();
      return b.contains(ll) && dalamPoligon(ll.lng, ll.lat, geom);
    });
  }
  function rekapInfra(daftar) {
    if (!daftar.length) return '<div class="pp-rekap kosong">Belum ada titik infrastruktur SDA tercatat di area ini.</div>';
    var n = {};
    daftar.forEach(function (o) { var k = o.f.properties.kategori; n[k] = (n[k] || 0) + 1; });
    return '<div class="pp-rekap"><b>Infrastruktur SDA: ' + jml(daftar.length) + " titik</b><ul>" +
      Object.keys(KATEGORI).filter(function (k) { return n[k]; }).map(function (k) {
        return "<li>" + swatch(k) + "<span>" + esc(KATEGORI[k].label) + "</span><b>" + jml(n[k]) + "</b></li>";
      }).join("") + "</ul></div>";
  }
  function km2(v) { return v != null ? v.toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " km²" : null; }
  function popupWS(p, layer, warna) {
    var baris = function (l, v) { return v != null ? "<tr><td>" + l + "</td><td>" + esc(v) + "</td></tr>" : ""; };
    var daftar = markers.filter(function (o) { return o.f.properties.wilayah_sungai === p.n; });
    return '<div class="pp"><div class="kat" style="color:' + warna + '">Wilayah Sungai</div><h3>' + esc(p.n) + "</h3><table>" +
      baris("Luas", km2(p.luas)) + baris("Jumlah DAS", p.das != null ? jml(p.das) : null) +
      baris("Pengelola", "BBWS Nusa Tenggara II") + "</table>" + rekapInfra(daftar) +
      '<button type="button" class="pp-aksi" data-ws="' + esc(p.n) + '">Tampilkan hanya infrastruktur ' + esc(p.n) + "</button>" +
      '<div class="src">Sumber: Data Wilayah Sungai & DAS BBWS Nusa Tenggara II</div></div>';
  }
  function popupDAS(p, layer, warna) {
    var baris = function (l, v) { return v != null ? "<tr><td>" + l + "</td><td>" + esc(v) + "</td></tr>" : ""; };
    return '<div class="pp"><div class="kat" style="color:' + warna + '">Daerah Aliran Sungai</div><h3>' +
      (p.n ? "DAS " + esc(p.n) : 'DAS <i class="tn">(nama belum tersedia)</i>') + "</h3><table>" +
      baris("Wilayah Sungai", p.ws) + baris("Luas", km2(p.luas)) + "</table>" +
      rekapInfra(titikDalam(layer, layer.feature.geometry)) +
      '<button type="button" class="pp-aksi" data-zoom="1">Perbesar ke DAS ini</button>' +
      '<div class="src">Sumber: Data Wilayah Sungai & DAS BBWS Nusa Tenggara II</div></div>';
  }
  // tombol di popup WS/DAS
  map.on("popupopen", function (e) {
    var el = e.popup.getElement(), src = e.popup._source;
    if (!el) return;
    var b = el.querySelector(".pp-aksi");
    if (!b) return;
    b.addEventListener("click", function () {
      if (b.dataset.ws) {
        $("fWs").value = b.dataset.ws;
        render(true);
      } else if (src && src.getBounds) {
        map.closePopup();
        map.fitBounds(src.getBounds(), { padding: [30, 30] });
      }
    });
  });

  function buatLayerPoligonWilayah(t, data) {
    // WS: garis tepi tebal + isian tipis; DAS: garis tipis, sorot saat kursor di atasnya
    var ws = t.jenis === "ws";
    var warnaF = function (f) { return ws ? (WARNA_WS[f.properties.n] || t.warna) : t.warna; };
    var gaya = function (f) {
      var c = warnaF(f), z = map.getZoom();
      return ws ? { color: c, weight: z >= 10 ? 3.5 : 2.5, opacity: 0.95, fillColor: c, fillOpacity: 0.07 }
                : { color: c, weight: z >= 11 ? 1.4 : 0.9, opacity: 0.85, fillColor: c, fillOpacity: 0.06 };
    };
    var lyr = L.geoJSON(data, {
      renderer: rendererTematik, style: gaya,
      onEachFeature: function (f, l) {
        var p = f.properties, c = warnaF(f);
        var nama = ws ? p.n : (p.n ? "DAS " + p.n : "DAS (nama belum tersedia)");
        l.bindTooltip(esc(nama) + (ws ? "" : " <small>(" + esc(p.ws || "") + ")</small>"), { sticky: true });
        l.bindPopup(function () { return ws ? popupWS(p, l, c) : popupDAS(p, l, c); }, { maxWidth: 320, maxHeight: 440 });
        l.on("mouseover", function () { l.setStyle({ weight: ws ? 4.5 : 2.5, fillOpacity: ws ? 0.12 : 0.16 }); });
        l.on("mouseout", function () { lyr.resetStyle(l); });
      }
    });
    map.on("zoomend", function () { lyr.setStyle(gaya); });
    return lyr;
  }

  // ---------- Pos hidrologi: simbol SVG + popup ----------
  var GLIF_POS = {
    // tetes hujan
    ch: '<path d="M12 5.5c-2.6 3.4-4.2 5.8-4.2 7.7a4.2 4.2 0 0 0 8.4 0c0-1.9-1.6-4.3-4.2-7.7z" fill="#fff"/>',
    // papan duga + gelombang air
    da: '<rect x="10.6" y="4.8" width="2.8" height="10" rx=".6" fill="#fff"/><path d="M11 7.4h1.6M11 10h1.6M11 12.6h1.6" stroke="' +
        'currentColor" stroke-width=".9"/><path d="M5.5 16.6q1.6-1.4 3.2 0t3.3 0 3.3 0 3.2 0" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>',
    // matahari
    kl: '<circle cx="12" cy="12" r="3.2" fill="#fff"/><g stroke="#fff" stroke-width="1.6" stroke-linecap="round">' +
        '<path d="M12 5.2v1.6M12 17.2v1.6M5.2 12h1.6M17.2 12h1.6M7.2 7.2l1.1 1.1M15.7 15.7l1.1 1.1M7.2 16.8l1.1-1.1M15.7 8.3l1.1-1.1"/></g>'
  };
  function svgPos(t, tele, ukuran) {
    return '<svg viewBox="0 0 24 24" width="' + ukuran + '" height="' + ukuran + '" style="color:' + t.warna + '" aria-hidden="true">' +
      '<rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="' + t.warna + '" stroke="#fff" stroke-width="2"/>' + GLIF_POS[t.ikon] +
      (tele ? '<circle cx="19.5" cy="4.5" r="3.6" fill="#2fbf71" stroke="#fff" stroke-width="1.4"/>' : "") + "</svg>";
  }
  function popupPos(p, t, sumber) {
    var baris = function (l, v) { return v ? "<tr><td>" + l + "</td><td>" + v + "</td></tr>" : ""; };
    var sensor = (p.sensor || []).map(function (s) {
      return '<span class="badge" style="background:' + (/telemetri/i.test(s) ? "#2fbf71" : /otomatik/i.test(s) ? "#1f78b4" : "#6c7a89") + '">' + esc(s) + "</span>";
    }).join(" ");
    var c = p._xy;
    return '<div class="pp"><div class="kat" style="color:' + t.warna + '">' + svgPos(t, false, 14) + " " + esc(t.label) + "</div>" +
      "<h3>" + esc(p.n) + "</h3><table>" +
      baris("Kode Integrasi", esc(p.id)) + baris("Wilayah Sungai", esc(p.ws)) + baris("DAS", esc(p.das)) +
      baris("Kabupaten/Kota", esc(p.kab)) + baris("Kecamatan", esc(p.kec)) + baris("Kelurahan/Desa", esc(p.kel)) +
      baris("Jenis sensor", sensor) +
      baris("Koordinat", c ? c[1].toFixed(6) + ", " + c[0].toFixed(6) : "") +
      '</table><div class="src">Sumber: ' + esc(sumber || "Jurnal Data Infrastruktur Pos Hidrologi BBWS NT II") + "</div></div>";
  }
  function buatLayerPos(t, data) {
    var ikon = {};
    [false, true].forEach(function (tele) {
      ikon[tele] = L.divIcon({ className: "pos-ikon", html: svgPos(t, tele, 22),
        iconSize: [22, 22], iconAnchor: [11, 11], popupAnchor: [0, -11], tooltipAnchor: [0, -11] });
    });
    // "2026.12.05 Jurnal Data Infrastruktur Pos Duga Air - Balai Besar ... Ii.xlsx" -> "Jurnal Data Infrastruktur Pos Duga Air, BBWS NT II (05-12-2026)"
    var sumber = (data.sumber || "").replace(/\.xlsx$/i, "")
      .replace(/^(\d{4})\.(\d{2})\.(\d{2}) (.*?) - Balai Besar.*$/i, "$4, BBWS NT II ($3-$2-$1)");
    return L.geoJSON(data, {
      pointToLayer: function (f, ll) {
        f.properties._xy = f.geometry.coordinates;
        return L.marker(ll, { icon: ikon[!!f.properties.tele], keyboard: false, zIndexOffset: -500 });
      },
      onEachFeature: function (f, l) {
        l.bindTooltip(esc(f.properties.n) + ' <small>(' + esc(t.label.replace(/ \(.*\)$/, "")) +
          (f.properties.tele ? " · telemetri" : "") + ")</small>", { direction: "top" });
        l.bindPopup(function () { return popupPos(f.properties, t, sumber); }, { maxWidth: 320 });
      }
    });
  }

  // ---------- Bahaya banjir InaRISK: poligon per kelas per kab/kota ----------
  var WARNA_BAHAYA = { 1: "#f2c200", 2: "#f57c00", 3: "#d32f2f" };
  function buatLayerBahaya(t, data) {
    var tgl = data.diambil ? new Date(data.diambil).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : "";
    return L.geoJSON(data, {
      renderer: rendererTematik,
      style: function (f) {
        var c = WARNA_BAHAYA[f.properties.k] || "#999";
        return { color: c, weight: 0.6, opacity: 0.9, fillColor: c, fillOpacity: 0.45 };
      },
      onEachFeature: function (f, l) {
        var p = f.properties, c = WARNA_BAHAYA[p.k];
        l.bindTooltip("Bahaya banjir " + esc(p.t) + " <small>(" + esc(p.kab) + ")</small>", { sticky: true });
        l.bindPopup('<div class="pp"><div class="kat" style="color:' + c + '">Bahaya Banjir · InaRISK BNPB</div>' +
          '<h3><span class="badge" style="background:' + c + '">' + esc(p.t) + "</span> " + esc(p.kab) + "</h3><table>" +
          "<tr><td>Kelas bahaya</td><td>" + esc(p.k) + " (" + esc(p.t) + ")</td></tr>" +
          "<tr><td>Luas kelas ini di kab/kota</td><td>" + (p.ha != null ? p.ha.toLocaleString("id-ID") + " ha" : "–") + "</td></tr>" +
          '</table><div class="src">Sumber: InaRISK BNPB, Indeks Bahaya Banjir; poligon hasil vektorisasi raster' +
          (tgl ? " (diambil " + esc(tgl) + ")" : "") + ". Bukan data vektor resmi.</div></div>", { maxWidth: 300 });
        l.on("mouseover", function () { l.setStyle({ weight: 1.6, fillOpacity: 0.6 }); });
        l.on("mouseout", function () { l.setStyle({ weight: 0.6, fillOpacity: 0.45 }); });
      }
    });
  }

  function buatLayerTematik(t, data) {
    if (t.jenis === "bahaya") return buatLayerBahaya(t, data);
    if (t.jenis === "pos") return buatLayerPos(t, data);
    if (t.jenis === "ws" || t.jenis === "das") return buatLayerPoligonWilayah(t, data);
    if (t.jenis === "batas") {
      // Garis batas antar kab/kota: putus-putus hitam di atas "halo" putih agar jelas di semua peta dasar.
      // Tidak interaktif supaya klik tetap sampai ke poligon DI / titik di bawahnya.
      var tebal = function () { var z = map.getZoom(); return (z <= 8 ? 1.6 : z <= 11 ? 2 : 2.6) + (t.tambah || 0); };
      var halo = L.geoJSON(data, { renderer: rendererTematik, interactive: false,
        style: function () { return { color: "#ffffff", weight: tebal() + 2.5, opacity: 0.75, lineCap: "round" }; } });
      var garis = L.geoJSON(data, { renderer: rendererTematik, interactive: false,
        style: function () { return { color: t.warna, weight: tebal(), opacity: 0.9, dashArray: t.dash || "8 5", lineCap: "butt" }; } });
      map.on("zoomend", function () {
        halo.setStyle({ weight: tebal() + 2.5 });
        garis.setStyle({ weight: tebal() });
      });
      return L.layerGroup([halo, garis]);
    }
    if (t.jenis === "line") {
      // Anak sungai tanpa nama hanya tampil saat zoom >= ZOOM_DETAIL agar peta tidak penuh
      var gaya = function (f) {
        var z = map.getZoom(), bernama = !!f.properties.n;
        if (!bernama && z < ZOOM_DETAIL) return { stroke: false };
        return { stroke: true, color: t.warna, weight: bernama ? (z >= 11 ? 2.2 : 1.4) : 0.8, opacity: bernama ? 0.85 : 0.5 };
      };
      var lyr = L.geoJSON(data, {
        renderer: rendererTematik, interactive: true,
        style: gaya,
        onEachFeature: function (f, l) {
          if (f.properties.n) l.bindTooltip(esc(f.properties.n) + " <small>(" + esc(f.properties.j || "Sungai") + ")</small>", { sticky: true });
        }
      });
      var zLama = map.getZoom();
      map.on("zoomend", function () {
        var z = map.getZoom();
        // gaya hanya berubah saat melewati ambang zoom 10 / 11
        if ((zLama < ZOOM_DETAIL) !== (z < ZOOM_DETAIL) || (zLama >= 11) !== (z >= 11)) lyr.setStyle(gaya);
        zLama = z;
      });
      return lyr;
    }
    return L.geoJSON(data, {
      renderer: rendererTematik,
      style: { color: t.warna, weight: 1.5, fillColor: t.warna, fillOpacity: 0.25, dashArray: t.dash || null },
      onEachFeature: function (f, l) {
        l.bindTooltip(esc(f.properties.n), { sticky: true });
        l.bindPopup(popupDI(f.properties, t.label), { maxWidth: 320 });
      }
    });
  }

  TEMATIK.forEach(function (t) {
    var li = document.createElement("li");
    var sw = t.jenis === "bahaya"
      ? '<span class="sw-poly sw-bahaya" title="Kuning = Rendah, Oranye = Sedang, Merah = Tinggi"></span>'
      : t.jenis === "pos"
      ? '<span class="sw-pos">' + svgPos(t, false, 16) + "</span>"
      : t.jenis === "ws"
      ? '<span class="sw-poly sw-ws"></span>'
      : t.jenis === "das"
      ? '<span class="sw-poly" style="border-color:' + t.warna + ";background:" + t.warna + '1f;border-width:1px"></span>'
      : t.jenis === "batas"
      ? '<span class="sw-line sw-batas' + (t.key === "batas_negara" ? " sw-negara" : "") + '"></span>'
      : t.jenis === "line"
      ? '<span class="sw-line" style="border-color:' + t.warna + '"></span>'
      : '<span class="sw-poly" style="border-color:' + t.warna + ";background:" + t.warna + '40;' + (t.dash ? "border-style:dashed" : "") + '"></span>';
    li.innerHTML = '<label><input type="checkbox" data-t="' + t.key + '"> ' + sw + " " + t.label +
      ' <span class="cnt" id="tcnt-' + t.key + '">–</span></label>';
    $("tematikList").appendChild(li);
  });

  $("tematikList").addEventListener("change", function (e) {
    var key = e.target.getAttribute("data-t");
    if (!key) return;
    var t = TEMATIK.filter(function (x) { return x.key === key; })[0];
    var cnt = $("tcnt-" + key);
    if (!e.target.checked) { if (tematikLayer[key]) map.removeLayer(tematikLayer[key]); return; }
    if (tematikLayer[key]) { tematikLayer[key].addTo(map); titikKeAtas(); return; }
    cnt.textContent = "memuat…"; cnt.classList.add("memuat");
    e.target.disabled = true;
    // beri kesempatan UI menampilkan "memuat…" sebelum parsing data besar
    setTimeout(function () {
      muatScript(key, function (err) {
        e.target.disabled = false;
        cnt.classList.remove("memuat");
        if (err) { cnt.textContent = "gagal"; e.target.checked = false; console.error(err); return; }
        var data = window.LAYER_DATA[key];
        tematikLayer[key] = buatLayerTematik(t, data);
        cnt.textContent = t.cnt || jml(data.features.length);
        if (e.target.checked) { tematikLayer[key].addTo(map); titikKeAtas(); }
      });
    }, 30);
  });
  // Layer tematik yang aktif sejak awal (mis. batas kab/kota)
  TEMATIK.forEach(function (t) {
    if (!t.aktif) return;
    var cb = document.querySelector('#tematikList input[data-t="' + t.key + '"]');
    cb.checked = true;
    cb.dispatchEvent(new Event("change", { bubbles: true }));
  });

  // ---------- Isi filter ----------
  var unik = function (key) {
    return fitur.map(function (f) { return f.properties[key]; })
      .filter(function (v, i, a) { return v && a.indexOf(v) === i; }).sort();
  };
  isiSelect($("fKat"), Object.keys(KATEGORI).map(function (k) { return [k, KATEGORI[k].label]; }));
  isiSelect($("fWs"), unik("wilayah_sungai").map(function (v) { return [v, v]; }));
  isiSelect($("fKab"), kabupaten.map(function (k) { return [k.nama, k.nama]; }));
  isiSelect($("fStatus"), unik("status").map(function (v) { return [v, v]; }));

  Object.keys(KATEGORI).forEach(function (k) {
    var li = document.createElement("li");
    li.innerHTML = '<label><input type="checkbox" checked data-k="' + k + '"> ' + swatch(k) +
      " " + KATEGORI[k].label + ' <span class="cnt" id="cnt-' + k + '">0</span></label>';
    $("layerList").appendChild(li);
  });
  $("layerList").addEventListener("change", function (e) {
    var k = e.target.getAttribute("data-k");
    if (!k) return;
    aktif[k] = e.target.checked;
    if (aktif[k]) garisLayers[k].addTo(map); else map.removeLayer(garisLayers[k]);
    render();
  });

  $("fKab").addEventListener("change", function () {
    var kb = kabupaten.filter(function (x) { return x.nama === $("fKab").value; })[0];
    if (kb) map.flyTo(kb.pusat, kb.zoom, { duration: 0.8 });
    render(true);
  });
  ["fKat", "fWs", "fStatus"].forEach(function (id) { $(id).addEventListener("change", function () { render(true); }); });
  var tunda;
  $("cari").addEventListener("input", function () { clearTimeout(tunda); tunda = setTimeout(function () { render(false); }, 200); });
  $("btnReset").addEventListener("click", function () {
    ["fKat", "fWs", "fKab", "fStatus", "cari"].forEach(function (id) { $(id).value = ""; });
    map.flyToBounds(NTT_BOUNDS, { duration: 0.8 });
    render(false);
  });

  // ---------- Render ----------
  // ---------- Jumlah per opsi filter (faceted count) ----------
  // Jumlah di tiap opsi = titik yang cocok dengan SEMUA filter lain (kecuali filter itu sendiri),
  // jadi mis. memilih "WS Sumba" langsung memperbarui jumlah di daftar Kab/Kota, dan sebaliknya.
  var FACET = { fKat: "kategori", fWs: "wilayah_sungai", fKab: "kabupaten", fStatus: "status" };
  Object.keys(FACET).forEach(function (id) {
    var o0 = $(id).options[0];
    o0.dataset.label = o0.textContent;
  });

  function cocokKecuali(o, skip, q) {
    var p = o.f.properties;
    if (skip !== "fKat" && !aktif[p.kategori]) return false;
    for (var id in FACET) {
      if (id !== skip && $(id).value && p[FACET[id]] !== $(id).value) return false;
    }
    return !(q && o.m.cari.indexOf(q) === -1);
  }

  function renderFacet() {
    var q = $("cari").value.trim().toLowerCase();
    Object.keys(FACET).forEach(function (id) {
      var key = FACET[id], hit = {}, total = 0;
      markers.forEach(function (o) {
        if (!cocokKecuali(o, id, q)) return;
        var v = o.f.properties[key];
        hit[v] = (hit[v] || 0) + 1;
        total++;
      });
      Array.prototype.forEach.call($(id).options, function (opt) {
        var n = opt.value === "" ? total : (hit[opt.value] || 0);
        opt.textContent = opt.dataset.label + " (" + jml(n) + ")";
        opt.classList.toggle("nol", n === 0);
      });
    });
  }

  function cocok(o, abaikanToggle) {
    var p = o.f.properties, q = $("cari").value.trim().toLowerCase();
    if (!abaikanToggle && !aktif[p.kategori]) return false;
    if ($("fKat").value && p.kategori !== $("fKat").value) return false;
    if ($("fWs").value && p.wilayah_sungai !== $("fWs").value) return false;
    if ($("fKab").value && p.kabupaten !== $("fKab").value) return false;
    if ($("fStatus").value && p.status !== $("fStatus").value) return false;
    if (q && o.m.cari.indexOf(q) === -1) return false;
    return true;
  }

  function render(zoomKeHasil) {
    map.closePopup();
    klaster.clearLayers();
    var tampil = [], perKat = {};
    Object.keys(KATEGORI).forEach(function (k) { perKat[k] = 0; });

    markers.forEach(function (o) {
      if (cocok(o, true)) perKat[o.f.properties.kategori]++;
      if (cocok(o, false)) tampil.push(o);
    });
    var mk = tampil.map(function (o) { return o.m; });
    if (klaster.addLayers) klaster.addLayers(mk);          // tambah sekaligus (cepat)
    else mk.forEach(function (m) { klaster.addLayer(m); });

    Object.keys(perKat).forEach(function (k) { $("cnt-" + k).textContent = jml(perKat[k]); });
    renderStrip(tampil);
    renderFacet();
    renderBars(tampil);
    renderHasil(tampil);

    if (zoomKeHasil && !$("fKab").value && tampil.length) {
      var b = L.latLngBounds(tampil.map(function (o) { return o.m.getLatLng(); }));
      map.flyToBounds(b.pad(0.15), { maxZoom: 12, duration: 0.8 });
    }
  }

  function hitungPerKat(list) {
    var hit = {};
    Object.keys(KATEGORI).forEach(function (k) { hit[k] = 0; });
    list.forEach(function (o) { hit[o.f.properties.kategori]++; });
    return hit;
  }

  function renderStrip(list) {
    var hit = hitungPerKat(list);
    var html = '<div class="stat" style="--c:#ffffff"><span class="t">Total Infrastruktur</span><span class="n">' + jml(list.length) + "</span></div>";
    Object.keys(KATEGORI).forEach(function (k) {
      html += '<div class="stat" style="--c:' + KATEGORI[k].terang + '"><span class="t">' + KATEGORI[k].label +
        '</span><span class="n">' + jml(hit[k]) + "</span></div>";
    });
    $("statStrip").innerHTML = html;
  }

  function renderBars(list) {
    var hit = hitungPerKat(list), max = 1;
    Object.keys(hit).forEach(function (k) { if (hit[k] > max) max = hit[k]; });
    $("bars").innerHTML = Object.keys(KATEGORI).map(function (k) {
      return '<div class="bar"><span>' + KATEGORI[k].label + '</span><div class="track"><div class="fill" style="width:' +
        (hit[k] / max * 100) + "%;background:" + KATEGORI[k].warna + '"></div></div><span class="val">' + jml(hit[k]) + "</span></div>";
    }).join("");
  }

  function renderHasil(list) {
    var ul = $("hasil");
    $("jumlah").textContent = jml(list.length);
    if (!list.length) { ul.innerHTML = '<li class="kosong">Tidak ada data yang cocok.</li>'; return; }
    var urut = list.slice().sort(function (a, b) { return a.f.properties.nama.localeCompare(b.f.properties.nama); });
    var frag = document.createDocumentFragment();
    urut.slice(0, MAKS_DAFTAR).forEach(function (o) {
      var p = o.f.properties, li = document.createElement("li");
      li.tabIndex = 0;
      li.innerHTML = swatch(p.kategori) + '<div><div class="nm">' + esc(p.nama) + '</div><div class="sub">' +
        esc(p.kabupaten) + " · " + esc(p.status) + "</div></div>";
      var buka = function () {
        bukaTitik(o);
        if (window.innerWidth < 768) $("panel").classList.add("hidden");
      };
      li.addEventListener("click", buka);
      li.addEventListener("keydown", function (e) { if (e.key === "Enter") buka(); });
      frag.appendChild(li);
    });
    ul.innerHTML = "";
    ul.appendChild(frag);
    if (list.length > MAKS_DAFTAR) {
      var info = document.createElement("li");
      info.className = "kosong";
      info.textContent = "… dan " + jml(list.length - MAKS_DAFTAR) + " lainnya. Persempit dengan filter atau pencarian.";
      ul.appendChild(info);
    }
  }

  // Terbang ke titik lalu buka popup-nya (popup = false: hanya terbang)
  function bukaTitik(o, popup) {
    map.flyTo(o.m.getLatLng(), Math.max(map.getZoom(), ZOOM_LEPAS + 1), { duration: 0.8 });
    if (popup === false) return;
    map.once("moveend", function () {
      // pastikan titik sudah keluar dari cluster (mis. titik berkoordinat sama -> spiderfy) lalu buka popup
      if (!klaster.hasLayer(o.m)) return;           // titik sedang tersaring
      if (klaster.zoomToShowLayer) klaster.zoomToShowLayer(o.m, function () { o.m.openPopup(); });
      else o.m.openPopup();
    });
  }

  // ---------- Panel, toolbar, tema ----------
  $("btnPanel").addEventListener("click", function () { $("panel").classList.toggle("hidden"); });
  $("btnTutupPanel").addEventListener("click", function () { $("panel").classList.add("hidden"); });

  $("tZoomIn").addEventListener("click", function () { map.zoomIn(); });
  $("tZoomOut").addEventListener("click", function () { map.zoomOut(); });
  $("tHome").addEventListener("click", function () { map.flyToBounds(NTT_BOUNDS, { duration: 0.8 }); });
  $("tBasemap").addEventListener("click", function () {
    setBasemap(namaBasemap[(namaBasemap.indexOf(basemapAktif) + 1) % namaBasemap.length]);
  });
  $("tFull").addEventListener("click", function () {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
  });
  $("tPrint").addEventListener("click", function () { window.print(); });

  function setTema(t) {
    document.documentElement.setAttribute("data-theme", t);
    $("lblTema").textContent = t === "dark" ? "DARK" : "LIGHT";
    if (t === "dark" && (basemapAktif === "Peta Jalan" || basemapAktif === "OpenStreetMap")) setBasemap("Gelap");
    if (t === "light" && basemapAktif === "Gelap") setBasemap("Peta Jalan");
    try { localStorage.setItem("webgis-tema", t); } catch (e) {}
  }
  $("btnTema").addEventListener("click", function () {
    setTema(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
  });
  try { if (localStorage.getItem("webgis-tema") === "dark") setTema("dark"); } catch (e) {}

  // ---------- Akun (js/sesi.js) ----------
  var akun = window.SESI && SESI.ambil();
  if (akun) {
    $("avatar").textContent = akun.nama.split(/\s+/).map(function (s) { return s[0]; }).join("").slice(0, 2).toUpperCase();
    $("namaAkun").textContent = $("namaAkun2").textContent = akun.nama;
    $("peranAkun").textContent = SESI.labelPeran(akun.peran);
    $("userAkun").textContent = akun.u + " · " + SESI.labelPeran(akun.peran);
    $("btnAkun").addEventListener("click", function (e) {
      e.stopPropagation();
      var buka = $("menuAkun").hidden;
      $("menuAkun").hidden = !buka;
      this.setAttribute("aria-expanded", String(buka));
    });
    document.addEventListener("click", function (e) {
      if (!$("menuAkun").hidden && !$("menuAkun").contains(e.target)) { $("menuAkun").hidden = true; $("btnAkun").setAttribute("aria-expanded", "false"); }
    });
    $("btnKeluar").addEventListener("click", function () { SESI.keluar(); });
  } else {
    document.querySelector(".akun").hidden = true;
  }

  var sudahFit = map.getSize().x > 0;
  if (window.ResizeObserver) {
    new ResizeObserver(function () {
      map.invalidateSize();
      if (!sudahFit && map.getSize().x > 0) { map.fitBounds(NTT_BOUNDS); sudahFit = true; }
    }).observe(document.querySelector(".map-wrap"));
  }

  $("versiData").textContent = "Data: " + (DATA.dibuat || "-");

  Object.assign(APP, {
    map: map, markers: markers, KATEGORI: KATEGORI, KAMUS: KAMUS, RINGKAS: RINGKAS, WARNA_STATUS: WARNA_STATUS,
    IKON: IKON, kabupaten: kabupaten, wilayahSungai: unik("wilayah_sungai"), NTT_BOUNDS: NTT_BOUNDS,
    esc: esc, fmt: fmt, jml: jml, label: label, swatch: swatch, simbol: simbol,
    render: render, segarkanMarker: segarkanMarker, bukaTitik: bukaTitik, klaster: klaster
  });
  render(false);
})();
