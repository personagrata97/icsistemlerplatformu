'use client';

import { Suspense, useState } from 'react';
import { Building2, Download, FileText, History, PartyPopper, Upload } from 'lucide-react';
import { useToast } from '@/components/Toast';
import AyarSatiri from '@/components/settings/AyarSatiri';
import ParametreKaydi from '@/components/settings/ParametreKaydi';
import Surumler from '@/components/settings/Surumler';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import { FileUpload } from '@/components/ui/FileUpload';
import FormInput from '@/components/ui/FormInput';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import SectionCard from '@/components/ui/SectionCard';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import useParametreFormu from '@/hooks/useParametreFormu';
import useUrlTab from '@/hooks/useUrlTab';
import { BELGE_YAZI_TIPLERI, PARAGRAF_HIZALARI } from '@/lib/belge-bicimi';
import { belgeIndir } from '@/lib/belgeler';
import { getUserErrorMessage } from '@/lib/error-utils';
import { parametreApi, parametreleriOku, type DenetimAkisi, type KurumKimligi } from '@/lib/parametre-api';

const PUNTOLAR = [8, 9, 10, 11, 12, 13, 14].map(p => ({ value: String(p), label: `${p} punto` }));
const IMZA_YONTEMLERI = [{ value: 'SISTEM', label: 'Sistemde, şifreyle' }, { value: 'DISARIDA', label: 'Sistem dışında' }];

function KurumBilgileri() {
    const { showToast } = useToast();
    const [sekme, setSekme] = useUrlTab(['bilgiler', 'surumler'] as const, 'bilgiler');
    const { form, degis, degisiklik, vazgec } = useParametreFormu();
    const [ornekIniyor, setOrnekIniyor] = useState(false);
    const [logoAcik, setLogoAcik] = useState(false);
    const [logo, setLogo] = useState<File | null>(null);
    const [yukleniyor, setYukleniyor] = useState(false);
    if (!form) return <LoadingState />;
    const k = form.identity, yaz = (alanlar: Partial<KurumKimligi>) => degis('identity', alanlar);

    const ornekIndir = async () => {
        setOrnekIniyor(true);
        try { await belgeIndir.ornek({ fontFamily: k.fontFamily, bodyFontSizePt: k.bodyFontSizePt, textAlign: k.textAlign }); }
        catch (e) { showToast(getUserErrorMessage(e, 'Örnek belge indirilemedi.'), 'error'); }
        finally { setOrnekIniyor(false); }
    };
    const logoyuKapat = () => { setLogoAcik(false); setLogo(null); };
    const logoYukle = async () => {
        setYukleniyor(true);
        try {
            await parametreApi.logoYukle(logo!);
            await parametreleriOku();
            showToast('Logo değiştirildi.', 'success');
            logoyuKapat();
        } catch (e) { showToast(getUserErrorMessage(e, 'Logo yüklenemedi.'), 'error'); }
        finally { setYukleniyor(false); }
    };

    return (
        <div className="space-y-5">
            <SegmentedTabs activeTab={sekme} onChange={id => setSekme(id as typeof sekme)} tabs={[{ id: 'bilgiler', label: 'Bilgiler', icon: Building2 }, { id: 'surumler', label: 'Sürümler', icon: History }]} />
            {sekme === 'surumler' ? <Surumler kapsam="KURUM" /> : (
                <>
                    <SectionCard title="Kurum" icon={<Building2 size={16} />} compact>
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <FormInput label="Kurum Ünvanı" required maxLength={150} helperText="Belge kapaklarında ve e-postalarda yazar" value={k.companyFullName} onChange={e => yaz({ companyFullName: e.target.value })} />
                            <FormInput label="Gizlilik İbaresi" required maxLength={150} helperText="Belgelerin kapağında ve sayfa altında yazar" value={k.confidentiality} onChange={e => yaz({ confidentiality: e.target.value })} />
                        </div>
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
                            <div className="text-sm"><span className="font-medium text-slate-800">Kurum Logosu</span><span className="mt-0.5 block text-xs text-slate-500">Bütün belgelerde kullanılır</span></div>
                            <Button variant="secondary" leftIcon={<Upload size={16} />} onClick={() => setLogoAcik(true)}>Logoyu Değiştir</Button>
                        </div>
                    </SectionCard>
                    <SectionCard
                        title="Belgeler" subtitle="Bütün modüllerin PDF ve Word belgelerinde geçerlidir" icon={<FileText size={16} />} compact
                        actions={<Button size="sm" variant="secondary" leftIcon={<Download size={14} />} isLoading={ornekIniyor} onClick={ornekIndir}>Örnek Belge</Button>}
                    >
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <CustomSelect label="Yazı Tipi" value={k.fontFamily} options={BELGE_YAZI_TIPLERI} onChange={v => yaz({ fontFamily: String(v) })} />
                            <CustomSelect label="Metin Boyutu" value={String(k.bodyFontSizePt)} options={PUNTOLAR} onChange={v => yaz({ bodyFontSizePt: Number(v) })} />
                            <CustomSelect label="Paragraf Hizası" value={k.textAlign} options={PARAGRAF_HIZALARI} onChange={v => yaz({ textAlign: v as KurumKimligi['textAlign'] })} />
                            <CustomSelect label="Raporların İmzalanması" value={form.workflow.signatureMethod} options={IMZA_YONTEMLERI} onChange={v => degis('workflow', { signatureMethod: v as DenetimAkisi['signatureMethod'] })} />
                        </div>
                    </SectionCard>
                    <SectionCard title="Çalışanlar" icon={<PartyPopper size={16} />} compact>
                        <AyarSatiri ad="Doğum günü, kıdem yılı ve terfi kutlansın" acik={k.celebrationsEnabled} onDegis={celebrationsEnabled => yaz({ celebrationsEnabled })} />
                    </SectionCard>
                    <ParametreKaydi degisiklik={degisiklik} onVazgec={vazgec} />
                </>
            )}
            {logoAcik && (
                <Modal isOpen onClose={logoyuKapat} title="Logoyu Değiştir" size="md" isBusy={yukleniyor} footer={<ModalFooter onCancel={logoyuKapat} onSubmit={logoYukle} submitText="Kaydet" loading={yukleniyor} disabled={!logo} />}>
                    <FileUpload multiple={false} accept=".png,.jpg,.jpeg" maxSizeMB={5} label="Logo" description="PNG ya da JPG dosyasını buraya bırakın veya tıklayarak seçin" onFileSelect={d => setLogo(d?.[0] ?? null)} />
                </Modal>
            )}
        </div>
    );
}

export default function KurumBilgileriSayfasi() {
    return <Suspense fallback={<LoadingState />}><KurumBilgileri /></Suspense>;
}
