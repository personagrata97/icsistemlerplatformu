import { useEffect, useRef, useState } from 'react';
import CustomSelect from '@/components/ui/CustomSelect';
import MoneyInput from '@/components/ui/MoneyInput';
import PercentInput from '@/components/ui/PercentInput';
import { getUserErrorMessage } from '@/lib/error-utils';
import { orneklemApi } from '@/lib/orneklem-api';
import { adet, GUVEN_DUZEYLERI } from '@/lib/sampling';

export interface BuyuklukDegerleri { guven: string; sinir: string; beklenen: string; sinirTutar: string; beklenenTutar: string; siklik: string }
export const ILK_BUYUKLUK: BuyuklukDegerleri = { guven: '95', sinir: '5', beklenen: '0', sinirTutar: '', beklenenTutar: '', siklik: '' };

interface Props {
    parasal: boolean;
    deger: BuyuklukDegerleri;
    onChange: (d: BuyuklukDegerleri) => void;
    evren?: number;
    evrenTutari?: number | null;
    sikliklar?: { ad: string; enAz: number }[];
    /** Hesaplanan büyüklük; hesaplanamıyorsa null */
    onHesap?: (kayit: number | null) => void;
}

/** Kaç kayıt inceleneceğini belirleyen alanlar. Değer değiştikçe gereken kayıt sayısı yeniden hesaplanır. */
export default function BuyuklukAlanlari({ parasal, deger, onChange, evren, evrenTutari, sikliklar, onHesap }: Props) {
    const [sonuc, setSonuc] = useState<{ kayit: number; izin: number | null; enAzKayit: number | null } | null>(null);
    const [hata, setHata] = useState('');
    const bildir = useRef(onHesap);
    bildir.current = onHesap;
    const yaz = (alan: keyof BuyuklukDegerleri, v: string) => onChange({ ...deger, [alan]: v });
    const { guven, sinir, beklenen, sinirTutar, beklenenTutar, siklik } = deger;
    const hazir = parasal ? Boolean(evrenTutari && Number(sinirTutar)) : Number(sinir) > 0;

    useEffect(() => {
        let guncel = true;
        const yerlestir = (s: typeof sonuc, h = '') => { if (guncel) { setSonuc(s); setHata(h); bildir.current?.(s?.kayit ?? null); } };
        if (!hazir) { yerlestir(null); return; }
        const t = setTimeout(() => {
            orneklemApi.buyukluk({
                parasal, guvenDuzeyi: Number(guven), evren: evren || undefined, siklik: siklik || undefined,
                ...(parasal ? { evrenTutari: evrenTutari ?? 0, tolereTutar: Number(sinirTutar), beklenenTutar: Number(beklenenTutar) || 0 } : { kabulSiniri: Number(sinir), beklenen: Number(beklenen) || 0 }),
            }).then(s => yerlestir(s)).catch(e => yerlestir(null, getUserErrorMessage(e, 'Örneklem büyüklüğü hesaplanamadı.')));
        }, 300);
        return () => { guncel = false; clearTimeout(t); };
    }, [hazir, parasal, evren, evrenTutari, guven, sinir, beklenen, sinirTutar, beklenenTutar, siklik]);

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                    <CustomSelect label="Güven Düzeyi" value={guven} onChange={v => yaz('guven', v as string)} options={GUVEN_DUZEYLERI} />
                    <p className="text-xs text-slate-500">Sonucun doğru çıkma ihtimali. Yükseldikçe incelenecek kayıt artar.</p>
                </div>
                {parasal ? (
                    <>
                        <MoneyInput label="Kabul Sınırı" required value={sinirTutar} onChange={e => yaz('sinirTutar', e.target.value)} helperText="Toplam tutarda en çok ne kadar hatayı kabul edersiniz?" />
                        <MoneyInput label="Beklenen Hata" value={beklenenTutar} onChange={e => yaz('beklenenTutar', e.target.value)} helperText="Önceki denetimden bildiğiniz hata. Bilmiyorsanız boş bırakın." />
                    </>
                ) : (
                    <>
                        <PercentInput label="Kabul Sınırı" required min="0.1" max="50" step="0.5" value={sinir} onChange={e => yaz('sinir', e.target.value)} helperText="100 kayıttan en çok kaçının aykırı olmasını kabul edersiniz?" />
                        <PercentInput label="Beklenen Aykırılık" min="0" max="50" step="0.5" value={beklenen} onChange={e => yaz('beklenen', e.target.value)} helperText="Önceki denetimden bildiğiniz oran. Bilmiyorsanız 0 bırakın." />
                    </>
                )}
                {sikliklar && (
                    <div className="space-y-1.5">
                        <CustomSelect label="Kontrol Sıklığı" value={siklik} onChange={v => yaz('siklik', v as string)} options={[{ value: '', label: 'Belirtilmedi' }, ...sikliklar.map(s => ({ value: s.ad, label: `${s.ad} (en az ${s.enAz} kayıt)` }))]} />
                        <p className="text-xs text-slate-500">Kontrolün ne sıklıkla yapıldığı. Seçerseniz Denetim Kuralları&apos;ndaki en az sayının altına inilmez.</p>
                    </div>
                )}
            </div>
            {sonuc && (
                <p className="rounded-lg bg-slate-50 px-3.5 py-3 text-sm text-slate-700" role="status">
                    <strong className="tabular-nums text-slate-900">{adet(sonuc.kayit)} kayıt</strong> incelemek yeterli.
                    {sonuc.izin !== null && ` ${sonuc.izin === 0 ? 'Hiç aykırı kayıt çıkmazsa' : `En çok ${adet(sonuc.izin)} aykırı kayıt çıkarsa`} kontrole güvenilebilir.`}
                    {parasal && !Number(beklenenTutar) && ' Hiç hata çıkmazsa tutarlara güvenilebilir.'}
                    {sonuc.enAzKayit === sonuc.kayit && ` Sayı, ${siklik.toLocaleLowerCase('tr-TR')} kontrol için en az ${adet(sonuc.enAzKayit)} kayıt kuralından geliyor.`}
                </p>
            )}
            {hata && <p className="text-sm text-red-600" role="alert">{hata}</p>}
        </div>
    );
}
