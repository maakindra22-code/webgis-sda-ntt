<?php

namespace App\Http\Controllers;

use App\Models\Infrastruktur;
use App\Models\InfrastrukturFoto;
use App\Models\InfrastrukturRiwayat;
use App\Models\KamusField;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Menu "Kelola Data": edit atribut/lokasi, foto, kembalikan ke data SHP, riwayat & rekap.
 * Semua perubahan langsung tersimpan di database (berlaku untuk semua pengguna) dan dicatat di
 * infrastruktur_riwayat (siapa, kapan, nilai sebelum & sesudah). Hanya admin & editor yang boleh mengubah.
 */
class KelolaDataController extends Controller
{
    private const FIELD_P = ['nama', 'kategori', 'kabupaten', 'wilayah_sungai', 'status'];

    private const MAKS_FOTO = 10;

    // ---------- baca ----------
    public function detail(Infrastruktur $infrastruktur): JsonResponse
    {
        $infrastruktur->load(['foto', 'pengubah:id,name,username']);

        return response()->json([
            'fitur' => $infrastruktur->keFeature(),
            'asli' => $infrastruktur->data_asli,
            'riwayat' => $infrastruktur->riwayat()->with('user:id,name,username')->where('aksi', '!=', 'impor')
                ->limit(20)->get()->map(fn ($r) => $this->ringkasRiwayat($r)),
        ]);
    }

    public function riwayat(): JsonResponse
    {
        $daftar = InfrastrukturRiwayat::query()
            ->with(['infrastruktur:id,kode_int,nama,kategori,kabupaten', 'user:id,name,username'])
            ->where('aksi', '!=', 'impor')->latest('created_at')->latest('id')->limit(100)->get();

        return response()->json($daftar->map(fn ($r) => $this->ringkasRiwayat($r) + [
            'id' => $r->infrastruktur->kode_int,
            'nama' => $r->infrastruktur->nama,
            'kategori' => $r->infrastruktur->kategori,
        ]));
    }

    // ---------- simpan perubahan atribut & lokasi ----------
    public function simpan(Request $request, Infrastruktur $infrastruktur): JsonResponse
    {
        $d = $request->validate([
            'nama' => ['required', 'string', 'max:255'],
            'kategori' => ['required', Rule::in(array_keys(Infrastruktur::KATEGORI))],
            'status' => ['nullable', 'string', 'max:30'],
            'kabupaten' => ['nullable', 'string', 'max:60'],
            'wilayah_sungai' => ['nullable', 'string', 'max:60'],
            'lon' => ['required', 'numeric', 'between:118.9,125.2'],
            'lat' => ['required', 'numeric', 'between:-11.1,-8.0'],
            'a' => ['nullable', 'array'],
            'catatan' => ['nullable', 'string', 'max:500'],
            'foto' => ['nullable', 'array'],
            'foto.*.id' => ['required', 'integer'],
            'foto.*.k' => ['nullable', 'string', 'max:300'],
        ], [
            'lon.between' => 'Longitude di luar wilayah NTT (118,9 s/d 125,2).',
            'lat.between' => 'Latitude di luar wilayah NTT (-11,1 s/d -8,0).',
        ]);

        $sebelum = $sesudah = [];
        foreach (self::FIELD_P as $f) {
            $baru = $this->bersih($d[$f] ?? null);
            if (! $this->sama($infrastruktur->$f, $baru)) {
                $sebelum[$f] = $infrastruktur->$f;
                $sesudah[$f] = $baru;
                $infrastruktur->$f = $baru;
            }
        }

        $atribut = $infrastruktur->atribut ?? [];
        foreach (($d['a'] ?? []) as $f => $v) {
            if (! preg_match('/^[a-z0-9_]{1,40}$/', (string) $f)) {
                continue;
            }
            $v = $this->bersih($v);
            if ($this->sama($atribut[$f] ?? null, $v)) {
                continue;
            }
            $sebelum['a.'.$f] = $atribut[$f] ?? null;
            $sesudah['a.'.$f] = $v;
            if ($v === null) {
                unset($atribut[$f]);
            } else {
                $atribut[$f] = $v;
            }
        }
        $infrastruktur->atribut = $atribut;
        if (array_key_exists('a.thn_selesa', $sesudah) || array_key_exists('a.thn_bangun', $sesudah)) {
            $t = $atribut['thn_selesa'] ?? $atribut['thn_bangun'] ?? null;
            $infrastruktur->tahun = is_numeric($t) ? (int) $t : null;
        }

        $lon = round((float) $d['lon'], 6);
        $lat = round((float) $d['lat'], 6);
        if (abs($lon - $infrastruktur->lon) > 1e-6 || abs($lat - $infrastruktur->lat) > 1e-6) {
            $sebelum['lokasi'] = [$infrastruktur->lon, $infrastruktur->lat];
            $sesudah['lokasi'] = [$lon, $lat];
            $infrastruktur->lon = $lon;
            $infrastruktur->lat = $lat;
        }

        $fotoBerubah = $this->aturFoto($infrastruktur, $d['foto'] ?? null);
        $catatan = $this->bersih($d['catatan'] ?? null);

        if (! $sesudah && ! $fotoBerubah) {
            return response()->json(['pesan' => 'Tidak ada perubahan.', 'fitur' => $this->fiturSegar($infrastruktur)]);
        }

        DB::transaction(function () use ($request, $infrastruktur, $sebelum, $sesudah, $catatan, $fotoBerubah) {
            $infrastruktur->diubah_oleh = $request->user()->id;
            $infrastruktur->save();
            $infrastruktur->touch();
            if ($sesudah) {
                $hanyaLokasi = array_keys($sesudah) === ['lokasi'];
                $this->catat($infrastruktur, $request, $hanyaLokasi ? 'pindah' : 'ubah', $sebelum, $sesudah, $catatan);
            } elseif ($fotoBerubah) {
                $this->catat($infrastruktur, $request, 'foto_atur', null, ['foto' => 'urutan/keterangan diperbarui'], $catatan);
            }
        });

        return response()->json([
            'pesan' => $sesudah ? count($sesudah).' perubahan disimpan.' : 'Urutan/keterangan foto disimpan.',
            'fitur' => $this->fiturSegar($infrastruktur),
        ]);
    }

