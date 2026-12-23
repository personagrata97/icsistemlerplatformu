'use client';

import { useCallback, useEffect, useState } from 'react';
import { BarChart2, Calculator, CheckCircle, Database, Eye, Layers, Target, Trash2 } from 'lucide-react';
import RequireRole from '@/components/auth/RequireRole';
import ConfirmModal from '@/components/ConfirmModal';
import SampleDetailModal from '@/components/sampling/SampleDetailModal';
import SampleSizeCalculator from '@/components/sampling/SampleSizeCalculator';
import SamplingDatabaseModal from '@/components/sampling/SamplingDatabaseModal';
import SamplingFileModal from '@/components/sampling/SamplingFileModal';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import DataTable, { Column } from '@/components/ui/DataTable';
import PageHeader from '@/components/ui/PageHeader';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import TableActions from '@/components/ui/TableActions';
import { useAuth } from '@/context/AuthContext';
import { auditApi } from '@/lib/audit-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { adet, kanaatAdi, KANAATLER, Orneklem, ORNEKLEME_ACIK_DURUMLAR, ORNEKLEME_YONTEMLERI, sapmaBelli, yontemBul, yuzde } from '@/lib/sampling';
import { orneklemListesiPdf } from '@/lib/sampling-exports';

const SAYFA_BOYU = 10;
const DURUMLAR = ['Seçildi', 'Tamamlandı', 'Bulguya Dönüştürüldü'].map(d => ({ value: d, label: d }));
const BOS_OZET = { total: 0, selected: 0, completed: 0, convertedToFinding: 0, accepted: 0 };

