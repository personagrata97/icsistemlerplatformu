'use client';

import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Clock, Hourglass, Send } from 'lucide-react';
import EforPenceresi from '@/components/shared/EforPenceresi';
import EforTablosu from '@/components/shared/EforTablosu';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import useListe from '@/hooks/useListe';
import { secenekler } from '@/lib/alanlar';
import { useSecenekler } from '@/lib/listeler-api';
import { CALISMA_LISTESI, EFOR, eforAcik, eforApi, saatYaz, type Eforum, type EforModulu } from '@/lib/efor-api';
import { getUserErrorMessage } from '@/lib/error-utils';

const ACIK = [EFOR.TASLAK, EFOR.REVIZYON], ONAYDA = [EFOR.ONAYDA];

/** Çalışma Alanım > Efor */
export default function EforSekmesi({ modul }: { modul: EforModulu }) {
    const { showToast } = useToast();
    const turler = useSecenekler(CALISMA_LISTESI[modul]);
    const [veri, setVeri] = useState<Eforum | null>(null);
    const [yeni, setYeni] = useState(false);
    const [mesgul, setMesgul] = useState(false);
    const yukle = useCallback(async () => {
        try { setVeri(await eforApi.benim(modul)); } catch (e) { showToast(getUserErrorMessage(e, 'Efor kayıtları okunamadı.'), 'error'); }
    }, [modul, showToast]);
    useEffect(() => { yukle(); }, [yukle]);

    const liste = useListe(veri?.kayitlar ?? [], {
        ara: { denetim: e => [e.audit?.title, e.audit?.auditCode], aciklama: e => e.description },
        suzgec: { durum: { deger: e => e.status, secenekler: secenekler(Object.values(EFOR)) }, calismaTuru: { deger: e => e.activityType, secenekler: turler.map(t => ({ value: t.ad, label: t.ad })) } },
        tarih: { alan: 'islemTarihi', deger: e => e.date }, yenile: yukle,
    });
    const acik = (veri?.kayitlar ?? []).filter(e => eforAcik(e.status));
    const gonder = async () => {
        setMesgul(true);
        try {
            const { adet } = await eforApi.onayaGonder(acik.map(e => e.id));
            showToast(`${adet} efor kaydı onaya gönderildi.`, 'success');
            await yukle();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Efor onaya gönderilemedi.'), 'error');
        } finally {
            setMesgul(false);
        }
    };
    const ozet = (alan: keyof Eforum['ozet']) => (veri ? saatYaz(veri.ozet[alan]) : '-');

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCard olcu title="Bu Yıl" value={ozet('yil')} icon={CalendarDays} />
                <StatCard olcu title="Bu Ay" value={ozet('ay')} icon={Clock} />
                <StatCard title="Onaya Gönderilecek" value={ozet('gonderilecek')} icon={Send} tone="neutral" {...liste.kart('durum', ACIK)} />
                <StatCard title="Onay Bekleyen" value={ozet('onayda')} icon={Hourglass} tone="warning" {...liste.kart('durum', ONAYDA)} />
            </div>
            <PageToolbar cubuk={liste.cubuk} showAddButton addButtonText="Yeni Efor" onAddClick={() => setYeni(true)} />
            <EforTablosu
                modul={modul} baslik="Efor Kayıtlarım" kayitlar={veri && liste.satirlar} denetimler={veri?.denetimler ?? []} liste={liste.tablo} onDegisti={yukle}
                sag={acik.length > 0 && <Button size="sm" variant="secondary" leftIcon={<Send size={16} />} isLoading={mesgul} onClick={gonder}>Tümünü Onaya Gönder ({acik.length})</Button>}
            />
            {yeni && <EforPenceresi modul={modul} denetimler={veri?.denetimler ?? []} onKapat={() => setYeni(false)} onDegisti={yukle} />}
        </div>
    );
}
