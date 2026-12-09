/* WebGIS SDA NTT - Cari Koordinat (Coordinate Search).
 *
 * Format yang dikenali otomatis:
 *   - Derajat desimal (DD)      -10.1709, 123.7454 | -10,1709; 123,7454 | 10.1709 LS 123.7454 BT | 123.7454 -10.1709
 *   - Derajat menit detik (DMS) 10°10'15.2"S 123°44'43.4"E | 10 10 15.2 S 123 44 43.4 E | S 10°10'15" E 123°44'43"
 *   - Derajat menit desimal     10°10.253'S 123°44.723'E | 10 10.253 S 123 44.723 E
 *   - UTM (WGS84)               51S 582345 8875432 | Zona 51S, 582345, 8875432 | 582345mE 8875432mN 51L
 *   - Google Maps               tautan .../@-10.17,123.74,15z | ...!3d-10.17!4d123.74 | ?q=-10.17,123.74
 *   - GeoJSON Point             {"type":"Point","coordinates":[123.7454,-10.1709]} | Feature | [123.7454,-10.1709]
 * Pemisah koma, spasi, atau titik koma; urutan Lat-Lon maupun Lon-Lat (dideteksi dari nilai, huruf N/S/E/W/LS/LU/BT/BB,
 * label lat/lon, atau batas NTT). Huruf UTM "S" dibaca sebagai belahan SELATAN (kebiasaan di Indonesia).
 * Konversi UTM memakai rumus Transverse Mercator (Snyder) elipsoid WGS84, tanpa pustaka luar (jalan juga di file://).
 * Inti perhitungan diekspos sebagai window.KOORDINAT (dipakai juga untuk pengujian).
 */
