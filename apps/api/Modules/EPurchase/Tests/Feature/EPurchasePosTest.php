<?php

use App\Models\User;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;
use Modules\EPurchase\Services\EPurchaseSession;
use Modules\EPurchase\Services\EPurchaseSessionService;
use Modules\Organization\Models\Entity;
use Spatie\Permission\Models\Role;

beforeEach(function () {
    Http::preventStrayRequests();

    foreach (['admin', 'staff'] as $role) {
        Role::findOrCreate($role, 'sanctum');
    }

    $this->entity = Entity::query()->create([
        'code' => 'MAIN',
        'name' => 'Main Organization',
        'timezone' => 'UTC',
        'locale' => 'en',
    ]);

    $this->user = User::factory()->create(['entity_id' => $this->entity->getKey()]);
    $this->user->assignRole('staff');

    config(['epurchase.default_entity' => 'MAIN']);
});

function seedEpurchasePosSession(User $user): void
{
    app(EPurchaseSessionService::class)->put($user->getAuthIdentifier(), new EPurchaseSession(
        jwt: 'company-session-jwt',
        formToken: 'form-token-abc',
        cookieHeader: 'laravel_session=abc',
        expiresAt: time() + 600,
    ));
}

function epurchasePosPayload(array $overrides = []): array
{
    return array_replace_recursive([
        'draw' => '1',
        'recordsTotal' => 1270,
        'recordsFiltered' => 1270,
        'data' => [
            [
                'no' => 1,
                'id' => 1283,
                'transaction_type' => 'POG',
                'poRefNum' => 'PO-202608-00124',
                'requestDate' => '2026-08-11 15:05:54',
                'purpose' => 'Site materials restock',
                'prepareByName' => 'Chanrotha Kiv',
                'created_at' => '2026-08-11 15:04:03',
                'amount' => 15.4,
                'isChecked' => null,
                'isApproved' => null,
                'is_complete' => 0,
                'status' => 'Acknowledge',
                'is_get_xml' => 0,
                'currency' => 'USD',
                'own_po' => 1,
                'return_reason' => '',
                'vendorName' => 'MANA CONSTRUCTION MATERIAL SALES',
                'is_canceling' => 0,
                'purchase_status' => 'Pending',
            ],
            [
                'no' => 3,
                'id' => 1281,
                'transaction_type' => 'POG',
                'poRefNum' => 'PO-202603-00122',
                'requestDate' => '2026-03-31 09:13:28',
                'purpose' => 'Printing supplies',
                'prepareByName' => 'Channarak Leng',
                'created_at' => '2026-03-31 09:11:43',
                'amount' => 10000,
                'isChecked' => 1,
                'isApproved' => 1,
                'is_complete' => 0,
                'status' => 'Approved',
                'is_get_xml' => 0,
                'currency' => 'KHR',
                'own_po' => 1,
                'return_reason' => '',
                'vendorName' => 'M PRINTING AND ADVERTISING',
                'is_canceling' => 0,
                'purchase_status' => 'Pending',
            ],
        ],
    ], $overrides);
}

function getEpurchasePos(array $query = []): TestResponse
{
    return test()->actingAs(test()->user, 'sanctum')
        ->getJson('/api/v1/epurchase/pos'.(empty($query) ? '' : '?'.http_build_query($query)));
}

function epurchasePoDetailPayload(array $overrides = []): array
{
    return array_replace_recursive([
        [
            'currency' => 'USD',
            'id' => 14628,
            'pr_refnum' => 'PR-CEN-20260112-004',
            'item_code' => 'PRO-SO0081',
            'description' => 'Black Refill Ink Marker (LETAO, 990 Plus, 50g)',
            'description2' => '',
            'po_description' => null,
            'qty' => 2520,
            'unit' => 'BOTTLE',
            'campus_code' => 'CEN',
            'division_code' => 'Other',
            'department_code' => 'PROD',
            'location' => 'PROD CEN WH',
            'unitCost' => 0.4,
            'delivery_fee' => 0,
            'discount' => 0,
            'vat' => 0,
            'usdAmount' => 1008,
            'purchase_qty' => 0,
            'cancel_qty' => 0,
            'pending_qty' => 2520,
            'status' => 'Pending',
            'force_close' => 0,
        ],
        [
            'currency' => 'KHR',
            'id' => 14629,
            'pr_refnum' => 'PR-CEN-20260112-004',
            'item_code' => 'STA-PEN-014',
            'description' => 'Ballpoint Pen Blue 0.7mm',
            'description2' => 'Box of 50',
            'po_description' => null,
            'qty' => 10,
            'unit' => 'BOX',
            'campus_code' => 'CEN',
            'division_code' => 'ADM',
            'department_code' => 'PROD',
            'location' => 'PROD CEN WH',
            'unitCost' => 25000,
            'delivery_fee' => 0,
            'discount' => 0,
            'vat' => 0,
            'usdAmount' => 6.25,
            'purchase_qty' => 10,
            'cancel_qty' => 0,
            'pending_qty' => 0,
            'status' => 'Approved',
            'force_close' => 0,
        ],
    ], $overrides);
}

