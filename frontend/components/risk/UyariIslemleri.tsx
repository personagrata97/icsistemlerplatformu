'use client';

import React, { useState } from 'react';
import AksiyonFormPenceresi from '@/components/shared/aksiyon/AksiyonFormPenceresi';
import BirimKisiSecimi, { type BirimKisi } from '@/components/shared/BirimKisiSecimi';
import AkisIslemleri, { type AkisPenceresi } from '@/components/ui/AkisIslemleri';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { riskApi } from '@/lib/risk-api';
import type { RiskUyarisiDetayi, UyariIslemi } from '@/lib/risk-uyari';

const BASARILI: Record<UyariIslemi, string> = {
    BIRIME_ATA: 'Uyarı birime atandı ve bildirildi.',
    YANITI_IADE_ET: 'Yanıt birime iade edildi.',
    AKSIYON_EKLE: 'Aksiyon eklendi ve birime bildirildi.',
    KAPAT: 'Uyarı kapatıldı.',
    BIRIMDEN_GERI_AL: 'Uyarı birimden geri alındı.',
    YENIDEN_AC: 'Uyarı yeniden açıldı.',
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
                if (islem === 'YANITI_IADE_ET') return 'Uyarı birime geri döner. Birim gerekçenizi görür ve yeniden yanıtlar.';
                if (islem === 'BIRIMDEN_GERI_AL') return 'Uyarı birimin portalından kalkar ve başka bir birime atanabilir.';
                if (islem === 'YENIDEN_AC') return 'Uyarı kapanmadan önceki aşamasına döner.';
                return uyari.normaleDonme ? null : 'Gösterge hâlâ limitin dışında. Kapattığınızda, gösterge limitin içine dönüp yeniden aşmadıkça ya da aşım ağırlaşmadıkça yeni uyarı açılmaz.';
            }}
            silmeAciklamasi=""
            pencere={p => (p.secilen.pencere === 'ATA' ? <AtamaPenceresi uyari={uyari} {...p} /> : (
                <AksiyonFormPenceresi
                    altBaslik={uyari.kpi.aciklama} sorumlu={uyari.atanan?.displayName} bekliyor={p.bekliyor} onClose={p.kapat}
                    onKaydet={({ tanim, termin, sorumlu }) => p.calistir('AKSIYON_EKLE', () => riskApi.addAlertAction(id, { tanim, termin, sorumlu }))}
                />
            ))}
        />
    );
}

type PencereOzellikleri = { uyari: RiskUyarisiDetayi } & Pick<AkisPenceresi<UyariIslemi, RiskUyarisiDetayi>, 'bekliyor' | 'kapat' | 'calistir'>;

function AtamaPenceresi({ uyari, bekliyor, kapat, calistir }: PencereOzellikleri) {
    const [secim, setSecim] = useState<BirimKisi>({ birim: uyari.birimId ?? '', kisiId: uyari.atanan?.id ?? null });
    return (
        <Modal
            isOpen onClose={kapat} title="Birime Ata" altBaslik={uyari.kpi.aciklama} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={kapat} submitText="Ata" loading={bekliyor} disabled={!secim.birim && 'Birim seçin.'} onSubmit={() => calistir('BIRIME_ATA', () => riskApi.assignAlert(uyari.uyari_id, secim.birim, secim.kisiId))} />}
        >
            <div className="space-y-4">
                <p className="text-sm text-slate-600">Uyarı, birimin portalında açılır ve birimden yanıt istenir.</p>
                <BirimKisiSecimi oku={riskApi.getAlertUnits} value={secim} onChange={setSecim} />
            </div>
        </Modal>
    );
}
