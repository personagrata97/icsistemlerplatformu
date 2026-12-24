'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { SlidersHorizontal } from 'lucide-react';
import { useToast } from '@/components/Toast';
import LimitPenceresi from '@/components/risk/LimitPenceresi';
import GostergeGrafigi from '@/components/risk/GostergeGrafigi';
import Alert from '@/components/ui/Alert';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import DataTable, { type Column } from '@/components/ui/DataTable';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import SectionCard from '@/components/ui/SectionCard';
import StatusBadge from '@/components/ui/StatusBadge';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';
import { riskApi } from '@/lib/risk-api';
import { LIMIT_ADI, type Dagilim, type GostergeDetayi as Detay } from '@/lib/risk-gosterge';
import { gostergeDegeri, UYARI_DURUMU } from '@/lib/risk-uyari';

const sayi = (metin: string) => <span className="text-sm tabular-nums text-slate-700">{metin}</span>;

function DagilimTablosu({ dagilim }: { dagilim: Dagilim }) {
    type Satir = Dagilim['satirlar'][number];
    const var_ = (alan: 'adet' | 'tutar' | 'oran') => dagilim.satirlar.some(s => s[alan] !== undefined);
    const sutunlar: Column<Satir>[] = [
        { key: 'ad', header: dagilim.baslik, sortable: false, grow: true, align: 'left', render: s => <span className="text-sm text-slate-800">{s.ad}</span> },
        ...(var_('adet') ? [{ key: 'adet', header: 'Sözleşme', width: '110px', align: 'right', sortable: false, render: s => sayi((s.adet ?? 0).toLocaleString('tr-TR')) } as Column<Satir>] : []),
        ...(var_('tutar') ? [{ key: 'tutar', header: 'Tutar', width: '170px', align: 'right', sortable: false, render: s => sayi(gostergeDegeri(s.tutar ?? 0, 'TUTAR')) } as Column<Satir>] : []),
        ...(var_('oran') ? [{ key: 'oran', header: 'Pay', width: '90px', align: 'right', sortable: false, render: s => sayi(gostergeDegeri(s.oran ?? 0, 'YUZDE')) } as Column<Satir>] : []),
    ];
    return <DataTable<Satir> data={dagilim.satirlar} columns={sutunlar} rowKey="ad" />;
}

/** Bir göstergenin değeri, hesabı, limitleri ve son bir yıldaki seyri */
export default function GostergeDetayi({ kod, onClose, onDegisti }: { kod: string; onClose: () => void; onDegisti: () => void }) {
    const router = useRouter();
    const { showToast } = useToast();
    const [g, setG] = useState<Detay | null>(null);
    const [limitAcik, setLimitAcik] = useState(false);

    const oku = useCallback(() => {
        riskApi.getIndicator(kod).then(setG).catch(e => { showToast(getUserErrorMessage(e, 'Risk göstergesi okunamadı.'), 'error'); onClose(); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [kod, showToast]);
    useEffect(oku, [oku]);

    if (g && limitAcik) return <LimitPenceresi gosterge={g} onClose={() => setLimitAcik(false)} onKaydedildi={() => { setLimitAcik(false); oku(); onDegisti(); }} />;

    return (
        <Modal
            isOpen onClose={onClose} title="Gösterge Detayı" altBaslik={g?.ad} size="xl"
            footer={<ModalFooter onCancel={onClose} extraLeft={g?.limitler.length ? <Button variant="secondary" yetki="RISK:LIMIT_EDIT" leftIcon={<SlidersHorizontal size={16} />} onClick={() => setLimitAcik(true)}>Limitleri Düzenle</Button> : undefined} />}
        >
            {!g ? <LoadingState message="Gösterge okunuyor..." /> : (
                <div className="space-y-5">
                    <DetailMetaGrid
                        columns={4}
                        items={[
                            { label: 'Değer', value: <span className="text-lg font-bold tabular-nums text-slate-900">{g.deger === null ? '-' : gostergeDegeri(g.deger, g.birim)}</span> },
                            { label: 'Risk Seviyesi', value: g.seviye ? <StatusBadge type="risk" value={g.seviye} /> : <Badge size="sm">Hesaplanamadı</Badge> },
                            { label: 'Limitler', value: <div className="space-y-0.5">{g.limitler.map(l => <div key={l.id}>{LIMIT_ADI[l.seviye]}: {gostergeDegeri(l.esik_deger, g.birim)}</div>)}</div> },
                            { label: 'Son Hesaplama', value: g.tarih ? formatDate(g.tarih) : 'Henüz hesaplanmadı' },
                        ]}
                    />
                    {g.acikUyari && (
                        <Alert
                            size="sm" variant="warning" title="Bu gösterge için açık bir uyarı var" description={`Uyarının durumu: ${UYARI_DURUMU[g.acikUyari.durum] ?? g.acikUyari.durum}`}
                            action={<Button size="sm" variant="secondary" onClick={() => router.push(`/risk/alerts/${g.acikUyari!.uyari_id}`)}>Uyarıya Git</Button>}
                        />
                    )}
                    {g.not && <Alert size="sm" variant="info" title={g.deger === null ? 'Gösterge hesaplanamadı' : 'Hesaba ilişkin not'} description={g.not} />}

                    {g.gecmis.length > 1 && <SectionCard compact title="Son Bir Yıl"><GostergeGrafigi gosterge={g} /></SectionCard>}

                    {g.kalemler.length > 0 && <DetailMetaGrid columns={2} items={g.kalemler.map(k => ({ label: k.ad, value: <span className="tabular-nums">{gostergeDegeri(k.deger, k.birim)}</span> }))} />}
                    {g.dagilimlar.filter(d => d.satirlar.length).map(d => <DagilimTablosu key={d.baslik} dagilim={d} />)}

                    <DetailMetaGrid
                        columns={2}
                        items={[
                            { label: 'Hesaplama', value: g.hesaplama }, { label: 'Dayanak', value: g.dayanak },
                            { label: 'Kullanılan Veri', value: g.veri }, { label: 'Limit Aşılırsa', value: g.onlem },
                        ]}
                    />
                </div>
            )}
        </Modal>
    );
}
