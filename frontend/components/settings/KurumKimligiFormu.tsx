'use client';

import { useEffect, useState } from 'react';
import { Check, Palette, RotateCcw, Upload } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import FieldLabel from '@/components/ui/FieldLabel';
import { FileUpload } from '@/components/ui/FileUpload';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import RenkSecici from '@/components/ui/RenkSecici';
import SectionCard from '@/components/ui/SectionCard';
import { getUserErrorMessage } from '@/lib/error-utils';
import { KURUM_ADRESI } from '@/lib/kurum-adresi';
import { parametreApi, useParametreler, type KurumKimligi } from '@/lib/parametre-api';
import { beyazlaKarsitlik, renkKanallari } from '@/lib/renk';

type Tur = 'logo' | 'simge';
const GORSELLER: Record<Tur, { ad: string; alan: 'logoFile' | 'iconFile'; yer: string; olcu: string; donus: string; kutu: string }> = {
    logo: { ad: 'Logo', alan: 'logoFile', yer: 'Menü, giriş ekranı ve belgeler', olcu: 'PNG ya da JPG, en fazla 2 MB. Belgede net çıkması için en az 600 piksel genişlik önerilir.', donus: 'Kurulumdaki Logoya Dön', kutu: 'w-56' },
    simge: { ad: 'Sekme Simgesi', alan: 'iconFile', yer: 'Tarayıcı sekmesi ve yer imleri', olcu: 'Kare PNG ya da JPG, en az 48 x 48 piksel, en fazla 2 MB.', donus: 'Otomatik Simgeye Dön', kutu: 'w-24' },
};

export default function KurumKimligiFormu({ kimlik, onDegis }: { kimlik: KurumKimligi; onDegis: (alanlar: Partial<KurumKimligi>) => void }) {
    const { showToast } = useToast();
    const yururlukteki = useParametreler()?.identity;
    const [acik, setAcik] = useState<Tur | null>(null);
    const [dosya, setDosya] = useState<File | null>(null);
    const [yukleniyor, setYukleniyor] = useState(false);
    /** Kaydedilmemiş görsellerin bu sayfadaki önizlemesi: sunucudaki dosya adı -> tarayıcıdaki adresi */
    const [yeniler, setYeniler] = useState<Record<string, string>>({});
    useEffect(() => () => Object.values(yeniler).forEach(a => URL.revokeObjectURL(a)), []); // eslint-disable-line react-hooks/exhaustive-deps

    const kapat = () => { setAcik(null); setDosya(null); };
    const yukle = async () => {
        if (!acik || !dosya) return;
        setYukleniyor(true);
        try {
            const { dosya: ad } = await parametreApi.gorselYukle(acik, dosya);
            setYeniler(y => ({ ...y, [ad]: URL.createObjectURL(dosya) }));
            onDegis({ [GORSELLER[acik].alan]: ad });
            kapat();
        } catch (e) { showToast(getUserErrorMessage(e, 'Görsel yüklenemedi.'), 'error'); }
        finally { setYukleniyor(false); }
    };

    const adres = (tur: Tur) => {
        const ad = kimlik[GORSELLER[tur].alan];
        if (ad) return yeniler[ad] ?? `${KURUM_ADRESI[tur]}?v=${ad}`;
        // Simge yüklenmemişse logoya, ada ve renge göre sunucu belirler; kaydedince güncellenir.
        return ad === yururlukteki?.[GORSELLER[tur].alan] ? `${KURUM_ADRESI[tur]}?v=${yururlukteki?.logoFile}${yururlukteki?.primaryColor.slice(1)}${encodeURIComponent(yururlukteki?.companyFullName ?? '')}` : `${KURUM_ADRESI[tur]}?varsayilan=1`;
    };

    const kanallar = renkKanallari(kimlik.primaryColor);
    const hata = !kanallar ? '# ile başlayan altı haneli kodu girin' : beyazlaKarsitlik(kimlik.primaryColor) < 3 ? 'Çok açık bir renk, beyaz yazı okunmaz' : undefined;
    const renkler = kanallar ? { '--kurum': kanallar.join(' '), '--kurum-yazi': kanallar.join(' '), '--kurum-koyu': kanallar.map(d => Math.round(d * 0.78)).join(' ') } as React.CSSProperties : undefined;

    return (
        <SectionCard title="Kurum Kimliği" icon={<Palette size={16} />} compact>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                {(Object.keys(GORSELLER) as Tur[]).map(tur => {
                    const g = GORSELLER[tur];
                    return (
                        <div key={tur}>
                            <FieldLabel label={g.ad} />
                            <div className={`flex h-24 max-w-full items-center justify-center rounded-xl border border-slate-200 bg-parlak p-4 ${g.kutu}`}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={adres(tur)} alt={g.ad} className="max-h-full max-w-full object-contain" />
                            </div>
                            <p className="mt-2 text-xs text-slate-500">{tur === 'simge' && kimlik.logoFile && !kimlik.iconFile ? 'Simge yüklenmediği için kurumun baş harfleri kullanılır' : g.yer}</p>
                            <div className="mt-3 flex flex-wrap gap-2">
                                <Button size="sm" variant="secondary" leftIcon={<Upload size={14} />} onClick={() => setAcik(tur)}>Değiştir</Button>
                                {kimlik[g.alan] && <Button size="sm" variant="ghost" leftIcon={<RotateCcw size={14} />} onClick={() => onDegis({ [g.alan]: '' })}>{g.donus}</Button>}
                            </div>
                        </div>
                    );
                })}
                <div>
                    <RenkSecici label="Kurum Rengi" value={kimlik.primaryColor} error={hata} onChange={primaryColor => onDegis({ primaryColor })} />
                    <div className="mt-3 flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3" style={renkler}>
                        <span className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-white"><Check size={14} /> Düğme</span>
                        <span className="text-xs font-semibold text-primary">Bağlantı</span>
                        <span className="rounded-md bg-primary/10 px-2 py-1 text-xs font-semibold text-primary">Seçili</span>
                    </div>
                    <p className="mt-2 text-xs text-slate-500">Ekranlarda ve belge kapaklarında kullanılır</p>
                </div>
            </div>
            {acik && (
                <Modal isOpen onClose={kapat} title={`${GORSELLER[acik].ad} Yükle`} size="md" isBusy={yukleniyor} footer={<ModalFooter onCancel={kapat} onSubmit={yukle} submitText="Kullan" loading={yukleniyor} disabled={!dosya && 'Dosya seçin.'} />}>
                    <FileUpload multiple={false} accept=".png,.jpg,.jpeg" maxSizeMB={2} label={GORSELLER[acik].ad} required onFileSelect={d => setDosya(d?.[0] ?? null)} />
                    <p className="mt-3 text-xs text-slate-500">{GORSELLER[acik].olcu}</p>
                </Modal>
            )}
        </SectionCard>
    );
}