function getEpurchasePoDetail(string $poId = '1277', array $query = []): TestResponse
{
    return test()->actingAs(test()->user, 'sanctum')
        ->getJson('/api/v1/epurchase/pos/'.$poId.(empty($query) ? '' : '?'.http_build_query($query)));
}

function epurchasePoCompanyPayload(array $overrides = []): array
{
    return array_replace_recursive([
        'result' => 'success',
        'msg' => '',
        'data' => [
            'id' => 1,
            'sun_id' => 'ME1',
            'company_name' => 'MENGLY J. QUACH EDUCATION PLC.',
            'company_address' => 'No. 11A, Street 402, Phum 2,Tumnob Tuek, Boeng Keng Kang, Phnom Penh,Cambodia.',
            'company_website' => 'www.aii.edu.kh; www.ais.edu.kh',
            'company_phone' => '(855) 93 217 217',
            'company_email' => 'info@mjqeducation.edu.kh',
            'company_vat' => 'K002-107022842',
            'is_default_select' => 1,
            'maker' => 1,
            'delby' => null,
            'deleted_at' => null,
            'created_at' => '2024-05-21T04:31:05.000000Z',
            'updated_at' => '2024-10-22T03:11:37.000000Z',
        ],
    ], $overrides);
}

function epurchasePoVendorPayload(array $overrides = []): array
{
    return array_replace_recursive([
        'recordsTotal' => 1,
        'recordsFiltered' => 1,
        'data' => [
            [
                'id' => 55,
                'code' => 'SUP-00055',
                'company_name' => 'MANA CONSTRUCTION MATERIAL SALES',
                'name_en' => 'MANA CONSTRUCTION MATERIAL SALES',
                'name_kh' => '',
                'phone' => '012 345 678',
                'address' => '120 Street 271, Phnom Penh',
                'email' => 'mana@example.com',
                'supplier_type' => 'Company',
                'payment_term' => 'Non-Credit',
                'is_onboard' => 1,
                'status' => 1,
                'vat_percentage' => 10,
            ],
        ],
    ], $overrides);
}

it('requires authentication', function () {
    $this->getJson('/api/v1/epurchase/pos')
        ->assertStatus(401);
});

it('returns 401 EPurchaseSessionExpired when no company session is cached', function () {
    $this->actingAs($this->user, 'sanctum')
        ->getJson('/api/v1/epurchase/pos')
        ->assertStatus(401)
        ->assertJsonPath('error', 'EPurchaseSessionExpired')
        ->assertJsonPath('statusCode', 401);
});

