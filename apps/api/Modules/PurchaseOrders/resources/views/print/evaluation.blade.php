@use(App\Support\PrintFormatter)

@extends('print.layout')

@section('title', 'Price Evaluation Form · '.$evaluation['code'])

@section('content')
@php
    $head = 'border border-border bg-muted/60 px-2 py-1 text-center text-xs font-medium align-middle';
    $cell = 'border border-border p-1 align-middle text-xs';
    // Item line rows run one step smaller than the totals/criteria rows so a
    // long matrix fits fewer pages.
    $lineCell = 'border border-border p-1 align-middle text-xs';
    $criteriaCell = 'border-y border-border bg-muted/40 px-2 py-1 text-left text-xs font-bold align-middle';
    // Print widths: the description column is `print:w-auto`, so every pixel
    // given back from the fixed columns lands in it.
    $printCols = count($quotations) <= 2
        ? ['brand' => 'print:w-[95px]', 'unit' => 'print:w-[70px]', 'total' => 'print:w-[80px]']
        : ['brand' => 'print:w-[80px]', 'unit' => 'print:w-[70px]', 'total' => 'print:w-[70px]'];
    $tableWidth = 230 + 400 + count($quotations) * 315;
    $currency = $evaluation['currency'];
    $totalLabels = [
        'subTotal' => 'SubTotal:',
        'discount' => 'Discount',
        'vat' => 'VAT 10%',
        'grandTotal' => 'Grand Total',
    ];
    $criteriaLabels = [
        'price' => 'Price',
        'quality' => 'Quality',
        'leadTime' => 'Lead time on service/production/goods',
        'warranty' => 'Warranty, (Services/Spare Parts/Goods)',
        'paymentTerms' => 'Term Payment/Deposit',
        'otherRemarks' => 'Other Remarks',
    ];
@endphp

