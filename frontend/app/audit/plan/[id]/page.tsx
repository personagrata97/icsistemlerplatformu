'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, CalendarRange, ClipboardList, Download, FileUp, GitCompare, History, ListPlus, Plus } from 'lucide-react';
import CreateAuditModal from '@/components/audit/CreateAuditModal';
import { useKayitBasligi } from '@/context/PageTitleContext';
import PlanaDenetimEkle from '@/components/audit/plan/PlanaDenetimEkle';
import PlanFarklari from '@/components/audit/plan/PlanFarklari';
import PlanIslemleri from '@/components/audit/plan/PlanIslemleri';
import PlanPenceresi from '@/components/audit/plan/PlanPenceresi';
import PlanSatiriPenceresi from '@/components/audit/plan/PlanSatiriPenceresi';
import ConfirmModal from '@/components/ConfirmModal';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import EmptyState from '@/components/ui/EmptyState';
import { FileChip } from '@/components/ui/FileChip';
import { FileUpload } from '@/components/ui/FileUpload';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import PageToolbar from '@/components/ui/PageToolbar';
import ProgressBar from '@/components/ui/ProgressBar';
import SectionCard from '@/components/ui/SectionCard';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import ZamanCizelgesi, { type CizelgeTonu } from '@/components/ui/ZamanCizelgesi';
import { useToast } from '@/components/Toast';
import useListe from '@/hooks/useListe';
import useUrlTab from '@/hooks/useUrlTab';
import { auditApi } from '@/lib/audit-api';
import { DENETIM } from '@/lib/denetim-durumu';
import { PLAN, PLAN_TURU, planApi, type PlanDetayi, type PlanDisiDenetim, type PlanSatiri, satirDonemi } from '@/lib/denetim-plani';
import { dosyaIndir } from '@/lib/dosya-indir';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate, kimNeZaman } from '@/lib/format-utils';
import { belgeIndir } from '@/lib/belgeler';

const SEKMELER = ['denetimler', 'takvim', 'plan-disi', 'surumler'] as const;
type Sekme = typeof SEKMELER[number];
const gunSayisi = (n: number) => `${n.toLocaleString('tr-TR')} iş günü`;
const satirDurumu = (s: PlanSatiri) => s.audit?.status ?? 'Açılmadı';

const ton = (s: PlanSatiri): CizelgeTonu => {
    const durum = s.audit?.status;
    if (durum === DENETIM.TAMAMLANDI) return 'tamam';
    if (durum === DENETIM.IPTAL) return 'pasif';
    if (s.endDate && new Date(s.endDate) < new Date()) return 'gecikme';
    return durum && durum !== DENETIM.TASLAK && durum !== DENETIM.PLANLANDI ? 'suruyor' : 'plan';
};

