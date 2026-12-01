<?php

namespace Database\Factories;

use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    protected static ?string $password;

    public function definition(): array
    {
        return [
            'username' => Str::lower(fake()->unique()->bothify('uji??##')),
            'name' => fake()->name(),
            'email' => null,
            'password' => static::$password ??= Hash::make('password'),
            'peran' => 'tamu',
            'aktif' => true,
            'remember_token' => Str::random(10),
        ];
    }

    public function admin(): static
    {
        return $this->state(['peran' => 'admin']);
    }

    public function editor(): static
    {
        return $this->state(['peran' => 'editor']);
    }

    public function nonaktif(): static
    {
        return $this->state(['aktif' => false]);
    }
}
