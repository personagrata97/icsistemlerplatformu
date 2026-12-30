'use client';

import React, { useEffect, useState } from 'react';
import Alert from '@/components/ui/Alert';
import DatePicker from '@/components/ui/DatePicker';
import FormTextarea from '@/components/ui/FormTextarea';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';
import { riskKabuluApi, type RiskKabuluHazirligi, type RiskKabuluKaynagi, type RiskKabuluTalebi } from '@/lib/risk-kabulu-api';
import { eksikler, yazin } from '@/lib/kapali';

interface Props {
    baslik: string;
    altBaslik: string;
    /** Yeni talepte onaylayacak yöneticiler okunur, düzeltmede ilk bilgiler gelir. */
    kayit?: { kaynak: RiskKabuluKaynagi; id: string };
    ilk?: RiskKabuluTalebi;
    bekliyor: boolean;
    onClose: () => void;
    onGonder: (talep: RiskKabuluTalebi) => void;
}

/** Kararı kimlerin vereceği cümleyle yazar. */
function kararYolu({ onaylayanlar, atlanan, riskGorusu }: RiskKabuluHazirligi): string {
    const kim = onaylayanlar.map(o => `${o.kisiler.map(k => k.ad).join(' ya da ')} (${o.makam})`).join(', ardından ');
    return `${riskGorusu ? 'Önce Risk Yönetimi görüş verir, görüş olumluysa' : 'Talebinizi'} ${kim} onaylar.${atlanan.length ? ` ${atlanan.join(' ve ')} görevinde şu an kimse olmadığı için onay bir üst yöneticiye geçti.` : ''}`;
}

export default function RiskKabuluTalebiPenceresi({ baslik, altBaslik, kayit, ilk, bekliyor, onClose, onGonder }: Props) {
    const [talep, setTalep] = useState<RiskKabuluTalebi>(ilk ?? { gerekce: '', onlem: '', bitisTarihi: '' });
    const [hazirlik, setHazirlik] = useState<RiskKabuluHazirligi | null>(null);
    const [hata, setHata] = useState<string | null>(null);
    const { kaynak, id } = kayit ?? {};
    useEffect(() => {
        if (kaynak && id) riskKabuluApi.hazirlik(kaynak, id).then(setHazirlik).catch(e => setHata(getUserErrorMessage(e, 'Talep bilgileri okunamadı.')));
    }, [kaynak, id]);

    const engel = hata ?? hazirlik?.engel;
    const okunuyor = !!kayit && !hazirlik && !hata;
    const gec = !!hazirlik && !!talep.bitisTarihi && talep.bitisTarihi > hazirlik.enGec;
    const eksik = eksikler(yazin(talep.gerekce, 'Riski neden kabul etmek istediğinizi', 50), yazin(talep.onlem, 'Alacağınız önlemi', 20), !talep.bitisTarihi && 'Kabulün bitiş tarihini seçin.', gec && 'Seçtiğiniz bitiş tarihi izin verilen en uzun süreyi aşıyor.');
    return (
        <Modal
            key={engel ? 'engel' : 'talep'} isOpen onClose={onClose} title={baslik} altBaslik={altBaslik} size="lg" isBusy={bekliyor} kaydedilmemis={!!(talep.gerekce || talep.onlem) && !ilk}
            footer={<ModalFooter onCancel={onClose} cancelText={engel ? 'Kapat' : undefined} submitText={engel ? undefined : 'Gönder'} loading={bekliyor} disabled={engel || eksik} bekle={okunuyor} onSubmit={engel ? undefined : () => onGonder(talep)} />}
        >
            {okunuyor ? <LoadingState message="Yükleniyor..." /> : engel ? <Alert variant="warning" title="Risk kabulü istenemiyor" description={engel} /> : (
                <div className="space-y-4">
                    <Alert
                        title={hazirlik ? kararYolu(hazirlik) : 'Düzelttiğiniz talep Risk Yönetiminin görüşüne gider.'}
                        description="Mevzuata aykırılık ve suistimal için risk kabulü istenemez. Talep reddedilirse tespite itiraz edemezsiniz, riski gidermek için aksiyon alırsınız."
                    />
                    <FormTextarea
                        label="Riski neden kabul etmek istiyorsunuz?" required rows={4} maxLength={4000} helperText="Riskin neden giderilemediğini ve doğurabileceği zararı yazın. En az 50 karakter."
                        value={talep.gerekce} onChange={e => setTalep({ ...talep, gerekce: e.target.value })}
                    />
                    <FormTextarea
                        label="Bu sürede hangi önlemi alacaksınız?" required rows={3} maxLength={4000} helperText="Önlemi, kimin ve ne sıklıkla uygulayacağını yazın. En az 20 karakter."
                        value={talep.onlem} onChange={e => setTalep({ ...talep, onlem: e.target.value })}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <DatePicker label="Kabulün Bitiş Tarihi" required value={talep.bitisTarihi} onChange={bitisTarihi => setTalep({ ...talep, bitisTarihi })} error={gec} />
                        <p className={`self-end pb-2 text-xs ${gec ? 'font-semibold text-red-700' : 'text-slate-500'}`}>{hazirlik && `En geç ${formatDate(hazirlik.enGec)} seçilebilir. `}Bitiş tarihinde kayıt yeniden açılır.</p>
                    </div>
                </div>
            )}
        </Modal>
    );
}
