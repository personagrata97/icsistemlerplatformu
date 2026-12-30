'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import ExtensionModal from '@/components/audit/modals/ExtensionModal';
import RiskKabuluTalebiPenceresi from '@/components/risk-kabulu/RiskKabuluTalebiPenceresi';
import AksiyonFormPenceresi from '@/components/shared/aksiyon/AksiyonFormPenceresi';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import { FileUpload } from '@/components/ui/FileUpload';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { useBirimEkrani } from '@/lib/birim-ekrani';
import { getUserErrorMessage } from '@/lib/error-utils';
import { AKSIYON_BITTI } from '@/lib/aksiyon';
import { KANIT_DOSYALARI } from '@/lib/kanit-api';
import { portalApi, PortalDetayi } from '@/lib/portal-api';
import { riskKabuluApi, type RiskKabuluKaynagi, type RiskKabuluTalebi } from '@/lib/risk-kabulu-api';
import { eksikler, yazin } from '@/lib/kapali';

interface Props {
    kayit: PortalDetayi;
    onClose: () => void;
    onSaved: (kayit: PortalDetayi, mesaj: string) => void;
}

function useGonder(onSaved: Props['onSaved']) {
    const { showToast } = useToast();
    const [bekliyor, setBekliyor] = useState(false);
    const gonder = async (islem: () => Promise<PortalDetayi>, mesaj: string) => {
        setBekliyor(true);
        try {
            onSaved(await islem(), mesaj);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İşlem tamamlanamadı.'), 'error');
            setBekliyor(false);
        }
    };
    return { bekliyor, gonder };
}

export function PortalActionModal({ kayit, onClose, onSaved }: Props) {
    const { bekliyor, gonder } = useGonder(onSaved);
    return (
        <AksiyonFormPenceresi
            altBaslik={kayit.baslik} bekliyor={bekliyor} onClose={onClose}
            onKaydet={({ tanim, termin, sorumlu }) => gonder(() => portalApi.addAction(kayit.kaynak, kayit.id, { tanim, termin, sorumlu }), 'Aksiyon kaydedildi.')}
        />
    );
}

export function PortalEvidenceModal({ kayit, onClose, onSaved }: Props) {
    const { bekliyor, gonder } = useGonder(onSaved);
    const [dosya, setDosya] = useState<File | null>(null);
    const [aciklama, setAciklama] = useState('');
    const aksiyonlar = kayit.kaynak !== 'TEFTIS' || kayit.asama === 'AKSIYONDA'
        ? kayit.aksiyonlar.filter(a => !AKSIYON_BITTI.includes(a.durum ?? '')) : [];
    const [aksiyonId, setAksiyonId] = useState(aksiyonlar.length === 1 ? aksiyonlar[0].id ?? '' : '');
    return (
        <Modal
            isOpen onClose={onClose} title="Kanıt Ekle" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} submitText="Ekle" loading={bekliyor} disabled={eksikler(aksiyonlar.length > 0 && !aksiyonId && 'Belgenin ait olduğu aksiyonu seçin.', !dosya && 'Dosya seçin.')}
                onSubmit={() => dosya && gonder(() => portalApi.addEvidence(kayit.kaynak, kayit.id, dosya, aciklama, aksiyonId || undefined), 'Belge eklendi.')} />}
        >
            <div className="space-y-4">
                {aksiyonlar.length > 1 && (
                    <CustomSelect
                        label="Belgenin ait olduğu aksiyon"
                        required
                        value={aksiyonId}
                        onChange={(v: any) => setAksiyonId(String(v))}
                        options={aksiyonlar.map(a => ({ value: a.id ?? '', label: a.tanim }))}
                    />
                )}
                <FileUpload
                    multiple={false}
                    maxSizeMB={25}
                    accept={KANIT_DOSYALARI}
                    description="PDF, Word, Excel, görsel, metin veya ZIP, en fazla 25 MB"
                    onFileSelect={d => setDosya(d?.[0] ?? null)}
                />
                <FormInput label="Açıklama" maxLength={1000} value={aciklama} onChange={e => setAciklama(e.target.value)} />
            </div>
        </Modal>
    );
}

export function PortalCompleteModal({ kayit, onClose, onSaved }: Props) {
    const { bekliyor, gonder } = useGonder(onSaved);
    const [aciklama, setAciklama] = useState('');
    const belgesiz = kayit.aksiyonlar.filter(a => a.durum === 'ACIK');
    const belgeVar = belgesiz.length === 0 && kayit.kanitlar.some(k => k.durum !== 'RED');
    return (
        <Modal
            isOpen onClose={onClose} title="Doğrulamaya Gönder" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} submitText="Gönder" loading={bekliyor} disabled={eksikler(!belgeVar && 'İşin tamamlandığını gösteren belgeleri ekleyin.', yazin(aciklama, 'Yapılan işi', 10))}
                onSubmit={() => gonder(() => portalApi.complete(kayit.id, aciklama), 'Bulgu doğrulamaya gönderildi.')} />}
        >
            <div className="space-y-4">
                <p className="text-sm text-slate-600">
                    {belgeVar ? 'Teftiş Kurulu belgeleri inceleyip bulguyu kapatır veya size geri gönderir.'
                        : belgesiz.length > 0 ? `Önce belgesi olmayan aksiyonların belgesini ekleyin: ${belgesiz.map(a => a.tanim).join(', ')}`
                            : 'Önce işin tamamlandığını gösteren en az bir belge ekleyin.'}
                </p>
                <FormTextarea label="Yapılan iş" helperText="En az 10 karakter" required rows={4} maxLength={4000} value={aciklama} onChange={e => setAciklama(e.target.value)} />
            </div>
        </Modal>
    );
}

export function PortalExtensionModal({ kayit, onClose, onSaved }: Props) {
    const { bekliyor, gonder } = useGonder(onSaved);
    return (
        <ExtensionModal
            onClose={onClose} termin={kayit.enGecTermin} bekliyor={bekliyor} ikinciUzatma={kayit.sureUzatmalar.some(s => s.durum === 'Onaylandı')}
            onConfirm={talep => gonder(() => portalApi.requestExtension(kayit.id, talep), 'Süre uzatma talebi gönderildi.')}
        />
    );
}

/** Talep gönderilince birim talebin sayfasına geçer ve sonucu oradan izler. */
export function PortalRiskKabuluModal({ kayit, onClose }: Pick<Props, 'kayit' | 'onClose'>) {
    const router = useRouter();
    const { kok } = useBirimEkrani();
    const { showToast } = useToast();
    const [bekliyor, setBekliyor] = useState(false);
    const kaynak = kayit.kaynak as RiskKabuluKaynagi;
    const gonder = async (talep: RiskKabuluTalebi) => {
        setBekliyor(true);
        try {
            const { id } = await riskKabuluApi.iste(kaynak, kayit.id, talep);
            showToast('Risk kabulü talebiniz gönderildi.', 'success');
            router.push(`${kok}/risk-kabulleri/${id}`);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Talep gönderilemedi.'), 'error');
            setBekliyor(false);
        }
    };
    return <RiskKabuluTalebiPenceresi baslik="Risk Kabulü İste" altBaslik={[kayit.kod, kayit.baslik].filter(Boolean).join(' ')} kayit={{ kaynak, id: kayit.id }} bekliyor={bekliyor} onClose={onClose} onGonder={gonder} />;
}
