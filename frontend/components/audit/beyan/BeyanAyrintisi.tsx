'use client';

import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import FormTextarea from '@/components/ui/FormTextarea';
import KayitBaglantisi from '@/components/ui/KayitBaglantisi';
import LoadingState from '@/components/ui/LoadingState';
import MetinBolumu from '@/components/ui/MetinBolumu';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import WorkflowStepper from '@/components/ui/WorkflowStepper';
import { belgeIndir } from '@/lib/belgeler';
import { BEKLEYEN_BEYAN, BEYAN, beyanApi, beyanKapsami, CATISMA_NEDENLERI, NEDENLER, type Beyan, type BeyanAyrinti } from '@/lib/beyan-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDateTime, kimNeZaman } from '@/lib/format-utils';
import { yazin } from '@/lib/kapali';

const EN_AZ = 20;
const nedenleri = (b: Beyan) => NEDENLER.filter(n => b[n]).map(n => `${CATISMA_NEDENLERI[n]}.`).join('\n');

function asamalar(b: BeyanAyrinti) {
    const verildi = { label: 'Beyan Verildi', alt: kimNeZaman(b.user.displayName, b.createdAt) };
    if (BEKLEYEN_BEYAN.includes(b.status)) return { adimlar: [verildi, { label: 'İnceleniyor' }, { label: 'Karar' }], sira: 1 };
    if (!b.reviewedAt) return { adimlar: [verildi, { label: b.status }], sira: 1 };
    const karar = { label: b.status === BEYAN.YENILENDI ? 'Karar' : b.status === BEYAN.GECERLI ? 'Görev Alabilir' : BEYAN.GOREV_ALAMAZ, alt: kimNeZaman(b.inceleyen ?? '', b.reviewedAt), olumsuz: b.status === BEYAN.GOREV_ALAMAZ };
    return b.status === BEYAN.YENILENDI ? { adimlar: [verildi, karar, { label: BEYAN.YENILENDI }], sira: 2 } : { adimlar: [verildi, { label: 'İncelendi' }, karar], sira: 2 };
}

