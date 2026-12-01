<?php

namespace Tests\Feature;

use App\Models\InfrastrukturRiwayat;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class KelolaDataTest extends TestCase
{
    use RefreshDatabase;

    private function isian(array $ubah = []): array
    {
        return array_merge([
            'nama' => 'Bendungan Uji', 'kategori' => 'bendungan', 'status' => 'Beroperasi',
            'kabupaten' => 'Kupang', 'wilayah_sungai' => 'WS Noelmina', 'lon' => 123.7454, 'lat' => -10.1709,
            'a' => ['thn_selesa' => 2001, 'tinggi' => 45.5, 'tipe' => 'Urugan'], 'catatan' => null,
        ], $ubah);
    }

    public function test_data_peta_berisi_titik_dari_database(): void
    {
        $t = $this->buatTitik(['nama' => 'Tilong']);

        $this->actingAs(User::factory()->create())->get('/data/infrastruktur.js')
            ->assertOk()->assertHeader('Content-Type', 'application/javascript; charset=utf-8')
            ->assertSee('window.DATA_INFRASTRUKTUR', false)->assertSee('"id":"'.$t->kode_int.'"', false)
            ->assertSee('window.KAMUS_FIELD', false);
    }

    public function test_editor_menyimpan_perubahan_dan_tercatat_di_riwayat(): void
    {
        $t = $this->buatTitik();
        $u = User::factory()->editor()->create();

        $this->actingAs($u)->putJson("/api/infrastruktur/{$t->kode_int}", $this->isian([
            'status' => 'Tidak Beroperasi',
            'a' => ['thn_selesa' => 2003, 'tinggi' => 45.5, 'tipe' => ''],
            'lat' => -10.17,
            'catatan' => 'Survei lapangan',
        ]))->assertOk()
            ->assertJsonPath('fitur.properties.status', 'Tidak Beroperasi')
            ->assertJsonPath('fitur.properties.tahun', 2003)
            ->assertJsonPath('fitur.properties.ub.o', "{$u->name} ({$u->username})");

        $t->refresh();
        $this->assertSame(-10.17, $t->lat);
        $this->assertArrayNotHasKey('tipe', $t->atribut);       // dikosongkan -> dihapus
        $this->assertSame($u->id, $t->diubah_oleh);

        $r = InfrastrukturRiwayat::where('infrastruktur_id', $t->id)->sole();
        $this->assertSame('ubah', $r->aksi);
        $this->assertSame('Survei lapangan', $r->catatan);
        $this->assertSame(['status', 'a.thn_selesa', 'a.tipe', 'lokasi'], array_keys($r->sesudah));
        $this->assertSame('Beroperasi', $r->sebelum['status']);
    }

    public function test_tanpa_perubahan_tidak_dicatat(): void
    {
        $t = $this->buatTitik();

        $this->actingAs(User::factory()->editor()->create())
            ->putJson("/api/infrastruktur/{$t->kode_int}", $this->isian())
            ->assertOk()->assertJsonPath('pesan', 'Tidak ada perubahan.');
        $this->assertSame(0, InfrastrukturRiwayat::count());
    }

    public function test_tamu_tidak_boleh_mengubah(): void
    {
        $t = $this->buatTitik();
        $tamu = User::factory()->create();

        $this->actingAs($tamu)->getJson("/api/infrastruktur/{$t->kode_int}")->assertOk();
        $this->actingAs($tamu)->putJson("/api/infrastruktur/{$t->kode_int}", $this->isian(['nama' => 'X']))->assertForbidden();
        $this->actingAs($tamu)->postJson("/api/infrastruktur/{$t->kode_int}/kembalikan")->assertForbidden();
        $this->actingAs($tamu)->getJson('/api/riwayat')->assertForbidden();
        $this->assertSame('Bendungan Uji', $t->fresh()->nama);
    }

    public function test_validasi_koordinat_di_luar_ntt_dan_kategori(): void
    {
        $t = $this->buatTitik();

        $this->actingAs(User::factory()->editor()->create())
            ->putJson("/api/infrastruktur/{$t->kode_int}", $this->isian(['lon' => 110.0, 'kategori' => 'kolam']))
            ->assertUnprocessable()->assertJsonValidationErrors(['lon', 'kategori']);
    }

    public function test_kembalikan_ke_data_shp(): void
    {
        $t = $this->buatTitik();
        $u = User::factory()->editor()->create();
        $this->actingAs($u)->putJson("/api/infrastruktur/{$t->kode_int}", $this->isian(['nama' => 'Nama Salah', 'lon' => 123.8]));

        $this->actingAs($u)->postJson("/api/infrastruktur/{$t->kode_int}/kembalikan")->assertOk()
            ->assertJsonPath('fitur.properties.nama', 'Bendungan Uji')
            ->assertJsonMissingPath('fitur.properties.ub');

        $t->refresh();
        $this->assertSame(123.7454, $t->lon);
        $this->assertNull($t->diubah_oleh);
        $r = InfrastrukturRiwayat::where('aksi', 'kembalikan')->sole();
        $this->assertSame(['nama', 'lokasi'], array_keys($r->sesudah));   // hanya kolom yang berbeda
    }

    public function test_unggah_atur_dan_hapus_foto(): void
    {
        Storage::fake('local');
        $t = $this->buatTitik();
        $u = User::factory()->editor()->create();
        $foto = fn ($n) => UploadedFile::fake()->createWithContent($n, $this->jpegPalsu());

        $j = $this->actingAs($u)->post("/api/infrastruktur/{$t->kode_int}/foto", ['foto' => [$foto('a.jpg'), $foto('b.jpg')]],
            ['Accept' => 'application/json'])->assertOk()->json();
        $daftar = $j['fitur']['properties']['foto'];
        $this->assertCount(2, $daftar);
        Storage::disk('local')->assertExists($t->foto()->first()->path);

        // jadikan foto kedua utama + keterangan
        $this->actingAs($u)->putJson("/api/infrastruktur/{$t->kode_int}", $this->isian([
            'foto' => [['id' => $daftar[1]['id'], 'k' => 'Tampak hulu'], ['id' => $daftar[0]['id'], 'k' => null]],
        ]))->assertOk()->assertJsonPath('fitur.properties.foto.0.id', $daftar[1]['id'])
            ->assertJsonPath('fitur.properties.foto.0.k', 'Tampak hulu');

        // file foto hanya untuk yang login
        $this->actingAs($u)->get("/foto/{$daftar[0]['id']}")->assertOk();

        $path = $t->foto()->find($daftar[0]['id'])->path;
        $this->actingAs($u)->deleteJson("/api/infrastruktur/{$t->kode_int}/foto/{$daftar[0]['id']}")->assertOk();
        Storage::disk('local')->assertMissing($path);
        $this->assertSame(1, $t->foto()->count());
    }

    public function test_maksimal_10_foto_dan_bukan_gambar_ditolak(): void
    {
        Storage::fake('local');
        $t = $this->buatTitik();
        $u = User::factory()->editor()->create();
        $banyak = array_map(fn ($i) => UploadedFile::fake()->createWithContent("f{$i}.jpg", $this->jpegPalsu()), range(1, 11));

        $this->actingAs($u)->post("/api/infrastruktur/{$t->kode_int}/foto", ['foto' => $banyak], ['Accept' => 'application/json'])
            ->assertUnprocessable();
        $this->actingAs($u)->post("/api/infrastruktur/{$t->kode_int}/foto",
            ['foto' => [UploadedFile::fake()->createWithContent('x.jpg', '<?php echo 1;')]], ['Accept' => 'application/json'])
            ->assertUnprocessable();
        $this->assertSame(0, $t->foto()->count());
    }

    public function test_rekap_csv(): void
    {
        $t = $this->buatTitik();
        $u = User::factory()->editor()->create();
        $this->actingAs($u)->putJson("/api/infrastruktur/{$t->kode_int}", $this->isian(['status' => 'Tidak Diketahui']));

        $csv = $this->actingAs($u)->get('/api/rekap.csv')->assertOk()->streamedContent();
        $this->assertStringContainsString('"Kode Integrasi";Nama;Jenis', $csv);
        $this->assertStringContainsString($t->kode_int.';"Bendungan Uji";Bendungan;Kupang;"Ubah data";"Status Operasi";Beroperasi;"Tidak Diketahui"', $csv);
    }
}
