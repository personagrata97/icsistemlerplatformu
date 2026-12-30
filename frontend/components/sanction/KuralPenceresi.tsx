'use client';

import React, { useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { kimNeZaman } from '@/lib/format-utils';
import { sanctionApi } from '@/lib/sanction-api';
import type { AyarEtkisi, TaramaAyari } from '@/lib/yaptirim';
import { eksikler, yazin } from '@/lib/kapali';

const BIRIM: Record<string, string> = { PUAN: 'puan', GUN: 'gün', IS_GUNU: 'iş günü', AY: 'ay', ADET: 'adet', TL: 'TL' };
export const kuralDegeri = (a: TaramaAyari, deger = a.deger) => (a.birim === 'METIN' ? deger || 'Girilmedi' : a.birim === 'EVET_HAYIR' ? (deger === '1' ? 'Açık' : 'Kapalı') : a.birim === 'YUZDE' ? `%${Number(deger).toLocaleString('tr-TR')}` : `${Number(deger).toLocaleString('tr-TR')} ${BIRIM[a.birim] ?? ''}`);
const EN_AZ = 10;

/** Kuralı değiştirme önerisi ya da bekleyen önerinin onayı. Değişikliğin eldeki veriye etkisi kaydetmeden görülür. */
export default function KuralPenceresi({ kural: a, onClose, onDegisti }: { kural: TaramaAyari; onClose: () => void; onDegisti: () => void }) {
    const { showToast } = useToast();
    const [deger, setDeger] = useState(a.deger);
    const [gerekce, setGerekce] = useState('');
    const [etki, setEtki] = useState<{ deger: string; sonuc: AyarEtkisi | null } | null>(null);
    const [suren, setSuren] = useState<string | null>(null);
    const olculur = a.grup === 'SENARYO' || (a.grup === 'RISK' && a.kod !== 'incelemeAraligi');

    const calistir = async (ad: string, is: () => Promise<unknown>, ileti: string | ((s: any) => string)) => {
        setSuren(ad);
        try {
            const sonuc = await is();
            showToast(typeof ileti === 'string' ? ileti : ileti(sonuc), 'success');
            onDegisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İşlem yapılamadı.'), 'error');
            setSuren(null);
        }
    };
    const olc = async (d: string) => {
        setSuren('etki');
        try {
            setEtki({ deger: d, sonuc: await sanctionApi.previewParameter(a.kod, d) });
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Etkisi hesaplanamadı.'), 'error');
        } finally {
            setSuren(null);
        }
    };
    const onerilen = a.oneri && olculur ? a.oneri.deger : null;
    // Onaylayan, etkisini görerek karar verir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => { if (onerilen !== null) olc(onerilen); }, [onerilen]);
    const etkiTablosu = etki?.sonuc && (
        <div className="overflow-hidden rounded-xl border border-slate-200 text-sm">
            <div className="grid grid-cols-[1fr_5rem_5rem] gap-x-4 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-600"><span>{etki.sonuc.baslik}</span><span className="text-right">Şimdi</span><span className="text-right">Yeni</span></div>
            {etki.sonuc.satirlar.length === 0 ? <p className="px-4 py-3 text-slate-600">İki değerde de uyarı çıkmıyor.</p> : etki.sonuc.satirlar.map(r => (
                <div key={r.ad} className="grid grid-cols-[1fr_5rem_5rem] gap-x-4 border-b border-slate-100 px-4 py-2 tabular-nums last:border-0"><span className="text-slate-700">{r.ad}</span><span className="text-right text-slate-600">{r.simdi.toLocaleString('tr-TR')}</span><span className={`text-right ${r.simdi === r.yeni ? 'text-slate-600' : 'font-semibold text-slate-900'}`}>{r.yeni.toLocaleString('tr-TR')}</span></div>
            ))}
        </div>
    );

    if (a.oneri) {
        const o = a.oneri;
        return (
            <Modal
                isOpen onClose={onClose} title="Kural Değişikliği" altBaslik={a.ad} size="md" isBusy={!!suren && suren !== 'etki'}
                footer={o.benim
                    ? <ModalFooter onCancel={onClose} cancelText="Kapat" submitText="Geri Çek" loading={suren === 'geriCek'} bekle={!!suren} onSubmit={() => calistir('geriCek', () => sanctionApi.withdrawParameter(a.kod), 'Değişiklik geri çekildi.')} />
                    : (
                        <ModalFooter onCancel={onClose} submitText="Onayla" loading={suren === 'onayla'} bekle={!!suren} onSubmit={() => calistir('onayla', () => sanctionApi.approveParameter(a.kod), 'Değişiklik onaylandı.')}>
                            <Button variant="secondary" isLoading={suren === 'geriCevir'} bekle={!!suren} disabled={yazin(gerekce, 'Geri çevirme gerekçesini', EN_AZ)} onClick={() => calistir('geriCevir', () => sanctionApi.rejectParameter(a.kod, gerekce.trim()), 'Değişiklik geri çevrildi.')}>Geri Çevir</Button>
                        </ModalFooter>
                    )}
            >
                <div className="space-y-5">
                    <DetailMetaGrid items={[{ label: 'Şimdiki Değer', value: kuralDegeri(a) }, { label: 'Önerilen Değer', value: kuralDegeri(a, o.deger) }, { label: 'Öneren', value: kimNeZaman(o.oneren, o.tarih), colSpan: 2 }, { label: 'Gerekçe', value: o.gerekce, colSpan: 2 }]} />
                    {suren === 'etki' ? <p className="text-sm text-slate-500">Etkisi hesaplanıyor...</p> : etkiTablosu}
                    {!o.benim && <FormTextarea label="Geri Çevirme Gerekçesi" rows={3} maxLength={1000} helperText={`Yalnızca geri çevirirken yazılır, en az ${EN_AZ} karakter`} value={gerekce} onChange={e => setGerekce(e.target.value)} />}
                </div>
            </Modal>
        );
    }

    const ayni = deger.trim() === a.deger, bos = a.birim !== 'METIN' && !deger.trim();
    const degerYok = bos ? 'Yeni değeri yazın.' : ayni && 'Değeri değiştirmediniz.';
    return (
        <Modal
            isOpen onClose={onClose} title="Kuralı Değiştir" altBaslik={a.ad} size="md" isBusy={!!suren} kaydedilmemis={!ayni}
            footer={<ModalFooter onCancel={onClose} submitYetki="SANCTION:PARAM_EDIT" loading={suren === 'kaydet'} bekle={!!suren} disabled={eksikler(degerYok, yazin(gerekce, 'Gerekçeyi', EN_AZ))} onSubmit={() => calistir('kaydet', () => sanctionApi.proposeParameter(a.kod, deger.trim(), gerekce.trim()), (s: { onayda: boolean }) => (s.onayda ? 'Değişiklik onaya gönderildi.' : 'Kural değişti.'))} />}
        >
            <div className="space-y-4">
                {a.aciklama && <p className="text-sm text-slate-600">{a.aciklama}</p>}
                {a.birim === 'EVET_HAYIR'
                    ? <CustomSelect label="Değer" value={deger} onChange={v => setDeger(v as string)} options={[{ value: '1', label: 'Açık' }, { value: '0', label: 'Kapalı' }]} />
                    : a.birim === 'METIN' ? <FormInput label="Değer" maxLength={500} value={deger} onChange={e => setDeger(e.target.value)} helperText={a.varsayilan ? `İlk değer: ${a.varsayilan}` : undefined} />
                        : <FormInput label={`Değer (${BIRIM[a.birim] ?? ''})`} type="number" min={a.minVal ?? undefined} max={a.maxVal ?? undefined} value={deger} onChange={e => setDeger(e.target.value)} helperText={`${a.minVal?.toLocaleString('tr-TR')} ile ${a.maxVal?.toLocaleString('tr-TR')} arası. İlk değer: ${kuralDegeri(a, a.varsayilan)}`} />}
                {olculur && <Button size="sm" variant="secondary" isLoading={suren === 'etki'} bekle={!!suren} disabled={degerYok} onClick={() => olc(deger.trim())}>Etkisini Göster</Button>}
                {etki?.deger === deger.trim() && etkiTablosu}
                <FormTextarea label="Gerekçe" required rows={3} maxLength={1000} helperText={`En az ${EN_AZ} karakter`} value={gerekce} onChange={e => setGerekce(e.target.value)} />
            </div>
        </Modal>
    );
}
