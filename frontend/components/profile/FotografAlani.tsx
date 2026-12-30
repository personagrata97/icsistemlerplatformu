import { useState } from 'react';
import { Camera } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import { FileUpload } from '@/components/ui/FileUpload';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import Tooltip from '@/components/ui/Tooltip';
import { getUserErrorMessage } from '@/lib/error-utils';
import { getPhotoUrl } from '@/lib/format-utils';
import { ozlukApi } from '@/lib/ozluk-api';

/** Kişinin fotoğrafı; yoksa adının baş harfleri. Sahip verilirse fotoğraf buradan değiştirilir. */
export default function FotografAlani({ ad, fotograf, sahip, onDegisti }: { ad: string; fotograf: string | null; sahip?: string; onDegisti?: () => Promise<unknown> }) {
    const [acik, setAcik] = useState(false);
    const adres = getPhotoUrl(fotograf ?? undefined), islem = adres ? 'Fotoğrafı değiştir' : 'Fotoğraf ekle';
    return (
        <div className="relative shrink-0">
            <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-primary/20 bg-primary/10 text-xl font-bold text-primary">
                {adres ? <img src={adres} alt="" className="h-full w-full object-cover" /> : ad.split(' ').filter(Boolean).map(s => s[0]).slice(0, 2).join('').toLocaleUpperCase('tr-TR')}
            </div>
            {sahip && (
                <div className="absolute -bottom-1 -right-1">
                    <Tooltip content={islem}><Button size="sm" variant="secondary" aria-label={islem} className="!h-7 !w-7 !rounded-full !p-0" onClick={() => setAcik(true)}><Camera size={14} /></Button></Tooltip>
                </div>
            )}
            {acik && sahip && <FotografPenceresi ad={ad} sahip={sahip} varMi={!!adres} onKapat={() => setAcik(false)} onDegisti={onDegisti} />}
        </div>
    );
}

function FotografPenceresi({ ad, sahip, varMi, onKapat, onDegisti }: { ad: string; sahip: string; varMi: boolean; onKapat: () => void; onDegisti?: () => Promise<unknown> }) {
    const { showToast } = useToast();
    const [dosya, setDosya] = useState<File | null>(null);
    const [mesgul, setMesgul] = useState<'kaydet' | 'kaldir' | null>(null);
    const calistir = async (is: 'kaydet' | 'kaldir') => {
        setMesgul(is);
        try {
            if (is === 'kaldir') await ozlukApi.fotografKaldir(sahip); else await ozlukApi.fotografYukle(sahip, dosya!);
            showToast(is === 'kaldir' ? 'Fotoğraf kaldırıldı.' : 'Fotoğraf kaydedildi.', 'success');
            onKapat();
            await onDegisti?.();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Fotoğraf kaydedilemedi.'), 'error');
            setMesgul(null);
        }
    };
    return (
        <Modal
            isOpen onClose={onKapat} isBusy={!!mesgul} size="md" title="Fotoğraf" altBaslik={ad}
            footer={(
                <ModalFooter onCancel={onKapat} submitText="Kaydet" onSubmit={() => calistir('kaydet')} loading={mesgul === 'kaydet'} bekle={!!mesgul} disabled={!dosya && 'Fotoğraf dosyasını seçin.'}>
                    {varMi && <Button variant="danger-outline" isLoading={mesgul === 'kaldir'} bekle={!!mesgul} onClick={() => calistir('kaldir')}>Fotoğrafı Kaldır</Button>}
                </ModalFooter>
            )}
        >
            <FileUpload label="Fotoğraf Dosyası" required description="PNG ya da JPG" accept=".png,.jpg,.jpeg" maxSizeMB={5} multiple={false} onFileSelect={d => setDosya(d?.[0] ?? null)} />
        </Modal>
    );
}
