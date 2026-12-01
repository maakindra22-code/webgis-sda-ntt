<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AutentikasiTest extends TestCase
{
    use RefreshDatabase;

    public function test_tamu_tanpa_login_dialihkan_ke_halaman_masuk(): void
    {
        foreach (['/', '/data/infrastruktur.js', '/data/sungai_flores.js', '/foto/1', '/akun/password', '/pengaturan/pengguna'] as $url) {
            $this->get($url)->assertRedirect('/masuk');
        }
        $this->getJson('/api/infrastruktur/06.03.1')->assertUnauthorized();
    }

    public function test_halaman_masuk_tampil(): void
    {
        $this->get('/masuk')->assertOk()->assertSee('Masuk')->assertSee('Nama pengguna');
    }

    public function test_login_berhasil_ke_peta(): void
    {
        $u = User::factory()->editor()->create(['username' => 'petugas1']);

        $this->post('/masuk', ['username' => 'Petugas1 ', 'password' => 'password'])->assertRedirect('/');
        $this->assertAuthenticatedAs($u);
        $this->assertNotNull($u->fresh()->terakhir_masuk);
        $this->get('/')->assertOk()->assertSee('DASHBOARD INFRASTRUKTUR SDA')->assertSee('"peran":"editor"', false);
    }

    public function test_password_salah_ditolak(): void
    {
        User::factory()->create(['username' => 'a1']);

        $this->from('/masuk')->post('/masuk', ['username' => 'a1', 'password' => 'salah'])
            ->assertRedirect('/masuk')->assertSessionHasErrors('username');
        $this->assertGuest();
    }

    public function test_akun_nonaktif_tidak_bisa_masuk(): void
    {
        User::factory()->nonaktif()->create(['username' => 'mati']);

        $this->post('/masuk', ['username' => 'mati', 'password' => 'password'])->assertSessionHasErrors('username');
        $this->assertGuest();
    }

    public function test_akun_dinonaktifkan_saat_sedang_login_langsung_keluar(): void
    {
        $u = User::factory()->create();
        $this->actingAs($u)->get('/')->assertOk();

        $u->update(['aktif' => false]);
        $this->actingAs($u->fresh())->get('/')->assertRedirect('/masuk');
    }

    public function test_dikunci_setelah_5_kali_gagal(): void
    {
        User::factory()->create(['username' => 'b1']);
        for ($i = 0; $i < 5; $i++) {
            $this->post('/masuk', ['username' => 'b1', 'password' => 'salah']);
        }

        $this->post('/masuk', ['username' => 'b1', 'password' => 'password'])->assertSessionHasErrors('username');
        $this->assertStringStartsWith('Terlalu banyak percobaan.', session('errors')->first('username'));
        $this->assertGuest();
    }

    public function test_keluar(): void
    {
        $this->actingAs(User::factory()->create())->post('/keluar')->assertRedirect('/masuk');
        $this->assertGuest();
    }

    public function test_ganti_password(): void
    {
        $u = User::factory()->create();

        $this->actingAs($u)->post('/akun/password', [
            'sandi_lama' => 'salah', 'sandi_baru' => 'Baru12345', 'sandi_baru_confirmation' => 'Baru12345',
        ])->assertSessionHasErrors('sandi_lama');

        $this->actingAs($u)->post('/akun/password', [
            'sandi_lama' => 'password', 'sandi_baru' => 'Baru12345', 'sandi_baru_confirmation' => 'Baru12345',
        ])->assertRedirect('/akun/password')->assertSessionHasNoErrors();

        $this->assertTrue(auth()->validate(['username' => $u->username, 'password' => 'Baru12345']));
    }
}