it('returns a page of company purchase orders with meta', function () {
    seedEpurchasePosSession($this->user);
    Http::fake(['*getPOList*' => Http::response(epurchasePosPayload())]);

    $response = getEpurchasePos(['page' => 1, 'per_page' => 10])
        ->assertOk()
        ->assertJsonPath('meta.page', 1)
        ->assertJsonPath('meta.perPage', 10)
        ->assertJsonPath('meta.total', 1270)
        ->assertJsonPath('data.0.id', 1283)
        ->assertJsonPath('data.0.no', 1)
        ->assertJsonPath('data.0.poRefNum', 'PO-202608-00124')
        ->assertJsonPath('data.0.vendorName', 'MANA CONSTRUCTION MATERIAL SALES')
        ->assertJsonPath('data.0.purpose', 'Site materials restock')
        ->assertJsonPath('data.0.amount', 15.4)
        ->assertJsonPath('data.0.currency', 'USD')
        ->assertJsonPath('data.0.prepareByName', 'Chanrotha Kiv')
        ->assertJsonPath('data.0.createdAt', '2026-08-11 15:04:03')
        ->assertJsonPath('data.0.status', 'Acknowledge')
        ->assertJsonPath('data.0.purchaseStatus', 'Pending')
        ->assertJsonPath('data.1.amount', 10000)
        ->assertJsonPath('data.1.currency', 'KHR');

    Http::assertSent(function ($request): bool {
        return str_contains($request->url(), '/api/po/getPOList')
            && $request->method() === 'POST'
            && $request->hasHeader('Authorization', 'Bearer company-session-jwt')
            && $request['start'] === '0'
            && $request['length'] === '10'
            && $request['_token'] === 'form-token-abc'
            && $request['order[0][column]'] === '7'
            && $request['columns[0][data]'] === 'id'
            && $request['columns[2][data]'] === 'poRefNum'
            && $request['columns[11][name]'] === 'Action';
    });

    expect($response->json('data'))->toHaveCount(2);
});

it('passes page and search to the company system', function () {
    seedEpurchasePosSession($this->user);
    Http::fake(['*getPOList*' => Http::response(epurchasePosPayload([
        'recordsFiltered' => 1,
        'data' => [epurchasePosPayload()['data'][0]],
    ]))]);

    getEpurchasePos(['page' => 2, 'per_page' => 2, 'search' => 'PO-2026'])
        ->assertOk()
        ->assertJsonPath('meta.page', 2)
        ->assertJsonPath('meta.perPage', 2)
        ->assertJsonPath('meta.total', 1);

    Http::assertSent(function ($request): bool {
        return $request['start'] === '2'
            && $request['length'] === '2'
            && $request['search[value]'] === 'PO-2026';
    });
});

it('scopes the company list to the authenticated officer when mine is set', function () {
    seedEpurchasePosSession($this->user);
    Http::fake(['*getPOList*' => Http::response(epurchasePosPayload())]);

    getEpurchasePos(['mine' => 'true'])->assertOk();

    Http::assertSent(function ($request): bool {
        // prepareByName is upstream column 6 of poColumnsQuery(). With no
        // officer search of their own the name also goes to the global
        // search, for systems that ignore per-column search.
        return $request['columns[6][search][value]'] === $this->user->name
            && $request['search[value]'] === $this->user->name;
    });
});

it('keeps the officer search alongside the mine filter', function () {
    seedEpurchasePosSession($this->user);
    Http::fake(['*getPOList*' => Http::response(epurchasePosPayload())]);

    getEpurchasePos(['mine' => 'true', 'search' => 'PO-2026'])->assertOk();

    Http::assertSent(function ($request): bool {
        return $request['columns[6][search][value]'] === $this->user->name
            && $request['search[value]'] === 'PO-2026';
    });
});

it('leaves the upstream search untouched when mine is not set', function () {
    seedEpurchasePosSession($this->user);
    Http::fake(['*getPOList*' => Http::response(epurchasePosPayload())]);

    getEpurchasePos()->assertOk();

    Http::assertSent(function ($request): bool {
        return $request['columns[6][search][value]'] === ''
            && $request['search[value]'] === '';
    });
});

it('rejects a mine flag outside the accepted values', function () {
    getEpurchasePos(['mine' => 'maybe'])
        ->assertStatus(422)
        ->assertJsonValidationErrors(['mine']);
});

it('refreshes the company session and retries when the upstream rejects it once', function () {
    seedEpurchasePosSession($this->user);
    Http::fake([
        '*getPOList*' => Http::sequence()
            ->push(['message' => 'Unauthenticated.'], 401)
            ->push(epurchasePosPayload()),
        '*/default_user_access/refresh*' => Http::response([
            'access_token' => 'renewed-company-jwt',
            'token_type' => 'bearer',
            'expires_in' => 7200,
        ]),
    ]);

    getEpurchasePos()
        ->assertOk()
        ->assertJsonPath('data.0.poRefNum', 'PO-202608-00124');

    expect(app(EPurchaseSessionService::class)->get($this->user->getAuthIdentifier())?->jwt)
        ->toBe('renewed-company-jwt');
});

