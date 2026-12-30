'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ExternalLink, Upload } from 'lucide-react';
import AksiyonFormPenceresi from '@/components/shared/aksiyon/AksiyonFormPenceresi';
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
import { AKSIYON_BITTI, AKSIYON_DURUMU, type Aksiyon, type AksiyonDuzeltmesi, type AksiyonKarari } from '@/lib/aksiyon';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDateTime } from '@/lib/format-utils';
import type { KanitBilgisi } from '@/lib/kanit-api';
import type { YetkiKodu } from '@/lib/permission-codes';

/** Modülün aksiyon işlemleri */
export interface AksiyonKurallari {
    kararYetkisi: YetkiKodu;
    kararVer: (id: string, durum: AksiyonKarari, aciklama: string) => Promise<unknown>;
    duzelt: (id: string, aksiyon: AksiyonDuzeltmesi) => Promise<unknown>;
    /** Aksiyon yeniden açılınca ne olacağı */
    yenidenAcma: string;
    /** Birim adına belge eklenebiliyorsa */
    kanit?: { yetki: YetkiKodu; ekle: (id: string, dosya: File, bilgi: KanitBilgisi) => Promise<unknown> };
}

/** Aksiyonun bağlı olduğu kayıt: bulgu, kontrol eksikliği ya da risk uyarısı */
export interface AksiyonKaydi { tur: string; ad: string; birim: string | null; sonuclandi: boolean; adres?: string }

const KARARLAR: Record<AksiyonKarari, { baslik: string; dugme: string; aciklama: string; etiket: string; basarili: string }> = {
    TAMAMLANDI: { baslik: 'Aksiyonu Tamamla', dugme: 'Tamamla', aciklama: 'Belge olmadan, örneğin yerinde gördüğünüz aksiyon için kullanın. Belge varsa kararınızı belge üzerinden verin.', etiket: 'Nasıl doğruladınız?', basarili: 'Aksiyon tamamlandı.' },
    ACIK: { baslik: 'Aksiyonu Yeniden Aç', dugme: 'Yeniden Aç', aciklama: '', etiket: 'Yeniden açma gerekçesi', basarili: 'Aksiyon yeniden açıldı.' },
    KAPATILDI: { baslik: 'Yapılmadan Kapat', dugme: 'Yapılmadan Kapat', aciklama: 'Gereği kalmayan ya da yanlış girilen aksiyon silinmez, gerekçesiyle kapatılır ve birime bildirilir.', etiket: 'Gerekçe', basarili: 'Aksiyon yapılmadan kapatıldı.' },
};

