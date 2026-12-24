'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ExternalLink, Upload } from 'lucide-react';
import AksiyonTermini from '@/components/shared/aksiyon/AksiyonTermini';
import KanitEkleModal from '@/components/shared/kanit/KanitEkleModal';
import KanitListesi from '@/components/shared/kanit/KanitListesi';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import StatusBadge from '@/components/ui/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { AKSIYON_BITTI, AKSIYON_DURUMU, type Aksiyon } from '@/lib/aksiyon';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';
import type { KanitBilgisi } from '@/lib/kanit-api';
import type { YetkiKodu } from '@/lib/permission-codes';

/** Modülün aksiyon işlemleri */
export interface AksiyonKurallari {
    kararYetkisi: YetkiKodu;
    kararVer: (id: string, durum: 'TAMAMLANDI' | 'ACIK', aciklama: string) => Promise<unknown>;
    /** Aksiyon yeniden açılınca ne olacağı */
    yenidenAcma: string;
    /** Birim adına belge eklenebiliyorsa */
    kanit?: { yetki: YetkiKodu; ekle: (id: string, dosya: File, bilgi: KanitBilgisi) => Promise<unknown> };
}

/** Aksiyonun bağlı olduğu kayıt: bulgu, kontrol eksikliği ya da risk uyarısı */
export interface AksiyonKaydi { tur: string; ad: string; birim: string | null; sonuclandi: boolean; adres?: string }

/** Aksiyonun belgeleri ve yetkilinin kararı; bütün modüller aynı pencereyi kullanır. */
export default function AksiyonPenceresi({ aksiyon: a, kayit, kurallar, onClose, onDegisti }: {
    aksiyon: Aksiyon; kayit: AksiyonKaydi; kurallar: AksiyonKurallari; onClose: () => void; onDegisti: () => void;
}) {
    const { showToast } = useToast();
    const { user, yetkili } = useAuth();
    const [aciklama, setAciklama] = useState('');
    const [bekliyor, setBekliyor] = useState(false);
    const [belgeEkleniyor, setBelgeEkleniyor] = useState(false);
    const tamamlandi = a.durum === 'TAMAMLANDI';
    const belgeBekliyor = a.evidences.some(k => !k.dogrulandiMi && !k.gecersizMi);
    const kendiEkledi = 'olusturanId' in a && a.olusturanId === user?.id;
    // Belge varsa karar belge üzerinden verilir; bu bölüm yerinde görülen ya da yeniden açılması gereken aksiyon içindir.
    const kararVerilebilir = (yetkili(kurallar.kararYetkisi) || !!a.kararVerebilir) && !kayit.sonuclandi && a.durum !== 'KAPATILDI' && !belgeBekliyor && (tamamlandi || !kendiEkledi);
    const belgeEklenebilir = kurallar.kanit && yetkili(kurallar.kanit.yetki) && !kayit.sonuclandi && !AKSIYON_BITTI.includes(a.durum);

    const kaydet = async () => {
        setBekliyor(true);
        try {
            await kurallar.kararVer(a.id, tamamlandi ? 'ACIK' : 'TAMAMLANDI', aciklama.trim());
            showToast(tamamlandi ? 'Aksiyon yeniden açıldı.' : 'Aksiyon tamamlandı.', 'success');
            setAciklama('');
            onDegisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Aksiyon güncellenemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    return (
        <>
            <Modal
                isOpen size="lg" isBusy={bekliyor} onClose={onClose} title="Aksiyon Detayı"
                footer={
                    <ModalFooter
                        onCancel={onClose} loading={bekliyor}
                        extraLeft={kayit.adres && <Link href={kayit.adres}><Button variant="secondary" leftIcon={<ExternalLink size={14} />}>{kayit.tur} Detayı</Button></Link>}
                        {...(kararVerilebilir && { submitText: tamamlandi ? 'Yeniden Aç' : 'Tamamlandı', onSubmit: kaydet, disabled: aciklama.trim().length < 10 })}
                    />
                }
            >
                <div className="space-y-5">
                    <p className="text-sm font-semibold text-slate-900 whitespace-pre-line">{a.aksiyonTanimi}</p>
                    <DetailMetaGrid
                        columns={2}
                        items={[
                            { label: kayit.tur, value: kayit.ad },
                            { label: 'Birim', value: kayit.birim || '-' },
                            { label: 'Sorumlu', value: a.sorumlu || '-' },
                            { label: 'Termin', value: <AksiyonTermini aksiyon={a} /> },
                            { label: 'Durum', value: <StatusBadge value={AKSIYON_DURUMU[a.durum] ?? a.durum} /> },
                            ...(a.tamamlanmaTarihi ? [{ label: 'Kapanış', value: formatDate(a.tamamlanmaTarihi) }] : []),
                        ]}
                    />
                    <div className="space-y-2">
                        <div className="flex items-center justify-between gap-3">
                            <h4 className="text-sm font-bold text-slate-800">Belgeler</h4>
                            {belgeEklenebilir && <Button size="sm" variant="secondary" leftIcon={<Upload size={14} />} onClick={() => setBelgeEkleniyor(true)}>Kanıt Ekle</Button>}
                        </div>
                        <KanitListesi
                            kanitlar={a.evidences} bosMetin="Bu aksiyon için henüz belge eklenmedi." onDegisti={onDegisti}
                            kararYetkisi={kurallar.kararYetkisi} kararVerilebilir={!kayit.sonuclandi} silinebilir={belgeEklenebilir}
                        />
                    </div>
                    {kararVerilebilir && (
                        <FormTextarea
                            label={tamamlandi ? 'Yeniden açma nedeni' : 'Belge dışında doğrulama'} rows={3} maxLength={2000} value={aciklama} onChange={e => setAciklama(e.target.value)}
                            helperText={tamamlandi ? `${kurallar.yenidenAcma} En az 10 karakter.` : 'Aksiyonun yapıldığını belge olmadan, örneğin yerinde gördüyseniz açıklayın. En az 10 karakter.'}
                        />
                    )}
                </div>
            </Modal>
            {belgeEkleniyor && kurallar.kanit && (
                <KanitEkleModal altBaslik={a.aksiyonTanimi} onClose={() => setBelgeEkleniyor(false)} onEklendi={onDegisti} yukle={(dosya, bilgi) => kurallar.kanit!.ekle(a.id, dosya, bilgi)} />
            )}
        </>
    );
}
