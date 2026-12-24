'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Activity, SlidersHorizontal } from 'lucide-react';
import ConfirmModal from '@/components/ConfirmModal';
import { useToast } from '@/components/Toast';
import Badge from '@/components/ui/Badge';
import DataTable, { type Column } from '@/components/ui/DataTable';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import PageHeader from '@/components/ui/PageHeader';
import PageToolbar from '@/components/ui/PageToolbar';
import PercentInput from '@/components/ui/PercentInput';
import RefreshButton from '@/components/ui/RefreshButton';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';
import { riskApi } from '@/lib/risk-api';
import { hesapIletisi, type Senaryo, type SenaryoKarsilastirmasi, type Varsayim } from '@/lib/risk-gosterge';
import { gostergeDegeri } from '@/lib/risk-uyari';

type Satir = SenaryoKarsilastirmasi['gostergeler'][number];
const VARSAYIMLAR: { alan: keyof Varsayim; ad: string; sutun: string; aciklama: string }[] = [
    { alan: 'iptalArtisi', ad: 'İptal artışı', sutun: 'İptal', aciklama: 'İptal edilen sözleşme tutarındaki artış' },
    { alan: 'gecikmeArtisi', ad: 'Gecikme artışı', sutun: 'Gecikme', aciklama: 'Her gecikme grubundan bir sonrakine geçen pay' },
    { alan: 'teslimatArtisi', ad: 'Teslimat artışı', sutun: 'Teslimat', aciklama: 'Beklenen teslimat tutarındaki artış' },
    { alan: 'likiditeDususu', ad: 'Likidite düşüşü', sutun: 'Likidite Düşüşü', aciklama: 'Nakit ve likit varlıklardaki azalma' },
];
const oran = (o: number) => (o === 0 ? '-' : `${o > 0 ? '+' : '−'}%${Math.abs(o * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}`);