it('forgets the cached session and returns 401 when the refresh is also rejected', function () {
    seedEpurchasePosSession($this->user);
    Http::fake([
        '*getPOList*' => Http::response(['message' => 'Unauthenticated.'], 401),
        '*/default_user_access/refresh*' => Http::response(['message' => 'Unauthenticated.'], 401),
    ]);

    getEpurchasePos()
        ->assertStatus(401)
        ->assertJsonPath('error', 'EPurchaseSessionExpired');

    expect(app(EPurchaseSessionService::class)->get($this->user->getAuthIdentifier()))->toBeNull();
});

it('returns 502 when the company system is unreachable', function () {
    seedEpurchasePosSession($this->user);
    Http::fake(['*getPOList*' => Http::failedConnection()]);

    getEpurchasePos()
        ->assertStatus(502)
        ->assertJsonPath('error', 'EPurchaseUnavailable');
});

it('requires authentication for the po detail', function () {
    $this->getJson('/api/v1/epurchase/pos/1277')
        ->assertStatus(401);
});

it('returns 401 EPurchaseSessionExpired when no company session is cached for the po detail', function () {
    $this->actingAs($this->user, 'sanctum')
        ->getJson('/api/v1/epurchase/pos/1277')
        ->assertStatus(401)
        ->assertJsonPath('error', 'EPurchaseSessionExpired')
        ->assertJsonPath('statusCode', 401);
});

it('returns the line items of a company purchase order', function () {
    seedEpurchasePosSession($this->user);
    Http::fake(['*viewDetail*' => Http::response(epurchasePoDetailPayload())]);

    $response = getEpurchasePoDetail('1277')
        ->assertOk()
        ->assertJsonPath('data.0.id', 14628)
        ->assertJsonPath('data.0.prRefNum', 'PR-CEN-20260112-004')
        ->assertJsonPath('data.0.itemCode', 'PRO-SO0081')
        ->assertJsonPath('data.0.description', 'Black Refill Ink Marker (LETAO, 990 Plus, 50g)')
        ->assertJsonPath('data.0.description2', '')
        ->assertJsonPath('data.0.poDescription', null)
        ->assertJsonPath('data.0.qty', 2520)
        ->assertJsonPath('data.0.unit', 'BOTTLE')
        ->assertJsonPath('data.0.campusCode', 'CEN')
        ->assertJsonPath('data.0.divisionCode', 'Other')
        ->assertJsonPath('data.0.departmentCode', 'PROD')
        ->assertJsonPath('data.0.location', 'PROD CEN WH')
        ->assertJsonPath('data.0.unitCost', 0.4)
        ->assertJsonPath('data.0.deliveryFee', 0)
        ->assertJsonPath('data.0.discount', 0)
        ->assertJsonPath('data.0.vat', 0)
        ->assertJsonPath('data.0.usdAmount', 1008)
        ->assertJsonPath('data.0.purchaseQty', 0)
        ->assertJsonPath('data.0.cancelQty', 0)
        ->assertJsonPath('data.0.pendingQty', 2520)
        ->assertJsonPath('data.0.status', 'Pending')
        ->assertJsonPath('data.0.forceClose', 0)
        ->assertJsonPath('data.1.itemCode', 'STA-PEN-014')
        ->assertJsonPath('data.1.currency', 'KHR');

    Http::assertSent(function ($request): bool {
        return str_contains($request->url(), '/po-viewDetail/viewDetail')
            && $request->method() === 'GET'
            && $request->hasHeader('Authorization', 'Bearer company-session-jwt')
            && $request['po_id'] === '1277'
            && $request['getPODetailTable'] === '1';
    });

    expect($response->json('data'))->toHaveCount(2);
});

it('returns 404 for a non-numeric po id', function () {
    $this->actingAs($this->user, 'sanctum')
        ->getJson('/api/v1/epurchase/pos/not-a-number')
        ->assertNotFound()
        ->assertJsonPath('statusCode', 404);
});

