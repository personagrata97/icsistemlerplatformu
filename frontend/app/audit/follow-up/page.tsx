'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Clock, ExternalLink, FileCheck } from 'lucide-react';
import KanitListesi from '@/components/audit/finding/KanitListesi';
import PageTabs from '@/components/shared/PageTabs';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import CodeBadge from '@/components/ui/CodeBadge';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import DataTable from '@/components/ui/DataTable';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import DurationText from '@/components/ui/DurationText';
import FormTextarea from '@/components/ui/FormTextarea';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import PageHeader from '@/components/ui/PageHeader';
import PageToolbar from '@/components/ui/PageToolbar';
import RefreshButton from '@/components/ui/RefreshButton';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { auditApi, type AksiyonListesi, type BulguAksiyonu } from '@/lib/audit-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { AKSIYON_BITTI, AKSIYON_DURUMU, SONUCLANMIS } from '@/lib/finding-status';
import { formatDate } from '@/lib/format-utils';
import TableActions from '@/components/ui/TableActions';

const SAYFA = 20;
const BITMEMIS = ['ACIK', 'KANIT_BEKLENIYOR'];
const SUZGECLER = [
    ...Object.entries(AKSIYON_DURUMU).map(([value, label]) => ({ value, label })),
    { value: 'GECIKMIS', label: 'Termini geçenler' },
    { value: 'YAKLASAN', label: 'Termini 15 gün içinde olanlar' },
];
const ayni = (a: string[], b: string[]) => a.length === b.length && a.every(x => b.includes(x));

