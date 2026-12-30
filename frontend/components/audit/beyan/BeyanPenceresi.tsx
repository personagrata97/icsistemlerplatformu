'use client';

import { useEffect, useState } from 'react';
import SifreAlani from '@/components/shared/SifreAlani';
import { useToast } from '@/components/Toast';
import Checkbox from '@/components/ui/Checkbox';
import CustomSelect from '@/components/ui/CustomSelect';
import FieldLabel from '@/components/ui/FieldLabel';
import FormTextarea from '@/components/ui/FormTextarea';
import LoadingState from '@/components/ui/LoadingState';
import MetinBolumu from '@/components/ui/MetinBolumu';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import RadioGroup from '@/components/ui/RadioGroup';
import { BEYAN, beyanApi, CATISMA_NEDENLERI, NEDENLER, type Beyanlarim, type CatismaNedeni } from '@/lib/beyan-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { organizationApi, type Birim } from '@/lib/organization-api';
import { eksikler, yazin } from '@/lib/kapali';

const EN_AZ = 20;

/**
 * Yıllık beyanın ve denetim öncesi beyanın verildiği pencere. Durumu değişen kişi de aynı pencereden yeni beyan verir.
 * Çıkar çatışması bildiren, hangi birimle ilgili olduğunu seçer ve yalnızca o birimin denetimleri kapanır.
 */
export default function BeyanPenceresi({ denetim, yenileme, onKapat, onVerildi }: {
    denetim?: { id: string; ad: string };
    /** Daha önce verilen beyanın yerine geçecek */
    yenileme?: boolean;
    onKapat: () => void; onVerildi: () => void;
}) {
    const { showToast } = useToast();
    const [benim, setBenim] = useState<Beyanlarim | null>(null);
    const [birimler, setBirimler] = useState<Birim[]>([]);
    const [secim, setSecim] = useState<'' | 'YOK' | 'VAR'>('');
    const [nedenler, setNedenler] = useState<CatismaNedeni[]>([]);
    const [ilgili, setIlgili] = useState<string[]>([]);
    const [aciklama, setAciklama] = useState('');
    const [sifre, setSifre] = useState('');
    const [mesgul, setMesgul] = useState(false);
    useEffect(() => {
        beyanApi.benim().then(setBenim).catch(e => showToast(getUserErrorMessage(e, 'Beyan metni okunamadı.'), 'error'));
        organizationApi.birimler().then(setBirimler).catch(() => setBirimler([]));
    }, [showToast]);

    const catisma = secim === 'VAR';
    const eksik = eksikler(
        !secim && 'Çıkar çatışmanız olup olmadığını seçin.',
        ...(catisma ? [!nedenler.length && 'En az bir neden seçin.', !denetim && !ilgili.length && 'İlgili birimleri seçin.', yazin(aciklama, 'Açıklamayı', EN_AZ)] : []),
        !sifre && 'Şifrenizi yazın.',
    );
    const ver = async () => {
        setMesgul(true);
        try {
            const { status } = await beyanApi.ver({
                auditId: denetim?.id, sifre,
                ...(catisma && { ...Object.fromEntries(nedenler.map(n => [n, true])), aciklama: aciklama.trim(), birimler: denetim ? undefined : ilgili }),
            });
            showToast(status === BEYAN.GECERLI ? 'Beyanınız kaydedildi.' : 'Beyanınız kaydedildi, inceleniyor.', 'success');
            onVerildi();
            onKapat();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Beyan kaydedilemedi.'), 'error');
            setMesgul(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onKapat} isBusy={mesgul} size="lg" title="Bağımsızlık Beyanı" altBaslik={denetim?.ad ?? (benim ? `${benim.yil} yılı` : undefined)}
            footer={<ModalFooter onCancel={onKapat} submitText="İmzala ve Gönder" onSubmit={ver} loading={mesgul} disabled={eksik} bekle={mesgul || !benim} />}
        >
            {!benim ? <LoadingState message="Yükleniyor..." /> : (
                <div className="space-y-5">
                    {yenileme && <p className="text-sm text-slate-600">Yeni beyanınız öncekinin yerine geçer. Önceki beyanınız verdiğiniz haliyle saklanır.</p>}
                    <MetinBolumu baslik="Beyan Metni">{denetim ? benim.metinler.denetim : benim.metinler.yillik}</MetinBolumu>
                    <RadioGroup
                        name="catisma" label="Durumunuz" kart value={secim} onChange={v => setSecim(v as typeof secim)}
                        options={[
                            { value: 'YOK', label: 'Çıkar çatışmam yok', description: 'Metindeki beyanı olduğu gibi veriyorum.' },
                            { value: 'VAR', label: 'Bildireceğim bir durum var', description: 'Beyanı aşağıda yazdığım durum dışında veriyorum.' },
                        ]}
                    />
                    {catisma && (
                        <>
                            <div className="flex flex-col items-start gap-2.5">
                                <FieldLabel label="Neden" required />
                                {NEDENLER.map(n => <Checkbox key={n} id={n} checked={nedenler.includes(n)} onChange={v => setNedenler(l => (v ? [...l, n] : l.filter(x => x !== n)))} label={CATISMA_NEDENLERI[n]} />)}
                            </div>
                            {!denetim && (
                                <CustomSelect
                                    label="İlgili Birimler" required isMulti showSearch value={ilgili} onChange={v => setIlgili(v as string[])} placeholder="Birim seçin"
                                    options={birimler.filter(b => b.isActive).map(b => ({ value: b.id, label: b.name, subtitle: birimler.find(x => x.id === b.parentId)?.name }))}
                                />
                            )}
                            <FormTextarea label="Açıklama" required rows={3} maxLength={4000} helperText={`Kiminle, nasıl bir ilişkiniz var? En az ${EN_AZ} karakter`} value={aciklama} onChange={e => setAciklama(e.target.value)} />
                            <p className="text-sm text-slate-600">
                                {denetim ? 'Karar verilene kadar bu denetimin kayıtlarını göremezsiniz.' : 'Karar verilene kadar seçtiğiniz birimlerin denetimlerini göremezsiniz. Diğer işleriniz etkilenmez.'}
                            </p>
                        </>
                    )}
                    <SifreAlani value={sifre} onChange={setSifre} />
                </div>
            )}
        </Modal>
    );
}
