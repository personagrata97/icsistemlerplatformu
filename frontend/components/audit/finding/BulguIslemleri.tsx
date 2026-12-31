'use client';

import React, { useState } from 'react';
import { Edit2, Siren } from 'lucide-react';
import AkisIslemleri from '@/components/ui/AkisIslemleri';
import Button from '@/components/ui/Button';
import SuphePenceresi from '@/components/shared/SuphePenceresi';
import TebligPenceresi from '@/components/audit/finding/TebligPenceresi';
import ExtensionModal from '@/components/audit/modals/ExtensionModal';
import { useAuth } from '@/context/AuthContext';
import { auditApi, type BulguAkisi, type BulguIslemi } from '@/lib/audit-api';

interface BulguIslemleriProps {
    bulgu: { id: string | number; code?: string | null; title: string; status: string; isConfidential?: boolean | null; dueDate?: string | null; /** Sayfa her okuduğunda değişir, düğmeler de yeniden okunur */ okundu?: number; extensionRequests?: Array<{ status: string }> };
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
    const [supheli, setSupheli] = useState(false);
    const id = String(bulgu.id);
    const ad = bulgu.code ? `${bulgu.code} · ${bulgu.title}` : bulgu.title;

    // Gizli bulgunun numarası başka birime yazılmaz.
    return (
        <>
            <AkisIslemleri<BulguIslemi, BulguAkisi>
                kayit={ad}
                surum={`${id}|${bulgu.status}|${bulgu.extensionRequests?.length ?? 0}|${bulgu.okundu ?? ''}`}
                oku={() => auditApi.getFindingWorkflow(id)}
                uygula={(islem, not) => auditApi.applyFindingWorkflow(id, islem, not)}
                basarili={BASARILI}
                onDegisti={onDegisti}
                onceki={akis => onDuzenle && akis.duzenlenebilir && yetkili('AUDIT:EDIT') && (
                    <Button variant="secondary" leftIcon={<Edit2 size={16} />} onClick={onDuzenle}>Düzenle</Button>
                )}
                menuye={bulgu.isConfidential ? [] : [{ anahtar: 'MASAK', ad: "MASAK Uyum'a Bildir", simge: Siren, ton: 'default', onClick: () => setSupheli(true) }]}
                aciklama={(islem, akis) => {
                    if (islem === 'KAPAT' && akis.acikAksiyon > 0) return `Bulguyu kapattığınızda açık olan ${akis.acikAksiyon} aksiyon da tamamlanmış sayılır.`;
                    if (islem === 'YANITI_IADE_ET') return 'Birim gerekçenizi görür ve yeniden yanıt verir.';
                    if (islem === 'TEBLIGI_GERI_AL') return 'Bulgu birimin ekranından kalkar. Birimin yanıtı, bekleyen itirazı, süre talebi ve açık aksiyonları kapanır. Bulgu düzeltilip onaylandıktan sonra yeniden tebliğ edilir. Eski kayıtlar bulgu geçmişinde kalır.';
                    if (islem === 'YENIDEN_AC') return 'Kapanış bilgisi ve varsa risk kabulü kalkar, bulgu yeniden izlenir. Tebliğ edilmiş bulguda birime de haber verilir.';
                    return islem === 'SILME_ONAY' ? 'Bulgu silinen kayıtlara taşınır.' : null;
                }}
                silmeAciklamasi="Talep, silme onayı verebilen başka bir yetkiliye gider. Onaylanınca bulgu silinen kayıtlara taşınır."
                pencere={({ secilen, bekliyor, kapat, calistir }) => {
                    if (secilen.pencere === 'TEBLIG') return <TebligPenceresi id={id} ad={ad} bekliyor={bekliyor} kapat={kapat} calistir={calistir} />;
                    return (
                        <ExtensionModal
                            termin={bulgu.dueDate} bekliyor={bekliyor} onClose={kapat}
                            ikinciUzatma={!!bulgu.extensionRequests?.some(t => t.status === 'Onaylandı')}
                            onConfirm={t => calistir('SURE_UZAT', () => auditApi.createExtensionRequest(id, t))}
                        />
                    );
                }}
            />
            {supheli && <SuphePenceresi onClose={() => setSupheli(false)} ilkAciklama={bulgu.code ? `Bulgu No: ${bulgu.code}\n` : ''} />}
        </>
    );
}
