import { useState } from 'react';
import { Calculator } from 'lucide-react';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import { useToast } from '@/components/Toast';
import { auditApi } from '@/lib/audit-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { adet, GUVEN_DUZEYLERI, sayiCoz } from '@/lib/sampling';

export interface BuyuklukParametreleri { guven: string; tolere: string; beklenen: string; tolereTutar: string; beklenenTutar: string }
export const VARSAYILAN_PARAMETRELER: BuyuklukParametreleri = { guven: '95', tolere: '5', beklenen: '0', tolereTutar: '', beklenenTutar: '0' };

interface Props {
    parasal?: boolean;
    deger: BuyuklukParametreleri;
    onChange: (deger: BuyuklukParametreleri) => void;
    evren?: number;
    /** Parasal birim hesabında evrenin toplam tutarı */
    defterDegeri?: number | null;
    onHesap?: (buyukluk: number) => void;
}

/** Örneklem büyüklüğü parametreleri ve hesabı. Hesaplayıcı ile örneklem oluşturma ekranları aynı bileşeni kullanır. */
export default function SampleSizeFields({ parasal = false, deger, onChange, evren, defterDegeri, onHesap }: Props) {
    const { showToast } = useToast();
    const [hesaplaniyor, setHesaplaniyor] = useState(false);
    const [sonuc, setSonuc] = useState<{ buyukluk: number; izin: number | null } | null>(null);

    const degistir = (alan: keyof BuyuklukParametreleri, yeni: string) => {
        setSonuc(null);
        onChange({ ...deger, [alan]: yeni });
    };

    const hesapla = async () => {
        const tolereTutar = sayiCoz(deger.tolereTutar);
        if (parasal && !defterDegeri) return showToast('Önce evrenin toplam tutarını belirtin.', 'error');
        if (parasal && !tolereTutar) return showToast('Tolere edilebilir hata tutarını girin.', 'error');
        if (!parasal && !sayiCoz(deger.tolere)) return showToast('Tolere edilebilir sapma oranını girin.', 'error');
        setHesaplaniyor(true);
        try {
            const r = await auditApi.calculateSampleSize({
                guvenDuzeyi: Number(deger.guven),
                ...(evren ? { evren } : {}),
                ...(parasal
                    ? { yontem: 'PARASAL' as const, defterDegeri: defterDegeri as number, tolereEdilebilirTutar: tolereTutar as number, beklenenTutar: sayiCoz(deger.beklenenTutar) ?? 0 }
                    : { yontem: 'NITELIK' as const, tolereEdilebilirOran: sayiCoz(deger.tolere) as number, beklenenOran: sayiCoz(deger.beklenen) ?? 0 }),
            });
            setSonuc({ buyukluk: r.sampleSize, izin: r.allowedDeviations });
            onHesap?.(r.sampleSize);
        } catch (e) {
            setSonuc(null);
            showToast(getUserErrorMessage(e, 'Örneklem büyüklüğü hesaplanamadı.'), 'error');
        } finally {
            setHesaplaniyor(false);
        }
    };

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <CustomSelect label="Güven Düzeyi" value={deger.guven} onChange={v => degistir('guven', v as string)} options={GUVEN_DUZEYLERI} />
                {parasal ? (
                    <>
                        <FormInput label="Tolere Edilebilir Hata (TL)" inputMode="decimal" value={deger.tolereTutar} onChange={e => degistir('tolereTutar', e.target.value)} />
                        <FormInput label="Beklenen Hata (TL)" inputMode="decimal" value={deger.beklenenTutar} onChange={e => degistir('beklenenTutar', e.target.value)} />
                    </>
                ) : (
                    <>
                        <FormInput label="Tolere Edilebilir Sapma %" type="number" min="0.1" max="50" step="0.5" value={deger.tolere} onChange={e => degistir('tolere', e.target.value)} />
                        <FormInput label="Beklenen Sapma %" type="number" min="0" max="50" step="0.5" value={deger.beklenen} onChange={e => degistir('beklenen', e.target.value)} />
                    </>
                )}
            </div>
            <div className="flex flex-wrap items-center gap-3">
                <Button type="button" variant="secondary" size="sm" leftIcon={<Calculator size={14} />} onClick={hesapla} isLoading={hesaplaniyor}>
                    Büyüklüğü Hesapla
                </Button>
                {sonuc && (
                    <p className="text-sm text-slate-700" role="status">
                        <strong className="text-primary tabular-nums">{adet(sonuc.buyukluk)} kayıt</strong>
                        {sonuc.izin === null ? ' seçin.' : ` seçin; ${sonuc.izin === 0 ? 'hiç sapma çıkmazsa' : `en fazla ${adet(sonuc.izin)} sapma çıkarsa`} kontrole güvenilebilir.`}
                    </p>
                )}
            </div>
        </div>
    );
}
