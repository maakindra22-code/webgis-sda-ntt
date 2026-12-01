<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Hanya admin & editor yang boleh mengubah data (tamu hanya melihat). */
class BolehEdit
{
    public function handle(Request $request, Closure $next): Response
    {
        abort_unless($request->user()?->bolehEdit(), 403, 'Akun Anda tidak berhak mengubah data.');

        return $next($request);
    }
}
