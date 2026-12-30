'use client';

import React, { useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import FormTextarea from '@/components/ui/FormTextarea';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import RadioGroup from '@/components/ui/RadioGroup';
import StatusBadge from '@/components/ui/StatusBadge';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';
import { ekOnayVer } from '@/lib/is-akisi-api';
import { sanctionApi } from '@/lib/sanction-api';
import { dogumYaz, ESLESME_DURUMU, ESLESME_TURU, KAYIT_TURU, type EslesmeDetayi, type EslesmeIslemi, type EslesmeSonucu } from '@/lib/yaptirim';
import NotListesi from './NotListesi';
import { eksikler, yazin } from '@/lib/kapali';

const BASARILI: Record<EslesmeIslemi, string> = { KARAR: 'Sonuç kaydedildi.', GERI_CEK: 'Eşleşme yeniden incelemenizde.', IADE_ET: 'Eşleşme inceleyene iade edildi.', ONAYLA: 'Eşleşmenin sonucu onaylandı.', YENIDEN_AC: 'Eşleşme yeniden incelemeye alındı.' };

/** Müşteri ile listedeki kayıt yan yana gösterilir; sonuç gerekçesiyle aynı pencerede yazılır ve onaylanır. */
export default function EslesmeKarariPenceresi({ id, onClose, onKaydedildi }: { id: string; onClose: () => void; onKaydedildi: () => void }) {
    const { showToast } = useToast();
    const [e, setE] = useState<EslesmeDetayi | null>(null);
    const [sonuc, setSonuc] = useState<EslesmeSonucu | ''>('');
    const [gerekce, setGerekce] = useState('');
    /** Sonuçlanmış eşleşmede gerekçe alanı, yeniden inceleme istenince açılır. */
    const [yeniden, setYeniden] = useState(false);
    const [suren, setSuren] = useState<EslesmeIslemi | null>(null);
    useEffect(() => {
        sanctionApi.getMatch(id).then(setE).catch(hata => { showToast(getUserErrorMessage(hata, 'Eşleşme okunamadı.'), 'error'); onClose(); });
        // Pencere bir eşleşme için bir kez okur.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);

    const uygula = async ({ islem, ekOnay }: EslesmeDetayi['islemler'][number]) => {
        setSuren(islem);
        try {
            if (ekOnay) await ekOnayVer(ekOnay);
            else if (islem === 'KARAR') await sanctionApi.decideMatch(id, sonuc as EslesmeSonucu, gerekce.trim());
            else await sanctionApi.matchWorkflow(id, islem, gerekce.trim() || undefined);
            showToast(ekOnay ? 'Onay verildi.' : islem === 'KARAR' && onayaGider ? 'Sonuç onaya gönderildi.' : BASARILI[islem], 'success');
            onKaydedildi();
        } catch (hata) {
            showToast(getUserErrorMessage(hata, 'İşlem yapılamadı.'), 'error');
            setSuren(null);
        }
    };

    const onayaGider = !!sonuc && !!e?.onayGerekir[sonuc];
    const islemler = e?.islemler ?? [];
    const karar = islemler.some(i => i.islem === 'KARAR');
    const birincil = islemler.find(i => i.gorunum === 'birincil') ?? islemler[0];
    const kapali = (i: typeof birincil) => i.engel || eksikler(i.islem === 'KARAR' && !sonuc && 'Sonuç seçin.', !!i.not?.zorunlu && yazin(gerekce, 'Gerekçeyi', i.not.enAz ?? 1));
    const sonuclandi = birincil?.islem === 'YENIDEN_AC' && !yeniden;
    const notIster = sonuclandi ? undefined : islemler.find(i => i.not && !i.ekOnay);

    const satirlar: [string, React.ReactNode, React.ReactNode][] = e ? [
        ['Ad', e.musteri.ad, e.kayit.ad],
        ['Diğer adlar', null, e.kayit.digerAdlar.slice(0, 15).join(', ') + (e.kayit.digerAdlar.length > 15 ? ` ve ${e.kayit.digerAdlar.length - 15} ad daha` : '')],
        ['Tür', KAYIT_TURU[e.musteri.tur] ?? e.musteri.tur, KAYIT_TURU[e.kayit.tur] ?? e.kayit.tur],
        ['Doğum tarihi', e.musteri.dogumTarihi && formatDate(e.musteri.dogumTarihi), dogumYaz(e.kayit.dogumTarihleri)],
        ['Uyruk', e.musteri.uyruk, e.kayit.uyruk],
        ['Kimlik / karar no', e.musteri.kimlik === '-' ? null : e.musteri.kimlik, e.kayit.kararNo],
        ['Açıklama', null, e.kayit.aciklama],
    ] : [];

    return (
        <Modal
            isOpen onClose={onClose} title="Eşleşme" altBaslik={e?.musteri.ad} size="xl" isBusy={!!suren} kaydedilmemis={!!gerekce.trim()}
            footer={sonuclandi ? (
                <ModalFooter onCancel={onClose} cancelText="Kapat"><Button variant="secondary" onClick={() => setYeniden(true)}>{birincil.ad}</Button></ModalFooter>
            ) : birincil ? (
                <ModalFooter onCancel={onClose} submitText={birincil.islem === 'KARAR' && onayaGider ? 'Onaya Gönder' : birincil.ad} loading={suren === birincil.islem} disabled={kapali(birincil)} bekle={!!suren} onSubmit={() => uygula(birincil)}>
                    {islemler.filter(i => i !== birincil).map(i => <Button key={i.islem} variant="secondary" isLoading={suren === i.islem} disabled={kapali(i)} bekle={!!suren} onClick={() => uygula(i)}>{i.ad}</Button>)}
                </ModalFooter>
            ) : <ModalFooter onCancel={onClose} cancelText="Kapat" />}
        >
            {!e ? <LoadingState message="Eşleşme yükleniyor..." /> : (
                <div className="space-y-5">
                    {e.kayit.listedenCikti && <Alert variant="warning" title="Bu kayıt artık listede yok" description="Yayımlayan kuruluş kaydı listeden çıkardı." />}
                    <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge value={ESLESME_DURUMU[e.durum]} />
                        <Badge>{ESLESME_TURU[e.eslesmeTuru] ?? e.eslesmeTuru}</Badge>
                        <span className="text-sm text-slate-600">Benzerlik {e.skor}{e.eslesenAd && e.eslesenAd !== e.kayit.ad ? `, listede eşleşen ad: ${e.eslesenAd}` : ''}</span>
                    </div>
                    {e.durum === 'ONAYDA' && e.oneri && <Alert title={`Önerilen sonuç: ${ESLESME_DURUMU[e.oneri]}`} description={e.oneri === 'DOGRULANDI' ? 'Onaylanınca müşteri şüpheli işlem yönünden de incelemeye alınır.' : undefined} />}
                    <div className="overflow-hidden rounded-xl border border-slate-200">
                        <div className="grid grid-cols-[6rem_1fr_1fr] gap-x-4 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-600 sm:grid-cols-[8rem_1fr_1fr]">
                            <span /><span>Müşteri</span><span>{e.kayit.liste}</span>
                        </div>
                        {satirlar.filter(([, a, b]) => a || b).map(([ad, a, b]) => (
                            <div key={ad} className="grid grid-cols-[6rem_1fr_1fr] gap-x-4 border-b border-slate-100 px-4 py-2 text-sm last:border-0 sm:grid-cols-[8rem_1fr_1fr]">
                                <span className="text-slate-500">{ad}</span>
                                <span className="min-w-0 break-words text-slate-800">{a || '-'}</span>
                                <span className="min-w-0 break-words text-slate-800">{b || '-'}</span>
                            </div>
                        ))}
                    </div>
                    {karar && (
                        <RadioGroup
                            label="Sonuç" value={sonuc} onChange={s => setSonuc(s as EslesmeSonucu)}
                            options={[
                                { value: 'YANLIS_ESLESME', label: 'Yanlış eşleşme', description: 'Müşteri listedeki kişi ya da kuruluş değil.' },
                                { value: 'DOGRULANDI', label: 'Eşleşme doğru', description: 'Müşteri listedeki kişi ya da kuruluşun kendisi. Şüpheli işlem yönünden de incelemeye alınır.' },
                            ]}
                        />
                    )}
                    {notIster && (
                        <FormTextarea
                            label={karar || !islemler.some(i => i.islem === 'IADE_ET') ? 'Gerekçe' : 'İade Gerekçesi'} required={birincil === notIster} rows={3} maxLength={4000} value={gerekce} onChange={x => setGerekce(x.target.value)}
                            helperText={birincil === notIster ? 'En az 10 karakter' : 'Yalnızca iade ederken yazılır, en az 10 karakter'} placeholder={karar ? 'Doğum tarihi, uyruk ve kimlik karşılaştırmasının sonucunu yazın' : undefined}
                        />
                    )}
                    {birincil?.engel && !sonuclandi && <Alert size="sm" variant="warning" title={birincil.engel} />}
                    <NotListesi baslik="Önceki Değerlendirmeler" notlar={e.notlar} />
                </div>
            )}
        </Modal>
    );
}
