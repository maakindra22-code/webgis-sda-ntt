/* WebGIS Infrastruktur SDA NTT (versi Laravel) - modul "Kelola Data": edit atribut, lokasi & foto.
 *
 * Semua perubahan langsung disimpan ke database lewat API (routes/web.php, KelolaDataController):
 *   GET    api/infrastruktur/{kode}              detail + data SHP asli + riwayat titik
 *   PUT    api/infrastruktur/{kode}              simpan identitas, atribut, lokasi, urutan/keterangan foto
 *   POST   api/infrastruktur/{kode}/kembalikan   kembalikan ke data SHP asli (foto tidak dihapus)
 *   POST   api/infrastruktur/{kode}/foto         unggah foto (dikompres di browser dulu)
 *   DELETE api/infrastruktur/{kode}/foto/{id}    hapus foto
 *   GET    api/riwayat, api/rekap.csv            riwayat perubahan semua titik & rekap CSV
 * Server mengembalikan fitur terbaru -> properti titik di peta diperbarui di tempat (popup ikut segar).
 * Properti tambahan dari server: p.foto = [{id, u, k, t}], p.ub = {t, o} (terakhir dikoreksi).
 */
(function () {
  "use strict";
  var APP = window.WEBGIS;
  if (!APP) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = APP.esc, KATEGORI = APP.KATEGORI, map = APP.map, B = APP.NTT_BOUNDS;

  var STATUS = ["Beroperasi", "Tidak Beroperasi", "Tidak Diketahui"];
  var BUKAN_ATRIBUT = { kode_int: 1, provinsi: 1, lat: 1, lon: 1, nama: 1, ws: 1, kab_kota: 1, status_op: 1 };
  var TEKS_PANJANG = { deskripsi: 1, ket_lokasi: 1, keterangan: 1 };
  var NAMA_AKSI = { ubah: "ubah data", pindah: "pindah lokasi", kembalikan: "dikembalikan ke SHP",
    foto_tambah: "tambah foto", foto_hapus: "hapus foto", foto_atur: "atur foto" };
  var MAKS_FOTO = 10, SISI_FOTO = 1600, MUTU_FOTO = 0.8;
  var CSRF = (document.querySelector('meta[name="csrf-token"]') || {}).content || "";

  var IDX = {};
  var modeEdit = false, form = null;

  function kosong(v) { return v === null || v === undefined || v === ""; }
  function sama(a, b) {
    if (kosong(a) && kosong(b)) return true;
    if (!kosong(a) && !kosong(b) && isFinite(a) && isFinite(b)) return Number(a) === Number(b);
    return String(a) === String(b);
  }
  function tgl(iso) {
    try { return new Date(iso).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); }
    catch (e) { return iso; }
  }
  APP.markers.forEach(function (o) { IDX[o.f.properties.id] = o; });

  // ---------- Komunikasi dengan server ----------
  function api(metode, url, isi) {
    var opsi = { method: metode, credentials: "same-origin",
      headers: { "Accept": "application/json", "X-CSRF-TOKEN": CSRF, "X-Requested-With": "XMLHttpRequest" } };
    if (isi instanceof FormData) opsi.body = isi;
    else if (isi) { opsi.body = JSON.stringify(isi); opsi.headers["Content-Type"] = "application/json"; }
    return fetch(url, opsi).then(function (r) {
      if (r.status === 401 || r.status === 419) {
        alert("Sesi login berakhir. Silakan masuk kembali.");
        location.reload();
        throw new Error("sesi");
      }
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) {
          var pesan = j.errors ? Object.keys(j.errors).map(function (k) { return j.errors[k].join(" "); }).join("\n") : (j.message || ("Gagal (" + r.status + ")"));
          throw new Error(pesan);
        }
        return j;
      });
    });
  }
  function urlTitik(id, ekor) { return "api/infrastruktur/" + encodeURIComponent(id) + (ekor || ""); }
  function gagal(e) { if (e.message !== "sesi") alert(e.message); }

  /** Salin fitur dari server ke objek titik di peta (objek properties dipakai ulang agar popup ikut segar). */
  function terapkanFitur(fitur) {
    var o = IDX[fitur.properties.id];
    if (!o) return null;
    var p = o.f.properties;
    Object.keys(p).forEach(function (k) { delete p[k]; });
    Object.keys(fitur.properties).forEach(function (k) { p[k] = fitur.properties[k]; });
    if (!p.a || Array.isArray(p.a)) p.a = {};
    o.f.geometry.coordinates = fitur.geometry.coordinates.slice();
    APP.segarkanMarker(o);
    return o;
  }

  // ---------- Popup: foto + tombol edit ----------
  APP.popupAtas = function (p) {
    var f = p.foto;
    if (!f || !f.length) return "";
    var id = esc(p.id);
    return '<div class="pp-foto"><img class="pp-utama" src="' + esc(f[0].u) + '" data-id="' + id + '" data-i="0" alt="Foto ' + esc(p.nama) + '" loading="lazy">' +
      (f.length > 1 ? '<div class="pp-thumbs">' + f.slice(1, 5).map(function (x, i) {
        return '<img src="' + esc(x.u) + '" data-id="' + id + '" data-i="' + (i + 1) + '" alt="" loading="lazy">';
      }).join("") + (f.length > 5 ? "<span>+" + (f.length - 5) + "</span>" : "") + "</div>" : "") +
      (f[0].k ? '<div class="pp-ket">' + esc(f[0].k) + "</div>" : "") + "</div>";
  };
  APP.popupBawah = function (p) {
    var h = "";
    if (p.ub && p.ub.t) h += '<div class="src pp-koreksi">✎ Dikoreksi ' + tgl(p.ub.t) + (p.ub.o ? " oleh " + esc(p.ub.o) : "") + "</div>";
    if (modeEdit && BOLEH_EDIT) h += '<button class="pp-edit" data-id="' + esc(p.id) + '">✎ Edit data &amp; foto</button>';
    return h;
  };
  document.addEventListener("click", function (ev) {
    var t = ev.target;
    if (t.classList.contains("pp-edit")) { map.closePopup(); bukaPanel(); bukaForm(t.getAttribute("data-id")); }
    else if (t.closest && t.closest(".pp-foto") && t.tagName === "IMG") {
      var o = IDX[t.getAttribute("data-id")];
      if (o && o.f.properties.foto) lightbox(o.f.properties.foto, +t.getAttribute("data-i"));
    }
  });

  // ---------- Penampil foto ----------
  var LB = { list: [], i: 0 }, lb = $("lightbox");
  function lightbox(list, i) { LB.list = list; LB.i = i || 0; tampilLB(); lb.hidden = false; }
  function tampilLB() {
    var f = LB.list[LB.i];
    lb.querySelector("img").src = f.u;
    lb.querySelector("figcaption").textContent = (f.k ? f.k + " · " : "") + (LB.i + 1) + "/" + LB.list.length + (f.t ? " · " + tgl(f.t) : "");
    lb.classList.toggle("tunggal", LB.list.length < 2);
  }
  function geserLB(d) { LB.i = (LB.i + d + LB.list.length) % LB.list.length; tampilLB(); }
  lb.addEventListener("click", function (e) {
    if (e.target.classList.contains("lb-prev")) geserLB(-1);
    else if (e.target.classList.contains("lb-next")) geserLB(1);
    else if (e.target.tagName !== "IMG") lb.hidden = true;
  });
  document.addEventListener("keydown", function (e) {
    if (lb.hidden) return;
    if (e.key === "Escape") lb.hidden = true;
    if (e.key === "ArrowLeft") geserLB(-1);
    if (e.key === "ArrowRight") geserLB(1);
  });

  // ---------- Panel Kelola Data ----------
  var panel = $("kelola"), body = $("kelolaBody");
  var BOLEH_EDIT = !!(window.SESI && SESI.bolehEdit());
  var AKUN = window.SESI && SESI.ambil();
  if (!BOLEH_EDIT) $("btnKelola").hidden = true;
  $("badgeKoreksi").hidden = true;   // versi server: tidak ada perubahan yang "belum diekspor"

  function bukaPanel() {
    modeEdit = true;
    panel.classList.remove("hidden");
    $("btnKelola").classList.add("on");
    $("btnKelola").setAttribute("aria-expanded", "true");
    if (window.innerWidth < 768) $("panel").classList.add("hidden");
  }
  function tutupPanel() {
    tutupForm();
    modeEdit = false;
    map.closePopup();
    panel.classList.add("hidden");
    $("btnKelola").classList.remove("on");
    $("btnKelola").setAttribute("aria-expanded", "false");
  }
  $("btnKelola").addEventListener("click", function () {
    if (!BOLEH_EDIT) return;
    if (panel.classList.contains("hidden")) { bukaPanel(); map.closePopup(); tampilDaftar(); } else tutupPanel();
  });
  $("btnTutupKelola").addEventListener("click", tutupPanel);

  function itemLi(id, sub) {
    var o = IDX[id];
    if (!o) return "";
    var p = o.f.properties;
    return '<li tabindex="0" data-id="' + esc(id) + '">' + APP.swatch(p.kategori) + '<div><div class="nm">' + esc(p.nama) +
      '</div><div class="sub">' + sub + "</div></div></li>";
  }

  function tampilDaftar() {
    tutupForm();
    $("kelolaJudul").textContent = "Kelola Data";
    body.innerHTML =
      '<div class="lbl">Petugas</div>' +
      '<input id="kPetugas" class="k-input" readonly value="' + esc(AKUN ? AKUN.nama + " (" + AKUN.u + ")" : "") + '">' +
      '<div class="lbl">Cari infrastruktur untuk diedit</div>' +
      '<input id="kCari" class="k-input" type="search" placeholder="Nama, kode integrasi, kecamatan…" autocomplete="off">' +
      '<ul id="kHasil" class="hasil"></ul>' +
      '<p class="note">Atau klik simbol di peta, lalu tekan <b>✎ Edit data &amp; foto</b> di popup.</p>' +
      '<div class="lbl">Riwayat perubahan terbaru (<span id="kJml">…</span>)</div><ul id="kRiwayat" class="hasil"><li class="kosong">Memuat…</li></ul>' +
      '<div class="lbl">Laporan</div>' +
      '<div class="k-tombol"><a id="kCsv" class="k-btn" href="api/rekap.csv">⬇ Rekap perubahan (CSV)</a></div>' +
      '<p class="note">Perubahan langsung tersimpan di <b>database server</b> dan terlihat oleh semua pengguna. ' +
      "Setiap perubahan tercatat (petugas, waktu, nilai sebelum &amp; sesudah). Data SHP asli tetap disimpan sebagai acuan.</p>";

    var tunda;
    $("kCari").addEventListener("input", function () {
      clearTimeout(tunda);
      var q = this.value.trim().toLowerCase();
      tunda = setTimeout(function () { cariDaftar(q); }, 150);
    });
    [$("kHasil"), $("kRiwayat")].forEach(function (ul) {
      var pilih = function (e) { var li = e.target.closest("li[data-id]"); if (li) bukaForm(li.getAttribute("data-id")); };
      ul.addEventListener("click", pilih);
      ul.addEventListener("keydown", function (e) { if (e.key === "Enter") pilih(e); });
    });
    muatRiwayat();
  }

  function cariDaftar(q) {
    var ul = $("kHasil");
    if (!ul) return;
    if (q.length < 2) { ul.innerHTML = ""; return; }
    var hasil = APP.markers.filter(function (o) { return o.m.cari.indexOf(q) !== -1; });
    ul.innerHTML = hasil.slice(0, 30).map(function (o) {
      var p = o.f.properties;
      return itemLi(p.id, esc(KATEGORI[p.kategori].label) + " · " + esc(p.kabupaten));
    }).join("") + (hasil.length > 30 ? '<li class="kosong">… ' + APP.jml(hasil.length - 30) + " lainnya, perjelas pencarian.</li>" : "") +
      (!hasil.length ? '<li class="kosong">Tidak ditemukan.</li>' : "");
  }

  function teksRiwayat(r) {
    return '<span class="k-src">' + esc(NAMA_AKSI[r.aksi] || r.aksi) + "</span> " +
      (r.aksi === "ubah" ? r.n + " kolom · " : "") + (r.t ? tgl(r.t) : "") + (r.o ? " · " + esc(r.o) : "") +
      (r.c ? " — " + esc(r.c) : "");
  }
  function muatRiwayat() {
    api("GET", "api/riwayat").then(function (daftar) {
      if (!$("kRiwayat")) return;
      $("kJml").textContent = daftar.length;
      $("kRiwayat").innerHTML = daftar.length
        ? daftar.map(function (r) { return itemLi(r.id, teksRiwayat(r)); }).join("")
        : '<li class="kosong">Belum ada perubahan.</li>';
    }).catch(function (e) {
      if ($("kRiwayat")) $("kRiwayat").innerHTML = '<li class="kosong">Riwayat gagal dimuat: ' + esc(e.message) + "</li>";
    });
  }

  // ---------- Form edit ----------
  var TIPE = {};
  function tipe(f) {
    if (f in TIPE) return TIPE[f];
    var num = null;
    for (var i = 0; i < APP.markers.length; i++) {
      var v = (APP.markers[i].f.properties.a || {})[f];
      if (v == null) continue;
      if (typeof v !== "number") { num = false; break; }
      num = true;
    }
    return (TIPE[f] = num ? "number" : "text");
  }
  function pilihan(nama, daftar, nilai) {
    var ada = daftar.some(function (v) { return (Array.isArray(v) ? v[0] : v) === nilai; });
    if (nilai && !ada) daftar = daftar.concat([nilai]);
    return '<select class="k-input" data-f="p:' + nama + '">' + daftar.map(function (v) {
      var val = Array.isArray(v) ? v[0] : v, lbl = Array.isArray(v) ? v[1] : v;
      return '<option value="' + esc(val) + '"' + (val === nilai ? " selected" : "") + ">" + esc(lbl) + "</option>";
    }).join("") + "</select>";
  }
  function medan(grp, f, lbl, v, asli) {
    var ubah = !sama(v, asli), cls = "k-field" + (ubah ? " diubah" : ""), t = grp === "a" ? tipe(f) : "text";
    var judul = ubah ? ' title="Data SHP: ' + esc(kosong(asli) ? "(kosong)" : asli) + '"' : "";
    var isi = (TEKS_PANJANG[f] || (typeof v === "string" && v.length > 70))
      ? '<textarea class="k-input" rows="3" data-f="' + grp + ":" + f + '">' + esc(kosong(v) ? "" : v) + "</textarea>"
      : '<input class="k-input" ' + (t === "number" ? 'type="number" step="any" data-num="1"' : 'type="text"') +
        ' data-f="' + grp + ":" + f + '" value="' + esc(kosong(v) ? "" : v) + '">';
    return '<label class="' + cls + '"' + judul + "><span>" + esc(lbl) + "</span>" + isi + "</label>";
  }
  function pilihDiubah(nama, a, b) { return '<label class="k-field' + (sama(a, b) ? "" : " diubah") + '"><span>' + nama + "</span>"; }

  function bukaForm(id) {
    var o = IDX[id];
    if (!o) return;
    tutupForm();
    $("kelolaJudul").textContent = "Edit Data";
    body.innerHTML = '<p class="note">Memuat data…</p>';
    var f0 = form = { id: id, foto: [], pin: null, pilih: false };
    api("GET", urlTitik(id)).then(function (d) {
      if (form !== f0) return;
      terapkanFitur(d.fitur);
      isiForm(o, d);
    }).catch(function (e) { gagal(e); tampilDaftar(); });
  }

  function isiForm(o, d) {
    var id = form.id, p = o.f.properties, a = p.a || {}, c = o.f.geometry.coordinates;
    var asli = d.asli || { p: {}, a: {}, xy: c }, sp = asli.p || {}, sa = asli.a || {};
    if (Array.isArray(sa)) sa = {};
    form.foto = (p.foto || []).map(function (x) { return { id: x.id, u: x.u, k: x.k || "", t: x.t }; });

    var kamus = APP.KAMUS[p.kategori] || {}, ada = {};
    Object.keys(kamus).concat(Object.keys(a), Object.keys(sa)).forEach(function (f) { if (!BUKAN_ATRIBUT[f]) ada[f] = 1; });
    var utama = APP.RINGKAS.filter(function (f) { return ada[f]; });
    var lain = Object.keys(ada).filter(function (f) { return utama.indexOf(f) === -1; });
    var m = function (f) { return medan("a", f, APP.label(p.kategori, f), a[f], sa[f]); };
    var pindah = asli.xy && (Math.abs(asli.xy[0] - c[0]) > 1e-6 || Math.abs(asli.xy[1] - c[1]) > 1e-6);

    body.innerHTML =
      '<button id="kKembali" class="k-link">← Kembali ke daftar</button>' +
      '<div class="k-judul">' + APP.swatch(p.kategori) + "<div><b>" + esc(p.nama) + '</b><div class="sub">Kode Integrasi ' + esc(id) + "</div></div></div>" +
      '<div class="lbl">Foto (<span id="kFotoN">0</span>/' + MAKS_FOTO + ")</div>" +
      '<div id="kFoto" class="k-foto"></div>' +
      '<label class="k-btn"><span id="kFotoLbl">📷 Tambah foto</span><input id="kFotoIn" type="file" accept="image/*" multiple hidden></label>' +
      '<p class="note">Foto langsung diunggah ke server setelah dipilih (dikompres dulu: sisi terpanjang ' + SISI_FOTO +
      ' px, JPEG). Urutan &amp; keterangan foto tersimpan saat menekan Simpan. Foto pertama = foto utama di popup.</p>' +
      '<div class="lbl">Identitas</div>' +
      medan("p", "nama", "Nama", p.nama, sp.nama) +
      pilihDiubah("Jenis infrastruktur", p.kategori, sp.kategori) +
      pilihan("kategori", Object.keys(KATEGORI).map(function (k) { return [k, KATEGORI[k].label]; }), p.kategori) + "</label>" +
      pilihDiubah("Status Operasi", p.status, sp.status) + pilihan("status", STATUS, p.status) + "</label>" +
      pilihDiubah("Kabupaten/Kota", p.kabupaten, sp.kabupaten) +
      pilihan("kabupaten", APP.kabupaten.map(function (k) { return k.nama; }), p.kabupaten) + "</label>" +
      pilihDiubah("Wilayah Sungai", p.wilayah_sungai, sp.wilayah_sungai) +
      pilihan("wilayah_sungai", APP.wilayahSungai.slice(), p.wilayah_sungai) + "</label>" +
      '<div class="lbl">Lokasi' + (pindah ? ' <span class="k-src">dipindah dari SHP</span>' : "") + "</div>" +
      '<div class="k-xy"><label class="k-field"><span>Latitude</span><input id="kLat" class="k-input" type="number" step="any" value="' + c[1] + '"></label>' +
      '<label class="k-field"><span>Longitude</span><input id="kLon" class="k-input" type="number" step="any" value="' + c[0] + '"></label></div>' +
      '<button id="kPilih" class="k-btn">📍 Pindah lewat klik peta</button>' +
      '<p class="note">Simbol berlingkar di peta bisa juga diseret ke posisi baru.</p>' +
      (utama.length ? '<div class="lbl">Atribut utama</div>' + utama.map(m).join("") : "") +
      (lain.length ? '<details class="k-detail"><summary>Atribut teknis lainnya (' + lain.length + ")</summary>" + lain.map(m).join("") + "</details>" : "") +
      '<div class="lbl">Catatan perubahan</div>' +
      '<textarea id="kCatatan" class="k-input" rows="2" maxlength="500" placeholder="mis. hasil survei lapangan 12/2026"></textarea>' +
      '<div class="k-aksi"><button id="kSimpan" class="k-btn utama">💾 Simpan</button><button id="kBatal" class="k-btn">Batal</button></div>' +
      (p.ub ? '<button id="kAsli" class="k-btn bahaya lebar">↺ Kembalikan ke data SHP asli</button>' : "") +
      '<p class="note">Kolom bertanda <span class="k-tanda"></span> berbeda dari data SHP (arahkan kursor untuk melihat nilai asli).</p>' +
      (d.riwayat && d.riwayat.length ? '<div class="lbl">Riwayat titik ini</div><ul class="hasil k-riw">' +
        d.riwayat.map(function (r) { return '<li class="kosong">' + teksRiwayat(r) + "</li>"; }).join("") + "</ul>" : "");

    renderFoto();
    $("kKembali").addEventListener("click", tampilDaftar);
    $("kBatal").addEventListener("click", tampilDaftar);
    $("kSimpan").addEventListener("click", simpan);
    if ($("kAsli")) $("kAsli").addEventListener("click", kembalikanAsli);
    $("kFotoIn").addEventListener("change", tambahFoto);
    $("kPilih").addEventListener("click", function () {
      form.pilih = !form.pilih;
      this.classList.toggle("on", form.pilih);
      this.textContent = form.pilih ? "Klik lokasi baru di peta… (batal)" : "📍 Pindah lewat klik peta";
      map.getContainer().classList.toggle("k-pilih", form.pilih);
    });
    ["kLat", "kLon"].forEach(function (i) { $(i).addEventListener("input", pinKeInput); });

    var s0 = KATEGORI[p.kategori].s + 8;
    form.pin = L.marker([c[1], c[0]], {
      draggable: true, zIndexOffset: 20000, keyboard: false,
      icon: L.divIcon({ className: "k-pin", html: '<img src="' + APP.simbol(p.kategori) + '" alt="">', iconSize: [s0, s0], iconAnchor: [s0 / 2, s0] })
    }).addTo(map);
    form.pin.on("drag", inputKePin);
    APP.bukaTitik(o, false);
    body.scrollTop = 0;
  }
  function inputKePin() {
    var ll = form.pin.getLatLng();
    $("kLat").value = ll.lat.toFixed(6);
    $("kLon").value = ll.lng.toFixed(6);
  }
  function pinKeInput() {
    var lat = parseFloat($("kLat").value), lon = parseFloat($("kLon").value);
    if (form && form.pin && isFinite(lat) && isFinite(lon)) form.pin.setLatLng([lat, lon]);
  }
  map.on("click", function (e) {
    if (!form || !form.pilih || !form.pin) return;
    form.pin.setLatLng(e.latlng);
    inputKePin();
    $("kPilih").click();
  });
  function tutupForm() {
    if (!form) return;
    if (form.pin) map.removeLayer(form.pin);
    map.getContainer().classList.remove("k-pilih");
    form = null;
  }

  function renderFoto() {
    var el = $("kFoto");
    if (!el) return;
    $("kFotoN").textContent = form.foto.length;
    $("kFotoIn").disabled = form.foto.length >= MAKS_FOTO;
    el.innerHTML = form.foto.map(function (f, i) {
      return '<div class="k-fitem"><img src="' + esc(f.u) + '" data-i="' + i + '" alt="">' +
        '<input class="k-input" data-k="' + i + '" maxlength="300" placeholder="Keterangan foto" value="' + esc(f.k || "") + '">' +
        '<div class="k-fbtn">' + (i ? '<button data-up="' + i + '" title="Jadikan foto utama">★</button>' : '<span class="k-utama">utama</span>') +
        '<button data-del="' + i + '" title="Hapus foto">✕</button></div></div>';
    }).join("") || '<p class="note">Belum ada foto.</p>';
    el.onclick = function (e) {
      var t = e.target;
      if (t.tagName === "IMG") lightbox(form.foto, +t.getAttribute("data-i"));
      if (t.hasAttribute("data-del")) hapusFoto(+t.getAttribute("data-del"));
      if (t.hasAttribute("data-up")) { var f = form.foto.splice(+t.getAttribute("data-up"), 1)[0]; form.foto.unshift(f); renderFoto(); }
    };
    el.oninput = function (e) { var k = e.target.getAttribute("data-k"); if (k != null) form.foto[+k].k = e.target.value; };
  }
  /** Gabungkan daftar foto dari server dengan keterangan/urutan yang sedang diketik (belum disimpan). */
  function segarkanFoto(fitur) {
    var lama = {};
    form.foto.forEach(function (f, i) { lama[f.id] = { k: f.k, i: i }; });
    form.foto = (fitur.properties.foto || []).map(function (x) {
      return { id: x.id, u: x.u, k: lama[x.id] ? lama[x.id].k : (x.k || ""), t: x.t };
    }).sort(function (a, b) {
      var ia = lama[a.id] ? lama[a.id].i : 1e6, ib = lama[b.id] ? lama[b.id].i : 1e6;
      return ia - ib;
    });
    renderFoto();
  }
  function hapusFoto(i) {
    var f = form.foto[i], f0 = form;
    if (!confirm("Hapus foto ini dari server?\nFoto yang dihapus tidak bisa dikembalikan.")) return;
    api("DELETE", urlTitik(form.id, "/foto/" + f.id)).then(function (j) {
      terapkanFitur(j.fitur);
      if (form === f0) segarkanFoto(j.fitur);
      APP.render(false);
      toast(j.pesan);
    }).catch(gagal);
  }
  function kompres(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight, sk = Math.min(1, SISI_FOTO / Math.max(w, h));
        var cv = document.createElement("canvas");
        cv.width = Math.round(w * sk); cv.height = Math.round(h * sk);
        var ctx = cv.getContext("2d");
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        cv.toBlob(function (b) { b ? res(b) : rej(new Error("Gagal mengompres " + file.name)); }, "image/jpeg", MUTU_FOTO);
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error(file.name + " bukan gambar yang bisa dibaca")); };
      img.src = url;
    });
  }
  function tambahFoto(e) {
    var files = Array.prototype.slice.call(e.target.files || []), sisa = MAKS_FOTO - form.foto.length, f0 = form;
    e.target.value = "";
    if (files.length > sisa) alert("Maksimal " + MAKS_FOTO + " foto per infrastruktur. Hanya " + sisa + " foto pertama yang ditambahkan.");
    files = files.slice(0, sisa);
    if (!files.length) return;
    $("kFotoLbl").textContent = "Memproses " + files.length + " foto…";
    $("kFotoIn").disabled = true;
    var fd = new FormData();
    files.reduce(function (pr, file) {
      return pr.then(function () {
        return kompres(file).then(function (b) {
          fd.append("foto[]", b, file.name.replace(/\.[^.]+$/, "") + ".jpg");
        }, function (err) { alert(err.message); });
      });
    }, Promise.resolve()).then(function () {
      if (!fd.has("foto[]")) throw new Error("Tidak ada foto yang bisa diunggah.");
      if (form === f0) $("kFotoLbl").textContent = "Mengunggah…";
      return api("POST", urlTitik(f0.id, "/foto"), fd);
    }).then(function (j) {
      terapkanFitur(j.fitur);
      APP.render(false);
      if (form === f0) segarkanFoto(j.fitur);
      toast(j.pesan);
    }).catch(gagal).then(function () {
      if (form !== f0) return;
      $("kFotoLbl").textContent = "📷 Tambah foto";
      $("kFotoIn").disabled = form.foto.length >= MAKS_FOTO;
    });
  }

  function simpan() {
    var isi = { a: {}, foto: form.foto.map(function (f) { return { id: f.id, k: f.k }; }) }, salah = null;
    Array.prototype.forEach.call(body.querySelectorAll("[data-f]"), function (el) {
      var gf = el.getAttribute("data-f").split(":"), g = gf[0], f = gf[1], raw = el.value.trim(), v = raw === "" ? null : raw;
      if (v !== null && el.hasAttribute("data-num")) {
        v = Number(raw);
        if (!isFinite(v)) salah = salah || "Isian \"" + el.parentNode.textContent + "\" harus berupa angka.";
      }
      if (g === "p") isi[f] = v; else isi.a[f] = v;
    });
    if (kosong(isi.nama)) salah = "Nama infrastruktur tidak boleh kosong.";
    var lat = parseFloat($("kLat").value), lon = parseFloat($("kLon").value);
    if (!isFinite(lat) || !isFinite(lon)) salah = salah || "Koordinat tidak valid.";
    else if (!B.contains([lat, lon])) salah = salah || "Koordinat di luar wilayah NTT (lat -11,1 s/d -8,0; lon 118,9 s/d 125,2).";
    if (salah) { alert(salah); return; }
    isi.lat = +lat.toFixed(6);
    isi.lon = +lon.toFixed(6);
    isi.catatan = $("kCatatan").value.trim() || null;
    kirim("PUT", urlTitik(form.id), isi, $("kSimpan"));
  }
  function kembalikanAsli() {
    if (!confirm("Kembalikan infrastruktur ini ke data SHP asli?\nIdentitas, atribut, dan lokasi dikembalikan; foto tetap disimpan.\n" +
      "Perubahan lama tetap tercatat di riwayat.")) return;
    kirim("POST", urlTitik(form.id, "/kembalikan"), null, $("kAsli"));
  }
  function kirim(metode, url, isi, tombol) {
    var teks = tombol.textContent;
    tombol.disabled = true;
    tombol.textContent = "Menyimpan…";
    api(metode, url, isi).then(function (j) {
      var o = terapkanFitur(j.fitur);
      tampilDaftar();
      APP.render(false);
      toast(j.pesan);
      if (o) APP.bukaTitik(o);
    }).catch(function (e) {
      gagal(e);
      tombol.disabled = false;
      tombol.textContent = teks;
    });
  }

  function toast(t) {
    var d = document.createElement("div");
    d.className = "k-toast"; d.textContent = t;
    document.body.appendChild(d);
    setTimeout(function () { d.classList.add("hilang"); }, 2200);
    setTimeout(function () { d.remove(); }, 2700);
  }
})();
