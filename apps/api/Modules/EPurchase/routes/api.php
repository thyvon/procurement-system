<?php

use Illuminate\Support\Facades\Route;
use Modules\EPurchase\Http\Controllers\EPurchaseItemController;
use Modules\EPurchase\Http\Controllers\EPurchasePeriodAlertController;
use Modules\EPurchase\Http\Controllers\EPurchasePeriodAlertUserController;
use Modules\EPurchase\Http\Controllers\EPurchasePeriodLedgerController;
use Modules\EPurchase\Http\Controllers\EPurchasePoController;
use Modules\EPurchase\Http\Controllers\EPurchasePoPeriodController;
use Modules\EPurchase\Http\Controllers\EPurchasePrController;
use Modules\EPurchase\Http\Controllers\EPurchasePrPeriodController;
use Modules\EPurchase\Http\Controllers\EPurchaseSupplierController;

Route::prefix('v1/epurchase')
    ->name('epurchase.')
    ->middleware(['auth:sanctum'])
    ->group(function () {
        Route::get('items', [EPurchaseItemController::class, 'index'])->name('items.index');
        Route::get('suppliers', [EPurchaseSupplierController::class, 'index'])->name('suppliers.index');
        Route::get('prs', [EPurchasePrController::class, 'index'])->name('prs.index');
        Route::get('prs/{prId}', [EPurchasePrController::class, 'show'])
            ->whereNumber('prId')
            ->name('prs.show');
        Route::get('pos', [EPurchasePoController::class, 'index'])->name('pos.index');
        Route::get('pos/{poId}', [EPurchasePoController::class, 'show'])
            ->whereNumber('poId')
            ->name('pos.show');
        Route::get('pos/{poId}/pdf', [EPurchasePoController::class, 'pdf'])
            ->whereNumber('poId')
            ->name('pos.pdf');

        // Local period ledger: the tracking-list read plus document/line
        // upserts; the upstream ids are the keys, so no company session is
        // required.
        Route::get('periods', [EPurchasePeriodLedgerController::class, 'index'])->name('periods.index');
        Route::get('period-alert-users', [EPurchasePeriodAlertUserController::class, 'index'])
            ->name('period-alert-users.index');
        Route::post('periods/{id}/alert', [EPurchasePeriodAlertController::class, 'send'])
            ->name('periods.alert');
        Route::put('prs/{prId}/period', [EPurchasePrPeriodController::class, 'update'])
            ->whereNumber('prId')
            ->name('prs.period.update');
        Route::put('prs/{prId}/lines/{lineId}/period', [EPurchasePrPeriodController::class, 'updateLine'])
            ->whereNumber(['prId', 'lineId'])
            ->name('prs.lines.period.update');
        Route::put('pos/{poId}/period', [EPurchasePoPeriodController::class, 'update'])
            ->whereNumber('poId')
            ->name('pos.period.update');
        Route::put('pos/{poId}/lines/{lineId}/period', [EPurchasePoPeriodController::class, 'updateLine'])
            ->whereNumber(['poId', 'lineId'])
            ->name('pos.lines.period.update');
    });