it('refreshes the company session and retries the po detail when the upstream rejects it once', function () {
    seedEpurchasePosSession($this->user);
    Http::fake([
        '*viewDetail*' => Http::sequence()
            ->push(['message' => 'Unauthenticated.'], 401)
            ->push(epurchasePoDetailPayload()),
        '*/default_user_access/refresh*' => Http::response([
            'access_token' => 'renewed-company-jwt',
            'token_type' => 'bearer',
            'expires_in' => 7200,
        ]),
    ]);

    getEpurchasePoDetail('1277')
        ->assertOk()
        ->assertJsonPath('data.0.itemCode', 'PRO-SO0081');

    expect(app(EPurchaseSessionService::class)->get($this->user->getAuthIdentifier())?->jwt)
        ->toBe('renewed-company-jwt');
});

it('returns 502 when the company system is unreachable for the po detail', function () {
    seedEpurchasePosSession($this->user);
    Http::fake(['*viewDetail*' => Http::failedConnection()]);

    getEpurchasePoDetail('1277')
        ->assertStatus(502)
        ->assertJsonPath('error', 'EPurchaseUnavailable');
});

it('returns 502 when the upstream po detail payload is not a list of lines', function () {
    seedEpurchasePosSession($this->user);
    Http::fake(['*viewDetail*' => Http::response(['result' => 'error'])]);

    getEpurchasePoDetail('1277')
        ->assertStatus(502)
        ->assertJsonPath('error', 'EPurchaseUnavailable');
});

it('returns the document header alongside the lines when a ref is passed', function () {
    seedEpurchasePosSession($this->user);
    Http::fake([
        '*viewDetail*' => Http::response(epurchasePoDetailPayload()),
        '*getPOList*' => Http::response(epurchasePosPayload()),
        '*suppliers-master-list*' => Http::response(epurchasePoVendorPayload()),
        '*getCompanyInfo*' => Http::response(epurchasePoCompanyPayload()),
    ]);

    getEpurchasePoDetail('1283', ['ref' => 'PO-202608-00124'])
        ->assertOk()
        ->assertJsonPath('data.0.id', 14628)
        ->assertJsonPath('meta.document.id', 1283)
        ->assertJsonPath('meta.document.poRefNum', 'PO-202608-00124')
        ->assertJsonPath('meta.document.vendorName', 'MANA CONSTRUCTION MATERIAL SALES')
        ->assertJsonPath('meta.document.purpose', 'Site materials restock')
        ->assertJsonPath('meta.document.amount', 15.4)
        ->assertJsonPath('meta.document.currency', 'USD')
        ->assertJsonPath('meta.document.prepareByName', 'Chanrotha Kiv')
        ->assertJsonPath('meta.document.status', 'Acknowledge')
        ->assertJsonPath('meta.document.purchaseStatus', 'Pending')
        ->assertJsonPath('meta.document.period', null)
        ->assertJsonPath('meta.vendor.name', 'MANA CONSTRUCTION MATERIAL SALES')
        ->assertJsonPath('meta.vendor.address', '120 Street 271, Phnom Penh')
        ->assertJsonPath('meta.vendor.phone', '012 345 678')
        ->assertJsonPath('meta.vendor.email', 'mana@example.com')
        ->assertJsonPath('meta.vendor.paymentTerm', 'Non-Credit')
        ->assertJsonPath('meta.company.name', 'MENGLY J. QUACH EDUCATION PLC.')
        ->assertJsonPath('meta.company.address', 'No. 11A, Street 402, Phum 2,Tumnob Tuek, Boeng Keng Kang, Phnom Penh,Cambodia.')
        ->assertJsonPath('meta.company.website', 'www.aii.edu.kh; www.ais.edu.kh')
        ->assertJsonPath('meta.company.phone', '(855) 93 217 217')
        ->assertJsonPath('meta.company.email', 'info@mjqeducation.edu.kh')
        ->assertJsonPath('meta.company.vat', 'K002-107022842');

    Http::assertSent(function ($request): bool {
        return str_contains($request->url(), '/api/po/getPOList')
            && $request['search[value]'] === 'PO-202608-00124';
    });

    Http::assertSent(function ($request): bool {
        return str_contains($request->url(), '/suppliers-master-list')
            && $request['search[value]'] === 'MANA CONSTRUCTION MATERIAL SALES';
    });

    Http::assertSent(function ($request): bool {
        return str_contains($request->url(), '/api/po/getCompanyInfo')
            && $request->method() === 'POST'
            && $request->hasHeader('Authorization', 'Bearer company-session-jwt')
            && $request['sun_id'] === 'ME1';
    });
});

