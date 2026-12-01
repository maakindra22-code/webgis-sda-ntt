<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * Titik infrastruktur SDA. Kunci bisnis = kode_int (Kode Integrasi SHP BBWS NT II).
 * Koordinat WGS84 (lon, lat). `atribut` = semua atribut asli SHP yang tidak kosong.
 */
class Infrastruktur extends Model
{
    protected $table = 'infrastruktur';

    public const KATEGORI = [
        'bendungan' => 'Bendungan',
        'bendung' => 'Bendung',
        'embung' => 'Embung',
        'sumur_air_baku' => 'Sumur Air Baku',
        'sumur_jiat' => 'Sumur JIAT',
        'mata_air' => 'Mata Air',
        'pengaman_pantai' => 'Pengaman Pantai',
        'pengendali_banjir' => 'Pengendali Banjir',
        'pengendali_sedimen' => 'Pengendali Sedimen',
    ];

    protected $fillable = [
        'kode_int', 'kategori', 'nama', 'kabupaten', 'wilayah_sungai', 'status', 'tahun',
        'lon', 'lat', 'atribut', 'data_asli', 'diubah_oleh',
    ];

    public const STATUS = ['Beroperasi', 'Tidak Beroperasi', 'Tidak Diketahui'];

    protected function casts(): array
    {
        return [
            'atribut' => 'array',
            'data_asli' => 'array',
            'lon' => 'float',
            'lat' => 'float',
            'tahun' => 'integer',
        ];
    }

    public function riwayat(): HasMany
    {
        return $this->hasMany(InfrastrukturRiwayat::class)->latest('created_at');
    }

    public function foto(): HasMany
    {
        return $this->hasMany(InfrastrukturFoto::class)->orderBy('urutan')->orderBy('id');
    }

    public function garis(): HasMany
    {
        return $this->hasMany(InfrastrukturGaris::class, 'kode_int', 'kode_int');
    }

    public function sinbadTerbaru(): HasOne
    {
        return $this->hasOne(SinbadKondisi::class)->latestOfMany('diambil_pada');
    }

    public function pengubah(): BelongsTo
    {
        return $this->belongsTo(User::class, 'diubah_oleh');
    }

    /**
     * Bentuk GeoJSON Feature yang sama dengan webgis/data/infrastruktur.js (dipakai frontend), ditambah:
     *   foto: [{id, u, k, t}]  (bila relasi foto dimuat & ada isinya)
     *   ub:   {t, o}          (terakhir dikoreksi: waktu & petugas; bila pernah diedit)
     */
    public function keFeature(): array
    {
        $f = $this->keFeatureDasar();
        if ($this->relationLoaded('foto') && $this->foto->isNotEmpty()) {
            $f['properties']['foto'] = $this->foto->map->keArray()->all();
        }
        if ($this->diubah_oleh) {
            $u = $this->relationLoaded('pengubah') ? $this->pengubah : null;
            $f['properties']['ub'] = ['t' => $this->updated_at?->toIso8601String(), 'o' => $u ? "{$u->name} ({$u->username})" : null];
        }

        return $f;
    }

    private function keFeatureDasar(): array
    {
        return [
            'type' => 'Feature',
            'geometry' => ['type' => 'Point', 'coordinates' => [$this->lon, $this->lat]],
            'properties' => [
                'id' => $this->kode_int,
                'nama' => $this->nama,
                'kategori' => $this->kategori,
                'kabupaten' => $this->kabupaten,
                'wilayah_sungai' => $this->wilayah_sungai,
                'status' => $this->status,
                'tahun' => $this->tahun,
                'a' => $this->atribut ?? (object) [],
            ],
        ];
    }
}
