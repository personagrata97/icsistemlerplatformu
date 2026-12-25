'use client';

import React, { useState } from 'react';
import { Edit2 } from 'lucide-react';
import AkisIslemleri, { type AkisPenceresi } from '@/components/ui/AkisIslemleri';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import FormInput from '@/components/ui/FormInput';
import ExtensionModal from '@/components/audit/modals/ExtensionModal';
import RiskAcceptanceModal from '@/components/RiskAcceptanceModal';
import { useAuth } from '@/context/AuthContext';
import { auditApi, type BulguAkisi, type BulguIslemi } from '@/lib/audit-api';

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
    SILME_GERI_CEK: 'Silme talebi geri çekildi.',
    GERI_CEK: 'Bulgu geri çekildi, taslakta düzenlenebilir.',
    YANITI_IADE_ET: 'Yanıt birime iade edildi.',
    TEBLIGI_GERI_AL: 'Tebliğ geri alındı, bulgu düzenlemeye açıldı.',
    YENIDEN_AC: 'Bulgu yeniden açıldı.',
};

/** Bulguda yapılabilecek işlemler; bulgu penceresi ve bulgu sayfası aynı düğmeleri kullanır. */
export default function BulguIslemleri({ bulgu, onDegisti, onDuzenle }: BulguIslemleriProps) {
    const { yetkili } = useAuth();
    const id = String(bulgu.id);
    const ad = bulgu.code ? `${bulgu.code} · ${bulgu.title}` : bulgu.title;

    return (
        <AkisIslemleri<BulguIslemi, BulguAkisi>
            kayit={ad}
            surum={`${id}|${bulgu.status}|${bulgu.extensionRequests?.length ?? 0}`}
            oku={() => auditApi.getFindingWorkflow(id)}
            uygula={(islem, not) => auditApi.applyFindingWorkflow(id, islem, not)}
            basarili={BASARILI}
            onDegisti={onDegisti}
            onceki={akis => onDuzenle && akis.duzenlenebilir && yetkili('AUDIT:EDIT') && (
                <Button variant="secondary" leftIcon={<Edit2 size={16} />} onClick={onDuzenle}>Düzenle</Button>
            )}
            aciklama={(islem, akis) => {
                if (islem === 'KAPAT' && akis.acikAksiyon > 0) return `Bulguyu kapattığınızda açık olan ${akis.acikAksiyon} aksiyon da tamamlanmış sayılır.`;
                if (islem === 'YANITI_IADE_ET') return 'Birim gerekçenizi portalda görür ve yeniden yanıt verir.';
                if (islem === 'TEBLIGI_GERI_AL') return 'Bulgu birimin portalından kalkar; birimin yanıtı, bekleyen itirazı ve süre talebi sonuçlanır, açık aksiyonları kapanır. Bulgu düzeltilip onaylandıktan sonra yeniden tebliğ edilir. Eski kayıtlar bulgu geçmişinde kalır.';
                if (islem === 'YENIDEN_AC') return 'Kapanış ya da risk kabulü bilgisi kalkar ve bulgu yeniden izlenir. Tebliğ edilmiş bulguda birime de haber verilir.';
                return islem === 'SILME_ONAY' ? 'Bulgu silinen kayıtlara taşınır.' : null;
            }}
            silmeAciklamasi="Talep, silme onayı verebilen başka bir yetkiliye gider. Onaylanınca bulgu silinen kayıtlara taşınır."
            pencere={({ secilen, bekliyor, kapat, calistir }) => {
                if (secilen.pencere === 'TEBLIG') return <TebligPenceresi id={id} ad={ad} bekliyor={bekliyor} kapat={kapat} calistir={calistir} />;
                if (secilen.pencere === 'RISK_KABUL') {
                    return (
                        <RiskAcceptanceModal
                            findingTitle={ad} bekliyor={bekliyor} onClose={kapat}
                            onConfirm={(gerekce, belge) => calistir('RISK_KABUL', () => auditApi.acceptRisk(id, gerekce, belge))}
                        />
                    );
                }
                return (
                    <ExtensionModal
                        termin={bulgu.dueDate} bekliyor={bekliyor} onClose={kapat}
                        ikinciUzatma={!!bulgu.extensionRequests?.some(t => t.status === 'Onaylandı')}
                        onConfirm={t => calistir('SURE_UZAT', () => auditApi.createExtensionRequest({
                            findingId: id, requestedDeadline: t.yeniTarih, reason: t.gerekce, gmyOnayi: t.gmyOnayi,
                        }))}
                    />
                );
            }}
        />
    );
}

function TebligPenceresi({ id, ad, bekliyor, kapat, calistir }: { id: string; ad: string } & Pick<AkisPenceresi<BulguIslemi, BulguAkisi>, 'bekliyor' | 'kapat' | 'calistir'>) {
    const [adres, setAdres] = useState('');
    return (
        <Modal
            isOpen onClose={kapat} title="Bulguyu Tebliğ Et" altBaslik={ad} size="md" isBusy={bekliyor}
            footer={
                <ModalFooter
                    onCancel={kapat} submitText="Tebliğ Et" loading={bekliyor} disabled={!/^\S+@\S+\.\S+$/.test(adres.trim())}
                    onSubmit={() => calistir('TEBLIG_ET', () => auditApi.notifyFinding(id, adres.trim()))}
                />
            }
        >
            <div className="space-y-4">
                <p className="text-sm text-slate-600">Bulgu birimin portalında açılır ve aşağıdaki adrese bildirim gider. Tebliğden sonra bulgu metni değiştirilemez.</p>
                <FormInput label="Birim yetkilisinin e-posta adresi" type="email" required value={adres} onChange={e => setAdres(e.target.value)} />
            </div>
        </Modal>
    );
}
