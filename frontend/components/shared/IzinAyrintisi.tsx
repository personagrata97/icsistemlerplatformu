import type { ReactNode } from 'react';
import DateDisplay from '@/components/ui/DateDisplay';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import WorkflowStepper from '@/components/ui/WorkflowStepper';
import { formatDate, formatDateTime } from '@/lib/format-utils';
import { IZIN, izinBekliyor, type Izin, type IzindekiIs } from '@/lib/izin-api';

const kimNeZaman = (ad: string | null | undefined, tarih: string | null | undefined) => [ad, tarih && formatDateTime(tarih)].filter(Boolean).join(', ') || null;
const donem = (ilk: string, son: string) => (ilk === son ? formatDate(ilk) : `${formatDate(ilk)} - ${formatDate(son)}`);

/** Talebin geldiği aşama. Yöneticinin doğrudan girdiği izin, kaydedildiği anda onaylıdır. */
function asamalar(izin: Izin, sahibi: string, onaylayanlar: string[]) {
    const karar = kimNeZaman(izin.kararVeren, izin.kararTarihi), dogrudan = !!izin.kararTarihi && izin.kararTarihi <= izin.created_at;
    if (dogrudan && izin.status === IZIN.ONAYLI) return { adimlar: [{ label: 'Yönetici Kaydetti', alt: karar }, { label: 'Onaylandı' }], sira: 1 };
    const talep = { label: 'Talep Edildi', alt: kimNeZaman(sahibi, izin.created_at) };
    if (izinBekliyor(izin.status)) return { adimlar: [talep, { label: 'Yönetici Onayında', alt: onaylayanlar.join(' ya da ') || null }, { label: 'Onaylandı' }], sira: 1 };
    const geriCekti = izin.status === IZIN.IPTAL && (!izin.kararVeren || izin.kararVeren === sahibi);
    const son = izin.status === IZIN.ONAYLI ? 'Onaylandı' : izin.status === IZIN.RET ? 'Reddedildi' : geriCekti ? 'Vazgeçildi' : 'İptal Edildi';
    return { adimlar: [talep, ...(geriCekti ? [] : [{ label: 'Yönetici Onayı' }]), { label: son, alt: karar, olumsuz: izin.status !== IZIN.ONAYLI }], sira: geriCekti ? 1 : 2 };
}

/** İzin talebinin aşamaları ve bilgileri. Talep eden de yönetici de aynı görünümü açar. */
export default function IzinAyrintisi({ izin, sahibi, onaylayanlar }: { izin: Izin; sahibi: string; onaylayanlar: string[] }) {
    const { adimlar, sira } = asamalar(izin, sahibi, onaylayanlar);
    return (
        <>
            <WorkflowStepper steps={adimlar} currentIndex={sira} />
            <DetailMetaGrid items={[
                { label: 'İzin Türü', value: izin.type },
                { label: 'Tarih', value: <DateDisplay value={izin.startDate} endDate={izin.endDate} className="text-xs" /> },
                { label: 'Süre', value: izin.workdays === undefined ? '-' : `${izin.workdays} iş günü` },
                { label: 'Vekil', value: izin.proxyUser?.displayName ?? 'Vekil yok' },
                ...(izin.description ? [{ label: 'Açıklama', value: <span className="whitespace-pre-wrap">{izin.description}</span>, colSpan: 2 as const }] : []),
                ...(izin.managerNote ? [{ label: 'Yönetici Notu', value: <span className="whitespace-pre-wrap">{izin.managerNote}</span>, colSpan: 2 as const }] : []),
            ]} />
        </>
    );
}

/** İzin tarihleriyle çakışan kayıtlar */
export function IzinListesi({ baslik, bos, children }: { baslik: string; bos: string | null; children?: ReactNode }) {
    return (
        <div>
            <p className="text-xs font-semibold text-slate-700">{baslik}</p>
            {bos ? <p className="mt-1 text-xs text-slate-500">{bos}</p> : <ul className="mt-1.5 divide-y divide-slate-100 rounded-lg border border-slate-200">{children}</ul>}
        </div>
    );
}
export const IzinSatiri = ({ ad, ilk, son, ek }: { ad: string; ilk: string; son: string; ek?: string }) => (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-3 py-2 text-xs">
        <span className="min-w-0 font-medium text-slate-800 [overflow-wrap:anywhere]">{ad}{ek && <span className="font-normal text-slate-500"> ({ek})</span>}</span>
        <span className="shrink-0 tabular-nums text-slate-500">{donem(ilk, son)}</span>
    </li>
);
export const isSatirlari = (isler: IzindekiIs[]) => isler.map((i, n) => <IzinSatiri key={n} ad={i.ad} ilk={i.ilk} son={i.son} ek={i.tur === 'EGITIM' ? 'eğitim' : undefined} />);
