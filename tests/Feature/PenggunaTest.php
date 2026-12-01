<?php

namespace Tests\Feature;

use App\Models\InfrastrukturRiwayat;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PenggunaTest extends TestCase
{
    use RefreshDatabase;

    public function test_hanya_admin_yang_bisa_membuka_kelola_pengguna(): void
    {
        $this->actingAs(User::factory()->editor()->create())->get('/pengaturan/pengguna')->assertForbidden();
        $this->actingAs(User::factory()->create())->get('/pengaturan/pengguna')->assertForbidden();
        $this->actingAs(User::factory()->admin()->create())->get('/pengaturan/pengguna')->assertOk()->assertSee('Kelola Pengguna');
    }

    public function test_admin_menambah_pengguna_dengan_password_acak(): void
    {
        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->post('/pengaturan/pengguna', ['username' => 'budi.s', 'name' => 'Budi', 'peran' => 'editor'])
            ->assertRedirect('/pengaturan/pengguna')->assertSessionHas('sandi_baru.username', 'budi.s');

        $sandi = session('sandi_baru.sandi');
        $this->assertSame(12, strlen($sandi));
        $this->assertTrue(auth()->validate(['username' => 'budi.s', 'password' => $sandi]));
        $this->assertSame('editor', User::where('username', 'budi.s')->value('peran'));
    }

    public function test_username_harus_unik_dan_huruf_kecil(): void
    {
        $admin = User::factory()->admin()->create(['username' => 'admin']);

        $this->actingAs($admin)->post('/pengaturan/pengguna', ['username' => 'admin', 'name' => 'X', 'peran' => 'tamu'])
            ->assertSessionHasErrors('username');
        $this->actingAs($admin)->post('/pengaturan/pengguna', ['username' => 'Budi Besar', 'name' => 'X', 'peran' => 'tamu'])
            ->assertSessionHasErrors('username');
    }

    public function test_admin_tidak_bisa_menurunkan_atau_menghapus_diri_sendiri(): void
    {
        $admin = User::factory()->admin()->create();
        User::factory()->admin()->create();

        $this->actingAs($admin)->put("/pengaturan/pengguna/{$admin->id}", ['name' => 'A', 'peran' => 'editor', 'aktif' => 1])
            ->assertSessionHasErrors('peran');
        $this->actingAs($admin)->delete("/pengaturan/pengguna/{$admin->id}")->assertSessionHasErrors('hapus');
        $this->assertSame('admin', $admin->fresh()->peran);
    }

    public function test_reset_password(): void
    {
        $admin = User::factory()->admin()->create();
        $u = User::factory()->create();

        $this->actingAs($admin)->post("/pengaturan/pengguna/{$u->id}/reset-password")->assertSessionHas('sandi_baru.sandi');
        $this->assertFalse(auth()->validate(['username' => $u->username, 'password' => 'password']));
        $this->assertTrue(auth()->validate(['username' => $u->username, 'password' => session('sandi_baru.sandi')]));
    }

    public function test_akun_dengan_riwayat_tidak_dihapus(): void
    {
        $admin = User::factory()->admin()->create();
        $editor = User::factory()->editor()->create();
        $kosong = User::factory()->create();
        InfrastrukturRiwayat::create(['infrastruktur_id' => $this->buatTitik()->id, 'user_id' => $editor->id, 'aksi' => 'ubah']);

        $this->actingAs($admin)->delete("/pengaturan/pengguna/{$editor->id}")->assertSessionHasErrors('hapus');
        $this->actingAs($admin)->delete("/pengaturan/pengguna/{$kosong->id}")->assertSessionHasNoErrors();
        $this->assertModelExists($editor);
        $this->assertModelMissing($kosong);
    }
}
