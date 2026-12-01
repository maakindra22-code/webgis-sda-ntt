<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Symfony\Component\Process\Process;
use ZipArchive;

/**
 * Cadangan data: dump database (mysqldump) + semua foto, dijadikan satu file ZIP di
 * storage/app/private/cadangan/ (di luar folder public). Simpan salinannya di tempat lain (NAS / drive kantor).
 *
 *   php artisan webgis:cadangkan
 *   php artisan webgis:cadangkan --simpan=7      # hapus cadangan lama, sisakan 7 terbaru
 */
class CadangkanData extends Command
{
    protected $signature = 'webgis:cadangkan {--simpan=10 : Jumlah file cadangan terbaru yang disimpan}';

    protected $description = 'Cadangkan database + foto ke storage/app/private/cadangan/*.zip';

    public function handle(): int
    {
        $db = config('database.connections.'.config('database.default'));
        $folder = storage_path('app/private/cadangan');
        @mkdir($folder, 0775, true);
        $nama = 'webgis_'.now()->format('Ymd_His');
        $sql = $folder.DIRECTORY_SEPARATOR.$nama.'.sql';

        $dump = env('MYSQLDUMP_PATH', PHP_OS_FAMILY === 'Windows' ? 'C:\xampp\mysql\bin\mysqldump.exe' : 'mysqldump');
        $p = new Process([$dump, '--host='.$db['host'], '--port='.$db['port'], '--user='.$db['username'],
            '--single-transaction', '--routines', '--default-character-set=utf8mb4', '--result-file='.$sql, $db['database']],
            null, ['MYSQL_PWD' => (string) $db['password']]);
        $p->setTimeout(600)->run();
        if (! $p->isSuccessful() || ! is_file($sql)) {
            $this->error('mysqldump gagal: '.trim($p->getErrorOutput()));

            return self::FAILURE;
        }

        $zipPath = $folder.DIRECTORY_SEPARATOR.$nama.'.zip';
        $zip = new ZipArchive;
        $zip->open($zipPath, ZipArchive::CREATE);
        $zip->addFile($sql, $nama.'.sql');
        $nFoto = 0;
        $akar = storage_path('app/private/foto');
        if (is_dir($akar)) {
            $it = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($akar, \FilesystemIterator::SKIP_DOTS));
            foreach ($it as $f) {
                $zip->addFile($f->getPathname(), 'foto/'.str_replace('\\', '/', substr($f->getPathname(), strlen($akar) + 1)));
                $nFoto++;
            }
        }
        $zip->close();
        unlink($sql);

        // rotasi: sisakan N cadangan terbaru
        $semua = glob($folder.DIRECTORY_SEPARATOR.'webgis_*.zip');
        rsort($semua);
        foreach (array_slice($semua, max(1, (int) $this->option('simpan'))) as $lama) {
            unlink($lama);
        }

        $this->info(sprintf('Cadangan dibuat: %s (%.1f MB, %d foto).', $zipPath, filesize($zipPath) / 1048576, $nFoto));

        return self::SUCCESS;
    }
}
