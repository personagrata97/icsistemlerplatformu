import React from 'react';
import Alert from '@/components/ui/Alert';
import CodeBadge from '@/components/ui/CodeBadge';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import KayitBaglantisi from '@/components/ui/KayitBaglantisi';
import MoneyText from '@/components/ui/MoneyText';
import StructuredText from '@/components/ui/StructuredText';
import type { Finding } from '@/lib/audit-api';
import { formatDate, formatDateTime } from '@/lib/format-utils';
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

/** Bulgunun künyesi. Bulgu penceresi ve bulgu sayfası aynı bilgileri aynı sırayla gösterir. */
export function BulguKunyesi({ bulgu }: { bulgu: Finding }) {
    const { audit, auditTest, oncekiBulgu } = bulgu;
    const nitelikler = [bulgu.isRecurring && 'Tekrar eden bulgu', bulgu.regulatoryRisk && 'İdari yaptırım riski', bulgu.resolvedDuringAudit && 'Denetimde giderildi'].filter(Boolean).join(', ');
    const onceki = oncekiBulgu
        ? (oncekiBulgu.acilir ? <KayitBaglantisi href={`/audit/findings/${oncekiBulgu.id}`} kod={oncekiBulgu.code} ad={oncekiBulgu.title} /> : <><CodeBadge code={oncekiBulgu.code} size="sm" />{oncekiBulgu.title}</>)
        : bulgu.recurringNote;
    return (
        <DetailMetaGrid
            columns={4}
            items={[
                ...(audit ? [{ label: 'Denetim', colSpan: 2 as const, value: <KayitBaglantisi href={`/audit/audits/${audit.id}`} kod={audit.auditCode} ad={audit.title} /> }] : []),
                { label: 'Sorumlu Birim', value: bulgu.department },
                { label: 'Sorumlu Müfettiş', value: bulgu.assignedUser?.displayName },
                { label: 'Termin Tarihi', value: bulgu.dueDate && formatDate(bulgu.dueDate) },
                { label: 'Çözüm Kategorisi', value: bulgu.solutionCategory },
                { label: 'Kategori', value: bulgu.category },
                { label: 'Tahmini Mali Etki', value: bulgu.financialImpact ? <MoneyText value={Number(bulgu.financialImpact)} /> : null },
                ...(bulgu.notificationDate ? [{ label: 'Tebliğ Tarihi', value: formatDateTime(bulgu.notificationDate) }] : []),
                ...(bulgu.yanitSonTarihi && bulgu.status === BULGU.TEBLIG_EDILDI ? [{ label: 'Yanıt Son Tarihi', value: formatDate(bulgu.yanitSonTarihi) }] : []),
                ...(nitelikler ? [{ label: 'Nitelikler', value: nitelikler }] : []),
                ...(bulgu.tags?.length ? [{ label: 'Etiketler', value: bulgu.tags.join(', ') }] : []),
                ...(bulgu.isRecurring && onceki ? [{ label: 'Önceki Bulgu', colSpan: 2 as const, value: onceki }] : []),
                ...(auditTest ? [{ label: 'Test Adımı', colSpan: 2 as const, value: <KayitBaglantisi href={`/audit/audits/${bulgu.auditId}?tab=audit_program&adim=${auditTest.id}`} ad={auditTest.title} /> }] : []),
            ]}
        />
    );
}

/** Bulgunun metin bölümleri. Yazılmamış bölüm gizlenmez, eksik olduğu görülür. */
export default function BulguIcerigi({ bulgu }: { bulgu: Finding }) {
    const bolum = (ad: string, metin?: string | null, genis = false) => (
        <section className={`min-w-0 space-y-2 ${genis ? 'md:col-span-2' : 'border-t border-slate-200 pt-4'}`}>
            <h4 className="text-sm font-bold text-slate-900">{ad}</h4>
            <StructuredText text={metin} emptyText="Yazılmadı" />
        </section>
    );
    return (
        <div className="grid grid-cols-1 gap-x-8 gap-y-5 md:grid-cols-2">
            {bolum('Tespit', bulgu.description, true)}
            {bolum('Dayanak', bulgu.criteria)}
            {bolum('Kök Neden', bulgu.rootCause)}
            {bolum('Etki', bulgu.effect)}
            {bolum('Öneri', bulgu.recommendation)}
        </div>
    );
}
