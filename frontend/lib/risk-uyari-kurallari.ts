import type { AksiyonKaydi, AksiyonKurallari } from '@/components/shared/aksiyon/AksiyonPenceresi';
import { riskApi } from './risk-api';
import type { RiskUyarisi } from './risk-uyari';

export const RISK_AKSIYON_KURALLARI: AksiyonKurallari = {
    kararYetkisi: 'RISK:ALERT_CLOSE',
    kararVer: riskApi.decideAlertAction,
    duzelt: riskApi.updateAlertAction,
    yenidenAcma: 'Aksiyon yeniden açılır ve birime bildirilir.',
    kanit: { yetki: 'RISK:EDIT', ekle: riskApi.addAlertActionEvidence },
};

export const uyariKaydi = (u: Pick<RiskUyarisi, 'uyari_id' | 'birimId' | 'durum' | 'kpi'>): AksiyonKaydi => ({
    tur: 'Uyarı', ad: `${u.kpi.aciklama} limit aşımı`, birim: u.birimId, sonuclandi: u.durum === 'CLOSED', adres: `/risk/alerts/${u.uyari_id}`,
});