    /** Kembalikan atribut, identitas & lokasi ke data SHP (foto tidak dihapus). */
    public function kembalikan(Request $request, Infrastruktur $infrastruktur): JsonResponse
    {
        $asli = $infrastruktur->data_asli;
        abort_unless(is_array($asli), 422, 'Data SHP asli untuk titik ini tidak tersedia.');

        // catat hanya kolom yang berbeda dari data SHP
        $sebelum = $sesudah = [];
        foreach ([...self::FIELD_P, 'tahun'] as $f) {
            $v = $asli['p'][$f] ?? null;
            if (! $this->sama($infrastruktur->$f, $v)) {
                $sebelum[$f] = $infrastruktur->$f;
                $sesudah[$f] = $v;
            }
            $infrastruktur->$f = $v;
        }
        $kini = $infrastruktur->atribut ?? [];
        $shp = $asli['a'] ?? [];
        foreach (array_unique(array_merge(array_keys($kini), array_keys($shp))) as $f) {
            if (! $this->sama($kini[$f] ?? null, $shp[$f] ?? null)) {
                $sebelum['a.'.$f] = $kini[$f] ?? null;
                $sesudah['a.'.$f] = $shp[$f] ?? null;
            }
        }
        $infrastruktur->atribut = $shp;
        if (abs($asli['xy'][0] - $infrastruktur->lon) > 1e-6 || abs($asli['xy'][1] - $infrastruktur->lat) > 1e-6) {
            $sebelum['lokasi'] = [$infrastruktur->lon, $infrastruktur->lat];
            $sesudah['lokasi'] = [(float) $asli['xy'][0], (float) $asli['xy'][1]];
        }
        [$infrastruktur->lon, $infrastruktur->lat] = $asli['xy'];
        $infrastruktur->diubah_oleh = null;

        DB::transaction(function () use ($request, $infrastruktur, $sebelum, $sesudah) {
            $infrastruktur->save();
            $infrastruktur->touch();
            $this->catat($infrastruktur, $request, 'kembalikan', $sebelum ?: null, $sesudah ?: ['data' => 'sudah sama dengan SHP'], null);
        });

        return response()->json(['pesan' => 'Dikembalikan ke data SHP asli (foto tetap disimpan).', 'fitur' => $this->fiturSegar($infrastruktur)]);
    }

