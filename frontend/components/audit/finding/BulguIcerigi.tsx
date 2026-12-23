import React from 'react';
import { Activity, AlertCircle, AlertTriangle, CheckCircle } from 'lucide-react';
import Alert from '@/components/ui/Alert';
import StructuredText from '@/components/ui/StructuredText';
import MoneyText from '@/components/ui/MoneyText';
import type { Finding } from '@/lib/audit-api';
import { BULGU } from '@/lib/finding-status';

/** Gözetim ve müdür aşamasında yazılan notlar */
export function BulguOnayNotlari({ bulgu }: { bulgu: Finding }) {
    const notlar = [
        bulgu.supervisorNote && ['Gözetim notu', bulgu.supervisorNote],
        bulgu.managerNote && ['Müdür notu', bulgu.managerNote],
        bulgu.status === BULGU.SILME_ONAYINDA && bulgu.deletionReason && ['Silme gerekçesi', bulgu.deletionReason],
        bulgu.closingRemarks && ['Kapanış notu', bulgu.closingRemarks],
    ].filter(Boolean) as string[][];
    if (!notlar.length) return null;
    return (
        <Alert
            size="sm"
            variant={bulgu.status === BULGU.REVIZYON ? 'warning' : 'info'}
            title={bulgu.status === BULGU.REVIZYON ? 'Revizyon istendi' : 'Değerlendirme notları'}
            description={notlar.map(([ad, metin]) => <p key={ad} className="whitespace-pre-line"><b>{ad}:</b> {metin}</p>)}
        />
    );
}

/** Bulgunun metin bölümleri; bulgu penceresi ve bulgu sayfası aynı görünümü kullanır. */
export default function BulguIcerigi({ bulgu }: { bulgu: Finding }) {
    const bolumler = [
        { ad: 'Kriter', metin: bulgu.criteria, Ikon: Activity, kutu: 'bg-slate-50/50 border-slate-200/60', renk: 'text-slate-800 border-slate-100' },
        { ad: 'Kök Neden', metin: bulgu.rootCause, Ikon: AlertTriangle, kutu: 'bg-amber-50/45 border-amber-200/60', renk: 'text-amber-900 border-amber-200/50' },
        { ad: 'Etki', metin: bulgu.effect, Ikon: AlertTriangle, kutu: 'bg-rose-50/45 border-rose-200/60', renk: 'text-rose-900 border-rose-200/50' },
        { ad: 'Müfettiş Önerisi', metin: bulgu.recommendation, Ikon: CheckCircle, kutu: 'bg-primary/5 border-primary/20', renk: 'text-primary border-primary/15' },
    ].filter(b => b.metin);
    const ekler = [
        bulgu.isRecurring && 'Tekrarlayan bulgu',
        bulgu.regulatoryRisk && 'İdari yaptırım riski',
        bulgu.resolvedDuringAudit && 'Denetim esnasında giderildi',
        ...(bulgu.tags ?? []),
    ].filter(Boolean) as string[];

    return (
        <div className="space-y-4">
            {(ekler.length > 0 || !!bulgu.financialImpact) && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    {ekler.map(e => <span key={e} className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-semibold text-slate-700">{e}</span>)}
                    {!!bulgu.financialImpact && <span>Tahmini finansal etki: <b><MoneyText value={Number(bulgu.financialImpact)} /></b></span>}
                </div>
            )}
            <div className="bg-slate-50/70 rounded-xl border border-slate-200/80 p-5 min-w-0">
                <h4 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-3 pb-2 border-b border-slate-200/70">
                    <AlertCircle size={16} className="text-slate-500" /> Mevcut Durum
                </h4>
                <StructuredText text={bulgu.description} emptyText="Açıklama girilmemiş." />
            </div>
            {bolumler.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {bolumler.map(({ ad, metin, Ikon, kutu, renk }) => (
                        <div key={ad} className={`rounded-xl border p-5 min-w-0 ${kutu}`}>
                            <h4 className={`flex items-center gap-2 text-sm font-bold mb-3 pb-2 border-b ${renk}`}><Ikon size={16} /> {ad}</h4>
                            <StructuredText text={metin} />
                        </div>
                    ))}
                </div>
            )}
            {bulgu.recurringNote && <p className="text-xs text-slate-500">{bulgu.recurringNote}</p>}
        </div>
    );
}