it('leaves the vendor null when no supplier matches the document vendor name', function () {
    seedEpurchasePosSession($this->user);
    Http::fake([
        '*viewDetail*' => Http::response(epurchasePoDetailPayload()),
        '*getPOList*' => Http::response(epurchasePosPayload()),
        '*suppliers-master-list*' => Http::response(epurchasePoVendorPayload([
            'data' => [[
                'company_name' => 'Someone Else',
                'name_en' => 'Someone Else',
                'name_kh' => '',
            ]],
        ])),
        '*getCompanyInfo*' => Http::response(epurchasePoCompanyPayload()),
    ]);

    getEpurchasePoDetail('1283', ['ref' => 'PO-202608-00124'])
        ->assertOk()
        ->assertJsonPath('meta.document.vendorName', 'MANA CONSTRUCTION MATERIAL SALES')
        ->assertJsonPath('meta.vendor', null);
});

it('returns the lines with a null vendor when the supplier lookup fails', function () {
    seedEpurchasePosSession($this->user);
    Http::fake([
        '*viewDetail*' => Http::response(epurchasePoDetailPayload()),
        '*getPOList*' => Http::response(epurchasePosPayload()),
        '*suppliers-master-list*' => Http::failedConnection(),
        '*getCompanyInfo*' => Http::response(epurchasePoCompanyPayload()),
    ]);

    getEpurchasePoDetail('1283', ['ref' => 'PO-202608-00124'])
        ->assertOk()
        ->assertJsonPath('meta.document.poRefNum', 'PO-202608-00124')
        ->assertJsonPath('meta.vendor', null);
});

it('returns the lines with a null company when the company info lookup fails', function () {
    seedEpurchasePosSession($this->user);
    Http::fake([
        '*viewDetail*' => Http::response(epurchasePoDetailPayload()),
        '*getPOList*' => Http::response(epurchasePosPayload()),
        '*suppliers-master-list*' => Http::response(epurchasePoVendorPayload()),
        '*getCompanyInfo*' => Http::failedConnection(),
    ]);

    getEpurchasePoDetail('1283', ['ref' => 'PO-202608-00124'])
        ->assertOk()
        ->assertJsonPath('meta.document.poRefNum', 'PO-202608-00124')
        ->assertJsonPath('meta.company', null);
});

it('caches the company profile across detail lookups', function () {
    seedEpurchasePosSession($this->user);
    Http::fake([
        '*viewDetail*' => Http::response(epurchasePoDetailPayload()),
        '*getPOList*' => Http::response(epurchasePosPayload()),
        '*suppliers-master-list*' => Http::response(epurchasePoVendorPayload()),
        '*getCompanyInfo*' => Http::response(epurchasePoCompanyPayload()),
    ]);

    getEpurchasePoDetail('1283', ['ref' => 'PO-202608-00124'])
        ->assertOk()
        ->assertJsonPath('meta.company.name', 'MENGLY J. QUACH EDUCATION PLC.');
    getEpurchasePoDetail('1283', ['ref' => 'PO-202608-00124'])
        ->assertOk()
        ->assertJsonPath('meta.company.name', 'MENGLY J. QUACH EDUCATION PLC.');

    // The company profile is static, so only the first detail pays for it.
    Http::assertSentCount(7);
});

it('returns a null document and skips the list lookup when the detail has no ref', function () {
    seedEpurchasePosSession($this->user);
    Http::fake(['*viewDetail*' => Http::response(epurchasePoDetailPayload())]);

    getEpurchasePoDetail('1277')
        ->assertOk()
        ->assertJsonPath('data.0.id', 14628)
        ->assertJsonPath('meta.document', null);

    Http::assertSentCount(1);
});

it('returns the lines with a null document when the header lookup is unreachable', function () {
    seedEpurchasePosSession($this->user);
    Http::fake([
        '*viewDetail*' => Http::response(epurchasePoDetailPayload()),
        '*getPOList*' => Http::failedConnection(),
    ]);

    getEpurchasePoDetail('1277', ['ref' => 'PO-202608-00124'])
        ->assertOk()
        ->assertJsonPath('data.0.id', 14628)
        ->assertJsonPath('meta.document', null);
});

