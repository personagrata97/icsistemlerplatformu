'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { FileText, MessageSquare, Paperclip, Search, Send } from 'lucide-react';
import EtikEkleri from '@/components/audit/ethics/EtikEkleri';
import TakipKodu from '@/components/audit/ethics/TakipKodu';
import Yazisma from '@/components/audit/ethics/Yazisma';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import { FileUpload } from '@/components/ui/FileUpload';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Logo from '@/components/ui/Logo';
import MetinBolumu from '@/components/ui/MetinBolumu';
import RadioGroup from '@/components/ui/RadioGroup';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import WorkflowStepper from '@/components/ui/WorkflowStepper';
import useAyrilmaUyarisi from '@/hooks/useAyrilmaUyarisi';
import { getUserErrorMessage } from '@/lib/error-utils';
import { EK_SINIRI, ETIK_UZANTILARI, etikHatApi, type SahibininBildirimi } from '@/lib/etik-api';
import { formatDateTime } from '@/lib/format-utils';
import { listeApi } from '@/lib/listeler-api';
import { eksikler, yazin } from '@/lib/kapali';

const EN_COK_DOSYA = 10;

/** Girişsiz Etik Hat sayfası: bildirim yapma ve takip koduyla izleme */
export default function EtikHatSayfasi() {
    const [sekme, setSekme] = useState('bildir');
    const [kod, setKod] = useState('');
    return (
        <div className="min-h-screen bg-slate-50 px-4 py-8 sm:py-12">
            <div className="mx-auto max-w-3xl space-y-6">
                <header className="space-y-3 text-center">
                    <div className="flex justify-center"><Logo yukseklik={44} /></div>
                    <h1 className="text-2xl font-bold text-slate-900">Etik Hat</h1>
                    <p className="mx-auto max-w-xl text-sm leading-relaxed text-slate-600">Rüşvet, usulsüzlük, taciz, çıkar çatışması gibi etik dışı davranışları buradan bildirebilirsiniz. Adınızı vermek zorunda değilsiniz.</p>
                </header>
                <div className="flex justify-center">
                    <SegmentedTabs activeTab={sekme} onChange={setSekme} tabs={[{ id: 'bildir', label: 'Bildirim Yap', icon: Send }, { id: 'izle', label: 'Bildirimimi Takip Et', icon: Search }]} />
                </div>
                {/* Yazılan bildirim, sekme değişince silinmez. */}
                <div className={sekme === 'bildir' ? '' : 'hidden'}><BildirimFormu onTakip={k => { setKod(k); setSekme('izle'); }} /></div>
                {sekme === 'izle' && <Takip ilkKod={kod} />}
            </div>
        </div>
    );
}

const BOS = { kimlik: '', type: '', description: '', name: '', email: '', phone: '' };