export default function SenaryoSayfasi() {
    const { showToast } = useToast();
    const [veri, setVeri] = useState<SenaryoKarsilastirmasi | null>(null);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [arama, setArama] = useState('');
    const [duzenlenen, setDuzenlenen] = useState<Senaryo | 'yeni' | null>(null);
    const [silinen, setSilinen] = useState<Senaryo | null>(null);

    const oku = useCallback(async () => {
        try {
            setVeri(await riskApi.getScenarios());
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Senaryolar okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [showToast]);
    useEffect(() => { oku(); }, [oku]);

    const sil = async () => {
        if (!silinen) return;
        try {
            await riskApi.deleteScenario(silinen.senaryo_kodu);
            showToast('Senaryo silindi.', 'success');
            setSilinen(null);
            await oku();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Senaryo silinemedi.'), 'error');
        }
    };

    const senaryolar = veri?.senaryolar ?? [];
    const aranan = arama.trim().toLocaleLowerCase('tr-TR');
    const sutunlar: Column<Satir>[] = [
        {
            key: 'ad', header: 'Gösterge', grow: true, align: 'left', sortable: true, render: g => (
                <div>
                    <div className="text-sm font-semibold text-slate-900">{g.ad}</div>
                    {g.not && <div className="text-xs text-slate-500 line-clamp-1">{g.not}</div>}
                </div>
            ),
        },
        ...senaryolar.map((s): Column<Satir> => ({
            key: s.senaryo_kodu, header: s.gerceklesen ? 'Gerçekleşen' : s.ad, align: 'right', sortable: false, render: g => {
                const r = g.sonuclar[s.senaryo_kodu];
                if (!r || r.deger === null) return <span className="text-slate-400">-</span>;
                return (
                    <div className="flex items-center justify-end gap-2">
                        <span className="text-sm font-semibold tabular-nums text-slate-900">{gostergeDegeri(r.deger, g.birim)}</span>
                        {r.seviye && <StatusBadge type="risk" value={r.seviye} />}
                    </div>
                );
            },
        })),
    ];

    return (
        <div className="space-y-6">
            <PageHeader title="Senaryo Analizi" subtitle="Göstergelerin farklı varsayımlar altında alacağı değerler" />

            <PageToolbar
                searchPlaceholder="Gösterge ara..." searchValue={arama} onSearchChange={setArama} rightActions={<RefreshButton onClick={oku} />}
                showAddButton addButtonText="Yeni Senaryo" addYetki="RISK:LIMIT_EDIT" onAddClick={() => setDuzenlenen('yeni')}
            />

            <DataTable<Satir>
                title="Karşılaştırma" description={veri?.tarih ? `Son hesaplama: ${formatDate(veri.tarih)}` : undefined} icon={Activity}
                data={(veri?.gostergeler ?? []).filter(g => g.ad.toLocaleLowerCase('tr-TR').includes(aranan))} rowKey="kod" loading={yukleniyor} columns={sutunlar}
                hasActiveFilters={!!aranan} onClearFilters={() => setArama('')} emptyIcon={Activity} emptyTitle="Gösterge bulunamadı"
            />

            <DataTable<Senaryo>
                title="Senaryolar" description="Varsayımlar gerçekleşen değerlere uygulanır. Limit uyarısı yalnızca gerçekleşen değerden doğar." icon={SlidersHorizontal}
                data={senaryolar} rowKey="senaryo_kodu" loading={yukleniyor}
                columns={[
                    {
                        key: 'ad', header: 'Senaryo', grow: true, align: 'left', sortable: false, render: s => (
                            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">{s.ad}{s.gerceklesen && <Badge size="sm" variant="info">Gerçekleşen değerler</Badge>}</div>
                        ),
                    },
                    ...VARSAYIMLAR.map((v): Column<Senaryo> => ({ key: v.alan, header: v.sutun, width: '140px', align: 'right', sortable: false, render: s => <span className="text-sm tabular-nums text-slate-700">{oran(s[v.alan])}</span> })),
                    {
                        key: 'actions', header: 'İşlemler', width: '90px', render: s => (s.gerceklesen ? null : (
                            <TableActions items={[{ islem: 'duzenle', yetki: 'RISK:LIMIT_EDIT', onClick: () => setDuzenlenen(s) }, { islem: 'sil', yetki: 'RISK:LIMIT_EDIT', onClick: () => setSilinen(s) }]} />
                        )),
                    },
                ]}
            />

            {duzenlenen && <SenaryoPenceresi senaryo={duzenlenen === 'yeni' ? null : duzenlenen} onClose={() => setDuzenlenen(null)} onKaydedildi={() => { setDuzenlenen(null); oku(); }} />}
            <ConfirmModal isOpen={!!silinen} onClose={() => setSilinen(null)} onConfirm={sil} title="Senaryoyu Sil" message={silinen ? `"${silinen.ad}" ve hesaplanmış sonuçları silinecek.` : ''} confirmText="Sil" variant="danger" />
        </div>
    );
}

function SenaryoPenceresi({ senaryo, onClose, onKaydedildi }: { senaryo: Senaryo | null; onClose: () => void; onKaydedildi: () => void }) {
    const { showToast } = useToast();
    const [ad, setAd] = useState(senaryo?.ad ?? '');
    const [yuzde, setYuzde] = useState<Record<string, string>>(() => Object.fromEntries(VARSAYIMLAR.map(({ alan }) => [alan, senaryo ? String(Math.round(senaryo[alan] * 10000) / 100) : ''])));
    const [bekliyor, setBekliyor] = useState(false);
    const deger = (alan: keyof Varsayim) => Math.round(Number(yuzde[alan] || 0) * 100) / 10000;

    const kaydet = async () => {
        setBekliyor(true);
        try {
            const govde = { ad: ad.trim(), iptalArtisi: deger('iptalArtisi'), gecikmeArtisi: deger('gecikmeArtisi'), teslimatArtisi: deger('teslimatArtisi'), likiditeDususu: deger('likiditeDususu') };
            showToast(...hesapIletisi('Senaryo kaydedildi.', await riskApi.saveScenario(govde, senaryo?.senaryo_kodu)));
            onKaydedildi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Senaryo kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onClose} title={senaryo ? 'Senaryoyu Düzenle' : 'Yeni Senaryo'} altBaslik={senaryo?.ad} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} submitText="Kaydet" submitYetki="RISK:LIMIT_EDIT" loading={bekliyor} disabled={ad.trim().length < 3 || !VARSAYIMLAR.some(v => deger(v.alan))} onSubmit={kaydet} />}
        >
            <div className="space-y-4">
                <FormInput label="Senaryo adı" required maxLength={80} value={ad} onChange={e => setAd(e.target.value)} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {VARSAYIMLAR.map(v => <PercentInput key={v.alan} label={v.ad} helperText={v.aciklama} value={yuzde[v.alan]} onChange={e => setYuzde(y => ({ ...y, [v.alan]: e.target.value }))} />)}
                </div>
                <p className="text-sm text-slate-500">İyileşme varsayımı için eksi değer yazın. Boş bırakılan varsayım gerçekleşen değerde kalır.</p>
            </div>
        </Modal>
    );
}
