'use client';

import { useState } from 'react';
import { useToast } from '@/components/Toast';
import ChangeTable from '@/components/shared/ChangeTable';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { parametreApi, parametreleriOku, type ParametreDegisikligi, type ParametreFarki } from '@/lib/parametre-api';

export const farkTablosu = (farklar: ParametreFarki[]) => <ChangeTable changes={farklar.map(f => ({ alan: f.ad, once: f.eski, sonra: f.yeni }))} />;

/** Kaydedilecek değişikliklerin listesi ve gerekçesi */
export function ParametreKaydiPenceresi({ degisiklik, onizleme, kaynak, onKapat, onKaydedildi }: {
    degisiklik: ParametreDegisikligi; onizleme: { farklar: ParametreFarki[]; dogrudan: boolean }; kaynak?: string; onKapat: () => void; onKaydedildi?: () => void;
}) {
    const { showToast } = useToast();
    const [gerekce, setGerekce] = useState('');
    const [isleniyor, setIsleniyor] = useState(false);

    const kaydet = async () => {
        setIsleniyor(true);
        try {
            const { dogrudan } = await parametreApi.kaydet(degisiklik, gerekce.trim(), kaynak);
            await parametreleriOku();
            showToast(dogrudan ? 'Değişiklik yürürlüğe girdi.' : 'Değişiklik onaya gönderildi.', 'success');
            onKaydedildi?.();
            onKapat();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Değişiklik kaydedilemedi.'), 'error');
            setIsleniyor(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onKapat} title="Değişiklikleri Kaydet" size="lg" isBusy={isleniyor}
            footer={<ModalFooter onCancel={onKapat} onSubmit={kaydet} submitText={onizleme.dogrudan ? 'Kaydet' : 'Onaya Gönder'} loading={isleniyor} disabled={gerekce.trim().length < 5} />}
        >
            <div className="space-y-4">
                {farkTablosu(onizleme.farklar)}
                <FormTextarea label="Gerekçe" required rows={2} maxLength={1000} placeholder="Neden değişiyor?" value={gerekce} onChange={e => setGerekce(e.target.value)} />
                {!onizleme.dogrudan && <Alert size="sm" variant="info" title="Değişiklik, başka bir yetkili onaylayınca yürürlüğe girer." />}
            </div>
        </Modal>
    );
}

/** Değiştirilen değer varken sayfanın altında duran kayıt çubuğu */
export default function ParametreKaydi({ degisiklik, onVazgec }: { degisiklik: ParametreDegisikligi | null; onVazgec: () => void }) {
    const { showToast } = useToast();
    const [onizleme, setOnizleme] = useState<Awaited<ReturnType<typeof parametreApi.onizle>> | null>(null);
    const [okunuyor, setOkunuyor] = useState(false);
    if (!degisiklik) return null;

    const ac = async () => {
        setOkunuyor(true);
        try { setOnizleme(await parametreApi.onizle(degisiklik)); }
        catch (e) { showToast(getUserErrorMessage(e, 'Değişiklikler okunamadı.'), 'error'); }
        finally { setOkunuyor(false); }
    };

    return (
        <>
            <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-lg">
                <span className="text-sm font-semibold text-slate-700">Kaydedilmemiş değişiklik var</span>
                <div className="ml-auto flex items-center gap-2.5">
                    <Button variant="secondary" onClick={onVazgec}>Vazgeç</Button>
                    <Button onClick={ac} isLoading={okunuyor}>Kaydet</Button>
                </div>
            </div>
            {onizleme && <ParametreKaydiPenceresi degisiklik={degisiklik} onizleme={onizleme} onKapat={() => setOnizleme(null)} />}
        </>
    );
}