function SamplingPageContent() {
    const { showToast } = useToast();
    const { hasPermission } = useAuth();
    const duzenleyebilir = hasPermission('AUDIT', 'EDIT');
    const [liste, setListe] = useState<Orneklem[]>([]);
    const [toplam, setToplam] = useState(0);
    const [ozet, setOzet] = useState(BOS_OZET);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [denetimler, setDenetimler] = useState<{ value: string; label: string }[]>([]);
    const [arama, setArama] = useState('');
    const [aranan, setAranan] = useState('');
    const [yontem, setYontem] = useState<string[]>([]);
    const [durum, setDurum] = useState<string[]>([]);
    const [kanaat, setKanaat] = useState<string[]>([]);
    const [sayfa, setSayfa] = useState(1);
    const [siralama, setSiralama] = useState<{ sortBy: string; sortDir: 'asc' | 'desc' }>({ sortBy: 'created_at', sortDir: 'desc' });
    const [acikModal, setAcikModal] = useState<'dosya' | 'veritabani' | 'hesap' | null>(null);
    const [secili, setSecili] = useState<string | null>(null);
    const [silinecek, setSilinecek] = useState<Orneklem | null>(null);

    useEffect(() => {
        const t = setTimeout(() => { setAranan(arama.trim()); setSayfa(1); }, 300);
        return () => clearTimeout(t);
    }, [arama]);

    const filtre = useCallback((ek: { page: number; pageSize: number }) => ({
        ...ek, ...siralama, search: aranan, method: yontem.join(','), status: durum.join(','), conclusions: kanaat[0],
    }), [siralama, aranan, yontem, durum, kanaat]);

    const yukle = useCallback(async () => {
        setYukleniyor(true);
        try {
            const [sonuc, sayilar] = await Promise.all([auditApi.getSamples(filtre({ page: sayfa, pageSize: SAYFA_BOYU })), auditApi.getSamplingStats()]);
            setListe(sonuc.items);
            setToplam(sonuc.total);
            setOzet(sayilar);
            if (sonuc.items.length === 0 && sayfa > 1) setSayfa(Math.max(1, sonuc.totalPages));
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Örneklemler yüklenemedi.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [filtre, sayfa, showToast]);

    useEffect(() => { yukle(); }, [yukle]);

    useEffect(() => {
        if (!duzenleyebilir) return;
        auditApi.getAudits({ page: 1, pageSize: 1000 }).then(r => {
            const kayitlar: any[] = Array.isArray(r) ? r : r?.items ?? [];
            setDenetimler(kayitlar.filter(d => ORNEKLEME_ACIK_DURUMLAR.includes(d.status)).map(d => ({ value: d.id, label: [d.auditCode, d.title].filter(Boolean).join(' - ') })));
        }).catch(e => showToast(getUserErrorMessage(e, 'Denetimler yüklenemedi.'), 'error'));
    }, [duzenleyebilir, showToast]);

    const filtrele = (yeni: { yontem?: string[]; durum?: string[]; kanaat?: string[] }) => {
        if (yeni.yontem) setYontem(yeni.yontem);
        if (yeni.durum) setDurum(yeni.durum);
        if (yeni.kanaat) setKanaat(yeni.kanaat.slice(-1));
        setSayfa(1);
    };
    const temizle = () => { setArama(''); filtrele({ yontem: [], durum: [], kanaat: [] }); };

    const olusturuldu = (o: { id: string; sampleSize: number }) => {
        setAcikModal(null);
        showToast(`${adet(o.sampleSize)} kayıtlık örneklem oluşturuldu.`, 'success');
        yukle();
        setSecili(o.id);
    };

    const sil = async () => {
        if (!silinecek) return;
        try {
            await auditApi.deleteSample(silinecek.id);
            showToast('Örneklem silindi.', 'success');
            yukle();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Örneklem silinemedi.'), 'error');
        } finally {
            setSilinecek(null);
        }
    };

    const disaAktar = async () => {
        try {
            await orneklemListesiPdf((await auditApi.getSamples(filtre({ page: 1, pageSize: 1000 }))).items);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Liste dışa aktarılamadı.'), 'error');
        }
    };

    const kolonlar: Column<Orneklem>[] = [
        {
            key: 'auditId', header: 'Denetim',
            render: o => <div><div className="cell-title">{o.audit?.title ?? '-'}</div><div className="text-xs text-slate-500 tabular-nums">{o.audit?.auditCode}</div></div>,
        },
        {
            key: 'title', header: 'Evren', sortable: true,
            render: o => <div><div className="text-sm font-semibold text-slate-700">{o.title}</div><div className="text-xs text-slate-500">{adet(o.populationSize)} kayıt</div></div>,
        },
        { key: 'method', header: 'Yöntem', sortable: true, align: 'center', width: '140px', render: o => yontemBul(o.method)?.label ?? o.method },
        {
            key: 'sampleSize', header: 'Örneklem', sortable: true, align: 'center', width: '120px',
            render: o => <div><div className="font-bold tabular-nums">{adet(o.sampleSize)}</div>{yontemBul(o.method)?.istatistiksel && <div className="text-xs text-slate-500">{yuzde(o.confidenceLevel)} güven</div>}</div>,
        },
        { key: 'status', header: 'Durum', sortable: true, align: 'center', width: '150px', type: 'status' },
        {
            key: 'deviationsFound', header: 'Sonuç', sortable: true, align: 'center', width: '170px',
            render: o => (sapmaBelli(o)
                ? <div><div className={`font-semibold ${o.deviationsFound ? 'text-rose-600' : 'text-emerald-600'}`}>{adet(o.deviationsFound ?? 0)} sapma</div>{o.conclusions && <div className="text-xs text-slate-500">{kanaatAdi(o.conclusions)}</div>}</div>
                : <span className="text-slate-500">Sonuç bekleniyor</span>),
        },
        {
            key: 'actions', header: 'İşlemler', align: 'center', width: '100px',
            render: o => <TableActions items={[
                { label: 'Aç', icon: Eye, onClick: () => setSecili(o.id) },
                { label: 'Sil', icon: Trash2, variant: 'danger', hidden: !duzenleyebilir || o.status !== 'Seçildi', onClick: () => setSilinecek(o) },
            ]} />,
        },
    ];

    return (
        <div className="space-y-6">
            <PageHeader title="Örnekleme" subtitle="Örneklem seçimi, test sonuçları ve değerlendirme" />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Toplam Örneklem" value={ozet.total} tone="total" icon={<Layers size={20} />} active={!durum.length && !kanaat.length} onClick={() => filtrele({ durum: [], kanaat: [] })} />
                <StatCard title="Sonuç Bekleyen" value={ozet.selected} tone="warning" icon={<Target size={20} />} active={durum.includes('Seçildi')} onClick={() => filtrele({ durum: ['Seçildi'], kanaat: [] })} />
                <StatCard title="Tamamlanan" value={ozet.completed} tone="success" icon={<CheckCircle size={20} />} active={durum.includes('Tamamlandı')} onClick={() => filtrele({ durum: ['Tamamlandı'], kanaat: [] })} />
                <StatCard title="Kontrole Güvenilebilir" value={ozet.accepted} tone="planned" icon={<BarChart2 size={20} />} active={kanaat.includes('Kabul')} onClick={() => filtrele({ durum: [], kanaat: ['Kabul'] })} />
            </div>

            <PageToolbar
                searchPlaceholder="Denetim veya evren ara..."
                searchValue={arama}
                onSearchChange={setArama}
                onRefresh={yukle}
                showExportButton
                onExportClick={disaAktar}
                showAddButton={duzenleyebilir}
                onAddClick={() => setAcikModal('dosya')}
                addButtonText="Dosyadan Örneklem"
                filters={
                    <DataFilterPanel
                        data={liste}
                        onClear={temizle}
                        fields={[
                            { id: 'method', label: 'Yöntem', accessor: 'method', value: yontem, onChange: v => filtrele({ yontem: v }), staticOptions: ORNEKLEME_YONTEMLERI.map(({ value, label }) => ({ value, label })) },
                            { id: 'status', label: 'Durum', accessor: 'status', value: durum, onChange: v => filtrele({ durum: v }), staticOptions: DURUMLAR },
                            { id: 'conclusions', label: 'Kanaat', accessor: 'conclusions', value: kanaat, onChange: v => filtrele({ kanaat: v }), staticOptions: KANAATLER },
                        ]}
                    />
                }
                rightActions={
                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="secondary" onClick={() => setAcikModal('hesap')} leftIcon={<Calculator size={16} />}>Hesaplayıcı</Button>
                        {duzenleyebilir && <Button variant="secondary" onClick={() => setAcikModal('veritabani')} leftIcon={<Database size={16} />}>Veritabanından Örneklem</Button>}
                    </div>
                }
            />

            <DataTable
                columns={kolonlar}
                data={liste}
                loading={yukleniyor}
                rowKey="id"
                paginated
                manualPagination
                totalItems={toplam}
                currentPage={sayfa}
                itemsPerPage={SAYFA_BOYU}
                itemUnit="örneklem"
                onPageChange={setSayfa}
                sortColumn={siralama.sortBy}
                sortDirection={siralama.sortDir}
                onSort={k => { setSiralama(s => ({ sortBy: k, sortDir: s.sortBy === k && s.sortDir === 'asc' ? 'desc' : 'asc' })); setSayfa(1); }}
                onRowClick={o => setSecili(o.id)}
                searchTerm={aranan}
                hasActiveFilters={Boolean(aranan || yontem.length || durum.length || kanaat.length)}
                onClearFilters={temizle}
                emptyTitle="Örneklem bulunamadı"
                emptyDescription="Dosyadan ya da veritabanından yeni örneklem oluşturabilirsiniz."
            />

            <SamplingFileModal isOpen={acikModal === 'dosya'} onClose={() => setAcikModal(null)} onCreated={olusturuldu} denetimler={denetimler} />
            <SamplingDatabaseModal isOpen={acikModal === 'veritabani'} onClose={() => setAcikModal(null)} onCreated={olusturuldu} denetimler={denetimler} />
            <SampleSizeCalculator isOpen={acikModal === 'hesap'} onClose={() => setAcikModal(null)} />
            <SampleDetailModal id={secili} onClose={() => setSecili(null)} onChanged={yukle} duzenleyebilir={duzenleyebilir} />
            <ConfirmModal
                isOpen={!!silinecek}
                onClose={() => setSilinecek(null)}
                onConfirm={sil}
                title="Örneklemi Sil"
                message={`"${silinecek?.title}" örneklemi silinecek. Onaylıyor musunuz?`}
                confirmText="Sil"
                cancelText="İptal"
                type="danger"
            />
        </div>
    );
}

export default function SamplingPage() {
    return (
        <RequireRole allowedRoles={['MUFETTIS', 'GOZETIM_SORUMLUSU', 'KURUL_BASKANI', 'ADMIN', 'SUPER_ADMIN']}>
            <SamplingPageContent />
        </RequireRole>
    );
}
