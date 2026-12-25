'use client';

import React, { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import EksiklikFormPenceresi from '@/components/kontrol/EksiklikFormPenceresi';
import AksiyonFormPenceresi from '@/components/shared/aksiyon/AksiyonFormPenceresi';
import BirimKisiSecimi, { type BirimKisi } from '@/components/shared/BirimKisiSecimi';
import SurePenceresi from '@/components/shared/SurePenceresi';
import AkisIslemleri, { type AkisPenceresi } from '@/components/ui/AkisIslemleri';
import DatePicker from '@/components/ui/DatePicker';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import RadioGroup from '@/components/ui/RadioGroup';
import { kontrolApi } from '@/lib/control-api';
import type { EksiklikDetayi, EksiklikIslemi } from '@/lib/kontrol';

const BASARILI: Record<EksiklikIslemi, string> = {
    DUZENLE: 'Eksiklik güncellendi.', SIL: 'Eksiklik silindi.', BIRIME_GONDER: 'Eksiklik birime gönderildi.', DUZELTMEYE_AL: 'Eksiklik düzeltilmek üzere geri alındı.', SURE_DEGISTIR: 'Son yanıt tarihi değiştirildi ve birime bildirildi.',
    YANITI_IADE_ET: 'Yanıt birime iade edildi.', PLANI_KABUL_ET: 'Aksiyon planı kabul edildi.', UST_YONETIME_SUN: 'Eksiklik üst yönetim kararına sunuldu.', KARAR_GIR: 'Üst yönetim kararı kaydedildi.', KARARI_DUZELT: 'Üst yönetim kararı düzeltildi.',
    AKSIYON_EKLE: 'Aksiyon eklendi ve birime bildirildi.', GERI_CEK: 'Eksiklik geri çekildi.', KAPAT: 'Eksiklik kapatıldı.', YENIDEN_AC: 'Eksiklik yeniden açıldı.',
};
const ACIKLAMA: Partial<Record<EksiklikIslemi, string>> = {
    DUZELTMEYE_AL: 'Eksiklik birimin portalından kalkar ve taslağa döner. Düzelttikten sonra yeniden gönderirsiniz.',
    YANITI_IADE_ET: 'Eksiklik birime geri döner; birim gerekçenizi görür ve yeniden yanıtlar.',
    UST_YONETIME_SUN: 'Birimle uzlaşılamayan eksiklikte kararı üst yönetim verir. Kararı aldığınızda buraya girersiniz.',
    GERI_CEK: 'Eksiklik silinmez, gerekçesiyle geri çekilmiş olarak saklanır. Süren aksiyonları kapatılır ve birime bildirilir.',
    YENIDEN_AC: 'Kapanış kaldırılır; aksiyonlar yeniden izlenir. Risk kabulüyle kapandıysa üst yönetimden yeni karar beklenir.',
};
type Pencere = { eksiklik: EksiklikDetayi } & Pick<AkisPenceresi<EksiklikIslemi, EksiklikDetayi>, 'bekliyor' | 'kapat' | 'calistir'>;

/** Kontrol eksikliğinde yapılabilecek işlemler */
export default function EksiklikIslemleri({ eksiklik: e, onDegisti }: { eksiklik: EksiklikDetayi; onDegisti: () => void }) {
    const router = useRouter();
    const silindi = useRef(false);
    const ad = `${e.code} ${e.title}`;
    return (
        <AkisIslemleri<EksiklikIslemi, EksiklikDetayi>
            kayit={ad} surum={JSON.stringify([e.id, e.status, e.islemler])} oku={async () => e} basarili={BASARILI} silmeAciklamasi=""
            uygula={(islem, not) => kontrolApi.eksiklikIslemi(e.id, islem, not).then(() => { silindi.current = islem === 'SIL'; })}
            onDegisti={() => (silindi.current ? router.replace('/control/deficiencies') : onDegisti())}
            aciklama={islem => ACIKLAMA[islem]}
            pencere={({ secilen, ...p }) => {
                switch (secilen.pencere) {
                    case 'GONDER': return <GondermePenceresi eksiklik={e} {...p} />;
                    case 'KARAR': return <KararPenceresi eksiklik={e} islem={secilen.islem} {...p} />;
                    case 'SURE': return <SurePenceresi baslik={secilen.ad} altBaslik={ad} tarih={e.replyDeadline} bekliyor={p.bekliyor} onClose={p.kapat} onKaydet={s => p.calistir('SURE_DEGISTIR', () => kontrolApi.yanitSuresi(e.id, s))} />;
                    case 'AKSIYON': return (
                        <AksiyonFormPenceresi
                            altBaslik={ad} sorumlu={e.responsibleUser?.displayName} bekliyor={p.bekliyor} onClose={p.kapat}
                            onKaydet={({ tanim, termin, sorumlu }) => p.calistir('AKSIYON_EKLE', () => kontrolApi.aksiyonEkle(e.id, { tanim, termin, sorumlu }))}
                        />
                    );
                    default: return (
                        <EksiklikFormPenceresi
                            duzenleme altBaslik={e.code} bekliyor={p.bekliyor} onClose={p.kapat} onKaydet={y => p.calistir('DUZENLE', () => kontrolApi.eksiklikGuncelle(e.id, y))}
                            ilk={{ title: e.title, description: e.description, severity: e.severity, rootCause: e.rootCause ?? '', recommendation: e.recommendation ?? '' }}
                        />
                    );
                }
            }}
        />
    );
}

function GondermePenceresi({ eksiklik: e, bekliyor, kapat, calistir }: Pencere) {
    const [secim, setSecim] = useState<BirimKisi>({ birim: e.responsibleUnit, kisiId: e.responsibleUserId });
    const [sonYanit, setSonYanit] = useState('');
    return (
        <Modal
            isOpen onClose={kapat} title="Birime Gönder" altBaslik={`${e.code} ${e.title}`} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={kapat} submitText="Gönder" loading={bekliyor} disabled={!secim.birim || !sonYanit} onSubmit={() => calistir('BIRIME_GONDER', () => kontrolApi.birimeGonder(e.id, { ...secim, sonYanit }))} />}
        >
            <div className="space-y-4">
                <p className="text-sm text-slate-600">Eksiklik, birimin portalında açılır; birimden görüşü ve aksiyon planı istenir.</p>
                <BirimKisiSecimi oku={kontrolApi.yanitBirimleri} value={secim} onChange={setSecim} />
                <DatePicker label="Son Yanıt Tarihi" required value={sonYanit} onChange={setSonYanit} />
            </div>
        </Modal>
    );
}

