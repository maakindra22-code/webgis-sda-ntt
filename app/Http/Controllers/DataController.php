<?php

namespace App\Http\Controllers;

use App\Models\Infrastruktur;
use App\Models\InfrastrukturGaris;
use App\Models\KamusField;
use App\Models\SinbadKondisi;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;

/**
 * File data untuk frontend peta, hanya untuk pengguna yang sudah login (route /data/{nama}.js).
 * Bentuknya sama dengan webgis/data/*.js di versi statis (window.XXX = {...}), sehingga app.js tidak perlu diubah:
 *   infrastruktur.js -> dari tabel infrastruktur + infrastruktur_garis + kamus_field (di-cache, otomatis segar bila data berubah)
 *   sinbad.js        -> kondisi SINBAD terbaru per bendungan
 *   koreksi.js       -> kosong (koreksi kini disimpan langsung ke database)
 *   lainnya          -> layer tematik dari storage/app/private/layer (sungai, DAS, WS, DI, batas, kabupaten)
 */
class DataController extends Controller
{
    public function tampil(Request $request, string $nama): Response
    {
        return match ($nama) {
            'infrastruktur' => $this->js($this->infrastruktur()),
            'sinbad' => $this->js($this->sinbad()),
            'koreksi' => $this->js('window.DATA_KOREKSI = {"versi":1,"dibuat":null,"data":{}};'),
            default => $this->layer($request, $nama),
        };
    }

    private function js(string $isi): Response
    {
        return response($isi, 200, [
            'Content-Type' => 'application/javascript; charset=utf-8',
            'Cache-Control' => 'private, no-cache',
        ]);
    }

    private function infrastruktur(): string
    {
        // kunci cache berubah otomatis bila ada titik yang ditambah/diubah
        $stempel = Infrastruktur::query()->selectRaw('COUNT(*) n, MAX(updated_at) t')->first();
        $kunci = 'webgis:infrastruktur:'.$stempel->n.':'.$stempel->t.':'.InfrastrukturGaris::count().':'.KamusField::count();

        // cache di file (±2 MB; melebihi max_allowed_packet MySQL XAMPP bila disimpan di tabel cache)
        return Cache::store('file')->remember($kunci, now()->addDay(), function () use ($stempel) {
            $fitur = [];
            Infrastruktur::query()->with(['foto', 'pengubah:id,name,username'])->orderBy('id')->chunk(1000, function ($baris) use (&$fitur) {
                foreach ($baris as $i) {
                    $fitur[] = $i->keFeature();
                }
            });
            $garis = InfrastrukturGaris::query()->orderBy('id')->get()->map(fn ($g) => [
                'type' => 'Feature',
                'geometry' => $g->geometri,
                'properties' => ['id' => $g->kode_int, 'nama' => $g->nama, 'kategori' => $g->kategori],
            ])->all();
            $kamus = [];
            foreach (KamusField::query()->orderBy('id')->get() as $k) {
                $kamus[$k->kategori][$k->field] = $k->label;
            }
            $f = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION;
            $dibuat = $stempel->t ? substr((string) $stempel->t, 0, 16) : null;

            return "// Dibuat dari database webgis_sda_ntt.\n"
                .'window.DATA_INFRASTRUKTUR = '.json_encode(['type' => 'FeatureCollection', 'dibuat' => $dibuat, 'features' => $fitur], $f).";\n"
                .'window.DATA_GARIS = '.json_encode(['type' => 'FeatureCollection', 'features' => $garis], $f).";\n"
                .'window.KAMUS_FIELD = '.json_encode((object) $kamus, $f).";\n";
        });
    }

    private function sinbad(): string
    {
        // baris terbaru per bendungan
        $terbaru = SinbadKondisi::query()
            ->whereIn('id', SinbadKondisi::query()->selectRaw('MAX(id)')->groupBy('infrastruktur_id'))
            ->with('infrastruktur:id,kode_int')->get();

        $data = [];
        foreach ($terbaru as $s) {
            $data[$s->infrastruktur->kode_int] = array_filter([
                'id' => $s->id_sinbad,
                'nama_sinbad' => $s->nama_sinbad,
                'waktu' => $s->waktu_baca?->format('Y-m-d H:i:s'),
                'tma' => $s->tma, 'tma_normal' => $s->tma_normal, 'elev_puncak' => $s->elev_puncak,
                'vol' => $s->vol, 'vol_tma_normal' => $s->vol_tma_normal, 'sisa_vol' => $s->sisa_vol, 'sisa_pct' => $s->sisa_pct,
                'vol_efektif_desain' => $s->vol_efektif_desain, 'vol_efektif_kini' => $s->vol_efektif_kini,
                'inflow' => $s->inflow, 'outflow' => $s->outflow,
                'status_operasi' => $s->status_operasi, 'keamanan_hidrolis' => $s->keamanan_hidrolis,
                'keamanan_rembesan' => $s->keamanan_rembesan, 'selisih_km' => $s->selisih_km,
            ], fn ($v) => $v !== null);
        }
        $diambil = $terbaru->max('diambil_pada');

        return 'window.DATA_SINBAD = '.json_encode([
            'sumber' => 'SINBAD (sinbad.sda.pu.go.id) - Rekapitulasi Pemantauan Kondisi Bendungan, Balai BWS NT II',
            'diambil' => $diambil?->format('d/m/Y H:i:s'),
            'data' => (object) $data,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES).";\n";
    }

    private function layer(Request $request, string $nama): Response
    {
        $file = rtrim((string) config('webgis.layer_folder'), '\\/').DIRECTORY_SEPARATOR.$nama.'.js';
        abort_unless(is_file($file), 404);

        $etag = '"'.md5($nama.filemtime($file).filesize($file)).'"';
        if ($request->header('If-None-Match') === $etag) {
            return response('', 304, ['ETag' => $etag]);
        }

        return response()->file($file, [
            'Content-Type' => 'application/javascript; charset=utf-8',
            'Cache-Control' => 'private, max-age=3600',
            'ETag' => $etag,
        ]);
    }
}
