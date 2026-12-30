'use client';

import React, { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Edit2 } from 'lucide-react';
import AkisIslemleri from '@/components/ui/AkisIslemleri';
import Button from '@/components/ui/Button';
import DatePicker from '@/components/ui/DatePicker';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { planApi, type PlanAkisi, type PlanDetayi, type PlanIslemi } from '@/lib/denetim-plani';
import { eksikler, yazin } from '@/lib/kapali';

const BASARILI: Record<PlanIslemi, string> = {
    SIL: 'Plan silindi.',
    ONAYA_GONDER: 'Plan onaya gönderildi.',
    GERI_CEK: 'Plan geri çekildi.',
    IADE_ET: 'Plan iade edildi.',
    ONAYLA: 'Plan onaylandı.',
    REVIZYON: 'Plan revizyonu açıldı.',
};
const ACIKLAMA: Partial<Record<PlanIslemi, string>> = {
    SIL: 'Bu taslak ve içindeki satırlar silinir. Açılmış denetimler etkilenmez.',
    IADE_ET: 'Plan taslağa döner, yüklenen imzalı belge kaldırılır.',
    REVIZYON: 'Plan kopyalanarak yeni bir sürüm açılır. Yeni sürüm onaylanana kadar bu plan yürürlükte kalır.',
};

/** Planın durumunu değiştiren düğmeler */
export default function PlanIslemleri({ plan, onDegisti, onDuzenle }: { plan: PlanDetayi; onDegisti: () => void; onDuzenle: () => void }) {
    const router = useRouter();
    const [kararNo, setKararNo] = useState('');
    const [kararTarihi, setKararTarihi] = useState('');
    const sayfaDegisti = useRef(false);
    const kayit = `${plan.title} · Sürüm ${plan.versionNo}`;
    return (
        <AkisIslemleri<PlanIslemi, PlanAkisi>
            kayit={kayit}
            surum={`${plan.id}|${plan.updated_at}|${plan.islemler.map(i => `${i.islem}${i.engel ?? ''}`).join()}`}
            oku={async () => ({ islemler: plan.islemler })}
            uygula={async (islem, not) => {
                const { planId } = await planApi.islem(plan.id, { islem, not });
                if (planId !== plan.id) {
                    sayfaDegisti.current = true;
                    router.push(planId ? `/audit/plan/${planId}` : '/audit/plan');
                }
            }}
            basarili={BASARILI}
            onDegisti={() => { if (!sayfaDegisti.current) onDegisti(); }}
            onceki={() => plan.duzenlenebilir && <Button variant="secondary" leftIcon={<Edit2 size={16} />} onClick={onDuzenle}>Düzenle</Button>}
            aciklama={islem => ACIKLAMA[islem]}
            silmeAciklamasi=""
            pencere={({ bekliyor, kapat, calistir }) => (
                <Modal
                    isOpen onClose={kapat} title="Onayla" altBaslik={kayit} size="md" isBusy={bekliyor}
                    footer={
                        <ModalFooter
                            onCancel={kapat} submitText="Onayla" loading={bekliyor} disabled={eksikler(yazin(kararNo, 'Karar numarasını'), !kararTarihi && 'Karar tarihini seçin.')}
                            onSubmit={() => calistir('ONAYLA', () => planApi.islem(plan.id, { islem: 'ONAYLA', kararNo: kararNo.trim(), kararTarihi }))}
                        />
                    }
                >
                    <div className="space-y-4">
                        <p className="text-sm text-slate-600">Planı onaylayan Yönetim Kurulu kararını girin. Onaylanan plan değiştirilemez. Değişiklik için plan revizyonu açılır.</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <FormInput label="Karar No" required maxLength={60} value={kararNo} onChange={e => setKararNo(e.target.value)} />
                            <DatePicker label="Karar Tarihi" required value={kararTarihi} onChange={setKararTarihi} />
                        </div>
                    </div>
                </Modal>
            )}
        />
    );
}