function KararPenceresi({ eksiklik: e, islem, bekliyor, kapat, calistir }: Pencere & { islem: EksiklikIslemi }) {
    const [k, setK] = useState({ karar: 'AKSIYON' as 'AKSIYON' | 'RISK_KABUL', makam: e.kararMakami ?? '', tarih: e.kararTarihi?.slice(0, 10) ?? '', gerekce: e.kararGerekcesi ?? '' });
    return (
        <Modal
            isOpen onClose={kapat} title={islem === 'KARARI_DUZELT' ? 'Kararı Düzelt' : 'Üst Yönetim Kararı'} altBaslik={`${e.code} ${e.title}`} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={kapat} submitText="Kaydet" loading={bekliyor} disabled={!k.makam.trim() || !k.tarih || k.gerekce.trim().length < 10} onSubmit={() => calistir(islem, () => kontrolApi.kararGir(e.id, k))} />}
        >
            <div className="space-y-4">
                <RadioGroup
                    name="karar" label="Karar" value={k.karar} onChange={karar => setK({ ...k, karar: karar as typeof k.karar })}
                    options={[{ value: 'AKSIYON', label: 'Aksiyon alınacak', description: 'Eksiklik aksiyon takibine geçer.' }, { value: 'RISK_KABUL', label: 'Risk kabul edildi', description: 'Eksiklik kapanır, süren aksiyonlar kapatılır.' }]}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormInput label="Kararı Veren" required maxLength={200} placeholder="Genel Müdür, Yönetim Kurulu" value={k.makam} onChange={x => setK({ ...k, makam: x.target.value })} />
                    <DatePicker label="Karar Tarihi" required value={k.tarih} onChange={tarih => setK({ ...k, tarih })} />
                </div>
                <FormTextarea label="Gerekçe" required rows={4} maxLength={4000} helperText="En az 10 karakter" value={k.gerekce} onChange={x => setK({ ...k, gerekce: x.target.value })} />
            </div>
        </Modal>
    );
}