function epurchasePoPdfPayload(string $url = 'https://sharepoint.example/sites/MJQEBackup/_layouts/15/embed.aspx?uniqueId=bcadfca2&access_token=v1.abc'): array
{
    return [
        'success' => true,
        'result' => 'success',
        'msg' => 'Success',
        'message' => 'Success',
        'data' => $url,
    ];
}

function epurchasePoPdfEmbedPage(): string
{
    return '<html><body>{"downloadUrl":"https://sharepoint.example/sites/MJQEBackup/_layouts/15/download.aspx?UniqueId=bcadfca2\\u0026Translate=false\\u0026tempauth=v1.def"}</body></html>';
}

function epurchasePoPdfBytes(): string
{
    return '%PDF-1.4 fake pdf body';
}

function fakeEpurchasePoPdfChain(array $overrides = []): void
{
    Http::fake(array_merge([
        '*getPOPDF*' => Http::response(epurchasePoPdfPayload()),
        '*embed.aspx*' => Http::response(epurchasePoPdfEmbedPage()),
        '*download.aspx*' => Http::response(epurchasePoPdfBytes()),
    ], $overrides));
}

function getEpurchasePoPdf(string $poId = '1978', array $query = []): TestResponse
{
    return test()->actingAs(test()->user, 'sanctum')
        ->getJson('/api/v1/epurchase/pos/'.$poId.'/pdf'.(empty($query) ? '' : '?'.http_build_query($query)));
}

it('requires authentication for the po pdf', function () {
    $this->getJson('/api/v1/epurchase/pos/1978/pdf')
        ->assertStatus(401);
});

it('returns 401 EPurchaseSessionExpired when no company session is cached for the po pdf', function () {
    $this->actingAs($this->user, 'sanctum')
        ->getJson('/api/v1/epurchase/pos/1978/pdf')
        ->assertStatus(401)
        ->assertJsonPath('error', 'EPurchaseSessionExpired')
        ->assertJsonPath('statusCode', 401);
});

it('returns the pdf of a company purchase order', function () {
    seedEpurchasePosSession($this->user);
    fakeEpurchasePoPdfChain();

    $response = getEpurchasePoPdf('1978')
        ->assertOk()
        ->assertHeader('Content-Type', 'application/pdf')
        ->assertHeader('Content-Disposition', 'inline; filename="po-1978.pdf"');

    expect($response->getContent())->toBe(epurchasePoPdfBytes());

    Http::assertSent(function ($request): bool {
        return str_contains($request->url(), '/api/po/getPOPDF')
            && $request->method() === 'GET'
            && $request->hasHeader('Authorization', 'Bearer company-session-jwt')
            && $request['id'] === '1978'
            && $request['all_signature'] === '0'
            && $request['isRefresh'] === '1';
    });
    Http::assertSent(fn ($request): bool => str_contains($request->url(), 'embed.aspx'));
    Http::assertSent(function ($request): bool {
        return str_contains($request->url(), 'download.aspx')
            && str_contains($request->url(), 'tempauth=v1.def');
    });
});

it('caches the po pdf bytes per all_signature variant', function () {
    seedEpurchasePosSession($this->user);
    fakeEpurchasePoPdfChain();

    getEpurchasePoPdf('1978')->assertOk();
    getEpurchasePoPdf('1978')
        ->assertOk()
        ->assertHeader('Cache-Control', 'max-age=600, private');
    getEpurchasePoPdf('1978', ['all_signature' => true])->assertOk();

    // Two upstream chains only: the repeat request for the default PDF is
    // served from cache, while the all-signature variant gets its own entry.
    Http::assertSentCount(6);
});

it('does not cache a failed po pdf response', function () {
    seedEpurchasePosSession($this->user);
    fakeEpurchasePoPdfChain([
        '*getPOPDF*' => Http::sequence()
            ->push(['success' => false, 'message' => 'Document not found.'])
            ->push(epurchasePoPdfPayload()),
    ]);

    getEpurchasePoPdf('1978')
        ->assertStatus(502)
        ->assertJsonPath('error', 'EPurchaseUnavailable');

    getEpurchasePoPdf('1978')->assertOk();

    // The failed hop (1 request) plus a full retry chain (3 requests).
    Http::assertSentCount(4);
});

