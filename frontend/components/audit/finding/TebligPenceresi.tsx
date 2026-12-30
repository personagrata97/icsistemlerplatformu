import React, { useEffect, useState } from 'react';
import GonderimBilgisi from '@/components/audit/communication/GonderimBilgisi';
import Alert from '@/components/ui/Alert';
import type { AkisPenceresi } from '@/components/ui/AkisIslemleri';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { auditApi, type BulguAkisi, type BulguIslemi, type TebligBilgisi } from '@/lib/audit-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';

/** Tebliğden önce bulgunun kime gideceği gösterilir; adres elle yazılmaz, birimin organizasyon kartından gelir. */
export default function TebligPenceresi({ id, ad, bekliyor, kapat, calistir }: { id: string; ad: string } & Pick<AkisPenceresi<BulguIslemi, BulguAkisi>, 'bekliyor' | 'kapat' | 'calistir'>) {
    const [bilgi, setBilgi] = useState<TebligBilgisi | null>(null);
    const [hata, setHata] = useState('');
    useEffect(() => { auditApi.tebligAlicilari(id).then(setBilgi).catch(e => setHata(getUserErrorMessage(e, 'Birimin bilgileri okunamadı.'))); }, [id]);
    const yanitlayanYok = bilgi?.yanitlayanlar.length === 0;
    return (
        <Modal
            isOpen onClose={kapat} title="Bulguyu Tebliğ Et" altBaslik={ad} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={kapat} submitText="Tebliğ Et" loading={bekliyor} disabled={yanitlayanYok && 'Birimde yanıt verebilecek kullanıcı yok.'} bekle={!bilgi} onSubmit={() => calistir('TEBLIG_ET', () => auditApi.notifyFinding(id))} />}
        >
            {hata ? <Alert variant="error" title={hata} /> : !bilgi ? <LoadingState message="Birimin bilgileri yükleniyor..." /> : (
                <div className="space-y-4">
                    <DetailMetaGrid items={[
                        { label: 'Birim', value: bilgi.birim }, { label: 'Yanıt Son Tarihi', value: formatDate(bilgi.yanitSonu) },
                        { label: 'Portalda Yanıtlayabilecekler', colSpan: 2, value: bilgi.yanitlayanlar.map(k => k.ad).join(', ') },
                    ]} />
                    {yanitlayanYok
                        ? <Alert variant="error" size="sm" title="Bulgu tebliğ edilemez" description="Birim adına yanıt verebilecek kullanıcı yok. Sistem yöneticisi birim sorumlusuna ya da birimden bir çalışana Birim Kullanıcısı rolü verince tebliğ edebilirsiniz." />
                        : bilgi.yanitlayamayanlar.length > 0 && <Alert variant="warning" size="sm" title={`${bilgi.yanitlayamayanlar.join(', ')} yanıt veremez`} description="E-posta gider ama yanıt rolü olmadığı için bulguyu portalda açamaz." />}
                    {!yanitlayanYok && <GonderimBilgisi alicilar={bilgi} kapaliyken="Birim bulguyu yalnızca portalda görecek." />}
                    <p className="text-sm text-slate-600">Bulgu birimin portalında açılır. Tebliğden sonra metni değiştirilemez.</p>
                </div>
            )}
        </Modal>
    );
}
