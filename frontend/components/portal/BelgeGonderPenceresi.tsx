'use client';

import { useState } from 'react';
import DosyaListesi from '@/components/shared/DosyaListesi';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import { FileUpload } from '@/components/ui/FileUpload';
import FormTextarea from '@/components/ui/FormTextarea';
import MetinBolumu from '@/components/ui/MetinBolumu';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import RadioGroup from '@/components/ui/RadioGroup';
import StatusBadge from '@/components/ui/StatusBadge';
import { BELGE_TALEBI, birimTalebiApi, EN_COK_DOSYA, VERILMEME_NEDENI, type BirimTalebi } from '@/lib/belge-talebi-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate, kimNeZaman } from '@/lib/format-utils';
import { KANIT_DOSYALARI } from '@/lib/kanit-api';
import { eksikler, yazin } from '@/lib/kapali';

/** Birimin istenen belgeyi göndermesi ya da neden veremediğini yazması */
export default function BelgeGonderPenceresi({ talep: t, onClose, onGonderildi }: { talep: BirimTalebi; onClose: () => void; onGonderildi: () => void }) {
    const { showToast } = useToast();
    const [verilemiyor, setVerilemiyor] = useState(false), [dosyalar, setDosyalar] = useState<File[]>([]), [aciklama, setAciklama] = useState(''), [neden, setNeden] = useState(''), [bekliyor, setBekliyor] = useState(false);
    const beklenen = t.durum === BELGE_TALEBI.BEKLENIYOR;
    const gonder = async (is: () => Promise<unknown>, mesaj: string) => {
        setBekliyor(true);
        try {
            await is();
            showToast(mesaj, 'success');
            onGonderildi();
        } catch (h) {
            showToast(getUserErrorMessage(h, 'Gönderilemedi.'), 'error');
            setBekliyor(false);
        }
    };

    if (verilemiyor) {
        return (
            <Modal
                key="verilemiyor" isOpen size="lg" title="Belgeyi Veremiyoruz" altBaslik={t.ad} isBusy={bekliyor} onClose={() => setVerilemiyor(false)}
                footer={<ModalFooter onCancel={() => setVerilemiyor(false)} submitText="Gönder" loading={bekliyor} disabled={eksikler(!neden && 'Nedeni seçin.', yazin(aciklama, 'Açıklamayı', 10))} onSubmit={() => gonder(() => birimTalebiApi.verilemiyor(t.id, neden, aciklama.trim()), 'Yanıtınız müfettişe gönderildi.')} />}
            >
                <div className="space-y-4">
                    <RadioGroup label="Neden" required direction="vertical" value={neden} onChange={setNeden} options={Object.entries(VERILMEME_NEDENI).map(([value, label]) => ({ value, label }))} />
                    <FormTextarea label="Açıklama" required rows={4} maxLength={1000} helperText={neden === 'BASKA_BIRIM' ? 'Belgenin hangi birimde olduğunu yazın.' : undefined} value={aciklama} onChange={e => setAciklama(e.target.value)} />
                </div>
            </Modal>
        );
    }
    return (
        <Modal
            isOpen size="lg" title="Belge Talebi" altBaslik={t.ad} isBusy={bekliyor} onClose={onClose}
            footer={
                t.yanitlanir ? (
                    <ModalFooter
                        onCancel={onClose} submitText={beklenen ? 'Belgeyi Gönder' : 'Dosya Ekle'} loading={bekliyor} disabled={!dosyalar.length ? 'Göndereceğiniz dosyayı seçin.' : dosyalar.length > EN_COK_DOSYA && `Bir seferde en çok ${EN_COK_DOSYA} dosya gönderilir.`}
                        onSubmit={() => gonder(() => birimTalebiApi.gonder(t.id, dosyalar, aciklama.trim()), beklenen ? 'Belge gönderildi.' : 'Dosya eklendi.')}
                    >
                        {beklenen && <Button variant="secondary" bekle={bekliyor} onClick={() => { setAciklama(''); setVerilemiyor(true); }}>Belgeyi Veremiyoruz</Button>}
                    </ModalFooter>
                ) : <ModalFooter onCancel={onClose} cancelText="Kapat" />
            }
        >
            <div className="space-y-5">
                {t.iadeGerekcesi && <Alert variant="warning" size="sm" title="Talep size iade edildi" description={t.iadeGerekcesi} />}
                <DetailMetaGrid items={[
                    ...(t.denetim ? [{ label: 'Denetim', value: t.denetim, colSpan: 2 as const }] : []), { label: 'Son Gün', value: `${formatDate(t.sonTarih)}${t.gecikti ? ' (gecikti)' : ''}` }, { label: 'Durum', value: <StatusBadge value={t.durum} size="sm" /> },
                    { label: 'İsteyen', value: kimNeZaman(t.isteyen, t.istenme) }, { label: 'E-posta', value: t.isteyenEposta || '-' },
                ]} />
                <MetinBolumu baslik="İstenen">{t.aciklama}</MetinBolumu>
                {t.verilmemeNedeni && <MetinBolumu baslik="Belgeyi Veremediğinizi Bildirdiniz" alt={kimNeZaman(t.gonderen ?? undefined, t.gonderimTarihi)}>{`${t.verilmemeNedeni}\n${t.gonderimNotu ?? ''}`}</MetinBolumu>}
                {!t.verilmemeNedeni && t.gonderimNotu && <MetinBolumu baslik="Açıklamanız" alt={kimNeZaman(t.gonderen ?? undefined, t.gonderimTarihi)}>{t.gonderimNotu}</MetinBolumu>}
                <DosyaListesi baslik="Gönderilen Dosyalar" dosyalar={t.dosyalar.map(d => ({ ad: d.ad, alt: kimNeZaman(d.yukleyen, d.tarih), indir: () => birimTalebiApi.indir(t.id, d), oku: () => birimTalebiApi.oku(t.id, d) }))} />
                {t.yanitlanir && (
                    <>
                        <FileUpload label="Dosyalar" required maxSizeMB={25} accept={KANIT_DOSYALARI} description="PDF, Word, Excel, resim, metin, e-posta ya da ZIP, en fazla 25 MB" onFileSelect={d => setDosyalar(Array.from(d ?? []))} />
                        <FormTextarea label="Açıklama" rows={2} maxLength={1000} value={aciklama} onChange={e => setAciklama(e.target.value)} />
                    </>
                )}
            </div>
        </Modal>
    );
}