function kalanGun(termin: string): number {
    const gun = new Date(termin);
    gun.setHours(0, 0, 0, 0);
    return Math.round((gun.getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000);
}

function Termin({ aksiyon: a }: { aksiyon: BulguAksiyonu }) {
    return (
        <div className="text-xs text-slate-700 tabular-nums space-y-0.5">
            <div>{formatDate(a.terminTarihi)}</div>
            {!AKSIYON_BITTI.includes(a.durum) && <DurationText days={kalanGun(a.terminTarihi)} mode="remaining" />}
        </div>
    );
}

/** Aksiyonun belgeleri ve teftişin kararı */
function AksiyonPenceresi({ aksiyon: a, onClose, onDegisti }: { aksiyon: BulguAksiyonu; onClose: () => void; onDegisti: () => void }) {
    const { showToast } = useToast();
    const { yetkili } = useAuth();
    const [aciklama, setAciklama] = useState('');
    const [bekliyor, setBekliyor] = useState(false);
    const tamamlandi = a.durum === 'TAMAMLANDI';
    const sonuclandi = SONUCLANMIS.includes(a.finding.status);
    const belgeBekliyor = a.evidences.some(k => !k.dogrulandiMi && !k.gecersizMi);
    // Belge varsa karar belge üzerinden verilir; bu bölüm yerinde görülen ya da yeniden açılması gereken aksiyon içindir.
    const kararVerilebilir = yetkili('AUDIT:FINDING_SUPERVISE') && !sonuclandi && a.durum !== 'KAPATILDI' && !belgeBekliyor;

    const kaydet = async () => {
        setBekliyor(true);
        try {
            await auditApi.updateFollowUpStatus(a.id, tamamlandi ? 'ACIK' : 'TAMAMLANDI', aciklama.trim());
            showToast(tamamlandi ? 'Aksiyon yeniden açıldı.' : 'Aksiyon tamamlandı.', 'success');
            setAciklama('');
            onDegisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Aksiyon güncellenemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    return (
        <Modal
            isOpen size="lg" isBusy={bekliyor} onClose={onClose} title="Aksiyon"
            footer={
                <ModalFooter
                    onCancel={onClose} cancelText="Kapat" loading={bekliyor}
                    extraLeft={<Link href={`/audit/findings/${a.findingId}`}><Button variant="secondary" leftIcon={<ExternalLink size={14} />}>Bulguya Git</Button></Link>}
                    {...(kararVerilebilir && { submitText: tamamlandi ? 'Yeniden Aç' : 'Tamamlandı', onSubmit: kaydet, disabled: aciklama.trim().length < 10 })}
                />
            }
        >
            <div className="space-y-5">
                <p className="text-sm font-semibold text-slate-900 whitespace-pre-line">{a.aksiyonTanimi}</p>
                <DetailMetaGrid
                    columns={2}
                    items={[
                        { label: 'Bulgu', value: [a.finding.code, a.finding.title].filter(Boolean).join(' - ') },
                        { label: 'Birim', value: a.finding.department || '-' },
                        { label: 'Sorumlu', value: a.sorumlu || '-' },
                        { label: 'Termin', value: <Termin aksiyon={a} /> },
                        { label: 'Durum', value: <StatusBadge value={AKSIYON_DURUMU[a.durum] ?? a.durum} /> },
                        ...(a.tamamlanmaTarihi ? [{ label: 'Kapanış', value: formatDate(a.tamamlanmaTarihi) }] : []),
                    ]}
                />
                <div className="space-y-2">
                    <h4 className="text-sm font-bold text-slate-800">Belgeler</h4>
                    <KanitListesi kanitlar={a.evidences} bosMetin="Birim bu aksiyon için henüz belge eklemedi." onDegisti={onDegisti} kararVerilebilir={!sonuclandi} />
                </div>
                {kararVerilebilir && (
                    <FormTextarea
                        label={tamamlandi ? 'Yeniden açma nedeni' : 'Belge dışında doğrulama'} rows={3} maxLength={2000} value={aciklama} onChange={e => setAciklama(e.target.value)}
                        helperText={tamamlandi ? 'Aksiyon yeniden açılır, doğrulamadaki bulgu takibe döner. En az 10 karakter.' : 'Aksiyonun yapıldığını belge olmadan, örneğin yerinde gördüyseniz açıklayın. En az 10 karakter.'}
                    />
                )}
            </div>
        </Modal>
    );
}

function AksiyonTakibi() {
    const { showToast } = useToast();
    const baslangic = useSearchParams().get('status');
    const [durum, setDurum] = useState<string[]>(baslangic?.split(',').filter(Boolean) ?? []);
    const [arama, setArama] = useState('');
    const [aranan, setAranan] = useState('');
    const [sira, setSira] = useState<{ sutun: string; yon: 'asc' | 'desc' }>({ sutun: 'terminTarihi', yon: 'asc' });
    const [sayfa, setSayfa] = useState(1);
    const [veri, setVeri] = useState<AksiyonListesi | null>(null);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [seciliId, setSeciliId] = useState<string | null>(null);
    const istekNo = useRef(0);

    useEffect(() => {
        const t = setTimeout(() => { setAranan(arama.trim()); setSayfa(1); }, 300);
        return () => clearTimeout(t);
    }, [arama]);

    const oku = useCallback(async () => {
        const no = ++istekNo.current;
        setYukleniyor(true);
        try {
            const sonuc = await auditApi.getFollowUpActions({ page: sayfa, pageSize: SAYFA, durum: durum.join(','), ara: aranan, sortBy: sira.sutun, sortDir: sira.yon });
            if (no === istekNo.current) setVeri(sonuc);
        } catch (e) {
            if (no === istekNo.current) showToast(getUserErrorMessage(e, 'Aksiyonlar okunamadı.'), 'error');
        } finally {
            if (no === istekNo.current) setYukleniyor(false);
        }
    }, [sayfa, durum, aranan, sira, showToast]);
    useEffect(() => { oku(); }, [oku]);

    const suz = (yeni: string[]) => { setDurum(yeni); setSayfa(1); };
    const kart = (secim: string[]) => ({ active: ayni(durum, secim), onClick: () => suz(ayni(durum, secim) ? [] : secim) });
    const temizle = () => { setArama(''); setAranan(''); suz([]); };
    const ozet = veri?.ozet;
    const secili = veri?.items.find(a => a.id === seciliId);

    return (
        <div className="space-y-6">
            <PageHeader title="Aksiyon Takibi" subtitle="Birimlerin bulgular için bildirdiği aksiyonlar, terminleri ve belgeleri" />
            <PageTabs sekmeler="bulgular" />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Takipteki Aksiyonlar" value={ozet?.acik ?? '-'} icon={Clock} color="blue" infoTooltip="Henüz tamamlanmamış aksiyonlar" {...kart(BITMEMIS)} />
                <StatCard title="Belgesi İncelenecekler" value={ozet?.incelemede ?? '-'} icon={FileCheck} color="amber" infoTooltip="Birimin belge eklediği, karar bekleyen aksiyonlar" {...kart(['KANIT_BEKLENIYOR'])} />
                <StatCard title="Termini Geçenler" value={ozet?.geciken ?? '-'} icon={AlertTriangle} color="red" infoTooltip="Termin günü geçtiği halde tamamlanmamış aksiyonlar" {...kart(['GECIKMIS'])} />
                <StatCard title="Tamamlananlar" value={ozet?.tamamlanan ?? '-'} icon={CheckCircle2} color="emerald" infoTooltip="Belgesi kabul edilmiş ya da yerinde doğrulanmış aksiyonlar" {...kart(['TAMAMLANDI'])} />
            </div>

            <PageToolbar
                searchPlaceholder="Aksiyon, bulgu, birim ya da sorumlu ara..."
                searchValue={arama}
                onSearchChange={setArama}
                filters={<DataFilterPanel data={[]} onClear={temizle} fields={[{ id: 'durum', label: 'Durum', accessor: () => null, value: durum, onChange: suz, staticOptions: SUZGECLER }]} />}
                rightActions={<RefreshButton onClick={oku} />}
            />

            <DataTable<BulguAksiyonu>
                loading={yukleniyor && !veri}
                data={veri?.items ?? []}
                rowKey="id"
                onRowClick={a => setSeciliId(a.id)}
                columns={[
                    { key: 'bulgu', header: 'Bulgu', width: '150px', sortable: false, render: a => (a.finding.code ? <CodeBadge code={a.finding.code} /> : '-') },
                    {
                        key: 'aksiyonTanimi', header: 'Aksiyon', grow: true, align: 'left', sortable: true, render: a => (
                            <div>
                                <div className="text-sm font-semibold text-slate-900 line-clamp-2">{a.aksiyonTanimi}</div>
                                <div className="text-xs text-slate-500 mt-0.5">{[a.finding.department, a.sorumlu !== a.finding.department && a.sorumlu].filter(Boolean).join(' · ')}</div>
                            </div>
                        ),
                    },
                    { key: 'terminTarihi', header: 'Termin', width: '140px', sortable: true, render: a => <Termin aksiyon={a} /> },
                    { key: 'durum', header: 'Durum', width: '160px', sortable: true, render: a => <StatusBadge value={AKSIYON_DURUMU[a.durum] ?? a.durum} /> },
                    { key: 'actions', header: 'İşlemler', width: '100px', align: 'center', render: a => <TableActions items={[{ islem: 'incele', onClick: () => setSeciliId(a.id) }]} /> },
                ]}
                sortColumn={sira.sutun}
                sortDirection={sira.yon}
                onSort={sutun => { setSira(s => ({ sutun, yon: s.sutun === sutun && s.yon === 'asc' ? 'desc' : 'asc' })); setSayfa(1); }}
                emptyIcon={CheckCircle2}
                emptyTitle="Aksiyon bulunamadı"
                emptyDescription={durum.length || aranan ? 'Seçtiğiniz süzgece uyan aksiyon yok.' : 'Birimler bulgulara yanıt verdikçe aksiyonlar burada listelenir.'}
                hasActiveFilters={durum.length > 0 || Boolean(aranan)}
                onClearFilters={temizle}
                paginated manualPagination currentPage={sayfa} totalItems={veri?.total ?? 0} onPageChange={setSayfa} itemsPerPage={SAYFA} itemUnit="aksiyon"
            />

            {secili && <AksiyonPenceresi key={secili.id} aksiyon={secili} onClose={() => setSeciliId(null)} onDegisti={oku} />}
        </div>
    );
}

export default function FollowUpPage() {
    return (
        <Suspense fallback={<LoadingState message="Aksiyonlar yükleniyor..." />}>
            <AksiyonTakibi />
        </Suspense>
    );
}
