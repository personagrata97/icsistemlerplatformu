'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FileBarChart, FileText, Layers } from 'lucide-react';
import { useToast } from '@/components/Toast';
import BilgiNotuPenceresi from '@/components/audit/BilgiNotuPenceresi';
import BirimNushasiPenceresi from '@/components/audit/BirimNushasiPenceresi';
import YeniRaporPenceresi from '@/components/audit/YeniRaporPenceresi';
import ImzaPenceresi from '@/components/shared/ImzaPenceresi';
import Button from '@/components/ui/Button';
import CodeBadge from '@/components/ui/CodeBadge';
import ConfirmModal from '@/components/ui/ConfirmModal';
import DataTable, { type Column } from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { useAuth } from '@/context/AuthContext';
import useListe from '@/hooks/useListe';
import { belgeIndir, type BelgeBicimi } from '@/lib/belgeler';
import { getUserErrorMessage } from '@/lib/error-utils';
import { raporlar, type HazirRapor } from '@/lib/raporlar';

type Pencere = 'rapor' | 'bilgiNotu' | 'nusha';

export default function RaporlarSayfasi() {
    const { showToast } = useToast();
    const { user, yetkili } = useAuth();
    const [kayitlar, setKayitlar] = useState<HazirRapor[]>([]);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [sekme, setSekme] = useState('raporlar');
    const [pencere, setPencere] = useState<Pencere | null>(null);
    const [silinecek, setSilinecek] = useState<HazirRapor | null>(null);
    const [imzalanan, setImzalanan] = useState<HazirRapor | null>(null);
    const yonetir = yetkili('AUDIT:DELETE_APPROVE');

    const yukle = useCallback(async () => {
        setYukleniyor(true);
        try {
            setKayitlar(await raporlar.liste());
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Raporlar yüklenemedi.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [showToast]);
    useEffect(() => { yukle(); }, [yukle]);

    const yap = async (is: () => Promise<unknown>, basari: string, hata: string) => {
        try {
            await is();
            showToast(basari, 'success');
            await yukle();
        } catch (e) {
            showToast(getUserErrorMessage(e, hata), 'error');
        }
    };
    const indir = (r: HazirRapor, bicim: BelgeBicimi) => belgeIndir.rapor(r.id, bicim).catch(e => showToast(getUserErrorMessage(e, 'Rapor indirilemedi.'), 'error'));

    const silinenler = sekme === 'silinenler';
    const gorunen = useMemo(() => kayitlar.filter(r => r.isDeleted === silinenler), [kayitlar, silinenler]);
    const liste = useListe(gorunen, {
        ara: { rapor: r => r.title, raporNo: r => r.reportNo, hazirlayan: r => r.generatedBy },
        suzgec: { raporTuru: { deger: r => r.typeName }, donem: { deger: r => r.periodName }, hazirlayan: { deger: r => r.generatedBy }, durum: { deger: r => r.imza?.durum } },
        yenile: yukle,
    });
    const hazir = () => { setPencere(null); setSekme('raporlar'); yukle(); };

    const kolonlar: Column<HazirRapor>[] = [
        { key: 'reportNo', header: 'Rapor No', sortable: true, render: r => (r.reportNo ? <CodeBadge code={r.reportNo} /> : <span className="text-sm text-slate-400">-</span>) },
        { key: 'title', header: 'Rapor', align: 'left', sortable: true, grow: true, render: r => <span className="cell-title">{r.title}</span> },
        { key: 'period', header: 'Dönem', sortable: true, render: r => <span className="whitespace-nowrap text-sm text-slate-600">{r.periodName ?? <span className="text-slate-400">-</span>}</span> },
        { key: 'generatedBy', header: 'Hazırlayan', type: 'user', sortable: true },
        { key: 'generatedAt', header: 'Tarih', type: 'datetime', sortable: true },
        { key: 'imza', header: 'Durum', sortable: true, sortValue: r => r.imza?.durum ?? '', render: r => (r.imza ? <StatusBadge value={r.imza.durum} /> : <span className="text-sm text-slate-400">-</span>) },
        ...(silinenler ? [{ key: 'deletedBy', header: 'Silen', type: 'user', sortable: true }, { key: 'deletedAt', header: 'Silinme Tarihi', type: 'datetime', sortable: true }] : []),
        {
            key: 'actions', render: r => (
                <TableActions items={[
                    { islem: 'imzala', hidden: r.isDeleted || !r.imza?.imzalayabilir, onClick: () => setImzalanan(r) },
                    { islem: 'incele', hidden: r.isDeleted || !r.imza || r.imza.imzalayabilir, onClick: () => setImzalanan(r) },
                    { islem: 'pdfIndir', onClick: () => indir(r, 'pdf') },
                    { islem: 'wordIndir', hidden: !r.word, onClick: () => indir(r, 'docx') },
                    { islem: 'geriYukle', hidden: !r.isDeleted, onClick: () => yap(() => raporlar.geriYukle(r.id), 'Rapor geri yüklendi.', 'Rapor geri yüklenemedi.') },
                    { islem: 'sil', hidden: r.isDeleted || (!yonetir && r.generatedById !== user?.id), onClick: () => setSilinecek(r) },
                ]} />
            ),
        },
    ];

    return (
        <div className="space-y-6">
            {yonetir && <SegmentedTabs activeTab={sekme} onChange={setSekme} tabs={[{ id: 'raporlar', label: 'Raporlar' }, { id: 'silinenler', label: 'Silinenler' }]} />}
            <PageToolbar
                cubuk={liste.cubuk} showAddButton={!silinenler} addYetki="AUDIT:PERIOD_REPORT" onAddClick={() => setPencere('rapor')} addButtonText="Yeni Rapor"
                rightActions={!silinenler && <>
                    <Button variant="secondary" yetki="AUDIT:EXPORT" leftIcon={<Layers size={16} />} onClick={() => setPencere('nusha')}>Birim Nüshası</Button>
                    <Button variant="secondary" yetki="AUDIT:EXPORT" leftIcon={<FileText size={16} />} onClick={() => setPencere('bilgiNotu')}>Yeni Bilgi Notu</Button>
                </>}
            />
            <DataTable<HazirRapor>
                loading={yukleniyor} data={liste.satirlar} columns={kolonlar} rowKey="id" paginated itemUnit="rapor"
                emptyIcon={FileBarChart} emptyTitle={silinenler ? 'Silinen rapor yok' : 'Rapor yok'} {...liste.tablo}
            />

            {imzalanan?.imza && <ImzaPenceresi belge={imzalanan.imza} onAc={() => belgeIndir.rapor(imzalanan.id, 'pdf')} onKapat={() => setImzalanan(null)} onDegisti={yukle} />}
            {pencere === 'rapor' && <YeniRaporPenceresi onClose={() => setPencere(null)} onHazir={hazir} />}
            {pencere === 'bilgiNotu' && <BilgiNotuPenceresi onClose={() => setPencere(null)} onHazir={hazir} />}
            {pencere === 'nusha' && <BirimNushasiPenceresi onClose={() => setPencere(null)} />}
            <ConfirmModal
                isOpen={!!silinecek} onClose={() => setSilinecek(null)} title="Raporu Sil" confirmText="Sil" variant="danger"
                message={`"${silinecek?.title ?? ''}" listeden kaldırılacak. Silinen raporu Teftiş Kurulu Müdürü geri yükleyebilir.`}
                onConfirm={async () => { const r = silinecek; setSilinecek(null); if (r) await yap(() => raporlar.sil(r.id), 'Rapor silindi.', 'Rapor silinemedi.'); }}
            />
        </div>
    );
}
