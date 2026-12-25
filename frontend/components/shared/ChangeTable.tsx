import DataTable from '@/components/ui/DataTable';
import type { IslemKaydi } from '@/lib/logs-api';

/** İşlem kaydındaki değişen alanlar: güncellemede önceki ve yeni değer, ekleme ve silmede kaydın içeriği. */
export default function ChangeTable({ changes }: { changes: IslemKaydi['changes'] }) {
    if (!changes?.length) return null;
    const oncekiVar = changes.some((d) => d.once !== undefined);
    const hucre = (metin: string | undefined, renk: string) => (
        <span className={`block whitespace-pre-wrap break-words text-left ${renk}`}>{metin ?? '-'}</span>
    );
    return (
        <DataTable
            rowKey={(d) => `${d.alan}-${d.once ?? ''}-${d.sonra}`}
            data={changes}
            paginated={changes.length > 10}
            itemsPerPage={10}
            itemUnit="alan"
            columns={[
                { key: 'alan', header: 'Alan', width: oncekiVar ? '42%' : '30%', align: 'left', render: (d) => <span className="font-semibold text-slate-600">{d.alan}</span> },
                ...(oncekiVar ? [{ key: 'once', header: 'Önceki', width: '29%', align: 'left' as const, sortable: false, render: (d: IslemKaydi['changes'][number]) => hucre(d.once, 'text-slate-500') }] : []),
                { key: 'sonra', header: oncekiVar ? 'Yeni' : 'Değer', align: 'left', sortable: false, render: (d) => hucre(d.sonra, 'text-slate-900 font-medium') },
            ]}
        />
    );
}
