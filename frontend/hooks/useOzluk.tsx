import { useCallback, useEffect, useState } from 'react';
import ConfirmModal from '@/components/ConfirmModal';
import { useToast } from '@/components/Toast';
import EgitimPenceresi from '@/components/shared/ozluk/EgitimPenceresi';
import OzlukPenceresi from '@/components/shared/ozluk/OzlukPenceresi';
import type { TableActionsItem } from '@/components/ui/TableActions';
import type { EkipModulu } from '@/lib/ekip-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { ozlukApi, type Ozluk, type OzlukKaydi, type OzlukTuru } from '@/lib/ozluk-api';

export const OZLUK_ADI: Record<OzlukTuru, string> = { egitimler: 'Eğitim', sertifikalar: 'Sertifika', deneyimler: 'Deneyim', ogrenimler: 'Öğrenim', gorevler: 'Görev değişikliği' };
const OZLUK_BASLIGI: Record<OzlukTuru, string> = { ...OZLUK_ADI, gorevler: 'Görev Değişikliği' };
type Acik = { [T in OzlukTuru]: { tur: T; kayit?: OzlukKaydi[T] } }[OzlukTuru];

/** Kişinin özlük kayıtları ve bunları ekleme, düzenleme, silme pencereleri. Kendi ekranında kisi "ben", yöneticinin ekranında personelin kimliğidir. */
export default function useOzluk(kisi: string, kisiAdi?: string, modul?: EkipModulu) {
    const { showToast } = useToast();
    const [ozluk, setOzluk] = useState<Ozluk | null>(null);
    const [acik, setAcik] = useState<Acik | null>(null);
    const [silinen, setSilinen] = useState<{ tur: OzlukTuru; id: string; ad: string } | null>(null);
    const [gerekce, setGerekce] = useState('');
    const [mesgul, setMesgul] = useState(false);
    const kendisi = kisi === 'ben';

    const yukle = useCallback(async () => {
        try { setOzluk(await ozlukApi.oku(kisi)); } catch (e) { showToast(getUserErrorMessage(e, 'Özlük kayıtları okunamadı.'), 'error'); }
    }, [kisi, showToast]);
    useEffect(() => { yukle(); }, [yukle]);

    const sil = async () => {
        if (!silinen) return;
        setMesgul(true);
        try {
            await ozlukApi.sil(kisi, silinen.tur, silinen.id, gerekce.trim() || undefined);
            showToast(`${OZLUK_ADI[silinen.tur]} kaydı silindi.`, 'success');
            setSilinen(null);
            await yukle();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Kayıt silinemedi.'), 'error');
        } finally {
            setMesgul(false);
        }
    };

    return {
        ozluk, kisi, yukle, yeni: (tur: OzlukTuru) => setAcik({ tur }),
        islemler: <T extends OzlukTuru>(tur: T, kayit: OzlukKaydi[T], ad: string): TableActionsItem[] => [
            { islem: 'duzenle', onClick: () => setAcik({ tur, kayit } as Acik) },
            { islem: 'sil', hidden: 'silinebilir' in kayit && !kayit.silinebilir, onClick: () => { setGerekce(''); setSilinen({ tur, id: kayit.id, ad }); } },
        ],
        pencereler: (
            <>
                {acik?.tur === 'egitimler' && <EgitimPenceresi kisi={kisi} kisiAdi={kisiAdi} modul={modul} egitim={acik.kayit} onKapat={() => setAcik(null)} onKaydedildi={yukle} />}
                {acik && acik.tur !== 'egitimler' && (
                    <OzlukPenceresi
                        tur={acik.tur} kayit={acik.kayit} kisi={kisiAdi} modul={modul} onKapat={() => setAcik(null)}
                        kaydet={async (veri, belge) => {
                            const { id = acik.kayit?.id } = await ozlukApi.kaydet(kisi, acik.tur, veri, acik.kayit?.id);
                            if (belge && id) await ozlukApi.sertifikaBelgesi(kisi, id, belge);
                            showToast(`${OZLUK_ADI[acik.tur]} kaydedildi.`, 'success'); await yukle();
                        }}
                    />
                )}
                <ConfirmModal
                    isOpen={!!silinen} onClose={() => setSilinen(null)} onConfirm={sil} isLoading={mesgul} confirmText="Sil" type="danger"
                    title={silinen ? `${OZLUK_BASLIGI[silinen.tur]} Kaydını Sil` : ''} message={`"${silinen?.ad}" kaydı silinecek.`} requireReason={!kendisi} reason={gerekce} onReasonChange={setGerekce}
                />
            </>
        ),
    };
}
export type OzlukKancasi = ReturnType<typeof useOzluk>;