    // ---------- foto ----------
    public function unggahFoto(Request $request, Infrastruktur $infrastruktur): JsonResponse
    {
        $request->validate([
            'foto' => ['required', 'array', 'min:1', 'max:'.self::MAKS_FOTO],
            'foto.*' => ['file', 'mimes:jpg,jpeg,png,webp', 'max:8192'],
            'tanggal' => ['nullable', 'date'],
        ], ['foto.*.mimes' => 'Foto harus JPG, PNG, atau WEBP.', 'foto.*.max' => 'Ukuran foto maksimal 8 MB.']);

        $ada = $infrastruktur->foto()->count();
        $file = $request->file('foto');

        // pengaman tambahan: periksa isi file sebenarnya (bukan nama/ekstensi kiriman browser)
        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        foreach ($file as $f) {
            if (! in_array($finfo->file($f->getRealPath()), ['image/jpeg', 'image/png', 'image/webp'], true)) {
                return response()->json(['message' => 'File "'.$f->getClientOriginalName().'" bukan gambar JPG/PNG/WEBP.',
                    'errors' => ['foto' => ['Bukan file gambar.']]], 422);
            }
        }
        if ($ada + count($file) > self::MAKS_FOTO) {
            return response()->json(['message' => 'Maksimal '.self::MAKS_FOTO." foto per infrastruktur (sudah ada {$ada})."], 422);
        }

        $urutan = $ada ? (int) $infrastruktur->foto()->max('urutan') + 1 : 0;   // foto baru di belakang
        foreach ($file as $f) {
            $infrastruktur->foto()->create([
                'user_id' => $request->user()->id,
                'path' => $f->store('foto/'.$infrastruktur->kode_int, 'local'),   // storage/app/private/foto/...
                'tanggal_foto' => $request->input('tanggal'),
                'urutan' => $urutan++,
            ]);
        }
        $infrastruktur->touch();
        $this->catat($infrastruktur, $request, 'foto_tambah', null, ['foto' => count($file).' foto ditambahkan'], null);

        return response()->json(['pesan' => count($file).' foto diunggah.', 'fitur' => $this->fiturSegar($infrastruktur)]);
    }

    public function hapusFoto(Request $request, Infrastruktur $infrastruktur, InfrastrukturFoto $foto): JsonResponse
    {
        abort_unless($foto->infrastruktur_id === $infrastruktur->id, 404);
        Storage::disk('local')->delete($foto->path);
        $foto->delete();
        $infrastruktur->touch();
        $this->catat($infrastruktur, $request, 'foto_hapus', ['foto' => $foto->keterangan ?: basename($foto->path)], null, null);

        return response()->json(['pesan' => 'Foto dihapus.', 'fitur' => $this->fiturSegar($infrastruktur)]);
    }

    /** File foto (hanya untuk pengguna yang sudah login). */
    public function tampilFoto(InfrastrukturFoto $foto): BinaryFileResponse
    {
        $path = Storage::disk('local')->path($foto->path);
        abort_unless(is_file($path), 404);

        $tipe = (new \finfo(FILEINFO_MIME_TYPE))->file($path);
        abort_unless(in_array($tipe, ['image/jpeg', 'image/png', 'image/webp'], true), 404);

        return response()->file($path, [
            'Content-Type' => $tipe,
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, max-age=86400',
        ]);
    }

