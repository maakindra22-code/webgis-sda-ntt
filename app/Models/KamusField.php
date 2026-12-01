<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Label resmi field atribut per kategori (dari Kamus_Field_dan_Catatan.xlsx lewat convert_shp.py). */
class KamusField extends Model
{
    protected $table = 'kamus_field';

    public $timestamps = false;

    protected $fillable = ['kategori', 'field', 'label'];
}
