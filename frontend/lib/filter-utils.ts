export interface FilterOption {
    value: string;
    label: string;
}

/**
 * Tablodaki canlı veriden benzersiz filtre seçeneklerini otomatik üretir ve
 * varsa temel (seed) seçeneklerle tekilleştirerek birleştirir.
 * Böylece tabloda görünen hiçbir durum/tür/yöntem değeri filtrede eksik kalmaz.
 */
export function buildFilterOptions<T>(
    data: T[] | null | undefined,
    accessor: keyof T | ((item: T) => unknown),
    baseOptions: FilterOption[] = [],
    labelMap?: Record<string, string>,
): FilterOption[] {
    const optionMap = new Map<string, FilterOption>();

    for (const opt of baseOptions) {
        if (opt && opt.value !== undefined && opt.value !== null && String(opt.value).trim() !== '') {
            optionMap.set(String(opt.value), { value: String(opt.value), label: opt.label });
        }
    }

    const discovered: string[] = [];
    const rows = Array.isArray(data) ? data : [];

    for (const item of rows) {
        if (!item) continue;
        const raw = typeof accessor === 'function' ? accessor(item) : (item as any)[accessor];
        const values = Array.isArray(raw) ? raw : [raw];

        for (const v of values) {
            if (v === null || v === undefined) continue;
            const strVal =
                typeof v === 'object' && v !== null && 'value' in (v as any)
                    ? String((v as any).value ?? '').trim()
                    : String(v).trim();
            if (!strVal) continue;
            if (!optionMap.has(strVal)) {
                discovered.push(strVal);
                optionMap.set(strVal, {
                    value: strVal,
                    label: labelMap?.[strVal] || strVal,
                });
            }
        }
    }

    // Temel seçeneklerin sırasını koru, canlı veriden yeni keşfedilenleri Türkçe alfabetik ekle
    const baseKeys = new Set(baseOptions.map((o) => String(o.value)));
    const orderedBase = baseOptions
        .filter((o) => optionMap.has(String(o.value)))
        .map((o) => optionMap.get(String(o.value))!);

    const uniqueDiscovered = Array.from(new Set(discovered))
        .filter((k) => !baseKeys.has(k))
        .sort((a, b) => (labelMap?.[a] || a).localeCompare(labelMap?.[b] || b, 'tr'));

    return [
        ...orderedBase,
        ...uniqueDiscovered.map((k) => optionMap.get(k)!),
    ];
}
