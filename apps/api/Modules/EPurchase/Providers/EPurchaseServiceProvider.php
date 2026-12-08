<?php

namespace Modules\EPurchase\Providers;

use Modules\EPurchase\Repositories\EPurchasePeriodLedgerRepository;
use Modules\EPurchase\Repositories\EPurchasePeriodLedgerRepositoryInterface;
use Nwidart\Modules\Support\ModuleServiceProvider;

class EPurchaseServiceProvider extends ModuleServiceProvider
{
    protected string $name = 'EPurchase';

    protected string $nameLower = 'epurchase';

    protected array $providers = [
        RouteServiceProvider::class,
    ];

    public function register(): void
    {
        parent::register();

        $this->app->bind(
            EPurchasePeriodLedgerRepositoryInterface::class,
            EPurchasePeriodLedgerRepository::class,
        );
    }
}
