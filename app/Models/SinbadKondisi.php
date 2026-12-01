<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Salinan kondisi bendungan dari SINBAD (satu baris per bendungan per pengambilan). */
class SinbadKondisi extends Model
{
    protected $table = 'sinbad_kondisi';

    protected $fillable = [
        'infrastruktur_id', 'id_sinbad', 'nama_sinbad', 'waktu_baca', 'diambil_pada',
        'tma', 'tma_normal', 'elev_puncak', 'vol', 'vol_tma_normal', 'sisa_vol', 'sisa_pct',
        'vol_efektif_desain', 'vol_efektif_kini', 'inflow', 'outflow',
        'status_operasi', 'keamanan_hidrolis', 'keamanan_rembesan', 'selisih_km',
    ];

    protected function casts(): array
    {
        return [
            'waktu_baca' => 'datetime',
            'diambil_pada' => 'datetime',
            'tma' => 'float', 'tma_normal' => 'float', 'elev_puncak' => 'float',
            'sisa_pct' => 'float', 'inflow' => 'float', 'outflow' => 'float', 'selisih_km' => 'float',
            'vol' => 'integer', 'vol_tma_normal' => 'integer', 'sisa_vol' => 'integer',
            'vol_efektif_desain' => 'integer', 'vol_efektif_kini' => 'integer',
        ];
    }

    public function infrastruktur(): BelongsTo
    {
        return $this->belongsTo(Infrastruktur::class);
    }
}
