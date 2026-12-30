'use client';

import { useEffect, useState } from 'react';
import { Award, Save } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import FormTextarea from '@/components/ui/FormTextarea';
import SectionCard from '@/components/ui/SectionCard';
import { useAuth } from '@/context/AuthContext';
import { auditApi } from '@/lib/audit-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { BULGU, SONUCLANMIS } from '@/lib/finding-status';
import { DEGISIKLIK_YOK } from '@/lib/kapali';

const KAPANMIS: string[] = [...SONUCLANMIS, BULGU.SILINDI];
type Bulgu = { riskLevel?: string; risk?: string; status: string };

/** Açık bulguların riskine göre önerilen görüş; son kararı müfettiş verir. */
function onerilenGorus(bulgular: Bulgu[]): { gorus: string; neden: string } | null {
    if (!bulgular.length) return null;
    const acik = bulgular.filter(f => !KAPANMIS.includes(f.status));
    const [kritik, yuksek, orta] = ['Kritik', 'Yüksek', 'Orta'].map(r => acik.filter(f => (f.riskLevel || f.risk) === r).length);
    const oran = acik.length ? (kritik + yuksek) / acik.length : 0;
    const neden = acik.length ? `Açık bulgular: ${kritik} kritik, ${yuksek} yüksek, ${orta} orta riskli` : 'Açık bulgu yok';
    if (kritik && oran > 0.5) return { gorus: 'Yetersiz - Kritik', neden };
    if (kritik || oran > 0.3) return { gorus: 'Yetersiz - Zayıf', neden };
    if (yuksek && oran > 0.2) return { gorus: 'Gelişime Açık - Önemli', neden };
    return { gorus: orta || yuksek ? 'Gelişime Açık - Orta' : 'Olumlu - Etkin', neden };
}

/** Denetim görüşü ve yönetici özeti; ikisi de raporun ilk bölümünde yer alır. */
export default function AuditOpinionSection({ denetim, bulgular, secenekler, kilitli, onKaydedildi }: {
    denetim: { id: string; opinion?: string | null; executiveSummary?: string | null }; bulgular: Bulgu[]; secenekler: { value: string; label: string }[]; kilitli: boolean; onKaydedildi: () => void;
}) {
    const { showToast } = useToast();
    const { yetkili } = useAuth();
    const kapali = kilitli ? 'Denetimin bu aşamasında değiştirilemez.' : !yetkili('AUDIT:EDIT') && 'Denetimi düzenleme yetkiniz yok.';
    const [gorus, setGorus] = useState(denetim.opinion ?? '');
    const [ozet, setOzet] = useState(denetim.executiveSummary ?? '');
    const [bekliyor, setBekliyor] = useState(false);
    useEffect(() => { setGorus(denetim.opinion ?? ''); setOzet(denetim.executiveSummary ?? ''); }, [denetim.id, denetim.opinion, denetim.executiveSummary]);

    const degisti = gorus !== (denetim.opinion ?? '') || ozet !== (denetim.executiveSummary ?? '');
    const oneri = onerilenGorus(bulgular);
    const acikKritik = bulgular.filter(f => (f.riskLevel || f.risk) === 'Kritik' && !KAPANMIS.includes(f.status)).length;

    const kaydet = async () => {
        setBekliyor(true);
        try {
            await auditApi.updateAudit(denetim.id, { ...(gorus && { opinion: gorus }), executiveSummary: ozet.trim() });
            showToast('Görüş ve yönetici özeti kaydedildi.', 'success');
            onKaydedildi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Görüş ve yönetici özeti kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    return (
        <SectionCard
            title="Görüş ve Yönetici Özeti" icon={<Award size={16} />}
            actions={!kapali && <Button size="sm" leftIcon={<Save size={14} />} onClick={kaydet} isLoading={bekliyor} disabled={!degisti && DEGISIKLIK_YOK}>Kaydet</Button>}
        >
            <div className="space-y-5">
                <CustomSelect label="Denetim Görüşü" value={gorus} onChange={v => setGorus(v as string)} options={secenekler} placeholder="Görüş seçin" disabled={kapali} />
                {!kapali && !gorus && oneri && (
                    <Alert variant="info" title={`Önerilen görüş: ${oneri.gorus}`} action={<Button variant="secondary" size="sm" onClick={() => setGorus(oneri.gorus)}>Seç</Button>} description={oneri.neden} />
                )}
                {gorus.startsWith('Olumlu') && acikKritik > 0 && (
                    <Alert variant="warning" title="Görüş ile bulgular uyuşmuyor" description={`${acikKritik} açık kritik bulgu varken olumlu görüş seçildi. Nedenini yönetici özetinde açıklayın.`} />
                )}
                <FormTextarea
                    label="Yönetici Özeti" rows={8} maxLength={10000} value={ozet} onChange={e => setOzet(e.target.value)} disabled={kapali}
                    placeholder="Denetimin sonucu, öne çıkan bulgular ve yönetimden beklenen karar"
                />
            </div>
        </SectionCard>
    );
}