    // ---------- rekap ----------
    public function rekapCsv(): StreamedResponse
    {
        $label = KamusField::query()->get()->groupBy('kategori')->map(fn ($g) => $g->pluck('label', 'field'));
        $labelP = ['nama' => 'Nama', 'kategori' => 'Jenis infrastruktur', 'kabupaten' => 'Kabupaten/Kota',
            'wilayah_sungai' => 'Wilayah Sungai', 'status' => 'Status Operasi', 'lokasi' => 'Koordinat (lon, lat)'];
        $aksi = ['ubah' => 'Ubah data', 'pindah' => 'Pindah lokasi', 'kembalikan' => 'Kembalikan ke SHP',
            'foto_tambah' => 'Tambah foto', 'foto_hapus' => 'Hapus foto', 'foto_atur' => 'Atur foto'];

        return response()->streamDownload(function () use ($label, $labelP, $aksi) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Kode Integrasi', 'Nama', 'Jenis', 'Kabupaten/Kota', 'Aksi', 'Atribut', 'Sebelum', 'Sesudah',
                'Waktu', 'Petugas', 'Catatan'], ';');
            InfrastrukturRiwayat::query()->with(['infrastruktur', 'user:id,name,username'])
                ->where('aksi', '!=', 'impor')->orderBy('created_at')->orderBy('id')
                ->chunk(500, function ($baris) use ($out, $label, $labelP, $aksi) {
                    foreach ($baris as $r) {
                        $i = $r->infrastruktur;
                        $kunci = array_unique(array_merge(array_keys($r->sebelum ?? []), array_keys($r->sesudah ?? []))) ?: [''];
                        foreach ($kunci as $k) {
                            $nama = str_starts_with($k, 'a.') ? ($label[$i->kategori][substr($k, 2)] ?? substr($k, 2)) : ($labelP[$k] ?? $k);
                            fputcsv($out, [
                                $i->kode_int, $i->nama, Infrastruktur::KATEGORI[$i->kategori] ?? $i->kategori, $i->kabupaten,
                                $aksi[$r->aksi] ?? $r->aksi, $nama,
                                $this->teks($r->sebelum[$k] ?? null), $this->teks($r->sesudah[$k] ?? null),
                                $r->created_at?->format('d/m/Y H:i'), $r->user ? $r->user->name.' ('.$r->user->username.')' : '',
                                $r->catatan,
                            ], ';');
                        }
                    }
                });
            fclose($out);
        }, 'rekap_perubahan_'.now()->format('Y-m-d').'.csv', ['Content-Type' => 'text/csv; charset=utf-8']);
    }

    // ---------- bantu ----------
    private function aturFoto(Infrastruktur $infra, ?array $daftar): bool
    {
        if ($daftar === null) {
            return false;
        }
        $foto = $infra->foto()->get()->keyBy('id');
        $berubah = false;
        foreach (array_values($daftar) as $urut => $x) {
            $f = $foto->get($x['id']);
            if (! $f) {
                continue;
            }
            $k = $this->bersih($x['k'] ?? null);
            if ($f->urutan !== $urut || $f->keterangan !== $k) {
                $f->update(['urutan' => $urut, 'keterangan' => $k]);
                $berubah = true;
            }
        }

        return $berubah;
    }

    private function catat(Infrastruktur $i, Request $r, string $aksi, ?array $sebelum, ?array $sesudah, ?string $catatan): void
    {
        InfrastrukturRiwayat::create([
            'infrastruktur_id' => $i->id, 'user_id' => $r->user()->id, 'aksi' => $aksi,
            'sebelum' => $sebelum, 'sesudah' => $sesudah, 'catatan' => $catatan,
        ]);
    }

    private function ringkasRiwayat(InfrastrukturRiwayat $r): array
    {
        return [
            'aksi' => $r->aksi,
            'n' => count($r->sesudah ?? $r->sebelum ?? []),
            'kunci' => array_keys($r->sesudah ?? $r->sebelum ?? []),
            't' => $r->created_at?->toIso8601String(),
            'o' => $r->user ? $r->user->name.' ('.$r->user->username.')' : null,
            'c' => $r->catatan,
        ];
    }

    private function fiturSegar(Infrastruktur $i): array
    {
        return $i->fresh(['foto', 'pengubah:id,name,username'])->keFeature();
    }

    private function bersih(mixed $v): mixed
    {
        if (is_string($v)) {
            $v = trim($v);
        }

        return $v === '' ? null : $v;
    }

    private function sama(mixed $a, mixed $b): bool
    {
        $kosong = fn ($v) => $v === null || $v === '';
        if ($kosong($a) && $kosong($b)) {
            return true;
        }
        if (is_numeric($a) && is_numeric($b)) {
            return (float) $a === (float) $b;
        }

        return (string) $a === (string) $b;
    }

    private function teks(mixed $v): string
    {
        return is_array($v) ? json_encode($v, JSON_UNESCAPED_UNICODE) : (string) ($v ?? '');
    }
}
