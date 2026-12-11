<?php

/*
|--------------------------------------------------------------------------
| Display Formatting Defaults
|--------------------------------------------------------------------------
|
| Environment fallbacks for the "display" system-settings group. Each key
| mirrors a whitelist entry in config/system-settings.php — the database
| override (set from Settings → Display) wins over the value here, and a
| null value means "keep the legacy per-currency / raw rendering".
|
*/

return [
    'money_decimal_places' => env('MONEY_DECIMAL_PLACES'),
    'qty_decimal_places' => env('QTY_DECIMAL_PLACES'),
];
