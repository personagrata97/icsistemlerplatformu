'use client';

import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { IzinListesi, isSatirlari } from '@/components/shared/IzinAyrintisi';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import DateDisplay from '@/components/ui/DateDisplay';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import { FileUpload } from '@/components/ui/FileUpload';
import FormTextarea from '@/components/ui/FormTextarea';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import RadioGroup from '@/components/ui/RadioGroup';
import WorkflowStepper, { type WorkflowStepItem } from '@/components/ui/WorkflowStepper';
import { belgeIndir } from '@/lib/belgeler';
import { BELGE_TURLERI, EGITIM, egitimApi, KATILIM_BEKLIYOR, type EgitimAyrintisi as Ayrinti } from '@/lib/egitim-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate, kimNeZaman } from '@/lib/format-utils';
import { yazin } from '@/lib/kapali';

const ya = (adlar: string[]) => adlar.join(' ya da ') || null;
/** Yönetici kaydı kendisi girdiyse onay, kayıtla aynı andadır. */
const aninda = (kayit: string, olay: string | null) => !!olay && Date.parse(olay) <= Date.parse(kayit);

/** Eğitimin geldiği aşama. Gitmeden talep edilen, bittikten sonra bildirilen ve yöneticinin kaydettiği eğitimin yolu farklıdır. */
function asamalar(e: Ayrinti): { adimlar: WorkflowStepItem[]; sira: number } {
    const karar = e.kararVeren ? kimNeZaman(e.kararVeren, e.kararTarihi) : null, donem = e.startDate.slice(0, 10) === e.endDate.slice(0, 10) ? formatDate(e.startDate) : `${formatDate(e.startDate)} - ${formatDate(e.endDate)}`;
    const talep = { label: 'Talep Edildi', alt: kimNeZaman(e.sahibi, e.created_at) }, egitim = { label: 'Eğitim', alt: donem }, tamam = { label: 'Tamamlandı', alt: karar };
    const olumsuz = { [EGITIM.RET]: 'Reddedildi', [EGITIM.IPTAL]: 'İptal Edildi', [EGITIM.KATILMADI]: 'Katılmadı' }[e.status];
    const dogrudan = aninda(e.created_at, e.onayTarihi);
    const giris: WorkflowStepItem[] = e.toplu ? [{ label: 'Ekibe Atandı', alt: kimNeZaman('', e.created_at) }] : dogrudan ? [{ label: 'Kaydedildi', alt: kimNeZaman(e.onaylayan!, e.onayTarihi!) }] : e.onayTarihi ? [talep, { label: 'Onaylandı', alt: kimNeZaman(e.onaylayan!, e.onayTarihi) }] : [];
    const bildirim = e.katilimTarihi && !(e.status === EGITIM.TAMAM && e.kararTarihi && aninda(e.katilimTarihi, e.kararTarihi)) ? [{ label: e.status === EGITIM.KATILMADI ? 'Bildirildi' : 'Katılım Bildirildi', alt: kimNeZaman(e.sahibi, e.katilimTarihi) }] : [];
    if (e.status === EGITIM.ONAYDA) return { adimlar: [talep, { label: 'Yönetici Onayında', alt: ya(e.onaylayanlar) }, egitim, { label: 'Tamamlandı' }], sira: 1 };
    if (olumsuz) {
        const once = giris.length || bildirim.length ? [...giris, ...(giris.length && e.status !== EGITIM.IPTAL ? [egitim] : []), ...bildirim] : [talep];
        return { adimlar: [...once, { label: olumsuz, alt: karar, olumsuz: true }], sira: once.length };
    }
    if (e.status === EGITIM.PLANLANDI) return { adimlar: [...giris, egitim, { label: 'Katılım Onayı' }, { label: 'Tamamlandı' }], sira: giris.length };
    if (e.status === KATILIM_BEKLIYOR) return { adimlar: [...giris, egitim, { label: 'Katılım Bekleniyor', alt: e.toplu ? 'Yönetici kaydedecek' : e.sahibi }, { label: 'Tamamlandı' }], sira: giris.length + 1 };
    const oncesi = [...giris, egitim, ...bildirim];
    if (e.status === EGITIM.KATILIM) return { adimlar: [...oncesi, { label: 'Katılım Onayında', alt: ya(e.onaylayanlar) }, { label: 'Tamamlandı' }], sira: oncesi.length };
    return { adimlar: [...oncesi, tamam], sira: oncesi.length };
}

