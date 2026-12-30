'use client';

import { Suspense, useEffect, useState } from 'react';
import { Building2, Download, FileText, History, PartyPopper } from 'lucide-react';
import { useToast } from '@/components/Toast';
import AyarSatiri from '@/components/settings/AyarSatiri';
import KurumKimligiFormu from '@/components/settings/KurumKimligiFormu';
import ParametreKaydi from '@/components/settings/ParametreKaydi';
import Surumler from '@/components/settings/Surumler';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import LoadingState from '@/components/ui/LoadingState';
import SectionCard from '@/components/ui/SectionCard';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import useParametreFormu from '@/hooks/useParametreFormu';
import useUrlTab from '@/hooks/useUrlTab';
import { BELGE_YAZI_TIPLERI, PARAGRAF_HIZALARI } from '@/lib/belge-bicimi';
import { belgeIndir } from '@/lib/belgeler';
import { getUserErrorMessage } from '@/lib/error-utils';
import { type DenetimAkisi, type KurumKimligi } from '@/lib/parametre-api';

const PUNTOLAR = [8, 9, 10, 11, 12, 13, 14].map(p => ({ value: String(p), label: `${p} punto` }));
const IMZA_YONTEMLERI = [{ value: 'SISTEM', label: 'Sistemde, şifreyle' }, { value: 'DISARIDA', label: 'Sistem dışında' }];

/** Virgülle ayrılarak yazılır; yazarken metin bozulmasın diye ayrı tutulur. */
function EpostaUzantilari({ deger, onDegis }: { deger: string[]; onDegis: (uzantilar: string[]) => void }) {
    const coz = (s: string) => [...new Set(s.toLowerCase().split(/[\s,;]+/).map(u => u.replace(/^@/, '')).filter(Boolean))];
    const [metin, setMetin] = useState(deger.join(', '));
    useEffect(() => { setMetin(m => (coz(m).join() === deger.join() ? m : deger.join(', '))); }, [deger]);
    return (
        <FormInput
            label="E-posta Uzantıları" placeholder="kurum.com.tr" maxLength={500} value={metin} helperText="Bulgu bildirimi yalnızca bu uzantılardaki adreslere gönderilir. Birden çoksa virgülle ayırın"
            onChange={e => { setMetin(e.target.value); onDegis(coz(e.target.value)); }} onBlur={() => setMetin(deger.join(', '))}
        />
    );
}

/** Her satır bir adres. Klasör adında boşluk ve virgül olabildiği için satırla ayrılır. */
function OrtakKlasorler({ deger, onDegis }: { deger: string[]; onDegis: (adresler: string[]) => void }) {
    const coz = (s: string) => s.split('\n').map(x => x.trim()).filter(Boolean);
    const [metin, setMetin] = useState(deger.join('\n'));
    useEffect(() => { setMetin(m => (coz(m).join('\n') === deger.join('\n') ? m : deger.join('\n'))); }, [deger]);
    return (
        <FormTextarea
            label="Ortak Klasörler" rows={3} maxLength={6000} placeholder={'\\\\sunucu\\Teftis'} value={metin} helperText="Denetimlere yalnızca bu adreslerin içindeki klasörlerin bağlantısı eklenir. Her satıra bir adres yazın"
            onChange={e => { setMetin(e.target.value); onDegis(coz(e.target.value)); }} onBlur={() => setMetin(deger.join('\n'))}
        />
    );
}

function KurumBilgileri() {
    const { showToast } = useToast();
    const [sekme, setSekme] = useUrlTab(['bilgiler', 'surumler'] as const, 'bilgiler');
    const { form, degis, degisiklik, vazgec } = useParametreFormu();
    const [ornekIniyor, setOrnekIniyor] = useState(false);
    if (!form) return <LoadingState />;
    const k = form.identity, yaz = (alanlar: Partial<KurumKimligi>) => degis('identity', alanlar);

    const ornekIndir = async () => {
        setOrnekIniyor(true);
        try { await belgeIndir.ornek({ fontFamily: k.fontFamily, bodyFontSizePt: k.bodyFontSizePt, textAlign: k.textAlign }); }
        catch (e) { showToast(getUserErrorMessage(e, 'Örnek belge indirilemedi.'), 'error'); }
        finally { setOrnekIniyor(false); }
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
                            <EpostaUzantilari deger={k.emailDomains} onDegis={emailDomains => yaz({ emailDomains })} />
                            <OrtakKlasorler deger={k.sharedFolders} onDegis={sharedFolders => yaz({ sharedFolders })} />
                        </div>
                    </SectionCard>
                    <KurumKimligiFormu kimlik={k} onDegis={yaz} />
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
        </div>
    );
}

export default function KurumBilgileriSayfasi() {
    return <Suspense fallback={<LoadingState />}><KurumBilgileri /></Suspense>;
}