/** Verilen beyanın aşaması ve içeriği. Beyan sahibi buradan değişiklik bildirir, beyanları inceleyen yönetici karar verir. */
export default function BeyanAyrintisi({ id, onKapat, onDegisti, onDegisiklikBildir }: { id: string; onKapat: () => void; onDegisti?: () => void; onDegisiklikBildir?: () => void }) {
    const { showToast } = useToast();
    const [b, setB] = useState<BeyanAyrinti | null>(null);
    const [gerekce, setGerekce] = useState('');
    const [mesgul, setMesgul] = useState(false);
    const hatayiYaz = useCallback((e: unknown, metin: string) => showToast(getUserErrorMessage(e, metin), 'error'), [showToast]);
    useEffect(() => { beyanApi.oku(id).then(setB).catch(e => { hatayiYaz(e, 'Beyan okunamadı.'); onKapat(); }); }, [id, hatayiYaz]); // eslint-disable-line react-hooks/exhaustive-deps

    const kararVer = async (karar: 'GOREV_ALABILIR' | 'GOREV_ALAMAZ') => {
        setMesgul(true);
        try {
            await beyanApi.karar(id, karar, gerekce.trim());
            showToast('Karar kaydedildi.', 'success');
            onDegisti?.();
            onKapat();
        } catch (e) { hatayiYaz(e, 'Karar kaydedilemedi.'); setMesgul(false); }
    };
    const gerekceYok = yazin(gerekce, 'Gerekçeyi', EN_AZ), temiz = b?.status === BEYAN.ONAYDA;
    const indir = b?.belgeVar && <Button variant="secondary" leftIcon={<Download size={16} />} bekle={mesgul} onClick={() => belgeIndir.beyan(id).catch(e => hatayiYaz(e, 'Belge indirilemedi.'))}>PDF İndir</Button>;
    const { adimlar, sira } = b ? asamalar(b) : { adimlar: [], sira: 0 };

    return (
        <Modal
            isOpen onClose={onKapat} isBusy={mesgul} size="lg" title="Bağımsızlık Beyanı" altBaslik={b ? `${b.user.displayName}, ${beyanKapsami(b)}` : undefined}
            footer={b?.kararVerebilir ? (
                <ModalFooter
                    onCancel={onKapat} extraLeft={indir} loading={mesgul}
                    {...(b.status !== BEYAN.GECERLI && { submitText: 'Görev Alabilir', onSubmit: () => kararVer('GOREV_ALABILIR'), disabled: !temiz && gerekceYok })}
                >
                    {b.status !== BEYAN.GOREV_ALAMAZ && <Button variant="danger" bekle={mesgul} disabled={gerekceYok} onClick={() => kararVer('GOREV_ALAMAZ')}>Görev Alamaz</Button>}
                </ModalFooter>
            ) : (
                <ModalFooter onCancel={onKapat} cancelText="Kapat" extraLeft={indir}>
                    {onDegisiklikBildir && <Button variant="secondary" onClick={onDegisiklikBildir}>Değişiklik Bildir</Button>}
                </ModalFooter>
            )}
        >
            {!b ? <LoadingState message="Yükleniyor..." /> : (
                <div className="space-y-5">
                    <WorkflowStepper steps={adimlar} currentIndex={sira} />
                    {b.inceleyenYok && <Alert variant="warning" size="sm" title="Bu beyanı inceleyecek başka kimse yok" description="Beyan inceleme yetkisi olan ikinci bir kişi tanımlansın diye sistem yöneticisine bildirim gitti." />}
                    <DetailMetaGrid items={[
                        { label: 'Kapsam', value: b.audit ? <KayitBaglantisi href={`/audit/audits/${b.audit.id}`} kod={b.audit.auditCode ?? undefined} ad={b.audit.title} /> : `${b.year} yılı, bütün denetimler`, colSpan: 2 },
                        { label: 'Çıkar Çatışması', value: b.hasConflict ? 'Bildirildi' : 'Yok' },
                        ...(b.birimler.length ? [{ label: b.hasConflict ? 'İlgili Birimler' : 'Çatışmanın Kalktığı Birimler', value: b.birimler.join(', ') }] : []),
                    ]} />
                    {b.hasConflict && <MetinBolumu baslik="Bildirilen Durum" alt={nedenleri(b)}>{b.conflictDetails}</MetinBolumu>}
                    {b.onceki && (
                        <MetinBolumu baslik="Önceki Beyan" alt={`${formatDateTime(b.onceki.createdAt)}, çıkar çatışması ${b.onceki.hasConflict ? 'bildirildi' : 'yok'}`}>
                            {[b.onceki.conflictDetails, b.onceki.reviewNotes && `Karar gerekçesi: ${b.onceki.reviewNotes}`].filter(Boolean).join('\n') || null}
                        </MetinBolumu>
                    )}
                    {b.reviewNotes && <MetinBolumu baslik="Karar Gerekçesi">{b.reviewNotes}</MetinBolumu>}
                    {b.gorevler.length > 0 && (
                        <Alert
                            variant="info" size="sm" title="Görevli olduğu denetimler"
                            description={<><ul className="my-1.5 space-y-1">{b.gorevler.map(g => <li key={g.id}><KayitBaglantisi href={`/audit/audits/${g.id}?tab=team`} kod={g.auditCode ?? undefined} ad={g.title} /></li>)}</ul>Görev alamaz kararı verirseniz bu denetimlerde yerine başka birini görevlendirin.</>}
                        />
                    )}
                    {b.kararVerebilir && (
                        <FormTextarea
                            label={b.reviewedAt ? 'Kararı Değiştirme Gerekçesi' : 'Karar Gerekçesi'} required={!temiz} rows={3} maxLength={2000} value={gerekce} onChange={e => setGerekce(e.target.value)}
                            helperText={temiz ? 'Görev alamaz kararı için en az 20 karakter yazın' : `Tarafsızlığı neden etkiler ya da etkilemez? En az ${EN_AZ} karakter`}
                        />
                    )}
                </div>
            )}
        </Modal>
    );
}
