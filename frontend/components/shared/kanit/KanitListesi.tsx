'use client';

import React, { useState } from 'react';
import { Camera, CheckCircle, Download, FileSpreadsheet, FileText, Image as ImageIcon, MessageSquare, Video, type LucideIcon } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import ConfirmModal from '@/components/ui/ConfirmModal';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { getUserErrorMessage } from '@/lib/error-utils';
import { kimNeZaman } from '@/lib/format-utils';
import { kanitApi, type Kanit } from '@/lib/kanit-api';
import type { YetkiKodu } from '@/lib/permission-codes';
import { yazin } from '@/lib/kapali';

const TUR_SIMGESI: Record<string, LucideIcon> = {
    'Ekran Görüntüsü': ImageIcon, 'Sistem Çıktısı': FileSpreadsheet, 'Mülakat Notu': MessageSquare, 'Fotoğraf': Camera, 'Video': Video,
};

/** Kanıtlar ve yetkilinin kanıt hakkındaki kararı. Kanıt gösterilen bütün ekranlar bu listeyi kullanır. */
export default function KanitListesi({ kanitlar, bosMetin, onDegisti, kararYetkisi, kararVerilebilir = true, silinebilir = false }: {
    kanitlar: Kanit[]; bosMetin: string; onDegisti: () => void;
    /** Kanıtı doğrulayıp geçersiz kılabilen yetki */
    kararYetkisi: YetkiKodu; kararVerilebilir?: boolean;
    /** Yükleyen kişi, hakkında karar verilmemiş kanıtı silebilir */
    silinebilir?: boolean;
}) {
    const { user, yetkili } = useAuth();
    const { showToast } = useToast();
    const [bekliyor, setBekliyor] = useState(false);
    const [reddedilen, setReddedilen] = useState<Kanit | null>(null);
    const [silinen, setSilinen] = useState<Kanit | null>(null);
    const [gerekce, setGerekce] = useState('');
    const degerlendirebilir = (k: Kanit) => kararVerilebilir && (yetkili(kararYetkisi) || !!k.kararVerebilir);
    const kapat = () => { setReddedilen(null); setSilinen(null); setGerekce(''); };

    const yap = async (islem: () => Promise<unknown>, mesaj: string) => {
        setBekliyor(true);
        try {
            await islem();
            showToast(mesaj, 'success');
            kapat();
            onDegisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İşlem tamamlanamadı.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    const indir = async (k: Kanit) => {
        try {
            await kanitApi.indir(k.id, k.ad);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Dosya indirilemedi.'), 'error');
        }
    };

    if (kanitlar.length === 0) return <p className="text-sm text-slate-500">{bosMetin}</p>;

    return (
        <>
            <ul className="divide-y divide-slate-100">
                {kanitlar.map(k => {
                    const Simge = TUR_SIMGESI[k.kanitTuru] ?? FileText;
                    const kendi = user?.id === k.yukleyenId;
                    return (
                        <li key={k.id} className="py-3 first:pt-0 last:pb-0 flex flex-col md:flex-row md:items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <Simge size={16} className="text-slate-400 shrink-0" />
                                    <span className={`text-sm font-semibold break-all ${k.gecersizMi ? 'line-through text-slate-400' : 'text-slate-800'}`}>{k.ad}</span>
                                    <Badge size="sm" variant={k.gecersizMi ? 'danger' : k.dogrulandiMi ? 'success' : 'warning'}>
                                        {k.gecersizMi ? 'Geçersiz' : k.dogrulandiMi ? 'Doğrulandı' : 'Doğrulama Bekliyor'}
                                    </Badge>
                                </div>
                                {k.aksiyon && <p className="text-xs text-slate-600"><b>Aksiyon:</b> {k.aksiyon}</p>}
                                {k.aciklama && k.aciklama !== k.ad && <p className="text-xs text-slate-600 whitespace-pre-line">{k.aciklama}</p>}
                                <p className="text-xs text-slate-500">
                                    {[k.kanitTuru, k.kaynagi && `Kaynak: ${k.kaynagi}`, k.eldeEdilmeYontemi, kimNeZaman(k.yukleyen?.displayName, k.createdAt)].filter(Boolean).join(' · ')}
                                </p>
                                {k.dogrulandiMi && k.dogrulayan && <p className="text-xs text-emerald-700">Doğrulayan: {kimNeZaman(k.dogrulayan.displayName, k.dogrulamaTarihi)}</p>}
                                {k.gecersizMi && <p className="text-xs text-red-700">Gerekçe: {k.gecersizlikGerekcesi}</p>}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                                {k.dosyaId && <Button size="sm" variant="secondary" leftIcon={<Download size={14} />} onClick={() => indir(k)}>İndir</Button>}
                                {degerlendirebilir(k) && !k.gecersizMi && !kendi && (
                                    <>
                                        {!k.dogrulandiMi && (
                                            <Button size="sm" leftIcon={<CheckCircle size={14} />} bekle={bekliyor} onClick={() => yap(() => kanitApi.dogrula(k.id), 'Kanıt doğrulandı.')}>Doğrula</Button>
                                        )}
                                        <Button size="sm" variant="secondary" bekle={bekliyor} onClick={() => setReddedilen(k)}>Geçersiz Kıl</Button>
                                    </>
                                )}
                                {silinebilir && kendi && !k.dogrulandiMi && !k.gecersizMi && (
                                    <Button size="sm" variant="danger-outline" bekle={bekliyor} onClick={() => setSilinen(k)}>Sil</Button>
                                )}
                                {degerlendirebilir(k) && kendi && !k.dogrulandiMi && !k.gecersizMi && <span className="text-xs text-slate-500">Kendi kaydınız, başka bir yetkili doğrular.</span>}
                            </div>
                        </li>
                    );
                })}
            </ul>

            <ConfirmModal
                isOpen={silinen !== null} type="danger" title="Kanıtı Sil" confirmText="Sil" isLoading={bekliyor} onClose={kapat}
                message={`${silinen?.ad ?? ''} silinecek. Bu işlem geri alınamaz.`}
                onConfirm={() => silinen && yap(() => kanitApi.sil(silinen.id), 'Kanıt silindi.')}
            />
            {reddedilen && (
                <Modal
                    isOpen size="md" isBusy={bekliyor} onClose={kapat} title="Kanıtı Geçersiz Kıl"
                    footer={<ModalFooter onCancel={kapat} loading={bekliyor} disabled={yazin(gerekce, 'Gerekçeyi', 1)} submitText="Geçersiz Kıl" submitVariant="danger"
                        onSubmit={() => yap(() => kanitApi.gecersizKil(reddedilen.id, gerekce.trim()), 'Kanıt geçersiz sayıldı, yükleyen kişiye bildirim gitti.')} />}
                >
                    <div className="space-y-4">
                        <p className="text-sm text-slate-600"><b>{reddedilen.ad}</b> silinmez, geçersiz olarak işaretlenir. Gerekçenizi yükleyen kişi de görür.</p>
                        <FormTextarea label="Gerekçe" required rows={3} maxLength={2000} value={gerekce} onChange={e => setGerekce(e.target.value)} />
                    </div>
                </Modal>
            )}
        </>
    );
}
