import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import MoneyInput from '@/components/ui/MoneyInput';
import RadioGroup from '@/components/ui/RadioGroup';
import StatusBadge from '@/components/ui/StatusBadge';
import { getUserErrorMessage } from '@/lib/error-utils';
import { kimNeZaman } from '@/lib/format-utils';
import { orneklemApi, type InceleSonucu, type OrneklemDetayi } from '@/lib/orneklem-api';
import { adet, hucre, INCELEME_SONUCU, kayitAdi, TARAMA_SUTUNLARI, taramaSonucu } from '@/lib/sampling';
import { ONCE_KAYDEDIN, eksikler, yazin } from '@/lib/kapali';

interface Props { orneklem: OrneklemDetayi; sira: number; onSec: (sira: number) => void; onKaydedildi: (o: OrneklemDetayi) => void; onClose: () => void }

/** Örneklemdeki tek kaydın bütün bilgileri ve inceleme sonucu. Kaydedince sıradaki incelenmemiş kayda geçer. */
export default function KayitPenceresi({ orneklem: o, sira, onSec, onKaydedildi, onClose }: Props) {
    const { showToast } = useToast();
    const kayit = o.kayitlar[sira - 1];
    const tarama = taramaSonucu(kayit.veri);
    // Taramanın bulduğu sonuç dolu gelir; müfettiş kaydedene kadar kayıt incelenmiş sayılmaz.
    const ilkSonuc = kayit.sonuc ?? tarama?.sonuc ?? '', ilkAciklama = kayit.sonuc ? kayit.aciklama ?? '' : tarama?.aciklama ?? '';
    const [sonuc, setSonuc] = useState<InceleSonucu | ''>(ilkSonuc);
    const [aciklama, setAciklama] = useState(ilkAciklama);
    const [hatali, setHatali] = useState(kayit.hataliTutar === null ? '' : String(kayit.hataliTutar));
    const [bekliyor, setBekliyor] = useState(false);
    const parasal = o.method === 'Parasal Birim', tutarSutunu = o.parametreler.tutarKolonu;
    const degisti = sonuc !== ilkSonuc || aciklama !== ilkAciklama || hatali !== (kayit.hataliTutar === null ? '' : String(kayit.hataliTutar));
    const aciklamali = Boolean(sonuc) && (sonuc !== 'UYGUN' || tarama?.sonuc === 'AYKIRI');
    const eksik = eksikler(!sonuc && 'Sonuç seçin.', parasal && sonuc === 'AYKIRI' && !Number(hatali) && 'Hatalı tutarı yazın.', aciklamali && yazin(aciklama, 'Açıklamayı', 5));

    const kaydet = async (yeni: InceleSonucu | null) => {
        setBekliyor(true);
        try {
            const guncel = await orneklemApi.incele(o.id, [{ sira, sonuc: yeni, ...(yeni && { aciklama: aciklama.trim() }), ...(parasal && yeni === 'AYKIRI' && { hataliTutar: Number(hatali) }) }]);
            onKaydedildi(guncel);
            const siradaki = yeni && (guncel.kayitlar.find(k => k.sira > sira && !k.sonuc) ?? guncel.kayitlar.find(k => !k.sonuc));
            if (siradaki) onSec(siradaki.sira); else onClose();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İnceleme kaydedilemedi.'), 'error');
            setBekliyor(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onClose} title="Kayıt İncelemesi" altBaslik={kayitAdi(kayit.veri)} size="xl" isBusy={bekliyor} kaydedilmemis={degisti}
            footer={
                <ModalFooter
                    onCancel={onClose} onSubmit={o.incelenebilir ? () => kaydet(sonuc as InceleSonucu) : undefined} submitText={o.incelenebilir ? (o.kayitlar.some(k => !k.sonuc && k.sira !== sira) ? 'Kaydet ve İlerle' : 'Kaydet') : undefined} loading={bekliyor} disabled={eksik}
                    extraLeft={
                        <div className="flex items-center gap-1">
                            <Button variant="ghost" size="sm" aria-label="Önceki kayıt" disabled={sira === 1 ? 'İlk kayıttasınız.' : degisti && ONCE_KAYDEDIN} bekle={bekliyor} onClick={() => onSec(sira - 1)}><ChevronLeft size={18} /></Button>
                            <span className="text-sm tabular-nums text-slate-600">{adet(sira)} / {adet(o.kayitlar.length)}</span>
                            <Button variant="ghost" size="sm" aria-label="Sonraki kayıt" disabled={sira === o.kayitlar.length ? 'Son kayıttasınız.' : degisti && ONCE_KAYDEDIN} bekle={bekliyor} onClick={() => onSec(sira + 1)}><ChevronRight size={18} /></Button>
                        </div>
                    }
                />
            }
        >
            <div className="space-y-5">
                <DetailMetaGrid columns={4} items={Object.entries(kayit.veri).filter(([ad, d]) => d !== '' && d !== null && d !== '-' && ad !== TARAMA_SUTUNLARI[0]).map(([ad, d]) => (
                    { label: ad, value: hucre(d, ad), ...(String(d).length > 60 && { colSpan: 2 as const }) }
                ))} />
                {tarama && <p className="flex flex-wrap items-center gap-2 text-sm text-slate-700">Tarama sonucu: <StatusBadge value={tarama.ad} size="sm" /></p>}
                {o.incelenebilir ? (
                    <>
                        <RadioGroup label="Sonuç" direction="horizontal" value={sonuc} onChange={v => { setSonuc(v as InceleSonucu); if (v !== ilkSonuc && aciklama === tarama?.aciklama) setAciklama(''); }} options={Object.entries(INCELEME_SONUCU).map(([value, label]) => ({ value, label }))} />
                        {sonuc === 'INCELENEMEDI' && <p className="text-sm text-slate-600">Belgesine ulaşılamayan kayıt, hesapta aykırı sayılır.</p>}
                        {parasal && sonuc === 'AYKIRI' && tutarSutunu && (
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <MoneyInput label="Hatalı Tutar" required value={hatali} onChange={e => setHatali(e.target.value)} helperText={`Kaydın ${hucre(kayit.veri[tutarSutunu], tutarSutunu)} TL tutarının ne kadarı hatalı?`} />
                            </div>
                        )}
                        <FormTextarea label="Açıklama" required={aciklamali} rows={3} maxLength={2000} value={aciklama} onChange={e => setAciklama(e.target.value)} placeholder={sonuc === 'AYKIRI' ? 'Örn. Tahsisat yazısında ikinci imza yok' : aciklamali && sonuc === 'UYGUN' ? 'Taramada aykırı çıkan kaydın neden uygun olduğu' : undefined} />
                        {kayit.sonuc && (
                            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                                <span>{kimNeZaman(kayit.inceleyen, kayit.incelemeAni)}</span>
                                <Button variant="ghost" size="sm" bekle={bekliyor} onClick={() => kaydet(null)}>İşareti Kaldır</Button>
                            </div>
                        )}
                    </>
                ) : (
                    <DetailMetaGrid columns={2} items={[
                        { label: 'Sonuç', value: kayit.sonuc ? <StatusBadge value={INCELEME_SONUCU[kayit.sonuc]} size="sm" /> : 'İncelenmedi' }, { label: 'İnceleyen', value: kayit.inceleyen && kimNeZaman(kayit.inceleyen, kayit.incelemeAni) },
                        ...(kayit.hataliTutar !== null ? [{ label: 'Hatalı Tutar', value: `${hucre(kayit.hataliTutar, 'tutar')} TL` }] : []), { label: 'Açıklama', value: kayit.aciklama, colSpan: 2 as const },
                    ]} />
                )}
            </div>
        </Modal>
    );
}
