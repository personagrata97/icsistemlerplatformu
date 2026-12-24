'use client';

import { useEffect, useState } from 'react';
import { BarChart2, Calculator, CheckCircle, Database, Layers, Target } from 'lucide-react';
import ConfirmModal from '@/components/ConfirmModal';
import SampleDetailModal from '@/components/sampling/SampleDetailModal';
import SampleSizeCalculator from '@/components/sampling/SampleSizeCalculator';
import SamplingDatabaseModal from '@/components/sampling/SamplingDatabaseModal';
import SamplingFileModal from '@/components/sampling/SamplingFileModal';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import DataTable, { Column } from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import TableActions from '@/components/ui/TableActions';
import { useAuth } from '@/context/AuthContext';
import { auditApi } from '@/lib/audit-api';
import useSunucuListesi from '@/hooks/useSunucuListesi';
import { getUserErrorMessage } from '@/lib/error-utils';
import { adet, kanaatAdi, KANAATLER, Orneklem, ORNEKLEME_ACIK_DURUMLAR, ORNEKLEME_YONTEMLERI, sapmaBelli, yontemBul, yuzde } from '@/lib/sampling';
import { belgeIndir } from '@/lib/belgeler';

const DURUMLAR = ['Seçildi', 'Tamamlandı', 'Bulguya Dönüştürüldü'].map(d => ({ value: d, label: d }));
const BOS_OZET = { total: 0, selected: 0, completed: 0, convertedToFinding: 0, accepted: 0 };

function SamplingPageContent() {
    const { showToast } = useToast();
    const { yetkili } = useAuth();
    const duzenleyebilir = yetkili('AUDIT:EDIT');
    const [ozet, setOzet] = useState(BOS_OZET);
    const [denetimler, setDenetimler] = useState<{ value: string; label: string }[]>([]);
    const [acikModal, setAcikModal] = useState<'dosya' | 'veritabani' | 'hesap' | null>(null);
    const [secili, setSecili] = useState<string | null>(null);
    const [silinecek, setSilinecek] = useState<Orneklem | null>(null);

    const liste = useSunucuListesi(
        async ({ suzgec, ara, ...i }) => {
            const [sonuc, sayilar] = await Promise.all([
                auditApi.getSamples({ ...i, search: ara, method: suzgec.yontem.join(','), status: suzgec.durum.join(','), conclusions: suzgec.kanaat.join(',') }), auditApi.getSamplingStats(),
            ]);
            setOzet(sayilar);
            return sonuc as { items: Orneklem[]; total: number };
        },
        {
            ara: ['denetimNo', 'denetim', 'evren'], sira: { sutun: 'created_at', yon: 'desc' }, sayfaBoyu: 10, hata: 'Örneklemler okunamadı.',
            suzgec: { yontem: { secenekler: ORNEKLEME_YONTEMLERI.map(({ value, label }) => ({ value, label })) }, durum: { secenekler: DURUMLAR }, kanaat: { secenekler: KANAATLER } },
        },
    );
    const { yenile: yukle } = liste;
    const sec = (durum: string[], kanaat: string[]) => { liste.suz('durum', durum); liste.suz('kanaat', kanaat); };

    useEffect(() => {
        if (!duzenleyebilir) return;
        auditApi.getAudits({ page: 1, pageSize: 1000 }).then(r => {
            const kayitlar: any[] = Array.isArray(r) ? r : r?.items ?? [];
            setDenetimler(kayitlar.filter(d => ORNEKLEME_ACIK_DURUMLAR.includes(d.status)).map(d => ({ value: d.id, label: [d.auditCode, d.title].filter(Boolean).join(' - ') })));
        }).catch(e => showToast(getUserErrorMessage(e, 'Denetimler yüklenemedi.'), 'error'));
    }, [duzenleyebilir, showToast]);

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
            const { ara, suzgec } = liste.sorgu;
            await belgeIndir.orneklemListesi({ search: ara, method: suzgec.yontem.join(','), status: suzgec.durum.join(','), conclusions: suzgec.kanaat.join(',') });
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
                ? <div><div className={`font-semibold ${o.deviationsFound ? 'text-red-600' : 'text-emerald-600'}`}>{adet(o.deviationsFound ?? 0)} sapma</div>{o.conclusions && <div className="text-xs text-slate-500">{kanaatAdi(o.conclusions)}</div>}</div>
                : <span className="text-slate-500">Sonuç bekleniyor</span>),
        },
        {
            key: 'actions', header: 'İşlemler', align: 'center', width: '100px',
            render: o => <TableActions items={[
                { islem: 'incele', onClick: () => setSecili(o.id) },
                { islem: 'sil', hidden: !duzenleyebilir || o.status !== 'Seçildi', onClick: () => setSilinecek(o) },
            ]} />,
        },
    ];

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Toplam Örneklem" value={ozet.total} icon={<Layers size={20} />} active={!liste.suzgec.durum.length && !liste.suzgec.kanaat.length} onClick={() => sec([], [])} />
                <StatCard title="Sonuç Bekleyen" value={ozet.selected} tone="warning" icon={<Target size={20} />} active={liste.suzgec.durum.includes('Seçildi')} onClick={() => sec(['Seçildi'], [])} />
                <StatCard title="Tamamlanan" value={ozet.completed} tone="success" icon={<CheckCircle size={20} />} active={liste.suzgec.durum.includes('Tamamlandı')} onClick={() => sec(['Tamamlandı'], [])} />
                <StatCard title="Kontrole Güvenilebilir" value={ozet.accepted} tone="success" icon={<BarChart2 size={20} />} active={liste.suzgec.kanaat.includes('Kabul')} onClick={() => sec([], ['Kabul'])} />
            </div>

            <PageToolbar
                cubuk={liste.cubuk}
                showExportButton
                onExportClick={disaAktar}
                showAddButton={duzenleyebilir}
                onAddClick={() => setAcikModal('dosya')}
                addButtonText="Dosyadan Örneklem"
                rightActions={
                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="secondary" onClick={() => setAcikModal('hesap')} leftIcon={<Calculator size={16} />}>Hesaplayıcı</Button>
                        {duzenleyebilir && <Button variant="secondary" onClick={() => setAcikModal('veritabani')} leftIcon={<Database size={16} />}>Veritabanından Örneklem</Button>}
                    </div>
                }
            />

            <DataTable
                columns={kolonlar}
                data={liste.veri?.items ?? []}
                rowKey="id"
                onRowClick={o => setSecili(o.id)}
                emptyTitle="Örneklem yok"
                emptyDescription="Dosyadan ya da veritabanından yeni örneklem oluşturabilirsiniz."
                {...liste.tablo} totalItems={liste.veri?.total ?? 0} itemUnit="örneklem"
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
                type="danger"
            />
        </div>
    );
}

export default function SamplingPage() {
    return (
        <SamplingPageContent />
    );
}
