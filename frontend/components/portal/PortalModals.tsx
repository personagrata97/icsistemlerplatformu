'use client';

import { useState } from 'react';
import ExtensionModal from '@/components/audit/modals/ExtensionModal';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import DatePicker from '@/components/ui/DatePicker';
import { FileUpload } from '@/components/ui/FileUpload';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { AKSIYON_BITTI } from '@/lib/finding-status';
import { portalApi, PortalDetayi } from '@/lib/portal-api';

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
    const [tanim, setTanim] = useState('');
    const [termin, setTermin] = useState('');
    const [sorumlu, setSorumlu] = useState('');
    return (
        <Modal
            isOpen onClose={onClose} title="Aksiyon Planı" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} submitText="Kaydet" loading={bekliyor} disabled={!tanim.trim() || !termin}
                onSubmit={() => gonder(() => portalApi.addAction(kayit.kaynak, kayit.id, { tanim, termin, sorumlu }), 'Aksiyon kaydedildi.')} />}
        >
            <div className="space-y-4">
                <FormTextarea label="Yapılacak iş" required rows={3} maxLength={2000} value={tanim} onChange={e => setTanim(e.target.value)} />
                <DatePicker label="Termin" required value={termin} onChange={setTermin} />
                <FormInput label="Sorumlu" maxLength={200} value={sorumlu} onChange={e => setSorumlu(e.target.value)} />
            </div>
        </Modal>
    );
}

export function PortalEvidenceModal({ kayit, onClose, onSaved }: Props) {
    const { bekliyor, gonder } = useGonder(onSaved);
    const [dosya, setDosya] = useState<File | null>(null);
    const [aciklama, setAciklama] = useState('');
    const aksiyonlar = kayit.kaynak === 'RISK' ? kayit.aksiyonlar
        : kayit.kaynak === 'TEFTIS' && kayit.asama === 'AKSIYONDA' ? kayit.aksiyonlar.filter(a => !AKSIYON_BITTI.includes(a.durum ?? '')) : [];
    const [aksiyonId, setAksiyonId] = useState(aksiyonlar.length === 1 ? aksiyonlar[0].id ?? '' : '');
    return (
        <Modal
            isOpen onClose={onClose} title="Belge Ekle" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} submitText="Ekle" loading={bekliyor} disabled={!dosya || (aksiyonlar.length > 0 && !aksiyonId)}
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
                    accept=".pdf,.docx,.doc,.xlsx,.xls,.png,.jpg,.jpeg,.txt,.csv,.zip"
                    description="PDF, Word, Excel, görsel, metin veya ZIP; en fazla 25 MB"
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
            footer={<ModalFooter onCancel={onClose} submitText="Gönder" loading={bekliyor} disabled={!belgeVar || aciklama.trim().length < 10}
                onSubmit={() => gonder(() => portalApi.complete(kayit.id, aciklama), 'Bulgu doğrulamaya gönderildi.')} />}
        >
            <div className="space-y-4">
                <p className="text-sm text-slate-600">
                    {belgeVar ? 'Teftiş Kurulu belgeleri inceleyip bulguyu kapatır veya size geri gönderir.'
                        : belgesiz.length > 0 ? `Önce belgesi olmayan aksiyonların belgesini ekleyin: ${belgesiz.map(a => a.tanim).join('; ')}`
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
            onClose={onClose} termin={kayit.sonTarih} bekliyor={bekliyor} ikinciUzatma={kayit.sureUzatmalar.some(s => s.durum === 'Onaylandı')}
            onConfirm={talep => gonder(() => portalApi.requestExtension(kayit.id, talep), 'Süre uzatma talebi gönderildi.')}
        />
    );
}
