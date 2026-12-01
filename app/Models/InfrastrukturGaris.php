<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Geometri garis pengaman pantai / pengendali banjir (GeoJSON, [lon, lat]). */
class InfrastrukturGaris extends Model
{
    protected $table = 'infrastruktur_garis';

    protected $fillable = ['kode_int', 'kategori', 'nama', 'geometri'];

    protected function casts(): array
    {
        return ['geometri' => 'array'];
    }
}
