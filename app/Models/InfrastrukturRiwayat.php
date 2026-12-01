<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Jejak perubahan data infrastruktur (siapa, kapan, apa yang berubah). */
class InfrastrukturRiwayat extends Model
{
    protected $table = 'infrastruktur_riwayat';

    public const UPDATED_AT = null;

    protected $fillable = ['infrastruktur_id', 'user_id', 'aksi', 'sebelum', 'sesudah', 'catatan'];

    protected function casts(): array
    {
        return ['sebelum' => 'array', 'sesudah' => 'array'];
    }

    public function infrastruktur(): BelongsTo
    {
        return $this->belongsTo(Infrastruktur::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
