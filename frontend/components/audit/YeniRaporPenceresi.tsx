'use client';

import { useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { raporlar, type RaporSecenekleri } from '@/lib/raporlar';

const buYil = new Date().getFullYear(), buCeyrek = Math.floor(new Date().getMonth() / 3) + 1;

export default function YeniRaporPenceresi({ onClose, onHazir }: { onClose: () => void; onHazir: () => void }) {
    const { showToast } = useToast();
    const [secenekler, setSecenekler] = useState<RaporSecenekleri | null>(null);
    const [tur, setTur] = useState('');
    const [yil, setYil] = useState(String(buYil));
    const [ceyrek, setCeyrek] = useState('');
    const [ozet, setOzet] = useState('');
    const [bekliyor, setBekliyor] = useState(false);

    useEffect(() => { raporlar.secenekler().then(setSecenekler).catch(e => showToast(getUserErrorMessage(e, 'Rapor türleri yüklenemedi.'), 'error')); }, [showToast]);

    const secilen = secenekler?.turler.find(t => t.kod === tur);
    // Başlamamış çeyrek seçilemez.
    const ceyrekler = [1, 2, 3, 4].filter(c => Number(yil) < buYil || c <= buCeyrek);
    const yilSec = (y: string) => { setYil(y); if (Number(y) === buYil && Number(ceyrek) > buCeyrek) setCeyrek(''); };

    const hazirla = async () => {
        setBekliyor(true);
        try {
            const donem = secilen!.donem === 'GUN' ? undefined : secilen!.donem === 'DONEM' && ceyrek ? `${yil}-Q${ceyrek}` : yil;
            await raporlar.hazirla({ tur, donem, ozet: ozet.trim() || undefined });
            showToast('Rapor hazırlandı.', 'success');
            onHazir();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Rapor hazırlanamadı.'), 'error');
            setBekliyor(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onClose} title="Yeni Rapor" size="lg" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} onSubmit={hazirla} submitText="Hazırla" submitYetki="AUDIT:PERIOD_REPORT" loading={bekliyor} disabled={!secilen && 'Rapor türünü seçin.'} />}
        >
            <div className="space-y-5">
                <CustomSelect
                    label="Rapor Türü" required value={tur} onChange={v => setTur(v as string)} placeholder={secenekler ? 'Rapor türü seçin' : 'Yükleniyor...'}
                    options={(secenekler?.turler ?? []).map(t => ({ value: t.kod, label: t.ad, subtitle: t.aciklama }))}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <CustomSelect label="Yıl" value={secilen?.donem === 'GUN' ? '' : yil} onChange={v => yilSec(v as string)} disabled={secilen?.donem === 'GUN' && 'Bu rapor bugünkü durumu gösterir, dönem seçilmez.'} placeholder="Bugünkü durum" options={(secenekler?.yillar ?? [buYil]).map(y => ({ value: String(y), label: String(y) }))} />
                    <CustomSelect label="Dönem" value={secilen && secilen.donem !== 'DONEM' ? '' : ceyrek || 'YIL'} onChange={v => setCeyrek(v === 'YIL' ? '' : v as string)} disabled={!!secilen && secilen.donem !== 'DONEM' && (secilen.donem === 'GUN' ? 'Bu rapor bugünkü durumu gösterir, dönem seçilmez.' : 'Bu rapor yılın tamamı için hazırlanır.')} placeholder={secilen?.donem === 'GUN' ? 'Bugünkü durum' : 'Yılın tamamı'} options={[{ value: 'YIL', label: 'Yılın tamamı' }, ...ceyrekler.map(c => ({ value: String(c), label: `${c}. Çeyrek` }))]} />
                </div>
                <FormTextarea label="Yönetici Özeti" rows={7} maxLength={10000} value={ozet} onChange={e => setOzet(e.target.value)} placeholder="Dönemin sonucu, öne çıkan bulgular ve yönetimden beklenen karar" helperText="Yazılırsa raporun ilk bölümü olur." />
            </div>
        </Modal>
    );
}
