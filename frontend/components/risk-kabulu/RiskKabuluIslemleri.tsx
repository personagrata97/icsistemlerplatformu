'use client';

import React from 'react';
import RiskKabulFormuDugmesi from '@/components/risk-kabulu/RiskKabulFormuDugmesi';
import RiskKabuluTalebiPenceresi from '@/components/risk-kabulu/RiskKabuluTalebiPenceresi';
import AkisIslemleri from '@/components/ui/AkisIslemleri';
import { riskKabuluApi, type RiskKabuluDetayi, type RiskKabuluIslemi } from '@/lib/risk-kabulu-api';

const BASARILI: Record<RiskKabuluIslemi, string> = {
    GERI_CEK: 'Talep geri çekildi.', DUZELT: 'Talep yeniden gönderildi.', IADE_ET: 'Talep birime iade edildi.', OLUMLU_GORUS: 'Görüşünüz kaydedildi, talep yönetici onayına gitti.',
    OLUMSUZ_GORUS: 'Görüşünüz kaydedildi, talep reddedildi.', ONAYLA: 'Risk Kabul Formu imzalandı.', ONAY_RED: 'Talep reddedildi.', DURDUR: 'Talep durduruldu.', SONA_ERDIR: 'Risk kabulü sona erdi, kayıt yeniden açıldı.',
};
const ACIKLAMA: Partial<Record<RiskKabuluIslemi, string>> = {
    GERI_CEK: 'Kayıt talep öncesindeki aşamasına döner. Yanıt süreniz uzamaz.',
    IADE_ET: 'Birim talebi düzeltip yeniden gönderir.',
    OLUMLU_GORUS: 'Görüşünüzü onaylayacak yönetici de okur.',
    OLUMSUZ_GORUS: 'Talep biter, birim riski gidermek için aksiyon alır.',
    ONAYLA: 'Risk bitiş tarihine kadar kabul edilir, bitiş tarihinde kayıt yeniden açılır. Onayınızla Risk Kabul Formu\'nu imzalarsınız.',
    ONAY_RED: 'Talep biter, birim riski gidermek için aksiyon alır.',
    DURDUR: 'Yalnızca mevzuata aykırılık ya da suistimal varsa durdurun. Talep biter, birim riski gidermek için aksiyon alır.',
    SONA_ERDIR: 'Kayıt yeniden açılır, birim aksiyon planı girer.',
};

export default function RiskKabuluIslemleri({ k, portal, onDegisti }: { k: RiskKabuluDetayi; portal: boolean; onDegisti: () => void }) {
    const ad = [k.kayitNo, k.konu].filter(Boolean).join(' ');
    return (
        <AkisIslemleri<RiskKabuluIslemi, RiskKabuluDetayi>
            kayit={ad} belge={<RiskKabulFormuDugmesi id={k.id} portal={portal} />} surum={JSON.stringify([k.id, k.durum, k.onayBirimi, k.islemler])} oku={async () => k} basarili={BASARILI} silmeAciklamasi=""
            uygula={(islem, not, sifre) => riskKabuluApi.islem(k.id, islem, not, portal, sifre)} onDegisti={onDegisti} aciklama={islem => ACIKLAMA[islem]}
            pencere={({ secilen, bekliyor, kapat, calistir }) => (
                <RiskKabuluTalebiPenceresi
                    baslik={secilen.ad} altBaslik={ad} bekliyor={bekliyor} onClose={kapat} ilk={{ gerekce: k.gerekce, onlem: k.onlem, bitisTarihi: k.bitisTarihi.slice(0, 10) }}
                    onGonder={talep => calistir('DUZELT', () => riskKabuluApi.duzelt(k.id, talep))}
                />
            )}
        />
    );
}