/** Aksiyonun belgeleri, düzeltilmesi ve yetkilinin kararı; bütün modüller aynı pencereyi kullanır. */
export default function AksiyonPenceresi({ aksiyon: a, kayit, kurallar, onClose, onDegisti }: {
    aksiyon: Aksiyon; kayit: AksiyonKaydi; kurallar: AksiyonKurallari; onClose: () => void; onDegisti: () => void;
}) {
    const { showToast } = useToast();
    const { user, yetkili } = useAuth();
    const [karar, setKarar] = useState<AksiyonKarari | null>(null);
    const [aciklama, setAciklama] = useState('');
    const [bekliyor, setBekliyor] = useState(false);
    const [pencere, setPencere] = useState<'belge' | 'duzelt' | null>(null);
    const bitti = AKSIYON_BITTI.includes(a.durum);
    const belgeBekliyor = a.evidences.some(k => !k.dogrulandiMi && !k.gecersizMi);
    const kendiEkledi = 'olusturanId' in a && a.olusturanId === user?.id;
    const yetkisiVar = (yetkili(kurallar.kararYetkisi) || !!a.kararVerebilir) && !kayit.sonuclandi;
    const belgeEklenebilir = kurallar.kanit && yetkili(kurallar.kanit.yetki) && !kayit.sonuclandi && !bitti;

    const kapat = () => { setKarar(null); setAciklama(''); setPencere(null); };
    const yap = async (is: () => Promise<unknown>, ileti: string) => {
        setBekliyor(true);
        try {
            await is();
            showToast(ileti, 'success');
            kapat();
            onDegisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Aksiyon güncellenemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    const secilen = karar && KARARLAR[karar];

    return (
        <>
            <Modal
                isOpen size="lg" isBusy={bekliyor} onClose={onClose} title="Aksiyon Detayı"
                footer={
                    <ModalFooter
                        onCancel={onClose} cancelText="Kapat"
                        extraLeft={kayit.adres && <Link href={kayit.adres}><Button variant="secondary" leftIcon={<ExternalLink size={14} />}>{kayit.tur} Detayı</Button></Link>}
                    >
                        {yetkisiVar && !bitti && <Button variant="danger-outline" onClick={() => setKarar('KAPATILDI')}>Yapılmadan Kapat</Button>}
                        {yetkisiVar && !bitti && <Button variant="secondary" onClick={() => setPencere('duzelt')}>Düzelt</Button>}
                        {yetkisiVar && !bitti && !belgeBekliyor && !kendiEkledi && <Button onClick={() => setKarar('TAMAMLANDI')}>Tamamla</Button>}
                        {yetkisiVar && bitti && <Button variant="secondary" onClick={() => setKarar('ACIK')}>Yeniden Aç</Button>}
                    </ModalFooter>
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
                            ...(a.tamamlanmaTarihi ? [{ label: 'Kapanış', value: formatDateTime(a.tamamlanmaTarihi) }] : []),
                        ]}
                    />
                    <div className="space-y-2">
                        <div className="flex items-center justify-between gap-3">
                            <h4 className="text-sm font-bold text-slate-800">Belgeler</h4>
                            {belgeEklenebilir && <Button size="sm" variant="secondary" leftIcon={<Upload size={14} />} onClick={() => setPencere('belge')}>Kanıt Ekle</Button>}
                        </div>
                        <KanitListesi
                            kanitlar={a.evidences} bosMetin="Bu aksiyon için henüz belge eklenmedi." onDegisti={onDegisti}
                            kararYetkisi={kurallar.kararYetkisi} kararVerilebilir={!kayit.sonuclandi && a.durum !== 'KAPATILDI'} silinebilir={belgeEklenebilir}
                        />
                    </div>
                </div>
            </Modal>

            {karar && secilen && (
                <Modal
                    isOpen size="md" isBusy={bekliyor} onClose={kapat} title={secilen.baslik} altBaslik={a.aksiyonTanimi}
                    footer={
                        <ModalFooter
                            onCancel={kapat} loading={bekliyor} disabled={aciklama.trim().length < 10 && `"${secilen.etiket}" alanını doldurun (en az 10 karakter).`} submitText={secilen.dugme} submitVariant={karar === 'KAPATILDI' ? 'danger' : 'primary'}
                            onSubmit={() => yap(() => kurallar.kararVer(a.id, karar, aciklama.trim()), secilen.basarili)}
                        />
                    }
                >
                    <div className="space-y-4">
                        <p className="text-sm text-slate-600">{secilen.aciklama || kurallar.yenidenAcma}</p>
                        <FormTextarea label={secilen.etiket} required rows={3} maxLength={2000} helperText="En az 10 karakter" value={aciklama} onChange={e => setAciklama(e.target.value)} />
                    </div>
                </Modal>
            )}
            {pencere === 'duzelt' && (
                <AksiyonFormPenceresi
                    altBaslik={kayit.ad} bekliyor={bekliyor} onClose={kapat} duzeltilen={{ tanim: a.aksiyonTanimi, termin: a.terminTarihi.slice(0, 10), sorumlu: a.sorumlu ?? '' }}
                    onKaydet={yeni => yap(() => kurallar.duzelt(a.id, yeni), 'Aksiyon düzeltildi ve birime bildirildi.')}
                />
            )}
            {pencere === 'belge' && kurallar.kanit && (
                <KanitEkleModal altBaslik={a.aksiyonTanimi} onClose={kapat} onEklendi={onDegisti} yukle={(dosya, bilgi) => kurallar.kanit!.ekle(a.id, dosya, bilgi)} />
            )}
        </>
    );
}
