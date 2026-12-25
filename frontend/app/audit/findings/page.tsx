'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import CreateFindingModal from '@/components/audit/CreateFindingModal';
import FindingsTable from '@/components/audit/FindingsTable';
import FindingDetailModal from '@/components/modals/FindingDetailModal';
import PageTabs from '@/components/shared/PageTabs';
import LoadingState from '@/components/ui/LoadingState';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { RISK_DUZEYLERI, secenekler } from '@/lib/alanlar';
import { auditApi, Finding } from '@/lib/audit-api';
import { formatDate } from '@/lib/format-utils';
import { getUserErrorMessage } from '@/lib/error-utils';
import type { FilterOption } from '@/lib/filter-utils';
import { BULGU, BULGU_DURUM_SECENEKLERI, ONAY_BEKLEYEN, SONUCLANMIS, TAKIPTEKI } from '@/lib/finding-status';


function FindingsPageInner() {
    const { user, yetkili } = useAuth();
    const { showToast } = useToast();
    const searchParams = useSearchParams();
    const linkedId = searchParams.get('id');
    const linkedStatus = searchParams.get('status');
    const linkedRisk = searchParams.get('risk');
    const linkedYil = searchParams.get('yil');

    // Süzgeç seçenekleri sunucudan gelen özetten dolar
    const [ozet, setOzet] = useState<{ durum: Record<string, number>; risk: Record<string, number>; denetimler: FilterOption[]; mufettisler: FilterOption[]; birimler: string[]; yillar: string[] } | null>(null);
    const liste = useSunucuListesi(
        async ({ suzgec, ara, ...i }): Promise<{ items: Finding[]; total: number }> => {
            const sonuc = await auditApi.getFindings({ ...i, search: ara, status: suzgec.durum.join(','), risk: suzgec.riskSeviyesi.join(','), denetim: suzgec.denetim.join(','), mufettis: suzgec.mufettis.join(','), birim: suzgec.birim.join(','), yil: suzgec.yil.join(','), ozet: 1 });
            setOzet(sonuc.ozet);
            return sonuc;
        },
        {
            ara: ['bulguNo', 'baslik', 'aciklama', 'birim'], sira: { sutun: 'created_at', yon: 'desc' }, sayfaBoyu: 10, hata: 'Bulgular okunamadı.',
            suzgec: {
                denetim: { secenekler: ozet?.denetimler ?? [] },
                riskSeviyesi: { secenekler: secenekler(RISK_DUZEYLERI), acilis: linkedRisk?.split(',') },
                durum: { secenekler: BULGU_DURUM_SECENEKLERI, acilis: linkedStatus?.split(',') },
                mufettis: { secenekler: ozet?.mufettisler ?? [] },
                birim: { secenekler: secenekler(ozet?.birimler ?? []), acilis: searchParams.get('birim')?.split(',') },
                yil: { secenekler: secenekler(ozet?.yillar ?? []), acilis: linkedYil?.split(',') },
            },
        },
    );
    const { suz, yenile } = liste;
    const [aciliyor, setAciliyor] = useState(false);

    // Modal durumları
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [selectedFinding, setSelectedFinding] = useState<Finding | null>(null);
    const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

    useEffect(() => {
        if (linkedStatus) suz('durum', linkedStatus.split(','));
        if (linkedRisk) suz('riskSeviyesi', linkedRisk.split(','));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [linkedStatus, linkedRisk]);

    // Bağlantıyla gelinen bulgu bir kez açılır; liste tazelenince yeniden açılmaz
    const acilan = useRef<string | null>(null);
    useEffect(() => {
        if (!linkedId || acilan.current === linkedId) return;
        acilan.current = linkedId;
        auditApi.getFinding(linkedId)
            .then(bulgu => { setSelectedFinding(bulgu); setIsDetailModalOpen(true); })
            .catch(e => showToast(getUserErrorMessage(e, 'Bulgu açılamadı.'), 'error'));
    }, [linkedId, showToast]);

    const handleView = async (finding: Finding) => {
        try {
            setAciliyor(true);
            const fullFinding = await auditApi.getFinding(String(finding.id));
            setSelectedFinding(fullFinding || finding);
        } catch (e) {
            setSelectedFinding(finding);
        } finally {
            setAciliyor(false);
            setIsDetailModalOpen(true);
        }
    };

    const handleEditFinding = (finding: Finding) => {
        setSelectedFinding(finding);
        setIsCreateModalOpen(true);
    };

    const canCreate = yetkili('AUDIT:CREATE');

    const disaAktar = async () => {
        try {
            const { items } = await liste.tumunuOku();
            auditApi.exportToExcel(items.map(f => ({
                    'Bulgu No': f.code, 'Bulgu Başlığı': f.title, Denetim: f.audit?.title ?? '', Birim: f.department ?? '', Risk: f.riskLevel, Durum: f.status,
                    'Termin Tarihi': f.dueDate ? formatDate(f.dueDate) : '', 'Sorumlu Müfettiş': (f.assignedUser as any)?.displayName ?? '',
            })), 'Bulgular');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Liste indirilemedi.'), 'error');
        }
    };

    const riskKarti = (risk: 'Kritik' | 'Yüksek' | 'Orta') => <StatCard title={risk} value={ozet?.risk[risk] ?? 0} risk={risk} {...liste.kart('riskSeviyesi', [risk])} />;
    const durumKarti = (title: string, durumlar: string[], tone: 'neutral' | 'warning' | 'info' | 'success') => (
        <StatCard title={title} value={durumlar.reduce((t, d) => t + (ozet?.durum[d] ?? 0), 0)} tone={tone} {...liste.kart('durum', durumlar)} />
    );

    if (!user) return null;

    return (
        <>
            <PageTabs sekmeler="bulgular" />

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3 mb-6">
                <StatCard
                    title="Toplam" value={Object.values(ozet?.risk ?? {}).reduce((t, n) => t + n, 0)}
                    active={!liste.suzgec.riskSeviyesi.length && !liste.suzgec.durum.length} onClick={() => { suz('riskSeviyesi', []); suz('durum', []); }}
                />
                {riskKarti('Kritik')}
                {riskKarti('Yüksek')}
                {riskKarti('Orta')}
                {durumKarti('Taslak', [BULGU.TASLAK], 'neutral')}
                {durumKarti('Onay Bekleyen', ONAY_BEKLEYEN, 'warning')}
                {durumKarti('Takipte', TAKIPTEKI, 'info')}
                {durumKarti('Sonuçlanan', SONUCLANMIS, 'success')}
            </div>

            <PageToolbar
                cubuk={liste.cubuk}
                showAddButton={canCreate}
                onAddClick={() => {
                    setSelectedFinding(null);
                    setIsCreateModalOpen(true);
                }}
                addButtonText="Yeni Bulgu"
                showExportButton={true}
                onExportClick={disaAktar}
            />

            <FindingsTable findings={liste.veri?.items ?? []} onView={handleView} onEdit={handleEditFinding} {...liste.tablo} loading={liste.tablo.loading || aciliyor} totalItems={liste.veri?.total ?? 0} />

            <CreateFindingModal
                isOpen={isCreateModalOpen}
                onClose={() => {
                    setIsCreateModalOpen(false);
                    setSelectedFinding(null);
                }}
                onSuccess={yenile}
                editFindingId={selectedFinding?.id}
                initialFinding={selectedFinding}
            />
            <FindingDetailModal
                isOpen={isDetailModalOpen}
                onClose={() => setIsDetailModalOpen(false)}
                finding={selectedFinding}
                onDegisti={yenile}
                onEdit={(f) => { setIsDetailModalOpen(false); handleEditFinding(f); }}
            />
        </>
    );
}

export default function FindingsPage() {
    return (
        <Suspense fallback={<LoadingState message="Bulgular yükleniyor..." />}>
            <FindingsPageInner />
        </Suspense>
    );
}
