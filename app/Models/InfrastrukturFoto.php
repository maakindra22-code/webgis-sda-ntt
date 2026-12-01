<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Foto kondisi infrastruktur. File disimpan di disk "public" (storage/app/public/foto/...). */
class InfrastrukturFoto extends Model
{
    protected $table = 'infrastruktur_foto';

    protected $fillable = ['infrastruktur_id', 'user_id', 'path', 'keterangan', 'tanggal_foto', 'urutan'];

    /** Bentuk ringkas untuk frontend: id, url (wajib login), keterangan, waktu unggah. */
    public function keArray(): array
    {
        return [
            'id' => $this->id,
            'u' => route('foto', $this),
            'k' => $this->keterangan,
            't' => $this->created_at?->toIso8601String(),
        ];
    }

    protected function casts(): array
    {
        return ['tanggal_foto' => 'date'];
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