function BildirimFormu({ onTakip }: { onTakip: (kod: string) => void }) {
    const { showToast } = useToast();
    const [konular, setKonular] = useState<string[]>([]);
    const [f, setF] = useState(BOS);
    const [dosyalar, setDosyalar] = useState<File[]>([]);
    const [bekliyor, setBekliyor] = useState(false);
    const [sonuc, setSonuc] = useState<{ kod: string; eposta: boolean; eklenmeyen: string[] } | null>(null);
    useEffect(() => { listeApi.etikKonulari().then(setKonular).catch(e => showToast(getUserErrorMessage(e, 'Bildirim konuları okunamadı.'), 'error')); }, [showToast]);
    // Kod bir kez gösterilir; sayfadan çıkarken tarayıcı sorar.
    useAyrilmaUyarisi(!!sonuc || f.description.trim().length > 0);
    const yaz = (alan: keyof typeof BOS) => (e: { target: { value: string } }) => setF(s => ({ ...s, [alan]: e.target.value }));
    const adli = f.kimlik === 'ADLI';

    const gonder = async (e: React.FormEvent) => {
        e.preventDefault();
        setBekliyor(true);
        try {
            const { trackingCode: kod } = await etikHatApi.bildir({ type: f.type, description: f.description.trim(), anonymous: !adli, ...(adli && { name: f.name.trim(), email: f.email.trim() || undefined, phone: f.phone.trim() || undefined }) });
            const eklenmeyen: string[] = [];
            for (const d of dosyalar) await etikHatApi.dosya(kod, d).catch(h => eklenmeyen.push(`${d.name}: ${getUserErrorMessage(h, 'eklenemedi.')}`));
            setSonuc({ kod, eposta: adli && !!f.email.trim(), eklenmeyen });
            setF(BOS);
            setDosyalar([]);
        } catch (h) {
            showToast(getUserErrorMessage(h, 'Bildiriminiz gönderilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    if (sonuc) {
        return (
            <div className="kayit-karti space-y-5">
                <p className="text-lg font-bold text-slate-900">Bildiriminiz alındı</p>
                <TakipKodu kod={sonuc.kod} aciklama={sonuc.eposta ? 'Bu kodu e-posta adresinize de gönderdik.' : 'Bu kodu bir yere yazın. Kaybolursa bildiriminizi bir daha açamazsınız.'} />
                <p className="text-sm leading-relaxed text-slate-700">Size sorumuz olabilir. Arada bir bu sayfaya girip kodunuzla mesajlara bakın.</p>
                {sonuc.eklenmeyen.length > 0 && <Alert variant="warning" title="Bazı dosyalar eklenmedi." description={<><ul className="list-disc space-y-1 pl-4">{sonuc.eklenmeyen.map(x => <li key={x}>{x}</li>)}</ul><p className="mt-2">Bildiriminizi açıp bu dosyaları yeniden ekleyebilirsiniz.</p></>} />}
                <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="secondary" onClick={() => setSonuc(null)}>Yeni Bildirim Yap</Button>
                    <Button onClick={() => { onTakip(sonuc.kod); setSonuc(null); }}>Bildirimimi Aç</Button>
                </div>
            </div>
        );
    }
    const eksik = eksikler(
        !f.kimlik && 'Bildirimi adınızı vererek mi, vermeden mi yapacağınızı seçin.', adli && yazin(f.name, 'Adınızı ve soyadınızı', 2), !f.type && 'Konu seçin.',
        yazin(f.description, 'Ne olduğunu', 20), dosyalar.length > EN_COK_DOSYA && `En çok ${EN_COK_DOSYA} dosya ekleyebilirsiniz.`,
    );
    return (
        <form onSubmit={gonder} className="kayit-karti space-y-6">
            <RadioGroup
                kart name="kimlik" label="Bildirimi nasıl yapmak istersiniz?" value={f.kimlik} onChange={kimlik => setF({ ...f, kimlik })}
                options={[
                    { value: 'ANONIM', label: 'Adımı vermeden', description: 'Adınız sorulmaz. Size verilecek takip koduyla yanıtımızı görür, bize yazabilirsiniz.' },
                    { value: 'ADLI', label: 'Adımı vererek', description: 'Size doğrudan ulaşabiliriz. Adınızı yalnızca bildirimi inceleyenler görür, şikâyet ettiğiniz kişiye söylenmez.' },
                ]}
            />
            {adli && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <FormInput label="Ad Soyad" required maxLength={200} value={f.name} onChange={yaz('name')} />
                    <FormInput label="E-posta" type="email" maxLength={200} helperText="Takip kodunuz gönderilir" value={f.email} onChange={yaz('email')} />
                    <FormInput label="Telefon" type="tel" maxLength={50} value={f.phone} onChange={yaz('phone')} />
                </div>
            )}
            <CustomSelect label="Konu" required placeholder="Konu seçin" value={f.type} onChange={x => setF({ ...f, type: x as string })} options={konular.map(k => ({ value: k, label: k }))} />
            <FormTextarea label="Ne oldu?" required rows={8} maxLength={20000} helperText="Ne zaman, nerede oldu, kimler vardı, siz nasıl öğrendiniz? En az 20 karakter" value={f.description} onChange={yaz('description')} />
            <div className="space-y-2">
                <FileUpload label="Dosyalar" accept={ETIK_UZANTILARI} maxSizeMB={EK_SINIRI.sahibi} onFileSelect={d => setDosyalar(Array.from(d ?? []))} />
                <p className={`text-xs ${dosyalar.length > EN_COK_DOSYA ? 'text-red-600' : 'text-slate-500'}`}>
                    En fazla {EN_COK_DOSYA} dosya ekleyebilirsiniz. {f.kimlik === 'ANONIM' && 'Dosyanın adında ve içinde kendi adınız olup olmadığına bakın.'}
                </p>
            </div>
            <div className="flex justify-end border-t border-slate-100 pt-5"><Button type="submit" leftIcon={<Send size={16} />} isLoading={bekliyor} disabled={eksik} className="max-sm:w-full">Bildirimi Gönder</Button></div>
        </form>
    );
}

const ASAMALAR = ['ALINDI', 'INCELENIYOR', 'SONUCLANDI'] as const;

function Takip({ ilkKod }: { ilkKod: string }) {
    const { showToast } = useToast();
    const [kod, setKod] = useState(ilkKod);
    const [b, setB] = useState<SahibininBildirimi | null>(null);
    const [bekliyor, setBekliyor] = useState(false);
    const [sekme, setSekme] = useState('yazisma');
    const oku = useCallback(async (k: string) => {
        setBekliyor(true);
        try { setB(await etikHatApi.sorgula(k.trim().toUpperCase())); } catch (e) { showToast(getUserErrorMessage(e, 'Bildiriminiz okunamadı.'), 'error'); } finally { setBekliyor(false); }
    }, [showToast]);
    useEffect(() => { if (ilkKod) oku(ilkKod); }, [ilkKod, oku]);

    if (!b) {
        return (
            <form onSubmit={e => { e.preventDefault(); oku(kod); }} className="kayit-karti space-y-5">
                <FormInput label="Takip Kodu" required autoComplete="off" spellCheck={false} placeholder="XXXX-XXXX-XXXX-XXXX" helperText="Bildirimi yaptığınızda verilen kod" value={kod} onChange={e => setKod(e.target.value)} />
                <div className="flex justify-end"><Button type="submit" leftIcon={<Search size={16} />} isLoading={bekliyor} disabled={kod.trim().length < 8 && 'Bildirim yaparken size verilen takip kodunu yazın.'} className="max-sm:w-full">Bildirimi Aç</Button></div>
            </form>
        );
    }
    const temizKod = kod.trim().toUpperCase(), acik = b.asama !== 'SONUCLANDI', yenile = () => oku(kod);
    const tarih = { ALINDI: b.createdAt, INCELENIYOR: b.assignedAt, SONUCLANDI: b.closedAt }, simdi = ASAMALAR.indexOf(b.asama), ad = { ALINDI: 'Alındı', INCELENIYOR: 'İnceleniyor', SONUCLANDI: 'Sonuçlandı' };
    return (
        <div className="kayit-karti space-y-6">
            <WorkflowStepper steps={ASAMALAR.map((a, i) => ({ label: ad[a], alt: i <= simdi && tarih[a] ? formatDateTime(tarih[a]) : undefined }))} currentIndex={simdi} />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
                <p className="text-lg font-bold text-slate-900">{b.type}</p>
                <Button size="sm" variant="secondary" onClick={() => { setB(null); setKod(''); }}>Bildirimden Çık</Button>
            </div>
            {!acik && <Alert variant="success" title="Bildiriminiz sonuçlandı." description="Ekleyeceğiniz bir şey varsa yeni bir bildirim yapabilirsiniz." />}
            <SegmentedTabs
                activeTab={sekme} onChange={setSekme}
                tabs={[{ id: 'yazisma', label: 'Yazışma', icon: MessageSquare, count: b.messages.length || undefined }, { id: 'dosyalar', label: 'Dosyalar', icon: Paperclip, count: b.evidences.length || undefined }, { id: 'bildirim', label: 'Bildirimim', icon: FileText }]}
            />
            {sekme === 'yazisma' && (
                <Yazisma
                    mesajlar={b.messages.map(m => ({ id: m.id, metin: m.content, benden: !m.kurumdan, yazan: m.kurumdan ? 'Etik Hat' : 'Siz', tarih: m.createdAt }))} bosMetin="Mesaj yok" onGonderildi={yenile}
                    gonder={acik ? metin => etikHatApi.mesaj(temizKod, metin) : undefined} yardim={b.anonymous ? 'Adınızı yazmanız gerekmez.' : undefined}
                />
            )}
            {sekme === 'dosyalar' && (
                <EtikEkleri
                    ekler={b.evidences.map(e => ({ id: e.id, ad: e.fileName, boyut: e.fileSize, yukleyen: '', tarih: e.createdAt, oku: () => etikHatApi.ek(temizKod, e.dosya) }))} bosMetin="Dosya eklemediniz." enBuyuk={EK_SINIRI.sahibi} onEklendi={yenile}
                    yukle={acik ? d => etikHatApi.dosya(temizKod, d) : undefined} uyari={b.anonymous ? 'Dosyanın adında ve içinde kendi adınız olup olmadığına bakın.' : undefined}
                />
            )}
            {sekme === 'bildirim' && (
                <div className="space-y-5">
                    {!b.anonymous && <DetailMetaGrid columns={3} items={[{ label: 'Ad Soyad', value: b.name }, { label: 'E-posta', value: b.email }, { label: 'Telefon', value: b.phone }]} />}
                    <MetinBolumu baslik="Yazdıklarınız">{b.description}</MetinBolumu>
                </div>
            )}
        </div>
    );
}
