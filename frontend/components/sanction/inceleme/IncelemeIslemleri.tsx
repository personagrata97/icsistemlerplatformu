'use client';

import React, { useState } from 'react';
import AkisIslemleri, { type AkisPenceresi } from '@/components/ui/AkisIslemleri';
import DatePicker from '@/components/ui/DatePicker';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import RadioGroup from '@/components/ui/RadioGroup';
import { formatDate } from '@/lib/format-utils';
import { incelemeApi, SONUC, type IncelemeDetayi, type IncelemeIslemi, type IncelemeSonucu } from '@/lib/inceleme-api';
import { eksikler, yazin } from '@/lib/kapali';

const ACIKLAMA: Record<IncelemeSonucu, string> = {
    DEVAM: 'Ek tedbir gerekmez.', TEDBIRLI: 'Müşteri yüksek riskli sayılır ve seçtiğiniz günde yeniden incelenir.', SONLANDIR: 'Kesinleşince müşteri şüpheli işlem yönünden de incelemeye alınır.',
};

export default function IncelemeIslemleri({ inceleme: i, kaydet, onDegisti }: { inceleme: IncelemeDetayi; kaydet: () => Promise<void>; onDegisti: () => void }) {
    return (
        <AkisIslemleri<IncelemeIslemi, IncelemeDetayi>
            kayit={`${i.no} ${i.musteri.ad_soyad}`} surum={JSON.stringify([i.id, i.updated_at, i.islemler])} oku={async () => i} silmeAciklamasi="" onDegisti={onDegisti}
            uygula={(islem, not) => incelemeApi.islem(i.id, islem, not)}
            basarili={{ ONER: i.onayGerekir ? 'Sonuç onaya gönderildi.' : 'İnceleme sonuçlandı.', GERI_CEK: 'İnceleme yeniden düzenlenebilir.', IADE_ET: 'İnceleme iade edildi.', ONAYLA: 'İncelemenin sonucu onaylandı.', YENIDEN_AC: 'İnceleme yeniden açıldı.' }}
            pencere={p => <SonucPenceresi i={i} kaydet={kaydet} {...p} />}
        />
    );
}

function SonucPenceresi({ i, kaydet, bekliyor, kapat, calistir }: { i: IncelemeDetayi; kaydet: () => Promise<void> } & Pick<AkisPenceresi<IncelemeIslemi, IncelemeDetayi>, 'bekliyor' | 'kapat' | 'calistir'>) {
    const [s, setS] = useState({ sonuc: '' as IncelemeSonucu | '', sonrakiTarih: i.enGecTarih, gerekce: '' });
    const tedbirli = s.sonuc === 'TEDBIRLI';
    const gonder = () => calistir('ONER', async () => {
        await kaydet();
        await incelemeApi.oner(i.id, { sonuc: s.sonuc as IncelemeSonucu, sonrakiTarih: tedbirli ? s.sonrakiTarih : undefined, gerekce: s.gerekce.trim() });
    });
    return (
        <Modal
            isOpen onClose={kapat} title="İncelemenin Sonucu" altBaslik={`${i.no} ${i.musteri.ad_soyad}`} size="md" isBusy={bekliyor} kaydedilmemis={!!s.gerekce.trim()}
            footer={<ModalFooter onCancel={kapat} onSubmit={gonder} submitText={i.onayGerekir ? 'Onaya Gönder' : 'Sonuçlandır'} loading={bekliyor} disabled={eksikler(!s.sonuc && 'Sonuç seçin.', tedbirli && !s.sonrakiTarih && 'Yeniden inceleme gününü seçin.', yazin(s.gerekce, 'Gerekçeyi', 20))} />}
        >
            <div className="space-y-5">
                <RadioGroup
                    label="Sonuç" value={s.sonuc} onChange={v => setS({ ...s, sonuc: v as IncelemeSonucu })}
                    options={(Object.keys(SONUC) as IncelemeSonucu[]).map(k => {
                        const kapali = k === 'DEVAM' && i.neden === 'KAMU_GOREVI';
                        return { value: k, label: SONUC[k], disabled: kapali && 'Kamusal nüfuz sahibi müşteride seçilemez.', description: ACIKLAMA[k] };
                    })}
                />
                {tedbirli && (
                    <div className="space-y-1">
                        <DatePicker label="Yeniden İnceleme Günü" required value={s.sonrakiTarih} onChange={sonrakiTarih => setS({ ...s, sonrakiTarih })} />
                        <p className="text-xs text-slate-500">En geç {formatDate(i.enGecTarih)}</p>
                    </div>
                )}
                <FormTextarea label="Gerekçe" required rows={5} maxLength={4000} helperText="En az 20 karakter" value={s.gerekce} onChange={e => setS({ ...s, gerekce: e.target.value })} />
            </div>
        </Modal>
    );
}
