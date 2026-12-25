'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import DataTable from '@/components/ui/DataTable';
import DateDisplay from '@/components/ui/DateDisplay';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import TableActions from '@/components/ui/TableActions';
import { getUserErrorMessage } from '@/lib/error-utils';
import { sanctionApi } from '@/lib/sanction-api';
import type { TaramaAyari } from '@/lib/yaptirim';

const BIRIM: Record<string, string> = { PUAN: 'puan', GUN: 'gün', IS_GUNU: 'iş günü', ADET: 'adet', TL: 'TL' };
const GRUPLAR: { kod: TaramaAyari['grup']; ad: string }[] = [{ kod: 'YAPTIRIM', ad: 'Yaptırım Listesi Taraması' }, { kod: 'SENARYO', ad: 'Şüpheli İşlem Taraması' }, { kod: 'BILDIRIM', ad: 'MASAK Bildirimi' }];
const degerYaz = (a: TaramaAyari, deger = a.deger) => (a.birim === 'METIN' ? deger || 'Girilmedi' : a.birim === 'EVET_HAYIR' ? (deger === '1' ? 'Açık' : 'Kapalı') : `${Number(deger).toLocaleString('tr-TR')} ${BIRIM[a.birim] ?? ''}`);

export default function TaramaAyarlari() {
    const { showToast } = useToast();
    const [ayarlar, setAyarlar] = useState<TaramaAyari[] | null>(null);
    const [secili, setSecili] = useState<TaramaAyari | null>(null);
    const [deger, setDeger] = useState('');
    const [kaydediliyor, setKaydediliyor] = useState(false);

    const oku = useCallback(async () => {
        try {
            setAyarlar(await sanctionApi.getParameters());
        } catch (e) {
            setAyarlar([]);
            showToast(getUserErrorMessage(e, 'Tarama ayarları okunamadı.'), 'error');
        }
    }, [showToast]);
    useEffect(() => { oku(); }, [oku]);

    const kaydet = async () => {
        if (!secili) return;
        setKaydediliyor(true);
        try {
            await sanctionApi.updateParameter(secili.kod, deger);
            showToast('Ayar kaydedildi.', 'success');
            setSecili(null);
            await oku();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Ayar kaydedilemedi.'), 'error');
        } finally {
            setKaydediliyor(false);
        }
    };
    const duzenle = (a: TaramaAyari) => { setSecili(a); setDeger(a.deger); };

    return (
        <div className="space-y-6">
            {GRUPLAR.map(g => (
            <section key={g.kod} className="space-y-3">
            <p className="text-sm font-bold text-slate-800">{g.ad}</p>
            <DataTable<TaramaAyari>
                data={(ayarlar ?? []).filter(a => a.grup === g.kod)} rowKey="kod" loading={!ayarlar} emptyIcon={SlidersHorizontal} onRowClick={duzenle}
                columns={[
                    { key: 'ad', header: 'Ayar', sortable: false, grow: true, align: 'left', render: a => <div className="text-sm"><span className="font-semibold text-slate-900">{a.ad}</span><span className="block text-slate-600">{a.aciklama}</span></div> },
                    { key: 'deger', header: 'Değer', sortable: false, width: '200px', align: 'right', render: a => <span className="text-sm font-semibold tabular-nums text-slate-800">{degerYaz(a)}</span> },
                    { key: 'updated_at', header: 'Son Değişiklik', sortable: false, width: '190px', align: 'left', render: a => (a.guncelleyen ? <div className="text-sm text-slate-600"><DateDisplay date={a.updated_at} format="datetime" /><span className="block whitespace-nowrap text-xs text-slate-500">{a.guncelleyen}</span></div> : <span className="text-sm text-slate-400">-</span>) },
                    { key: 'actions', render: a => <TableActions items={[{ islem: 'duzenle', yetki: 'SANCTION:PARAM_EDIT', onClick: () => duzenle(a) }]} /> },
                ]}
            />
            </section>
            ))}
            {secili && (
                <Modal isOpen onClose={() => setSecili(null)} title="Ayarı Düzenle" altBaslik={secili.ad} size="sm" isBusy={kaydediliyor} footer={<ModalFooter onCancel={() => setSecili(null)} onSubmit={kaydet} submitYetki="SANCTION:PARAM_EDIT" loading={kaydediliyor} disabled={(secili.birim !== 'METIN' && !deger.trim()) || deger === secili.deger} />}>
                    <div className="space-y-4">
                        <p className="text-sm text-slate-600">{secili.aciklama}</p>
                        {secili.birim === 'EVET_HAYIR'
                            ? <CustomSelect label="Değer" value={deger} onChange={v => setDeger(v as string)} options={[{ value: '1', label: 'Açık' }, { value: '0', label: 'Kapalı' }]} />
                            : secili.birim === 'METIN' ? <FormInput label="Değer" maxLength={500} value={deger} onChange={e => setDeger(e.target.value)} helperText={secili.varsayilan ? `İlk değer: ${secili.varsayilan}` : undefined} />
                            : <FormInput label={`Değer (${BIRIM[secili.birim] ?? ''})`} type="number" min={secili.minVal ?? undefined} max={secili.maxVal ?? undefined} value={deger} onChange={e => setDeger(e.target.value)} helperText={`${secili.minVal?.toLocaleString('tr-TR')} ile ${secili.maxVal?.toLocaleString('tr-TR')} arası. İlk değer: ${degerYaz(secili, secili.varsayilan)}`} />}
                    </div>
                </Modal>
            )}
        </div>
    );
}
