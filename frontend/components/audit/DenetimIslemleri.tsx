'use client';

import React from 'react';
import { Edit2 } from 'lucide-react';
import AkisIslemleri from '@/components/ui/AkisIslemleri';
import Button from '@/components/ui/Button';
import ExtensionModal from '@/components/audit/modals/ExtensionModal';
import { useAuth } from '@/context/AuthContext';
import { auditApi, type DenetimAkisi, type DenetimIslemi } from '@/lib/audit-api';

interface DenetimIslemleriProps {
    denetim: { id: string; auditCode?: string | null; title: string; status: string; plannedEndDate?: string | null };
    /** Ekip ya da beyan değişince artırılır; engeller yeniden okunur */
    surum?: number;
    onOkundu: (akis: DenetimAkisi) => void;
    onDegisti: () => void;
    onDuzenle: () => void;
}

const BASARILI: Record<DenetimIslemi, string> = {
    PLANLA: 'Denetim plana alındı.',
    TASLAGA_AL: 'Denetim taslağa alındı.',
    BASLAT: 'Denetim başlatıldı.',
    INCELEMEYE_GONDER: 'Denetim gözden geçirmeye gönderildi.',
    SAHAYA_IADE: 'Denetim saha çalışmasına iade edildi.',
    MUDURE_GONDER: 'Denetim müdür onayına gönderildi.',
    MUDUR_IADE: 'Denetim gözden geçirmeye iade edildi.',
    TAMAMLA: 'Denetim tamamlandı.',
    YENIDEN_AC: 'Denetim yeniden açıldı.',
    IPTAL_ET: 'Denetim iptal edildi.',
    YENIDEN_PLANLA: 'Denetim taslağa geri alındı.',
    SURE_UZAT: 'Süre uzatma talebi gönderildi.',
    SURE_RED: 'Süre uzatma talebi reddedildi.',
    SURE_ONAY: 'Süre uzatma talebi onaylandı.',
    SILME_TALEBI: 'Silme talebi onaya gönderildi.',
    SILME_RED: 'Silme talebi reddedildi.',
    SILME_ONAY: 'Denetim silindi.',
    GERI_CEK: 'Denetim geri çekildi.',
    SURE_GERI_CEK: 'Süre uzatma talebi geri çekildi.',
    SILME_GERI_CEK: 'Silme talebi geri çekildi.',
};

const ACIKLAMA: Partial<Record<DenetimIslemi, string>> = {
    TAMAMLA: 'Tamamlanan denetimin içeriği, bulguları ve belgeleri değiştirilemez. Rapor müfettişlerin imzasına açılır.',
    YENIDEN_AC: 'Denetim saha çalışmasına döner. Gözden geçirme ve müdür onayı yeniden gerekir.',
    IPTAL_ET: 'İptal edilen denetimde çalışma yapılamaz. Gerekirse denetim yeniden taslağa alınabilir.',
    SILME_ONAY: 'Denetim, bulguları ve belgeleriyle birlikte silinen kayıtlara taşınır.',
};

/** Denetimin aşamasını değiştiren düğmeler */
export default function DenetimIslemleri({ denetim, surum = 0, onOkundu, onDegisti, onDuzenle }: DenetimIslemleriProps) {
    const { yetkili } = useAuth();
    const { id } = denetim;
    return (
        <AkisIslemleri<DenetimIslemi, DenetimAkisi>
            kayit={denetim.auditCode ? `${denetim.auditCode} · ${denetim.title}` : denetim.title}
            surum={`${id}|${denetim.status}|${surum}`}
            oku={() => auditApi.getAuditWorkflow(id)}
            uygula={(islem, not) => auditApi.applyAuditWorkflow(id, islem, not)}
            basarili={BASARILI}
            onDegisti={onDegisti}
            onOkundu={onOkundu}
            onceki={akis => akis.icerikDuzenlenebilir && yetkili('AUDIT:EDIT') && (
                <Button variant="secondary" leftIcon={<Edit2 size={16} />} onClick={onDuzenle}>Düzenle</Button>
            )}
            aciklama={islem => ACIKLAMA[islem]}
            silmeAciklamasi="Talep, silme onayı verebilen başka bir yetkiliye gider. Onaylanınca denetim silinen kayıtlara taşınır."
            pencere={({ bekliyor, kapat, calistir }) => (
                <ExtensionModal
                    termin={denetim.plannedEndDate} terminAdi="Planlanan bitiş" bekliyor={bekliyor} onClose={kapat}
                    onConfirm={t => calistir('SURE_UZAT', () => auditApi.requestAuditExtension(id, { yeniBitis: t.yeniTarih, gerekce: t.gerekce }))}
                />
            )}
        />
    );
}