it('passes all_signature to the company system when requested', function () {
    seedEpurchasePosSession($this->user);
    fakeEpurchasePoPdfChain();

    getEpurchasePoPdf('1978', ['all_signature' => true])->assertOk();

    Http::assertSent(fn ($request): bool => str_contains($request->url(), '/api/po/getPOPDF')
        && $request['all_signature'] === '1');
});

it('rejects an all_signature value outside the accepted values', function () {
    getEpurchasePoPdf('1978', ['all_signature' => 'maybe'])
        ->assertStatus(422)
        ->assertJsonValidationErrors(['all_signature']);
});

it('refreshes the company session and retries the po pdf when the upstream rejects it once', function () {
    seedEpurchasePosSession($this->user);
    fakeEpurchasePoPdfChain([
        '*getPOPDF*' => Http::sequence()
            ->push(['message' => 'Unauthenticated.'], 401)
            ->push(epurchasePoPdfPayload()),
        '*/default_user_access/refresh*' => Http::response([
            'access_token' => 'renewed-company-jwt',
            'token_type' => 'bearer',
            'expires_in' => 7200,
        ]),
    ]);

    getEpurchasePoPdf('1978')
        ->assertOk()
        ->assertHeader('Content-Type', 'application/pdf');

    expect(app(EPurchaseSessionService::class)->get($this->user->getAuthIdentifier())?->jwt)
        ->toBe('renewed-company-jwt');
});

it('returns 502 when the upstream po pdf request is rejected', function () {
    seedEpurchasePosSession($this->user);
    fakeEpurchasePoPdfChain([
        '*getPOPDF*' => Http::response(['success' => false, 'message' => 'Document not found.']),
    ]);

    getEpurchasePoPdf('1978')
        ->assertStatus(502)
        ->assertJsonPath('error', 'EPurchaseUnavailable');
});

it('returns 502 when the upstream po pdf payload has no url', function () {
    seedEpurchasePosSession($this->user);
    fakeEpurchasePoPdfChain([
        '*getPOPDF*' => Http::response(['success' => true, 'data' => null]),
    ]);

    getEpurchasePoPdf('1978')
        ->assertStatus(502)
        ->assertJsonPath('error', 'EPurchaseUnavailable');
});

it('returns 502 when the embed page carries no download link', function () {
    seedEpurchasePosSession($this->user);
    fakeEpurchasePoPdfChain([
        '*embed.aspx*' => Http::response('<html><body>no link</body></html>'),
    ]);

    getEpurchasePoPdf('1978')
        ->assertStatus(502)
        ->assertJsonPath('error', 'EPurchaseUnavailable');
});

it('returns 502 when the embed page is unreachable', function () {
    seedEpurchasePosSession($this->user);
    fakeEpurchasePoPdfChain([
        '*embed.aspx*' => Http::failedConnection(),
    ]);

    getEpurchasePoPdf('1978')
        ->assertStatus(502)
        ->assertJsonPath('error', 'EPurchaseUnavailable');
});

it('returns 502 when the pdf download is unreachable', function () {
    seedEpurchasePosSession($this->user);
    fakeEpurchasePoPdfChain([
        '*download.aspx*' => Http::failedConnection(),
    ]);

    getEpurchasePoPdf('1978')
        ->assertStatus(502)
        ->assertJsonPath('error', 'EPurchaseUnavailable');
});

it('returns 502 when the download link answers something other than a pdf', function () {
    seedEpurchasePosSession($this->user);
    fakeEpurchasePoPdfChain([
        '*download.aspx*' => Http::response('<html>not a pdf</html>'),
    ]);

    getEpurchasePoPdf('1978')
        ->assertStatus(502)
        ->assertJsonPath('error', 'EPurchaseUnavailable');
});

it('returns 502 when the company system is unreachable for the po pdf', function () {
    seedEpurchasePosSession($this->user);
    Http::fake(['*getPOPDF*' => Http::failedConnection()]);

    getEpurchasePoPdf('1978')
        ->assertStatus(502)
        ->assertJsonPath('error', 'EPurchaseUnavailable');
});

it('returns 404 for a non-numeric po id on the pdf route', function () {
    $this->actingAs($this->user, 'sanctum')
        ->getJson('/api/v1/epurchase/pos/not-a-number/pdf')
        ->assertNotFound()
        ->assertJsonPath('statusCode', 404);
});
