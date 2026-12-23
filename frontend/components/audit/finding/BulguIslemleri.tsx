'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Edit2 } from 'lucide-react';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import DeleteRequestModal from '@/components/audit/DeleteRequestModal';
import ExtensionModal from '@/components/audit/modals/ExtensionModal';
import RiskAcceptanceModal from '@/components/RiskAcceptanceModal';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { auditApi, type BulguAkisi, type BulguIslemi, type SunulanIslem } from '@/lib/audit-api';
import { getUserErrorMessage } from '@/lib/error-utils';

interface BulguIslemleriProps {
    bulgu: { id: string | number; code?: string | null; title: string; status: string; dueDate?: string | null; extensionRequests?: Array<{ status: string }> };
    /** İşlem yapıldıktan sonra kayıt yeniden okunmalıdır */
    onDegisti: () => void;
    onDuzenle?: () => void;
}

const BASARILI: Record<BulguIslemi, string> = {
    GOZETIME_GONDER: 'Bulgu gözetim onayına gönderildi.',
    MUDURE_GONDER: 'Bulgu müdür onayına gönderildi.',
    GOZETIM_ONAY: 'Gözetim onayı verildi.',
    GOZETIM_IADE: 'Bulgu revizyon için iade edildi.',
    MUDUR_ONAY: 'Müdür onayı verildi.',
    MUDUR_IADE: 'Bulgu revizyon için iade edildi.',
    REVIZYONA_AL: 'Bulgu revizyona alındı.',
    TEBLIG_ET: 'Bulgu birime tebliğ edildi.',
    TAKIBE_AL: 'Bulgu takibe alındı.',
    DOGRULAMAYA_AL: 'Bulgu doğrulamaya alındı.',
    DOGRULAMA_RED: 'Bulgu takibe geri gönderildi.',
    KAPAT: 'Bulgu kapatıldı.',
    RISK_KABUL: 'Risk kabulü kaydedildi.',
    SURE_UZAT: 'Süre uzatma talebi gönderildi.',
    SILME_TALEBI: 'Silme talebi onaya gönderildi.',
    SILME_ONAY: 'Bulgu silindi.',
    SILME_RED: 'Silme talebi reddedildi.',
};

const GORUNUM = { birincil: 'primary', ikincil: 'secondary', tehlike: 'danger' } as const;
const SIRA = { tehlike: 0, ikincil: 1, birincil: 2 };

/**
 * Bulguda kullanıcının yapabileceği işlemler. Hangi düğmenin çıkacağına sunucu karar verir;
 * bulgu penceresi ve bulgu sayfası aynı düğmeleri kullanır.
 */
