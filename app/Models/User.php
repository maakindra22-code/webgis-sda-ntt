<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

/**
 * Akun WebGIS. Peran: admin & editor boleh mengubah data; tamu hanya melihat.
 */
#[Fillable(['username', 'name', 'email', 'password', 'peran', 'aktif'])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    public const PERAN = ['admin' => 'Administrator', 'editor' => 'Editor', 'tamu' => 'Tamu'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'terakhir_masuk' => 'datetime',
            'password' => 'hashed',
            'aktif' => 'boolean',
        ];
    }

    public function bolehEdit(): bool
    {
        return $this->aktif && in_array($this->peran, ['admin', 'editor'], true);
    }

    public function isAdmin(): bool
    {
        return $this->aktif && $this->peran === 'admin';
    }

    public function labelPeran(): string
    {
        return self::PERAN[$this->peran] ?? $this->peran;
    }
}