export default function PlanSayfasi() {
    const { id } = useParams<{ id: string }>();
    const router = useRouter();
    const { showToast } = useToast();
    const [plan, setPlan] = useState<PlanDetayi | null>(null);
    const [hata, setHata] = useState('');
    const [sekme, setSekme] = useUrlTab<Sekme>(SEKMELER, 'denetimler');
    const [duzenleAcik, setDuzenleAcik] = useState(false);
    const [ekleAcik, setEkleAcik] = useState(false);
    const [satir, setSatir] = useState<PlanSatiri | null>(null);
    const [cikarilan, setCikarilan] = useState<PlanSatiri | null>(null);
    const [acilan, setAcilan] = useState<PlanSatiri | null>(null);
    const [belgeAcik, setBelgeAcik] = useState(false);
    const [dosya, setDosya] = useState<File | null>(null);
    const [bekliyor, setBekliyor] = useState(false);

    const yukle = useCallback(async () => {
        try {
            setPlan(await planApi.getir(id));
            setHata('');
        } catch (e) {
            setHata(getUserErrorMessage(e, 'Plan okunamadı.'));
        }
    }, [id]);
    useEffect(() => { yukle(); }, [yukle]);
    const acilis = useSearchParams().get('durum')?.split(',');
    const liste = useListe(plan?.satirlar ?? [], {
        ara: { denetim: s => s.title, birim: s => s.unitName },
        suzgec: { durum: { deger: satirDurumu, acilis }, riskSeviyesi: { deger: s => s.riskLevel }, denetimTuru: { deger: s => s.auditType } }, yenile: yukle,
    });
    useKayitBasligi(plan?.title, plan && `Sürüm ${plan.versionNo}`);

    if (!plan) return hata
        ? <div className="space-y-6"><EmptyState icon={AlertCircle} title="Plan açılamadı" description={hata} /></div>
        : <LoadingState message="Yükleniyor..." />;

    const yap = async (is: () => Promise<unknown>, basarili: string, olmadi: string) => {
        setBekliyor(true);
        try {
            await is();
            if (basarili) showToast(basarili, 'success');
            await yukle();
            return true;
        } catch (e) {
            showToast(getUserErrorMessage(e, olmadi), 'error');
            return false;
        } finally {
            setBekliyor(false);
        }
    };

    const yillik = plan.kind === PLAN_TURU.YILLIK;
    const onayli = plan.status === PLAN.ONAYLANDI || plan.status === PLAN.KALKTI;
    const toplamGun = plan.satirlar.reduce((t, s) => t + s.plannedDays, 0);
    const asim = plan.kapasite ? toplamGun - plan.kapasite.gun : 0;
    const etkinSekme: Sekme = (!yillik && (sekme === 'takvim' || sekme === 'plan-disi')) || (!onayli && sekme === 'plan-disi' && !plan.planDisi.length) ? 'denetimler' : sekme;
    const satirIslemiVar = plan.duzenlenebilir || plan.denetimAcilabilir || plan.satirlar.some(s => s.audit?.id);
    const satiraGit = (s: PlanSatiri) => {
        if (s.audit?.id) router.push(`/audit/audits/${s.audit.id}`);
        else if (plan.duzenlenebilir) setSatir(s);
    };

    const excel = () => auditApi.exportToExcel(plan.satirlar.map((s, i) => ({
        No: i + 1, Denetim: s.title, Birim: s.unitName, Tür: s.auditType, 'Risk Seviyesi': s.riskLevel ?? '-', Yıl: s.year, Başlangıç: formatDate(s.startDate), Bitiş: formatDate(s.endDate),
        'Planlanan Gün': s.plannedDays, Gerekçe: s.rationale ?? '-', 'Denetim No': s.audit?.auditCode ?? '-', Durum: satirDurumu(s),
    })), plan.title);
    const pdf = async () => {
        try {
            await belgeIndir.plan(plan.id);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Plan belgesi oluşturulamadı.'), 'error');
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 min-h-[40px]">
                    <StatusBadge value={plan.status} size="sm" />
                </div>
                <PlanIslemleri plan={plan} onDegisti={yukle} onDuzenle={() => setDuzenleAcik(true)} />
            </div>

            {plan.returnReason && plan.status === PLAN.TASLAK && <Alert variant="warning" title="Plan iade edildi" description={plan.returnReason} />}
            {asim > 0 && !onayli && (
                <Alert variant="warning" title="Planlanan süre denetim kaynağını aşıyor" description={`Plan ${gunSayisi(toplamGun)} gerektiriyor. Ekibin izinler düşüldükten sonra kalan süresi ${gunSayisi(plan.kapasite!.gun)}.`} />
            )}

            <DetailMetaGrid
                columns={4}
                items={[
                    { label: 'Denetim Sayısı', value: String(plan.satirlar.length) },
                    { label: 'Planlanan Süre', value: gunSayisi(toplamGun) },
                    ...(plan.kapasite ? [{ label: 'Kullanılabilir Süre', value: `${gunSayisi(plan.kapasite.gun)} (${plan.kapasite.kisi} denetçi${plan.kapasite.izin ? `, ${plan.kapasite.izin} gün izin düşüldü` : ''})` }] : []),
                    ...(onayli && yillik ? [{ label: 'Gerçekleşme', value: plan.gerceklesme.oran === null ? 'Hesaplanacak denetim yok' : <ProgressBar value={plan.gerceklesme.oran} /> }] : []),
                    { label: 'Hazırlayan', value: plan.hazirlayan },
                    ...(plan.gonderen ? [{ label: 'Onaya Gönderen', value: kimNeZaman(plan.gonderen, plan.submittedAt) }] : []),
                    ...(onayli ? [
                        { label: 'Onaylayan', value: plan.onaylayan && kimNeZaman(plan.onaylayan, plan.approvedAt) },
                        { label: 'Yönetim Kurulu Kararı', value: plan.decisionNo && `${formatDate(plan.decisionDate)} / ${plan.decisionNo}` },
                    ] : []),
                    ...(plan.dayanak ? [{ label: 'Dayandığı Çok Yıllık Plan', value: <Button variant="ghost" size="sm" onClick={() => router.push(`/audit/plan/${plan.dayanak!.id}`)}>{plan.dayanak.title}</Button> }] : []),
                    ...(plan.belge || plan.belgeYuklenebilir ? [{
                        label: 'İmzalı Plan Belgesi',
                        value: (
                            <>
                                {plan.belge && <FileChip name={plan.belge.ad} onDownload={() => yap(async () => dosyaIndir(await planApi.belge(id), plan.belge!.ad), '', 'Belge indirilemedi.')} />}
                                {plan.belgeYuklenebilir && <Button size="sm" variant="secondary" leftIcon={<FileUp size={14} />} onClick={() => setBelgeAcik(true)}>{plan.belge ? 'Değiştir' : 'Belge Yükle'}</Button>}
                            </>
                        ),
                    }] : []),
                    ...(plan.revisionReason ? [{ label: 'Revizyon Gerekçesi', value: <span className="whitespace-pre-line">{plan.revisionReason}</span>, colSpan: 2 as const }] : []),
                    ...(plan.description ? [{ label: 'Açıklama', value: <span className="whitespace-pre-line">{plan.description}</span>, colSpan: 2 as const }] : []),
                ]}
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
                <SegmentedTabs
                    tabs={[
                        { id: 'denetimler', label: 'Denetimler', icon: ClipboardList, count: plan.satirlar.length },
                        ...(yillik ? [{ id: 'takvim', label: 'Takvim', icon: CalendarRange }] : []),
                        ...(yillik && (onayli || plan.planDisi.length) ? [{ id: 'plan-disi', label: 'Plan Dışı', icon: ListPlus, count: plan.planDisi.length }] : []),
                        { id: 'surumler', label: 'Sürümler', icon: History, count: plan.surumler.length },
                    ]}
                    activeTab={etkinSekme} onChange={s => setSekme(s as Sekme)}
                />
                <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" size="sm" leftIcon={<Download size={15} />} onClick={excel}>Excel İndir</Button>
                    <Button variant="secondary" size="sm" leftIcon={<Download size={15} />} onClick={pdf}>PDF İndir</Button>
                    {plan.duzenlenebilir && <Button size="sm" leftIcon={<Plus size={15} />} onClick={() => setEkleAcik(true)}>Denetim Ekle</Button>}
                </div>
            </div>

            {etkinSekme === 'denetimler' && (<>
                <PageToolbar cubuk={liste.cubuk} />
                <DataTable<PlanSatiri>
                    columns={[
                        {
                            key: 'title', header: 'Denetim', grow: true, align: 'left',
                            render: s => <div className="text-left min-w-0"><div className="cell-title">{s.title}</div><div className="cell-subtitle">{[s.unitName, s.auditType].join(' · ')}</div></div>,
                        },
                        { key: 'riskLevel', header: 'Risk Seviyesi', type: 'risk', width: '120px' },
                        {
                            key: 'startDate', header: yillik ? 'Planlanan Tarih' : 'Denetim Yılı', width: yillik ? '200px' : '130px', sortValue: s => (yillik ? s.startDate : s.year),
                            render: s => satirDonemi(plan.kind, s) === '-' ? <span className="text-amber-700 text-xs font-medium">Tarih girilmedi</span> : <span className="cell-date">{satirDonemi(plan.kind, s)}</span>,
                        },
                        { key: 'plannedDays', header: 'Planlanan Gün', width: '130px', render: s => (s.plannedDays ? s.plannedDays.toLocaleString('tr-TR') : <span className="text-amber-700 text-xs font-medium">Girilmedi</span>) },
                        ...(yillik ? [{ key: 'audit', header: 'Durum', width: '160px', sortValue: satirDurumu, render: (s: PlanSatiri) => (s.audit ? <StatusBadge value={s.audit.status} size="sm" /> : <span className="text-xs text-slate-500">Açılmadı</span>) }] : []),
                        ...(satirIslemiVar ? [{
                            key: 'actions', render: (s: PlanSatiri) => (
                                <TableActions
                                    items={[
                                        { islem: 'incele', onClick: () => satiraGit(s), hidden: !s.audit?.id },
                                        { islem: 'denetimAc', onClick: () => setAcilan(s), hidden: !plan.denetimAcilabilir || !!s.audit },
                                        { islem: 'duzenle', onClick: () => setSatir(s), hidden: !plan.duzenlenebilir },
                                        { islem: 'cikar', onClick: () => setCikarilan(s), hidden: !plan.duzenlenebilir },
                                    ]}
                                />
                            ),
                        }] : []),
                    ]}
                    data={liste.satirlar} rowKey="id" onRowClick={satiraGit} paginated itemsPerPage={15} itemUnit="denetim"
                    emptyIcon={ClipboardList} emptyTitle="Planda denetim yok"
                    emptyDescription={plan.duzenlenebilir ? 'Denetim Ekle ile denetim evrenindeki birimleri plana alın.' : 'Bu plana denetim eklenmemiş.'}
                    {...liste.tablo}
                />
            </>)}

            {etkinSekme === 'takvim' && (
                <SectionCard title="Plan Takvimi" subtitle="Planlanan tarihlere göre denetimler" icon={<CalendarRange size={16} />}>
                    {plan.satirlar.length ? (
                            <ZamanCizelgesi
                                ilkAy={new Date(Date.UTC(plan.startYear, 0, 1))} sonAy={new Date(Date.UTC(plan.endYear, 11, 31))}
                                satirlar={plan.satirlar.map(s => ({ id: s.id, ad: s.title, alt: s.unitName, ilk: s.startDate, son: s.endDate, ton: ton(s), onClick: s.audit?.id || plan.duzenlenebilir ? () => satiraGit(s) : undefined }))}
                            />
                    ) : <EmptyState variant="minimal" icon={CalendarRange} title="Planda denetim yok" />}
                </SectionCard>
            )}

            {etkinSekme === 'plan-disi' && (
                <DataTable<PlanDisiDenetim>
                    columns={[
                        { key: 'auditCode', header: 'Denetim No', type: 'code', width: '130px' },
                        { key: 'title', header: 'Denetim', grow: true, align: 'left', render: d => <div className="text-left min-w-0"><div className="cell-title">{d.title}</div><div className="cell-subtitle">{[d.department, d.type].filter(Boolean).join(' · ')}</div></div> },
                        { key: 'plannedStartDate', header: 'Planlanan Tarih', width: '200px', render: d => <span className="cell-date">{[d.plannedStartDate, d.plannedEndDate].filter(Boolean).map(t => formatDate(t)).join(' - ') || '-'}</span> },
                        { key: 'status', header: 'Durum', type: 'status', width: '160px' },
                        {
                            key: 'actions', render: d => (
                                <TableActions
                                    items={[
                                        { islem: 'incele', onClick: () => router.push(`/audit/audits/${d.id}`) },
                                        { islem: 'planaEkle', hidden: !plan.duzenlenebilir || !d.auditableUnitId, onClick: () => yap(() => planApi.satirEkle(id, [{ auditId: d.id }]), 'Denetim plana eklendi.', 'Denetim plana eklenemedi.') },
                                    ]}
                                />
                            ),
                        },
                    ]}
                    data={plan.planDisi} rowKey="id" onRowClick={d => router.push(`/audit/audits/${d.id}`)} paginated itemsPerPage={15} itemUnit="denetim"
                    emptyIcon={ListPlus} emptyTitle="Plan dışı denetim yok" emptyDescription="Bu yıl açılan denetimlerin tamamı planda yer alıyor."
                />
            )}

            {etkinSekme === 'surumler' && (
                <div className="space-y-6">
                    <DataTable<PlanDetayi['surumler'][number]>
                        columns={[
                            { key: 'versionNo', header: 'Sürüm', width: '100px' },
                            { key: 'revisionReason', header: 'Revizyon Gerekçesi', grow: true, align: 'left', render: s => <span className="text-sm text-slate-700">{s.revisionReason ?? (s.versionNo === 1 ? 'İlk sürüm' : '-')}</span> },
                            { key: 'decisionNo', header: 'Karar No', width: '140px' },
                            { key: 'decisionDate', header: 'Karar Tarihi', type: 'date', width: '140px' },
                            { key: 'status', header: 'Durum', type: 'status', width: '190px' },
                            { key: 'actions', render: s => <TableActions items={[{ islem: 'incele', hidden: s.id === plan.id, onClick: () => router.push(`/audit/plan/${s.id}`) }]} /> },
                        ]}
                        data={plan.surumler} rowKey="id" itemUnit="sürüm" onRowClick={s => { if (s.id !== plan.id) router.push(`/audit/plan/${s.id}`); }}
                    />
                    {plan.versionNo > 1 && (
                        <SectionCard title="Önceki Sürüme Göre Farklar" icon={<GitCompare size={16} />} noPadding><PlanFarklari plan={plan} /></SectionCard>
                    )}
                </div>
            )}

            <PlanPenceresi isOpen={duzenleAcik} onClose={() => setDuzenleAcik(false)} onKaydedildi={yukle} plan={plan} />
            {ekleAcik && <PlanaDenetimEkle plan={plan} onClose={() => setEkleAcik(false)} onEklendi={yukle} />}
            {satir && <PlanSatiriPenceresi plan={plan} satir={satir} onClose={() => setSatir(null)} onKaydedildi={yukle} />}
            {acilan && <CreateAuditModal isOpen planSatiri={acilan} onClose={() => setAcilan(null)} onSuccess={yukle} />}
            <ConfirmModal
                isOpen={!!cikarilan} onClose={() => setCikarilan(null)} title="Plandan Çıkar" confirmText="Çıkar" isLoading={bekliyor}
                message={`"${cikarilan?.title}" plandan çıkarılsın mı?`}
                onConfirm={async () => { if (await yap(() => planApi.satirCikar(id, cikarilan!.id), 'Denetim plandan çıkarıldı.', 'Denetim plandan çıkarılamadı.')) setCikarilan(null); }}
            />
            {belgeAcik && (
                <Modal
                    isOpen onClose={() => { setBelgeAcik(false); setDosya(null); }} title="İmzalı Plan Belgesi" altBaslik={plan.title} size="md" isBusy={bekliyor}
                    footer={
                        <ModalFooter
                            onCancel={() => { setBelgeAcik(false); setDosya(null); }} submitText="Yükle" loading={bekliyor} disabled={!dosya && 'İmzalı planın PDF dosyasını seçin.'}
                            onSubmit={async () => { if (await yap(() => planApi.belgeYukle(id, dosya!), 'Belge yüklendi.', 'Belge yüklenemedi.')) { setBelgeAcik(false); setDosya(null); } }}
                        />
                    }
                >
                    <div className="space-y-4">
                        <p className="text-sm text-slate-600">PDF İndir ile alınan plan belgesinin imzalı halini yükleyin.</p>
                        <FileUpload label="PDF dosyası" required accept=".pdf" maxSizeMB={25} multiple={false} onFileSelect={f => setDosya(f?.[0] ?? null)} />
                    </div>
                </Modal>
            )}
        </div>
    );
}
