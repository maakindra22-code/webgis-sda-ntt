<?php

use Illuminate\Support\Facades\Schedule;

// Cadangan otomatis setiap malam (berjalan bila `php artisan schedule:run` dipanggil tiap menit
// oleh Windows Task Scheduler / cron — lihat DEPLOY.md). Menyisakan 14 cadangan terbaru.
Schedule::command('webgis:cadangkan --simpan=14')->dailyAt('23:30')->withoutOverlapping();
