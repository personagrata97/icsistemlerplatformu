'use client';

import React, { useState } from 'react';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import StatusBadge from '@/components/ui/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate, kimNeZaman } from '@/lib/format-utils';
import { sanctionApi } from '@/lib/sanction-api';
import { dogumYaz, ESLESME_DURUMU, ESLESME_TURU, KAYIT_TURU, type Eslesme } from '@/lib/yaptirim';

const EN_AZ = 10;

/** Müşteri ile listedeki kayıt yan yana gösterilir; karar gerekçesiyle verilir. */
export default function EslesmeKarariPenceresi({ eslesme, onClose, onKaydedildi }: { eslesme: Eslesme; onClose: () => void; onKaydedildi: () => void }) {
    const { showToast } = useToast();
    const { yetkili } = useAuth();
    const [gerekce, setGerekce] = useState('');
    const [suren, setSuren] = useState<string | null>(null);
    const { musteri, kayit } = eslesme;
    const bekliyor = eslesme.durum === 'ACIK' || eslesme.durum === 'INCELEMEDE';
    const geriAcilabilir = eslesme.durum === 'YANLIS_ESLESME' && yetkili('SANCTION:MATCH_APPROVE');
    const kararVerebilir = bekliyor && yetkili('SANCTION:MATCH_DECIDE');
    const eksik = gerekce.trim().length < EN_AZ;

    const kaydet = async (islem: 'YANLIS_ESLESME' | 'DOGRULANDI' | 'GERI_AC', ileti: string) => {
        setSuren(islem);
        try {
            if (islem === 'GERI_AC') await sanctionApi.reopenMatch(eslesme.id, gerekce.trim());
            else await sanctionApi.decideMatch(eslesme.id, islem, gerekce.trim());
            showToast(ileti, 'success');
            onKaydedildi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Karar kaydedilemedi.'), 'error');
        } finally {
            setSuren(null);
        }
    };

    const satirlar: [string, React.ReactNode, React.ReactNode][] = [
        ['Ad', musteri.ad, kayit.ad],
        ['Diğer adlar', null, kayit.digerAdlar.slice(0, 15).join(', ') + (kayit.digerAdlar.length > 15 ? ` ve ${kayit.digerAdlar.length - 15} ad daha` : '')],
        ['Tür', KAYIT_TURU[musteri.tur] ?? musteri.tur, KAYIT_TURU[kayit.tur] ?? kayit.tur],
        ['Doğum tarihi', musteri.dogumTarihi && formatDate(musteri.dogumTarihi), dogumYaz(kayit.dogumTarihleri)],
        ['Uyruk', musteri.uyruk, kayit.uyruk],
        ['Kimlik / karar no', musteri.kimlik, kayit.kararNo],
        ['Açıklama', null, kayit.aciklama],
    ];

    return (
        <Modal
            isOpen onClose={onClose} title="Eşleşme" altBaslik={musteri.ad} size="xl" isBusy={!!suren}
            footer={kararVerebilir ? (
                <ModalFooter onCancel={onClose} submitText="Eşleşmeyi Doğrula" submitVariant="danger" loading={suren === 'DOGRULANDI'} disabled={eksik || !!suren} onSubmit={() => kaydet('DOGRULANDI', 'Eşleşme doğrulandı.')}>
                    <Button variant="secondary" isLoading={suren === 'YANLIS_ESLESME'} disabled={eksik || !!suren} onClick={() => kaydet('YANLIS_ESLESME', 'Eşleşme yanlış olarak kapatıldı.')}>Yanlış Eşleşme</Button>
                </ModalFooter>
            ) : geriAcilabilir ? (
                <ModalFooter onCancel={onClose} submitText="Yeniden İncele" loading={!!suren} disabled={eksik} onSubmit={() => kaydet('GERI_AC', 'Eşleşme yeniden incelemeye alındı.')} />
            ) : <ModalFooter onCancel={onClose} cancelText="Kapat" />}
        >
            <div className="space-y-5">
                {kayit.listedenCikti && <Alert variant="warning" title="Bu kayıt artık listede yok" description="Yayımlayan kuruluş kaydı listeden çıkardı." />}
                <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge value={ESLESME_DURUMU[eslesme.durum]} />
                    <Badge>{ESLESME_TURU[eslesme.eslesmeTuru] ?? eslesme.eslesmeTuru}</Badge>
                    <span className="text-sm text-slate-600">Benzerlik {eslesme.skor}{eslesme.eslesenAd && eslesme.eslesenAd !== kayit.ad ? `, listede eşleşen ad: ${eslesme.eslesenAd}` : ''}</span>
                </div>
                <div className="overflow-hidden rounded-xl border border-slate-200">
                    <div className="grid grid-cols-[7rem_1fr_1fr] gap-x-4 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-600">
                        <span /><span>Müşteri</span><span>{kayit.liste}</span>
                    </div>
                    {satirlar.filter(([, a, b]) => a || b).map(([ad, a, b]) => (
                        <div key={ad} className="grid grid-cols-[7rem_1fr_1fr] gap-x-4 border-b border-slate-100 px-4 py-2 text-sm last:border-0">
                            <span className="text-slate-500">{ad}</span>
                            <span className="min-w-0 break-words text-slate-800">{a || '-'}</span>
                            <span className="min-w-0 break-words text-slate-800">{b || '-'}</span>
                        </div>
                    ))}
                </div>
                {eslesme.gerekce && (
                    <div className="text-sm">
                        <p className="font-semibold text-slate-800">{eslesme.karariVeren ? kimNeZaman(eslesme.karariVeren, eslesme.kararTarihi) : 'Önceki kararlar'}</p>
                        <p className="mt-1 whitespace-pre-line text-slate-600">{eslesme.gerekce}</p>
                    </div>
                )}
                {(kararVerebilir || geriAcilabilir) && <FormTextarea label="Gerekçe" required rows={3} maxLength={2000} value={gerekce} onChange={e => setGerekce(e.target.value)} placeholder={bekliyor ? 'Doğum tarihi, uyruk ve kimlik karşılaştırmasının sonucunu yazın' : 'Neden yeniden incelendiğini yazın'} />}
            </div>
        </Modal>
    );
}