(function (global) {
  "use strict";

  // ---------------- UTM <-> WGS84 ----------------
  var A = 6378137, F = 1 / 298.257223563, K0 = 0.9996;
  var E2 = F * (2 - F), EP2 = E2 / (1 - E2), RAD = Math.PI / 180;

  function zonaDari(lon) { return Math.min(60, Math.floor((lon + 180) / 6) + 1); }
  function busurMeridian(phi) {
    var e4 = E2 * E2, e6 = e4 * E2;
    return A * ((1 - E2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi - (3 * E2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * phi) +
      (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * phi) - (35 * e6 / 3072) * Math.sin(6 * phi));
  }
  function keUTM(lat, lon, zona) {
    zona = zona || zonaDari(lon);
    var phi = lat * RAD, lam0 = ((zona - 1) * 6 - 180 + 3) * RAD;
    var s = Math.sin(phi), c = Math.cos(phi), t = Math.tan(phi);
    var N = A / Math.sqrt(1 - E2 * s * s), T = t * t, C = EP2 * c * c, Aa = c * (lon * RAD - lam0);
    var x = K0 * N * (Aa + (1 - T + C) * Math.pow(Aa, 3) / 6 + (5 - 18 * T + T * T + 72 * C - 58 * EP2) * Math.pow(Aa, 5) / 120) + 500000;
    var y = K0 * (busurMeridian(phi) + N * t * (Aa * Aa / 2 + (5 - T + 9 * C + 4 * C * C) * Math.pow(Aa, 4) / 24 +
      (61 - 58 * T + T * T + 600 * C - 330 * EP2) * Math.pow(Aa, 6) / 720));
    var selatan = lat < 0;
    if (selatan) y += 10000000;
    return { zona: zona, selatan: selatan, e: x, n: y };
  }
  function dariUTM(e, n, zona, selatan) {
    var e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2)), e4 = E2 * E2, e6 = e4 * E2;
    var M = (selatan ? n - 10000000 : n) / K0;
    var mu = M / (A * (1 - E2 / 4 - 3 * e4 / 64 - 5 * e6 / 256));
    var p1 = mu + (3 * e1 / 2 - 27 * Math.pow(e1, 3) / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * Math.pow(e1, 4) / 32) * Math.sin(4 * mu) +
      (151 * Math.pow(e1, 3) / 96) * Math.sin(6 * mu) + (1097 * Math.pow(e1, 4) / 512) * Math.sin(8 * mu);
    var s = Math.sin(p1), c = Math.cos(p1), t = Math.tan(p1);
    var C1 = EP2 * c * c, T1 = t * t, N1 = A / Math.sqrt(1 - E2 * s * s), R1 = A * (1 - E2) / Math.pow(1 - E2 * s * s, 1.5);
    var D = (e - 500000) / (N1 * K0);
    var lat = p1 - (N1 * t / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * EP2) * Math.pow(D, 4) / 24 +
      (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * EP2 - 3 * C1 * C1) * Math.pow(D, 6) / 720);
    var lon = ((zona - 1) * 6 - 180 + 3) * RAD + (D - (1 + 2 * T1 + C1) * Math.pow(D, 3) / 6 +
      (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * EP2 + 24 * T1 * T1) * Math.pow(D, 5) / 120) / c;
    return { lat: lat / RAD, lon: lon / RAD };
  }

  // ---------------- format keluaran ----------------
  function pad(n, w) { var s = String(n); while (s.length < w) s = "0" + s; return s; }
  function fmtDMS(v, sumbu) {
    var h = sumbu === "lat" ? (v < 0 ? "S" : "N") : (v < 0 ? "W" : "E"), a = Math.abs(v);
    var d = Math.floor(a), mf = (a - d) * 60, m = Math.floor(mf), s = (mf - m) * 60;
    s = Math.round(s * 100) / 100;
    if (s >= 60) { s = 0; m += 1; }
    if (m >= 60) { m = 0; d += 1; }
    return d + "°" + pad(m, 2) + "'" + (s < 10 ? "0" : "") + s.toFixed(2) + '"' + h;
  }
  function fmtDDM(v, sumbu) {
    var h = sumbu === "lat" ? (v < 0 ? "S" : "N") : (v < 0 ? "W" : "E"), a = Math.abs(v);
    var d = Math.floor(a), m = Math.round((a - d) * 60 * 1000) / 1000;
    if (m >= 60) { m = 0; d += 1; }
    return d + "°" + (m < 10 ? "0" : "") + m.toFixed(3) + "'" + h;
  }
  function fmtUTM(u) {
    return u.zona + (u.selatan ? "S" : "N") + " " + Math.round(u.e) + " " + Math.round(u.n);
  }

  // ---------------- parser ----------------
  var NTT = { s: -11.1, n: -8.0, w: 118.9, e: 125.2 };
  function diNTT(lat, lon) { return lat >= NTT.s && lat <= NTT.n && lon >= NTT.w && lon <= NTT.e; }
  function galat(pesan) { var e = new Error(pesan); e.pengguna = true; return e; }
  function angka(s) { return parseFloat(String(s).replace(",", ".")); }

  function dariGeoJSON(teks) {
    var o;
    try { o = JSON.parse(teks); } catch (e) { return null; }
    if (o && o.type === "FeatureCollection" && o.features && o.features.length) o = o.features[0];
    if (o && o.type === "Feature") o = o.geometry;
    var c = Array.isArray(o) ? o : (o && o.type === "Point" ? o.coordinates : null);
    if (!c) {
      if (o && o.type) throw galat("GeoJSON bertipe " + o.type + " — hanya Point yang didukung.");
      return null;
    }
    if (c.length < 2 || !isFinite(c[0]) || !isFinite(c[1])) throw galat("Koordinat GeoJSON tidak valid.");
    return { lat: +c[1], lon: +c[0], format: Array.isArray(o) ? "Array [lon, lat] (urutan GeoJSON)" : "GeoJSON Point" };
  }

  function dariGoogle(teks) {
    if (!/google\.|goo\.gl|maps\.app/i.test(teks)) return null;
    var t = teks.replace(/\+/g, " "), m;
    try { t = decodeURIComponent(t); } catch (e) { /* biarkan apa adanya */ }
    if ((m = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(t))) return { lat: +m[1], lon: +m[2], format: "Google Maps (titik lokasi)" };
    if ((m = /[?&](?:q|query|ll|center|destination|daddr|sll)=\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/.exec(t)))
      return { lat: +m[1], lon: +m[2], format: "Google Maps (tautan)" };
    if ((m = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(t))) return { lat: +m[1], lon: +m[2], format: "Google Maps (pusat peta)" };
    if (/goo\.gl|maps\.app/i.test(t))
      throw galat("Tautan pendek Google Maps tidak memuat koordinat. Buka tautannya, lalu salin koordinat (klik kanan di peta Google Maps).");
    return null;
  }

  function dariUTMTeks(teks, opsi) {
    var t = teks.replace(/\b(?:zona|zone|utm|wgs ?84|easting|northing|x|y)\b\s*[:=]?/gi, " ");
    var zona = null, selatan = null, m = /(?:^|[^\d.])(\d{1,2})\s*([C-HJ-NP-X])(?![a-z])/i.exec(t);
    if (m && +m[1] >= 1 && +m[1] <= 60) {
      zona = +m[1];
      var huruf = m[2].toUpperCase();
      selatan = huruf === "S" ? true : huruf === "N" ? false : huruf < "N";   // S = selatan; pita MGRS C–M = selatan
      t = t.slice(0, m.index) + " " + t.slice(m.index + m[0].length);
    }
    var nums = (t.match(/-?\d+(?:[.,]\d+)?/g) || []).map(angka).filter(function (v) { return Math.abs(v) >= 1000; });
    if (nums.length !== 2) return null;
    if (zona === null) {
      if (opsi.sistem !== "utm" && !(nums[0] > 100000 && nums[1] > 100000)) return null;
      var z = /^(\d{1,2})([NS])$/i.exec(opsi.zona || "51S");
      zona = +z[1]; selatan = z[2].toUpperCase() === "S";
    }
    var e = nums[0], n = nums[1];
    if (e > 1000000 && n < 1000000) { var tmp = e; e = n; n = tmp; }   // Northing ditulis lebih dulu
    if (e < 100000 || e > 900000) throw galat("Easting UTM " + e + " di luar rentang wajar (100.000–900.000 m).");
    if (n < 0 || n > 10000000) throw galat("Northing UTM " + n + " di luar rentang (0–10.000.000 m).");
    var g = dariUTM(e, n, zona, selatan);
    return { lat: g.lat, lon: g.lon, format: "UTM zona " + zona + (selatan ? "S" : "N") + " (WGS84)",
      catatan: m ? null : "Zona tidak ditulis; dipakai zona " + zona + (selatan ? "S" : "N") + " dari pilihan." };
  }

  // satu komponen geografis -> {v, sumbu|null, bagian}
  function komponen(s) {
    var sumbu = null, neg = false, h = /[NSEW]/i.exec(s);
    if (h) {
      var c = h[0].toUpperCase();
      sumbu = c === "N" || c === "S" ? "lat" : "lon";
      neg = c === "S" || c === "W";
    }
    var nums = s.match(/-?\d+(?:\.\d+)?/g) || [];
    if (!nums.length || nums.length > 3) throw galat("Tidak bisa membaca bagian \"" + s.trim() + "\".");
    if (nums[0].charAt(0) === "-") neg = true;
    var d = Math.abs(+nums[0]), m = nums[1] != null ? +nums[1] : 0, dt = nums[2] != null ? +nums[2] : 0;
    if (nums.length > 1 && d % 1) throw galat("Derajat harus bilangan bulat bila memakai menit/detik.");
    if (m < 0 || m >= 60 || dt < 0 || dt >= 60) throw galat("Menit dan detik harus di antara 0 dan 60.");
    var v = d + m / 60 + dt / 3600;
    return { v: neg ? -v : v, sumbu: sumbu, bagian: nums.length };
  }

  function dariGeografis(teks, opsi) {
    // penanda derajat/menit/detik dinormalkan ke simbol (bukan huruf, agar tidak tertukar dengan huruf belahan S/E)
    var t = teks
      .replace(/''|[″”“"]/g, " ″ ").replace(/[′’‘`']/g, " ′ ").replace(/[°º˚]/g, " ° ")
      .replace(/(LS|LU|BT|BB)(?![A-Za-z])/gi, function (x) { return { LS: " S ", LU: " N ", BT: " E ", BB: " W " }[x.toUpperCase()]; })
      .replace(/(\d)\s*([NSEW])(?![A-Za-z])/gi, "$1 $2 ")
      .replace(/(^|[^A-Za-z])([NSEW])(?=\s*-?\d)/gi, "$1 $2 ");   // huruf belahan menempel di depan angka (format GPS: S10.17 E123.74)
    // label urutan: "lon/lng/long/bujur" sebelum "lat/lintang" -> Lon, Lat
    var label = /\b(lon|lng|long|longitude|bujur)\b[\s\S]*\b(lat|latitude|lintang)\b/i.test(t) ? "lonlat" :
      /\b(lat|latitude|lintang)\b[\s\S]*\b(lon|lng|long|longitude|bujur)\b/i.test(t) ? "latlon" : null;
    t = t.replace(/\b(latitude|longitude|lat|lon|lng|long|lintang|bujur|koordinat|coordinates?|titik|point)\b\s*[:=]?/gi, " ");
    t = t.replace(/[()\[\]{}]/g, " ").trim();

    // koma sebagai desimal: "-10,1709 123,7454" atau dipisah titik koma
    var bagian;
    if (t.indexOf(";") >= 0) {
      bagian = t.split(";").map(function (x) { return x.replace(/(\d),(\d)/g, "$1.$2"); });
    } else {
      var desimalKoma = /^-?\d+,\d+\s+-?\d+,\d+$/.test(t.replace(/\s*[NSEW]\s*/gi, " ").trim().replace(/\s+/g, " "));
      if (desimalKoma) t = t.replace(/(\d),(\d)/g, "$1.$2");
      bagian = t.indexOf(",") >= 0 ? t.split(",") : null;
    }
    if (!bagian) {
      var tok = t.split(/\s+/).filter(Boolean), huruf = [];
      tok.forEach(function (x, i) { if (/^[NSEW]$/i.test(x)) huruf.push(i); });
      if (huruf.length === 2) {
        var awal = huruf[0] === 0;     // huruf di depan (S 10 10 15 E 123 ...) atau di belakang (10 10 15 S 123 ... E)
        var potong = awal ? huruf[1] : huruf[0] + 1;
        bagian = [tok.slice(0, potong).join(" "), tok.slice(potong).join(" ")];
      } else {
        var idxD = [];
        tok.forEach(function (x, i) { if (x === "°") idxD.push(i); });
        if (idxD.length === 2) {
          var mulai = idxD[1] - 1;     // angka derajat kedua tepat sebelum tanda derajat kedua
          bagian = [tok.slice(0, mulai).join(" "), tok.slice(mulai).join(" ")];
        } else {
          var nums = tok.filter(function (x) { return /^-?\d+(?:\.\d+)?$/.test(x); });
          var per = { 2: 1, 4: 2, 6: 3 }[nums.length];
          if (!per) return null;
          bagian = [nums.slice(0, per).join(" "), nums.slice(per).join(" ")];
        }
      }
    }
    bagian = bagian.map(function (x) { return x.trim(); }).filter(Boolean);
    if (bagian.length !== 2) return null;

    var k1 = komponen(bagian[0]), k2 = komponen(bagian[1]);
    var maks = Math.max(k1.bagian, k2.bagian);
    var format = maks === 3 ? "Derajat Menit Detik (DMS)" : maks === 2 ? "Derajat Menit Desimal (DDM)" : "Derajat Desimal (DD)";
    var lat, lon, urutan, catatan = null;
    if (k1.sumbu && k2.sumbu && k1.sumbu === k2.sumbu) throw galat("Kedua bagian menunjuk sumbu yang sama (" + k1.sumbu + ").");
    if (k1.sumbu || k2.sumbu) urutan = (k1.sumbu || (k2.sumbu === "lat" ? "lon" : "lat")) === "lat" ? "latlon" : "lonlat";
    else if (opsi.urutan === "latlon" || opsi.urutan === "lonlat") urutan = opsi.urutan;
    else if (label) urutan = label;
    else if (Math.abs(k1.v) > 90) urutan = "lonlat";
    else if (Math.abs(k2.v) > 90) urutan = "latlon";
    else if (diNTT(k2.v, k1.v) && !diNTT(k1.v, k2.v)) urutan = "lonlat";
    else { urutan = "latlon"; if (!diNTT(k1.v, k2.v)) catatan = "Urutan diasumsikan Latitude, Longitude."; }
    if (urutan === "latlon") { lat = k1.v; lon = k2.v; } else { lat = k2.v; lon = k1.v; }
    return { lat: lat, lon: lon, format: format + (urutan === "lonlat" ? ", urutan Lon–Lat" : ""), catatan: catatan };
  }

  /** teks -> {lat, lon, format, catatan, diNTT} atau melempar Error (e.pengguna = pesan untuk pengguna). */
  function parse(teks, opsi) {
    opsi = opsi || {};
    teks = String(teks || "").trim();
    if (!teks) throw galat("Masukkan koordinat terlebih dahulu.");
    var h = null;
    if (/^[{\[]/.test(teks)) h = dariGeoJSON(teks);
    if (!h) h = dariGoogle(teks);
    if (!h && opsi.sistem !== "wgs84") h = dariUTMTeks(teks, opsi);
    if (!h && opsi.sistem !== "utm") h = dariGeografis(teks, opsi);
    if (!h) throw galat(opsi.sistem === "utm" ? "Format UTM tidak dikenali. Contoh: 51S 582345 8875432" :
      "Format koordinat tidak dikenali. Lihat contoh format di bawah.");
    if (!isFinite(h.lat) || !isFinite(h.lon)) throw galat("Koordinat tidak valid.");
    if (Math.abs(h.lat) > 90) throw galat("Latitude " + h.lat.toFixed(6) + " di luar rentang −90 s/d 90.");
    if (Math.abs(h.lon) > 180) throw galat("Longitude " + h.lon.toFixed(6) + " di luar rentang −180 s/d 180.");
    h.diNTT = diNTT(h.lat, h.lon);
    return h;
  }

  function semuaFormat(lat, lon) {
    var u = keUTM(lat, lon);
    return {
      dd: lat.toFixed(6) + ", " + lon.toFixed(6),
      dms: fmtDMS(lat, "lat") + " " + fmtDMS(lon, "lon"),
      ddm: fmtDDM(lat, "lat") + " " + fmtDDM(lon, "lon"),
      utm: fmtUTM(u), utmObj: u,
      geojson: JSON.stringify({ type: "Point", coordinates: [+lon.toFixed(6), +lat.toFixed(6)] }),
      gmaps: "https://www.google.com/maps?q=" + lat.toFixed(6) + "," + lon.toFixed(6)
    };
  }

  global.KOORDINAT = { parse: parse, keUTM: keUTM, dariUTM: dariUTM, fmtDMS: fmtDMS, fmtDDM: fmtDDM, semuaFormat: semuaFormat, diNTT: diNTT };
})(typeof window !== "undefined" ? window : globalThis);

// ---------------- Antarmuka (panel di samping toolbar kanan) ----------------
(function () {
  "use strict";
  if (typeof window === "undefined" || !window.WEBGIS || !document.getElementById("tKoordinat")) return;
  var APP = window.WEBGIS, map = APP.map, K = window.KOORDINAT, esc = APP.esc;
  var $ = function (id) { return document.getElementById(id); };
  var CONTOH = [
    ["Derajat desimal", "-10.170900, 123.745400"],
    ["DD + belahan (LS/BT)", "10.1709 LS 123.7454 BT"],
    ["DMS", "10°10'15.24\"S 123°44'43.44\"E"],
    ["DDM", "10°10.254'S 123°44.724'E"],
    ["UTM", "51S 581652 8875598"],
    ["Google Maps", "https://www.google.com/maps/@-10.1709,123.7454,15z"],
    ["GeoJSON Point", "{\"type\":\"Point\",\"coordinates\":[123.7454,-10.1709]}"],
    ["Lon, Lat", "123.7454; -10.1709"]
  ];

  var panel = document.createElement("div");
  panel.id = "panelKoord";
  panel.className = "koord-panel";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Cari koordinat");
  panel.innerHTML =
    '<div class="kd-head"><b>⌖ Cari Koordinat</b><button type="button" class="kd-tutup" aria-label="Tutup">✕</button></div>' +
    '<div class="kd-body">' +
    '<textarea id="kdInput" rows="2" spellcheck="false" placeholder="mis. -10.1709, 123.7454 · 10°10\'15&quot;S 123°44\'43&quot;E · 51S 581652 8875598 · tautan Google Maps"></textarea>' +
    '<div class="kd-opsi">' +
    '<label>Sistem<select id="kdSistem"><option value="auto">Otomatis</option><option value="wgs84">WGS84 (derajat)</option><option value="utm">UTM</option></select></label>' +
    '<label id="kdUrutanL">Urutan<select id="kdUrutan"><option value="auto">Otomatis</option><option value="latlon">Lat, Lon</option><option value="lonlat">Lon, Lat</option></select></label>' +
    '<label id="kdZonaL" hidden>Zona UTM<select id="kdZona"><option>50S</option><option selected>51S</option><option>52S</option><option>50N</option><option>51N</option></select></label>' +
    "</div>" +
    '<div class="kd-tombol"><button type="button" id="kdCari" class="kd-btn utama">Cari</button><button type="button" id="kdHapus" class="kd-btn">Hapus</button></div>' +
    '<div id="kdPesan" class="kd-pesan" role="alert" hidden></div>' +
    '<div id="kdHasil" class="kd-hasil" hidden></div>' +
    '<details class="kd-contoh"><summary>Contoh format yang didukung</summary><ul>' +
    CONTOH.map(function (c, i) { return '<li><button type="button" data-i="' + i + '"><span>' + esc(c[0]) + "</span><code>" + esc(c[1]) + "</code></button></li>"; }).join("") +
    "</ul><p>Pemisah boleh koma, spasi, atau titik koma. Huruf UTM \"S\" = belahan selatan. Tekan Enter untuk mencari.</p></details>" +
    "</div>";
  document.querySelector(".map-wrap").appendChild(panel);
  L.DomEvent.disableClickPropagation(panel);
  L.DomEvent.disableScrollPropagation(panel);

  var penanda = null, hasilTerakhir = null;
  var ikon = L.divIcon({
    className: "kd-penanda",
    html: '<svg viewBox="0 0 32 44" width="32" height="44" aria-hidden="true"><path d="M16 1C8 1 2 7 2 15c0 10 14 27 14 27s14-17 14-27C30 7 24 1 16 1z" fill="#e53935" stroke="#fff" stroke-width="2"/>' +
      '<circle cx="16" cy="15" r="6" fill="none" stroke="#fff" stroke-width="2"/><path d="M16 6v5M16 19v5M7 15h5M20 15h5" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
    iconSize: [32, 44], iconAnchor: [16, 43], popupAnchor: [0, -40]
  });

  function buka() {
    panel.hidden = false;
    $("tKoordinat").classList.add("on");
    $("tKoordinat").setAttribute("aria-expanded", "true");
    setTimeout(function () { $("kdInput").focus(); }, 0);
  }
  function tutup() {
    panel.hidden = true;
    $("tKoordinat").classList.remove("on");
    $("tKoordinat").setAttribute("aria-expanded", "false");
  }
  $("tKoordinat").setAttribute("aria-expanded", "false");
  $("tKoordinat").addEventListener("click", function () { panel.hidden ? buka() : tutup(); });
  panel.querySelector(".kd-tutup").addEventListener("click", tutup);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !panel.hidden) tutup(); });

  function aturOpsi() {
    var s = $("kdSistem").value;
    $("kdZonaL").hidden = s !== "utm";
    $("kdUrutanL").hidden = s === "utm";
  }
  $("kdSistem").addEventListener("change", aturOpsi);

  function pesan(t, jenis) {
    var el = $("kdPesan");
    el.hidden = !t;
    el.className = "kd-pesan" + (jenis ? " " + jenis : "");
    el.textContent = t || "";
  }

  function salin(teks, tombol) {
    var ok = function () {
      var lama = tombol.textContent;
      tombol.textContent = "✓";
      tombol.classList.add("ok");
      setTimeout(function () { tombol.textContent = lama; tombol.classList.remove("ok"); }, 1200);
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(teks).then(ok, function () { cadangan(); });
    } else cadangan();
    function cadangan() {
      var ta = document.createElement("textarea");
      ta.value = teks; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); ok(); } catch (e) { window.prompt("Salin koordinat:", teks); }
      ta.remove();
    }
  }

  function jarakKm(lat1, lon1, lat2, lon2) {
    var r = Math.PI / 180, dLat = (lat2 - lat1) * r, dLon = (lon2 - lon1) * r;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 12742 * Math.asin(Math.sqrt(a));
  }
  function terdekat(lat, lon) {
    var best = null;
    (APP.markers || []).forEach(function (o) {
      var ll = o.m.getLatLng(), d = jarakKm(lat, lon, ll.lat, ll.lng);
      if (!best || d < best.d) best = { o: o, d: d };
    });
    return best;
  }

  function tampilHasil(h) {
    var f = K.semuaFormat(h.lat, h.lon), u = f.utmObj, dekat = terdekat(h.lat, h.lon);
    hasilTerakhir = { h: h, f: f };
    var baris = function (label, nilai, kunci) {
      return '<tr><th>' + label + "</th><td><code>" + esc(nilai) + '</code></td><td><button type="button" class="kd-salin" data-k="' +
        kunci + '" title="Salin ' + label + '">⧉</button></td></tr>';
    };
    $("kdHasil").innerHTML =
      '<div class="kd-format">Terdeteksi: <b>' + esc(h.format) + "</b></div>" +
      (h.catatan ? '<div class="kd-catatan">' + esc(h.catatan) + "</div>" : "") +
      (!h.diNTT ? '<div class="kd-catatan peringatan">⚠ Lokasi di luar wilayah NTT — periksa kembali koordinat atau urutannya.</div>' : "") +
      '<div class="kd-latlon"><div><small>Latitude</small><b>' + h.lat.toFixed(6) + '</b></div><div><small>Longitude</small><b>' + h.lon.toFixed(6) + "</b></div></div>" +
      '<table class="kd-tabel">' +
      baris("DD", f.dd, "dd") + baris("DMS", f.dms, "dms") + baris("DDM", f.ddm, "ddm") +
      baris("UTM", "Zona " + u.zona + (u.selatan ? "S" : "N") + " · E " + Math.round(u.e) + " · N " + Math.round(u.n), "utm") +
      baris("GeoJSON", f.geojson, "geojson") +
      "</table>" +
      (dekat ? '<div class="kd-dekat">Infrastruktur terdekat: <a href="#" id="kdDekat">' + esc(dekat.o.f.properties.nama) + "</a> (" +
        esc(APP.KATEGORI[dekat.o.f.properties.kategori].label) + ", " + (dekat.d < 1 ? Math.round(dekat.d * 1000) + " m" : dekat.d.toFixed(1).replace(".", ",") + " km") + ")</div>" : "") +
      '<div class="kd-tombol"><button type="button" class="kd-btn" id="kdSalinSemua">⧉ Salin semua format</button>' +
      '<a class="kd-btn" href="' + f.gmaps + '" target="_blank" rel="noopener">Buka di Google Maps ↗</a></div>';
    $("kdHasil").hidden = false;
    $("kdHasil").querySelectorAll(".kd-salin").forEach(function (b) {
      b.addEventListener("click", function () {
        var k = b.getAttribute("data-k");
        salin(k === "utm" ? f.utm : f[k], b);
      });
    });
    $("kdSalinSemua").addEventListener("click", function () {
      salin("Latitude: " + h.lat.toFixed(6) + "\nLongitude: " + h.lon.toFixed(6) + "\nDD: " + f.dd + "\nDMS: " + f.dms +
        "\nDDM: " + f.ddm + "\nUTM: " + f.utm + "\nGeoJSON: " + f.geojson, this);
    });
    if (dekat) $("kdDekat").addEventListener("click", function (e) { e.preventDefault(); APP.bukaTitik(dekat.o); });

    if (penanda) map.removeLayer(penanda);
    penanda = L.marker([h.lat, h.lon], { icon: ikon, zIndexOffset: 30000, keyboard: false })
      .bindPopup('<div class="pp"><div class="kat" style="color:#e53935">⌖ Hasil Cari Koordinat</div><table>' +
        "<tr><td>Latitude</td><td>" + h.lat.toFixed(6) + "</td></tr><tr><td>Longitude</td><td>" + h.lon.toFixed(6) + "</td></tr>" +
        "<tr><td>DMS</td><td>" + esc(f.dms) + "</td></tr><tr><td>UTM</td><td>" + esc(f.utm) + "</td></tr></table></div>", { maxWidth: 300 })
      .bindTooltip("Hasil cari koordinat", { direction: "top", offset: [0, -40] })
      .addTo(map);
    map.flyTo([h.lat, h.lon], Math.max(map.getZoom(), 15), { duration: 0.9 });
  }

  function cari() {
    pesan("");
    try {
      var h = K.parse($("kdInput").value, { sistem: $("kdSistem").value, urutan: $("kdUrutan").value, zona: $("kdZona").value });
      tampilHasil(h);
    } catch (e) {
      if (!e.pengguna) console.error(e);
      $("kdHasil").hidden = true;
      pesan(e.pengguna ? e.message : "Koordinat tidak bisa dibaca.", "salah");
    }
  }
  function hapus() {
    if (penanda) { map.removeLayer(penanda); penanda = null; }
    hasilTerakhir = null;
    $("kdInput").value = "";
    $("kdHasil").hidden = true;
    $("kdHasil").innerHTML = "";
    pesan("");
    $("kdInput").focus();
  }
  $("kdCari").addEventListener("click", cari);
  $("kdHapus").addEventListener("click", hapus);
  $("kdInput").addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); cari(); }
  });
  panel.querySelector(".kd-contoh ul").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-i]");
    if (!b) return;
    $("kdInput").value = CONTOH[+b.getAttribute("data-i")][1];
    $("kdSistem").value = "auto"; aturOpsi();
    cari();
  });
  APP.cariKoordinat = { buka: buka, tutup: tutup, cari: function (t) { buka(); $("kdInput").value = t; cari(); }, hapus: hapus };
})();
