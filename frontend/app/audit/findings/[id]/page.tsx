'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { AlertCircle, ExternalLink, FileCheck, FileText, History, MessageSquare, Sparkles } from 'lucide-react';
import CreateFindingModal from '@/components/audit/CreateFindingModal';
import BulguAnalizi from '@/components/audit/finding/BulguAnalizi';
import BulguBirimSekmesi from '@/components/audit/finding/BulguBirimSekmesi';
import BulguIcerigi, { BulguOnayNotlari } from '@/components/audit/finding/BulguIcerigi';
import BulguIslemleri from '@/components/audit/finding/BulguIslemleri';
import FindingEvidenceTab from '@/components/audit/finding/FindingEvidenceTab';
import HistoryTimeline from '@/components/shared/HistoryTimeline';
import { BackButton } from '@/components/ui/BackButton';
import Button from '@/components/ui/Button';
import CodeBadge from '@/components/ui/CodeBadge';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import PageHeader from '@/components/ui/PageHeader';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import WorkflowStepper from '@/components/ui/WorkflowStepper';
import { useToast } from '@/components/Toast';
import useUrlTab from '@/hooks/useUrlTab';
import { auditApi } from '@/lib/audit-api';
import { formatDate } from '@/lib/audit-utils';
import { getUserErrorMessage } from '@/lib/error-utils';
import { bulguAdimlari, bulguDuzenlenebilir } from '@/lib/finding-status';

const BASLIK = <PageHeader title="Bulgu Detayı" subtitle="Bulgunun içeriği, birimin yanıtı, kanıtlar ve geçmiş" />;

export default function FindingDetailPage() {
    const { id } = useParams<{ id: string }>();
    const donus = useSearchParams().get('from') || '/audit/findings';
    const { showToast } = useToast();
    const [bulgu, setBulgu] = useState<any>(null);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [sekme, setSekme] = useUrlTab(['details', 'conciliation', 'evidences', 'history'] as const, 'details');
    const [analizAcik, setAnalizAcik] = useState(false);
    const [duzenlenen, setDuzenlenen] = useState<any>(null);

    const yukle = useCallback(async () => {
        try {
            setBulgu(await auditApi.getFinding(id));
        } catch (e) {
            setBulgu(null);
            showToast(getUserErrorMessage(e, 'Bulgu okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [id, showToast]);

    useEffect(() => { yukle(); }, [yukle]);

    if (yukleniyor) return <div className="space-y-6">{BASLIK}<LoadingState message="Bulgu yükleniyor..." /></div>;
    if (!bulgu) {
        return (
            <div className="space-y-6">
                {BASLIK}
                <EmptyState icon={AlertCircle} title="Bulgu bulunamadı" description="Kayıt silinmiş olabilir ya da görüntüleme yetkiniz yoktur." />
                <BackButton href={donus} label="Bulgulara Dön" />
            </div>
        );
    }

    const { adimlar, sira } = bulguAdimlari(bulgu);
    const denetim = bulgu.audit;

    return (
        <div className="space-y-6">
            {BASLIK}

            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-6">
                <WorkflowStepper variant="line" steps={adimlar} currentIndex={sira} />

                <div className="flex flex-wrap justify-between items-start gap-4 pt-5 border-t border-slate-100">
                    <div className="min-w-0 flex-1 basis-80 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <BackButton href={donus} label="Bulgulara Dön" />
                            {bulgu.code && <CodeBadge code={bulgu.code} />}
                            <StatusBadge value={bulgu.risk} type="risk" />
                            <StatusBadge value={bulgu.status} />
                        </div>
                        <h2 className="text-xl font-bold text-slate-900">{bulgu.title}</h2>
                        {denetim && (
                            <Link href={`/audit/audits/${denetim.id}`} className="text-sm text-primary hover:underline inline-flex items-center gap-1">
                                <ExternalLink size={12} /> {denetim.title} ({denetim.auditCode})
                            </Link>
                        )}
                    </div>
                    <BulguIslemleri bulgu={bulgu} onDegisti={yukle} onDuzenle={() => setDuzenlenen(bulgu)} />
                </div>

                <SegmentedTabs
                    tabs={[
                        { id: 'details', label: 'Detaylar', icon: FileText },
                        { id: 'conciliation', label: 'Mutabakat ve Yanıt', icon: MessageSquare },
                        { id: 'evidences', label: 'Kanıtlar ve Mevzuat', icon: FileCheck },
                        { id: 'history', label: 'Geçmiş', icon: History },
                    ]}
                    activeTab={sekme}
                    onChange={(s) => setSekme(s as typeof sekme)}
                />

                {sekme === 'details' && (
                    <div className="space-y-5">
                        <BulguOnayNotlari bulgu={bulgu} />
                        <DetailMetaGrid
                            columns={4}
                            items={[
                                { label: 'Sorumlu Birim', value: bulgu.department },
                                { label: 'Sorumlu Müfettiş', value: bulgu.assignedUser?.displayName },
                                { label: 'Kategori', value: bulgu.category },
                                { label: 'Çözüm Kategorisi', value: bulgu.solutionCategory },
                                { label: 'Termin Tarihi', value: bulgu.dueDate && formatDate(bulgu.dueDate) },
                                { label: 'Tebliğ Tarihi', value: bulgu.notificationDate && formatDate(bulgu.notificationDate) },
                                ...(bulgu.auditTest ? [{
                                    label: 'Test Adımı',
                                    value: <Link href={`/audit/audits/${bulgu.auditId}?tab=audit_program&adim=${bulgu.auditTest.id}`} className="text-primary hover:underline">{bulgu.auditTest.title}</Link>,
                                }] : []),
                            ]}
                        />
                        <BulguIcerigi bulgu={bulgu} />
                        <div className="flex justify-end">
                            <Button variant="secondary" size="sm" leftIcon={<Sparkles size={14} />} onClick={() => setAnalizAcik(true)}>Mevzuat ve Risk Analizi</Button>
                        </div>
                    </div>
                )}
                {sekme === 'conciliation' && <BulguBirimSekmesi bulgu={bulgu} denetim={denetim} onDegisti={yukle} />}
                {sekme === 'evidences' && <FindingEvidenceTab findingId={id} />}
                {sekme === 'history' && <HistoryTimeline logs={bulgu.history} emptyMessage="Bu bulguda henüz bir işlem yapılmamış." />}
            </div>

            {analizAcik && (
                <BulguAnalizi
                    bulgu={bulgu} denetimTuru={denetim?.type} onClose={() => setAnalizAcik(false)}
                    onUygula={bulguDuzenlenebilir(bulgu) ? (oneri) => { setAnalizAcik(false); setDuzenlenen({ ...bulgu, ...oneri }); } : undefined}
                />
            )}
            <CreateFindingModal
                isOpen={!!duzenlenen} onClose={() => setDuzenlenen(null)} onSuccess={yukle}
                editFindingId={duzenlenen?.id} initialFinding={duzenlenen}
            />
        </div>
    );
}
