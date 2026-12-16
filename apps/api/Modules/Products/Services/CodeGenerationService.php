<?php

namespace Modules\Products\Services;

use Illuminate\Support\Collection;
use Illuminate\Support\Str;

class CodeGenerationService
{
    /**
     * Generate the next sequential entity-scoped code, e.g. PRD-26-001.
     *
     * @param  class-string  $modelClass  Soft-delete aware model with `code` and `entity_id` columns
     */
    public function next(string $prefix, string $modelClass, ?string $entityId): string
    {
        $needle = $prefix.'-'.date('y').'-';
        $taken = $this->takenCodes($modelClass, $entityId, 'code', $needle);

        $sequence = 1;
        do {
            $code = $needle.str_pad((string) $sequence, 3, '0', STR_PAD_LEFT);
            $sequence++;
        } while (isset($taken[$code]));

        return $code;
    }

    /**
     * Generate the next sequential campus-aware code, e.g. PC-CEN-202606-0001.
     * The campus segment is the uppercased first 3 characters of the campus and
     * is omitted when the campus is blank, e.g. PC-202606-0001.
     *
     * @param  class-string  $modelClass  Soft-delete aware model with `code` and `entity_id` columns
     */
    public function nextWithCampus(string $prefix, string $modelClass, ?string $entityId, ?string $campus, ?\DateTimeInterface $date = null): string
    {
        $prefix = Str::upper($prefix);
        $campus = $campus === null ? '' : trim($campus);
        $campusSegment = $campus !== '' ? Str::upper(Str::substr($campus, 0, 3)) : null;
        $dateSegment = ($date ?? now())->format('Ym');

        $parts = [$prefix];
        if ($campusSegment !== null) {
            $parts[] = $campusSegment;
        }
        $parts[] = $dateSegment;
        $needle = implode('-', $parts).'-';

        $taken = $this->takenCodes($modelClass, $entityId, 'code', $needle);

        $sequence = 1;
        do {
            $code = $needle.str_pad((string) $sequence, 4, '0', STR_PAD_LEFT);
            $sequence++;
        } while (isset($taken[$code]));

        return $code;
    }

    /**
     * Derive a collision-free short code from a label, e.g. "Main Campus" -> "MAIN CAMP".
     * Suffixes "-2", "-3"… are appended when the label is already taken in the entity,
     * because a unique index rejects a bare label-derived duplicate.
     *
     * @param  class-string  $modelClass  Soft-delete aware model with `short_code` and `entity_id` columns
     */
    public function nextShortCode(string $base, string $modelClass, ?string $entityId): string
    {
        $seed = Str::upper(Str::substr($base, 0, 10));
        $taken = $this->takenCodes($modelClass, $entityId, 'short_code', $seed);

        $sequence = 1;
        do {
            $shortCode = $sequence === 1 ? $seed : $seed.'-'.$sequence;
            $sequence++;
        } while (isset($taken[$shortCode]));

        return $shortCode;
    }

    /**
     * All existing entity-scoped values of the column that share the prefix,
     * keyed by value — one query instead of one EXISTS per candidate code.
     *
     * @param  class-string  $modelClass
     * @return Collection<string, string>
     */
    private function takenCodes(string $modelClass, ?string $entityId, string $column, string $needle): Collection
    {
        return $modelClass::withTrashed()
            ->where('entity_id', $entityId)
            ->where($column, 'like', $needle.'%')
            ->pluck($column)
            ->flip();
    }
}
