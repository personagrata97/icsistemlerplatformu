'use client';

import React, { useState } from 'react';
import BirimKisiSecimi, { type BirimKisi } from '@/components/shared/BirimKisiSecimi';
import AkisIslemleri, { type AkisPenceresi } from '@/components/ui/AkisIslemleri';
import DatePicker from '@/components/ui/DatePicker';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { riskApi } from '@/lib/risk-api';
import type { RiskUyarisiDetayi, UyariIslemi } from '@/lib/risk-uyari';

const BASARILI: Record<UyariIslemi, string> = {
    BIRIME_ATA: 'Uyarı birime atandı ve bildirildi.',
    YANITI_IADE_ET: 'Yanıt birime iade edildi.',
    AKSIYON_EKLE: 'Aksiyon eklendi ve birime bildirildi.',
    KAPAT: 'Uyarı kapatıldı.',
};

/** Risk uyarısında yapılabilecek işlemler */
export default function UyariIslemleri({ uyari, onDegisti }: { uyari: RiskUyarisiDetayi; onDegisti: () => void }) {
    const id = uyari.uyari_id;
    return (
        <AkisIslemleri<UyariIslemi, RiskUyarisiDetayi>
            kayit={uyari.kpi.aciklama}
            surum={JSON.stringify([id, uyari.durum, uyari.birimId, uyari.islemler])}
            oku={async () => uyari}
            uygula={(islem, not) => riskApi.applyAlertWorkflow(id, islem, not)}
            basarili={BASARILI}
            onDegisti={onDegisti}
            aciklama={islem => {
                if (islem === 'YANITI_IADE_ET') return 'Uyarı birime geri döner; birim gerekçenizi görür ve yeniden yanıtlar.';
                return uyari.normaleDonme ? null : 'Gösterge hâlâ limitin dışında. Kapattığınızda, gösterge limitin içine dönüp yeniden aşmadıkça ya da aşım ağırlaşmadıkça yeni uyarı açılmaz.';
            }}
            silmeAciklamasi=""
            pencere={p => (p.secilen.pencere === 'ATA' ? <AtamaPenceresi uyari={uyari} {...p} /> : <AksiyonEklemePenceresi uyari={uyari} {...p} />)}
        />
    );
}

type PencereOzellikleri = { uyari: RiskUyarisiDetayi } & Pick<AkisPenceresi<UyariIslemi, RiskUyarisiDetayi>, 'bekliyor' | 'kapat' | 'calistir'>;

function AtamaPenceresi({ uyari, bekliyor, kapat, calistir }: PencereOzellikleri) {
    const [secim, setSecim] = useState<BirimKisi>({ birim: uyari.birimId ?? '', kisiId: uyari.atanan?.id ?? null });
    return (
        <Modal
            isOpen onClose={kapat} title="Birime Ata" altBaslik={uyari.kpi.aciklama} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={kapat} submitText="Ata" loading={bekliyor} disabled={!secim.birim} onSubmit={() => calistir('BIRIME_ATA', () => riskApi.assignAlert(uyari.uyari_id, secim.birim, secim.kisiId))} />}
        >
            <div className="space-y-4">
                <p className="text-sm text-slate-600">Uyarı, birimin portalında açılır ve birimden yanıt istenir.</p>
                <BirimKisiSecimi oku={riskApi.getAlertUnits} value={secim} onChange={setSecim} />
            </div>
        </Modal>
    );
}

function AksiyonEklemePenceresi({ uyari, bekliyor, kapat, calistir }: PencereOzellikleri) {
    const [aksiyon, setAksiyon] = useState({ tanim: '', termin: '', sorumlu: uyari.atanan?.displayName ?? '' });
    return (
        <Modal
            isOpen onClose={kapat} title="Aksiyon Ekle" altBaslik={uyari.kpi.aciklama} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={kapat} submitText="Kaydet" loading={bekliyor} disabled={!aksiyon.tanim.trim() || !aksiyon.termin} onSubmit={() => calistir('AKSIYON_EKLE', () => riskApi.addAlertAction(uyari.uyari_id, aksiyon))} />}
        >
            <div className="space-y-4">
                <FormTextarea label="Yapılacak iş" required rows={3} maxLength={2000} value={aksiyon.tanim} onChange={e => setAksiyon(a => ({ ...a, tanim: e.target.value }))} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <DatePicker label="Termin Tarihi" required value={aksiyon.termin} onChange={termin => setAksiyon(a => ({ ...a, termin }))} />
                    <FormInput label="Sorumlu" maxLength={200} value={aksiyon.sorumlu} onChange={e => setAksiyon(a => ({ ...a, sorumlu: e.target.value }))} />
                </div>
            </div>
        </Modal>
    );
}