<div class="flex min-h-[186mm] flex-col gap-3 text-sm text-foreground">
    <div class="grid grid-cols-[1fr_auto_1fr] items-start gap-4">
        <x-print.logo :src="$logo" />
        <h1 class="place-self-center text-center text-lg font-bold tracking-tight">Price Evaluation Form</h1>
        <div class="justify-self-end text-left text-[10px] leading-relaxed">
            <div>Code: MJQE0055</div>
            <div>Version 4.1</div>
        </div>
    </div>

    <div class="min-w-0 space-y-3">
        <div class="w-full max-w-full overflow-x-auto">
            <table class="evaluation-table w-full border-collapse text-sm table-fixed" style="width: 100%; min-width: {{ $tableWidth }}px">
                <colgroup>
                    <col class="w-8">
                    <col class="w-[90px] print:w-[70px]">
                    <col class="w-[400px] print:w-auto">
                    <col class="w-12 print:w-10">
                    <col class="w-15 print:w-12">
                    @foreach($quotations as $panel)
                        <col class="w-[120px] {{ $printCols['brand'] }}">
                        <col class="w-[90px] {{ $printCols['unit'] }}">
                        <col class="w-[105px] {{ $printCols['total'] }}">
                    @endforeach
                </colgroup>
                <thead>
                    <tr>
                        <th class="{{ $head }} w-8" rowspan="3">No.</th>
                        <th class="{{ $head }} w-[90px]" rowspan="3">Item Code</th>
                        <th class="{{ $head }}" rowspan="3">Item Description</th>
                        <th class="{{ $head }} w-12" rowspan="3">QTY</th>
                        <th class="{{ $head }} w-15" rowspan="3">UoM</th>
                        @foreach($quotations as $panel)
                            <th class="{{ $head }} min-w-[15px]" colspan="3">Quotation {{ $panel['label'] }}</th>
                        @endforeach
                    </tr>
                    <tr>
                        @foreach($quotations as $panel)
                            <th class="{{ $cell }}" colspan="3">
                                <div class="space-y-0 text-left text-xs">
                                    <p class="flex whitespace-pre-wrap">
                                        <span class="min-w-9 shrink-0 font-semibold">Name</span>
                                        <span class="min-w-0 flex-1 break-words font-bold">: {{ PrintFormatter::orDash($panel['supplierName']) }}</span>
                                    </p>
                                    <p class="flex whitespace-pre-wrap">
                                        <span class="min-w-9 shrink-0 font-semibold">Add</span>
                                        <span class="min-w-0 flex-1 break-words font-normal">: {{ PrintFormatter::orDash($panel['address']) }}</span>
                                    </p>
                                    <p class="flex whitespace-pre-wrap">
                                        <span class="min-w-9 shrink-0 font-semibold">Tel</span>
                                        <span class="min-w-0 flex-1 break-words font-normal">: {{ PrintFormatter::orDash($panel['phone']) }}</span>
                                    </p>
                                </div>
                            </th>
                        @endforeach
                    </tr>
                    <tr>
                        @foreach($quotations as $panel)
                            <th class="{{ $head }} w-[120px]">Brand</th>
                            <th class="{{ $head }} w-[90px]">Unit cost</th>
                            <th class="{{ $head }} w-[105px]">Total Cost</th>
                        @endforeach
                    </tr>
                </thead>
                <tbody>
                    @foreach($items as $itemIndex => $item)
                        <tr class="border-b border-border hover:bg-muted/30">
                            <td class="{{ $lineCell }} text-center text-muted-foreground">
                                <div class="flex h-6 items-center justify-center">{{ $itemIndex + 1 }}</div>
                            </td>
                            <td class="{{ $lineCell }}">
                                <div class="flex h-6 items-center justify-center">{{ PrintFormatter::orDash($item['itemCode']) }}</div>
                            </td>
                            <td class="{{ $lineCell }}">
                                <div class="flex min-h-[36px] items-center whitespace-pre-wrap break-words">{{ PrintFormatter::orDash($item['description']) }}</div>
                            </td>
                            <td class="{{ $lineCell }}">
                                <div class="flex h-6 items-center justify-center tabular-nums">{{ PrintFormatter::numeric($item['qty']) }}</div>
                            </td>
                            <td class="{{ $lineCell }}">
                                <div class="flex h-6 items-center justify-center">{{ PrintFormatter::orDash($item['uom']) }}</div>
                            </td>
                            @foreach($quotations as $panel)
                                @php($pricing = $panel['pricing'][$item['uid']] ?? [])
                                <td class="{{ $lineCell }}{{ ($pricing['selected'] ?? false) ? ' bg-gray-200' : '' }}">
                                    <div class="flex h-6 items-center">{{ PrintFormatter::orDash($pricing['brand'] ?? null) }}</div>
                                </td>
                                <td class="{{ $lineCell }}{{ ($pricing['selected'] ?? false) ? ' bg-gray-200' : '' }}">
                                    <div class="flex h-6 items-center justify-end tabular-nums">
                                        {{ ($pricing['unitCost'] ?? null) !== null ? PrintFormatter::money($pricing['unitCost'], $currency) : '—' }}
                                    </div>
                                </td>
                                <td class="{{ $lineCell }}{{ ($pricing['selected'] ?? false) ? ' bg-gray-200' : '' }}">
                                    <div class="flex h-6 items-center justify-end tabular-nums">
                                        {{ ($pricing['lineTotal'] ?? null) !== null ? PrintFormatter::money($pricing['lineTotal'], $currency) : '—' }}
                                    </div>
                                </td>
                            @endforeach
                        </tr>
                    @endforeach

                    @foreach($totalLabels as $totalKey => $totalLabel)
                        <tr @class(['border-t-2 border-border' => $totalKey === 'grandTotal'])>
                            <td class="{{ $cell }} bg-muted/20" colspan="5">
                                <div class="flex items-center justify-end gap-2 pr-2 text-xs font-bold">
                                    <span>{{ $totalLabel }}</span>
                                </div>
                            </td>
                            @foreach($quotations as $panel)
                                <td class="{{ $cell }}" colspan="3">
                                    <div class="flex h-6 items-center justify-end text-xs tabular-nums{{ $totalKey === 'grandTotal' ? ' font-bold' : '' }}">
                                        @if($totalKey === 'subTotal')
                                            {{ PrintFormatter::money($panel['subTotal'], $currency) }}
                                        @elseif($totalKey === 'grandTotal')
                                            {{ PrintFormatter::money($panel['grandTotal'], $currency) }}
                                        @elseif($totalKey === 'discount')
                                            {{ $panel['discountDisplay'] !== '' ? PrintFormatter::money($panel['discountAmount'], $currency) : '—' }}
                                        @else
                                            {{ $panel['vatDisplay'] !== '' ? PrintFormatter::money($panel['vatAmount'], $currency) : '—' }}
                                        @endif
                                    </div>
                                </td>
                            @endforeach
                        </tr>
                    @endforeach

                    @php($criteriaNo = 0)
                    @foreach($criteriaLabels as $criteriaKey => $criteriaLabel)
                        @php($criteriaNo++)
                        <tr>
                            <td class="{{ $criteriaCell }} border-l w-10"></td>
                            {{-- Label absorbs the Item Code column too: one less
                                 empty cell, more room for long criteria text. --}}
                            <td class="{{ $criteriaCell }}" colspan="4">
                                <div class="text-left">
                                    <span>{{ $criteriaNo }}. {{ $criteriaLabel }}</span>
                                </div>
                            </td>
                            @foreach($quotations as $panel)
                                <td class="{{ $cell }}" colspan="3">
                                    <div class="flex h-full min-h-6 items-center justify-center whitespace-pre-wrap break-words text-center">{{ $panel['criteria'][$criteriaKey] !== '' ? $panel['criteria'][$criteriaKey] : '—' }}</div>
                                </td>
                            @endforeach
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    </div>

    <div class="evaluation-basis border border-border px-2 py-1.5">
        <span class="font-semibold">Basis of supplier recommend:</span>
        {{ PrintFormatter::orDash($evaluation['recommendationBasis']) }}
    </div>

    <x-print.signatures :columns="$columns" />
</div>
@endsection

@section('page-css')
<style>
    /* One compact step below the sheet's text-xs: the matrix carries 15+
       columns, so smaller type keeps quotation panels from wrapping and lets
       the table use the full landscape width. Scoped to this sheet's table
       (and applied on-screen too, so the preview matches the PDF). */
    .print-area .evaluation-table,
    .print-area .evaluation-table * {
        font-size: 10px !important;
    }

    .print-area .evaluation-table td,
    .print-area .evaluation-table th {
        padding: 2px 4px !important;
        overflow-wrap: break-word;
    }
    .print-area .evaluation-table thead th {
        padding: 3px 4px !important;
    }

    /* Same Chrome/printToPDF quirk as print.css fixes for tables: a full-width
       element's outer right border paints at [width, width+1] and gets
       clipped at the margin box — pull the box in by 1px so its right frame
       survives the PDF. */
    .print-area .evaluation-basis {
        width: calc(100% - 1px);
        font-size: 10px !important;
    }
</style>
@endsection