export default function BulguIslemleri({ bulgu, onDegisti, onDuzenle }: BulguIslemleriProps) {
    const { showToast } = useToast();
    const { yetkili } = useAuth();
    const [akis, setAkis] = useState<BulguAkisi | null>(null);
    const [secilen, setSecilen] = useState<SunulanIslem | null>(null);
    const [metin, setMetin] = useState('');
    const [bekliyor, setBekliyor] = useState(false);
    const id = String(bulgu.id);

    const yukle = useCallback(async () => {
        try {
            setAkis(await auditApi.getFindingWorkflow(id));
        } catch (e) {
            setAkis(null);
            showToast(getUserErrorMessage(e, 'Bulgu işlemleri okunamadı.'), 'error');
        }
    }, [id, showToast]);

    useEffect(() => { yukle(); }, [yukle, bulgu.status, bulgu.extensionRequests?.length]);

    const kapat = () => { setSecilen(null); setMetin(''); };

    const calistir = async (islem: BulguIslemi, is: () => Promise<unknown>) => {
        setBekliyor(true);
        try {
            await is();
            showToast(BASARILI[islem], 'success');
            kapat();
            onDegisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İşlem yapılamadı.'), 'error');
        } finally {
            setBekliyor(false);
            await yukle();
        }
    };

    const uygula = (islem: BulguIslemi, not?: string) => calistir(islem, () => auditApi.applyFindingWorkflow(id, islem, not?.trim() || undefined));

    const sec = (i: SunulanIslem) => {
        if (i.pencere || i.not || i.gorunum === 'tehlike') setSecilen(i);
        else uygula(i.islem);
    };

    if (!akis) return null;
    const islemler = [...akis.islemler].sort((a, b) => SIRA[a.gorunum] - SIRA[b.gorunum]);
    const engeller = [...new Set(islemler.filter(i => i.engel).map(i => i.engel!))];
    const ad = bulgu.code ? `${bulgu.code} · ${bulgu.title}` : bulgu.title;
    const notEnAz = secilen?.not?.zorunlu ? secilen.not.enAz ?? 1 : 0;

    return (
        <>
            <div className="flex flex-col items-end gap-1.5">
                <div className="flex flex-wrap justify-end gap-2">
                    {onDuzenle && akis.duzenlenebilir && yetkili('AUDIT:EDIT') && (
                        <Button variant="secondary" leftIcon={<Edit2 size={16} />} onClick={onDuzenle}>Düzenle</Button>
                    )}
                    {islemler.map(i => (
                        <Button key={i.islem} variant={GORUNUM[i.gorunum]} disabled={bekliyor || !!i.engel} onClick={() => sec(i)}>{i.ad}</Button>
                    ))}
                </div>
                {engeller.map(e => <p key={e} className="text-xs text-amber-700 text-right">{e}</p>)}
            </div>

            {secilen && !secilen.pencere && (
                <Modal
                    isOpen onClose={kapat} title={secilen.ad} size="md" isBusy={bekliyor}
                    footer={
                        <ModalFooter
                            onCancel={kapat} submitText={secilen.ad} submitVariant={secilen.gorunum === 'tehlike' ? 'danger' : 'primary'}
                            loading={bekliyor} disabled={metin.trim().length < notEnAz} onSubmit={() => uygula(secilen.islem, metin)}
                        />
                    }
                >
                    <div className="space-y-4">
                        <p className="text-sm font-semibold text-slate-800">{ad}</p>
                        {secilen.islem === 'KAPAT' && akis.acikAksiyon > 0 && (
                            <p className="text-sm text-slate-600">Bulguyu kapattığınızda açık olan {akis.acikAksiyon} aksiyon da tamamlanmış sayılır.</p>
                        )}
                        {secilen.islem === 'SILME_ONAY' && <p className="text-sm text-slate-600">Bulgu silinen kayıtlara taşınır.</p>}
                        {secilen.not && (
                            <FormTextarea
                                label={secilen.not.etiket} required={secilen.not.zorunlu} rows={4} maxLength={4000}
                                helperText={notEnAz > 1 ? `En az ${notEnAz} karakter` : undefined}
                                value={metin} onChange={e => setMetin(e.target.value)}
                            />
                        )}
                    </div>
                </Modal>
            )}

            {secilen?.pencere === 'TEBLIG' && (
                <Modal
                    isOpen onClose={kapat} title="Bulguyu Tebliğ Et" size="md" isBusy={bekliyor}
                    footer={
                        <ModalFooter
                            onCancel={kapat} submitText="Tebliğ Et" loading={bekliyor} disabled={!/^\S+@\S+\.\S+$/.test(metin.trim())}
                            onSubmit={() => calistir('TEBLIG_ET', () => auditApi.notifyFinding(id, metin.trim()))}
                        />
                    }
                >
                    <div className="space-y-4">
                        <p className="text-sm font-semibold text-slate-800">{ad}</p>
                        <p className="text-sm text-slate-600">Bulgu birimin portalında açılır ve aşağıdaki adrese bildirim gider. Tebliğden sonra bulgu metni değiştirilemez.</p>
                        <FormInput label="Birim yetkilisinin e-posta adresi" type="email" required value={metin} onChange={e => setMetin(e.target.value)} />
                    </div>
                </Modal>
            )}

            {secilen?.pencere === 'RISK_KABUL' && (
                <RiskAcceptanceModal
                    findingTitle={ad} bekliyor={bekliyor} onClose={kapat}
                    onConfirm={(gerekce, belge) => calistir('RISK_KABUL', () => auditApi.acceptRisk(id, gerekce, belge))}
                />
            )}

            {secilen?.pencere === 'SURE_UZAT' && (
                <ExtensionModal
                    termin={bulgu.dueDate} bekliyor={bekliyor} onClose={kapat}
                    ikinciUzatma={!!bulgu.extensionRequests?.some(t => t.status === 'Onaylandı')}
                    onConfirm={t => calistir('SURE_UZAT', () => auditApi.createExtensionRequest({
                        findingId: id, requestedDeadline: t.yeniTarih, reason: t.gerekce, gmyOnayi: t.gmyOnayi,
                    }))}
                />
            )}

            <DeleteRequestModal
                isOpen={secilen?.pencere === 'SIL'}
                onClose={kapat}
                onConfirm={(neden, aciklama) => uygula('SILME_TALEBI', aciklama.trim() ? `${neden}: ${aciklama.trim()}` : neden)}
                title="Silme Talebi"
                description="Talep, silme onayı verebilen başka bir yetkiliye gider. Onaylanınca bulgu silinen kayıtlara taşınır."
            />
        </>
    );
}