/** Eğitim kaydının aşamaları, belgesi ve yapılabilecek işlem. Eğitimin sahibi katılımını, yönetici kararını buradan girer. */
export default function EgitimAyrintisi({ kisi, id, onKapat, onDegisti }: { kisi: string; id: string; onKapat: () => void; onDegisti: () => Promise<unknown> }) {
    const { showToast } = useToast();
    const [e, setE] = useState<Ayrinti | null>(null);
    const [metin, setMetin] = useState('');
    const [katildi, setKatildi] = useState('');
    const [belge, setBelge] = useState<File>();
    const [geriAl, setGeriAl] = useState(false);
    const [mesgul, setMesgul] = useState(false);
    useEffect(() => { egitimApi.oku(kisi, id).then(setE).catch(h => { showToast(getUserErrorMessage(h, 'Eğitim okunamadı.'), 'error'); onKapat(); }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [kisi, id]);

    const yap = async (islem: () => Promise<unknown>, ileti: string) => {
        setMesgul(true);
        try {
            await islem();
            showToast(ileti, 'success');
            onKapat();
            await onDegisti();
        } catch (h) {
            showToast(getUserErrorMessage(h, 'İşlem tamamlanamadı.'), 'error');
            setMesgul(false);
        }
    };
    const uzunluk = metin.trim().length, talep = e?.status === EGITIM.ONAYDA;
    const karar = (k: 'ONAYLA' | 'REDDET', ileti: string) => yap(() => egitimApi.karar(kisi, id, k, metin), ileti);
    const altlik = !e ? null : e.kararVerebilir ? (
        <ModalFooter onCancel={onKapat} submitText={talep ? 'Onayla' : 'Katılımı Onayla'} onSubmit={() => karar('ONAYLA', talep ? 'Eğitim talebi onaylandı.' : 'Katılım onaylandı.')} loading={mesgul}>
            <Button variant="danger" bekle={mesgul} disabled={yazin(metin, 'Ret nedenini nota', 10)} onClick={() => karar('REDDET', talep ? 'Eğitim talebi reddedildi.' : 'Katılım reddedildi.')}>Reddet</Button>
        </ModalFooter>
    ) : e.katilimBildirebilir ? (
        <ModalFooter
            onCancel={onKapat} submitText="Bildir" loading={mesgul} disabled={!katildi ? 'Eğitime katılıp katılmadığınızı seçin.' : katildi === 'HAYIR' ? yazin(metin, 'Katılmama nedeninizi') : !belge && uzunluk < 20 && 'Katılım belgesini yükleyin ya da neden belge olmadığını yazın (en az 20 karakter).'}
            onSubmit={() => yap(() => egitimApi.katilim(id, katildi === 'EVET', metin.trim(), katildi === 'EVET' ? belge : undefined), katildi === 'EVET' ? 'Katılımınız bildirildi.' : 'Eğitime katılmadığınız kaydedildi.')}
        />
    ) : e.geriAlabilir ? (
        <ModalFooter onCancel={onKapat} cancelText={geriAl ? undefined : 'Kapat'} submitText="Onayı Geri Al" submitVariant={geriAl ? 'danger' : 'secondary'} disabled={geriAl && yazin(metin, 'Gerekçeyi', 10)} loading={mesgul} onSubmit={() => (geriAl ? karar('REDDET', 'Katılım onayı geri alındı.') : setGeriAl(true))} />
    ) : <ModalFooter onCancel={onKapat} cancelText="Kapat" />;

    return (
        <Modal isOpen onClose={onKapat} isBusy={mesgul} size="lg" title={talep ? 'Eğitim Talebi' : 'Eğitim'} altBaslik={e ? `${e.sahibi} · ${e.name}` : undefined} footer={altlik}>
            {!e ? <LoadingState message="Yükleniyor..." /> : (
                <div className="space-y-4">
                    <WorkflowStepper {...(({ adimlar, sira }) => ({ steps: adimlar, currentIndex: sira }))(asamalar(e))} />
                    <DetailMetaGrid items={[
                        { label: 'Eğitimi Veren Kurum', value: e.provider ?? '-' },
                        { label: 'Tarih', value: <DateDisplay value={e.startDate} endDate={e.endDate} className="text-xs" /> },
                        { label: 'Süre', value: e.hours ? `${e.hours} saat` : '-' },
                        ...(e.toplu && !e.belgeler.length ? [] : [{ label: 'Katılım Belgesi', value: e.belgeler.length ? e.belgeler.map(b => <Button key={b.id} size="sm" variant="ghost" className="-ml-3" leftIcon={<Download size={14} />} onClick={() => belgeIndir.ozluk(kisi, b.id).catch(h => showToast(getUserErrorMessage(h, 'Belge indirilemedi.'), 'error'))}>{b.ad}</Button>) : 'Yok' }]),
                        ...(e.description ? [{ label: e.status === EGITIM.KATILMADI ? 'Katılmama Nedeni' : 'Belge Olmamasının Nedeni', value: <span className="whitespace-pre-wrap">{e.description}</span>, colSpan: 2 as const }] : []),
                        ...(e.kararNotu ? [{ label: 'Yönetici Notu', value: <span className="whitespace-pre-wrap">{e.kararNotu}</span>, colSpan: 2 as const }] : []),
                    ]} />
                    {talep && <IzinListesi baslik="Bu tarihlerdeki izin ve işleri" bos={e.isler.length ? null : 'İzni ya da işi yok'}>{isSatirlari(e.isler)}</IzinListesi>}
                    {e.katilimBildirebilir && (
                        <>
                            <RadioGroup name="katilim" label="Eğitime katıldınız mı?" value={katildi} onChange={v => { setKatildi(String(v)); setMetin(''); }} options={[{ value: 'EVET', label: 'Katıldım' }, { value: 'HAYIR', label: 'Katılmadım' }]} />
                            {katildi === 'EVET' && <FileUpload label="Katılım Belgesi" accept={BELGE_TURLERI} maxSizeMB={10} multiple={false} onFileSelect={d => setBelge(d?.[0])} />}
                            {katildi && !(katildi === 'EVET' && belge) && <FormTextarea label={katildi === 'EVET' ? 'Belge Yoksa Nedeni' : 'Katılmama Nedeni'} required={katildi === 'HAYIR'} helperText={katildi === 'EVET' ? 'En az 20 karakter' : undefined} rows={2} maxLength={1000} value={metin} onChange={x => setMetin(x.target.value)} />}
                        </>
                    )}
                    {(e.kararVerebilir || geriAl) && <FormTextarea label={e.kararVerebilir ? 'Not' : 'Gerekçe'} helperText={e.kararVerebilir ? 'Reddederken nedenini en az 10 karakterle yazın.' : 'Eğitim saati kişinin yıllık toplamından düşer. En az 10 karakter yazın.'} rows={2} maxLength={1000} value={metin} onChange={x => setMetin(x.target.value)} />}
                </div>
            )}
        </Modal>
    );
}
