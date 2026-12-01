<?php

return [
    // Folder webgis/data dari project WebGIS statis (hasil skrip Python convert_*.py).
    'data_sumber' => env('WEBGIS_DATA_SUMBER'),

    // Folder layer tematik besar (sungai, DAS, WS, DI, batas) yang disajikan lewat route berlogin.
    'layer_folder' => env('WEBGIS_LAYER_FOLDER', storage_path('app/private/layer')),
];
