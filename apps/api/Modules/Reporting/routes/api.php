<?php

use Illuminate\Support\Facades\Route;
use Modules\Reporting\Http\Controllers\SpentReportController;

Route::prefix('v1/reporting')->name('reporting.')->middleware(['auth:sanctum'])->group(function () {
    Route::get('spent-report', [SpentReportController::class, 'index'])->name('spent-report.index');
    Route::get('spent-report/summary', [SpentReportController::class, 'summary'])->name('spent-report.summary');
    Route::get('spent-report/{cash_request}/lines', [SpentReportController::class, 'lines'])->name('spent-report.lines');
});
