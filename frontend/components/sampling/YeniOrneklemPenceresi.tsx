import { useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import { FileUpload } from '@/components/ui/FileUpload';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import RadioGroup from '@/components/ui/RadioGroup';
import WorkflowStepper from '@/components/ui/WorkflowStepper';
import { getUserErrorMessage } from '@/lib/error-utils';
import { orneklemApi, type EvrenIstegi, type EvrenOnizleme, type Hazirlik, type Kapsam, type VeriKaynagi } from '@/lib/orneklem-api';
import { HAREKET_TURU } from '@/lib/risk-gosterge';
import { adet, hucre } from '@/lib/sampling';
import { YONTEMLER, type OrneklemeYontemi } from '@/lib/sampling-yontemleri';
import BuyuklukAlanlari, { ILK_BUYUKLUK } from './BuyuklukAlanlari';
import FiltreAlanlari, { eksikFiltre, type FormKurali } from './FiltreAlanlari';

const TURLER: Record<VeriKaynagi, { ad: string; tutar: string; daraltma?: { ad: string; secenekler: { value: string; label: string }[] } }> = {
    SOZLESME: { ad: 'Sözleşmeler', tutar: 'Sözleşme Tutarı (TL)', daraltma: { ad: 'Sözleşme Durumu', secenekler: [['AKTIF', 'Aktif'], ['TAKIPTE', 'Takipte'], ['TAMAMLANDI', 'Tamamlandı'], ['IPTAL', 'İptal Edildi']].map(([value, label]) => ({ value, label })) } },
    TESLIMAT: { ad: 'Teslimatlar', tutar: 'Teslim Tutarı (TL)' },
    ODEME: { ad: 'Ödeme Hareketleri', tutar: 'Ödeme Tutarı (TL)', daraltma: { ad: 'Ödeme Türü', secenekler: ['TAKSIT_ODEMESI', 'PESINAT', 'ORGANIZASYON_UCRETI', 'TAHSISAT_ODEMESI', 'CAYMA_IADESI', 'FESIH_IADESI'].map(value => ({ value, label: HAREKET_TURU[value] })) } },
};
const KAPSAMLAR: { value: Kapsam; label: string; description: string }[] = [
    { value: 'TUMU', label: 'Bütün kayıtlar', description: 'Kontrolün genel olarak çalışıp çalışmadığını görmek için' },
    { value: 'AYKIRI', label: 'Yalnız aykırı kayıtlar', description: 'Taramada kurala uymadığı görülen kayıtların belgesine bakmak için' },
    { value: 'AYKIRI_EKSIK', label: 'Aykırı ve bilgisi eksik kayıtlar', description: 'Karar için gereken bilgisi olmayan kayıtlar da eklenir' },
];
const ILK = {
    denetim: '', ad: '', kaynak: 'DOSYA' as 'DOSYA' | 'SISTEM', tur: 'SOZLESME' as VeriKaynagi, durum: '', kural: '', donem: 'AUTO', kapsam: 'TUMU' as Kapsam,
    yontem: 'Rastgele' as OrneklemeYontemi, grup: '', tutar: '', buyukluk: '',
};
type Adim = 'KAYNAK' | 'FILTRE' | 'YONTEM' | 'BUYUKLUK';
const ADIM_ADI: Record<Adim, string> = { KAYNAK: 'Kayıtlar', FILTRE: 'Filtre', YONTEM: 'Yöntem', BUYUKLUK: 'Büyüklük' };

/** Örneklem oluşturmanın tek penceresi: hangi kayıtlardan, hangi yöntemle, kaç kayıt. */
export default function YeniOrneklemPenceresi({ onClose, onCreated }: { onClose: () => void; onCreated: (o: { id: string; sampleSize: number }) => void }) {
    const { showToast } = useToast();
    const [hazirlik, setHazirlik] = useState<Hazirlik | null>(null);
    const [sira, setSira] = useState(0);
    const [form, setForm] = useState(ILK);
    const [dosya, setDosya] = useState<File | null>(null);
    const [kurallar, setKurallar] = useState<FormKurali[]>([]);
    const [ilk, setIlk] = useState<EvrenOnizleme | null>(null);
    const [evren, setEvren] = useState<EvrenOnizleme | null>(null);
    const [buyukluk, setBuyukluk] = useState(ILK_BUYUKLUK);
    const [elleYazildi, setElleYazildi] = useState(false);
    const [bekliyor, setBekliyor] = useState(false);

    useEffect(() => { orneklemApi.hazirlik().then(setHazirlik).catch(e => showToast(getUserErrorMessage(e, 'Denetimler okunamadı.'), 'error')); }, [showToast]);

    const degistir = (yeni: Partial<typeof ILK>) => setForm(f => ({ ...f, ...yeni }));
    /** Kaynak değişince önceki kaynağın sütunlarına bağlı seçimler geçersizdir. */
    const kaynakDegistir = (yeni: Partial<typeof ILK>) => { degistir({ ...yeni, grup: '', tutar: '' }); setKurallar([]); setIlk(null); setEvren(null); };

    const sistem = form.kaynak === 'SISTEM', tumu = !sistem || form.kapsam === 'TUMU';
    const adimlar: Adim[] = tumu ? ['KAYNAK', 'FILTRE', 'YONTEM', 'BUYUKLUK'] : ['KAYNAK', 'FILTRE', 'BUYUKLUK'];
    const adim = adimlar[sira];
    const yontem: OrneklemeYontemi = tumu ? form.yontem : 'Yargısal';
    const y = YONTEMLER[yontem], parasal = yontem === 'Parasal Birim', gruplu = yontem === 'Tabakalı' || yontem === 'Küme';
    const kalan = evren?.kalan ?? 0;
    const tutarToplami = evren?.kolonlar.find(k => k.ad === form.tutar)?.toplam ?? null;
    const tur = TURLER[form.tur];
    const kural = hazirlik?.kurallar.find(k => k.id === form.kural);
    const sirali = kurallar.some(k => k.type === 'sort') || sistem;

    const istek = (): EvrenIstegi => ({
        kaynak: form.kaynak, rules: kurallar.map(({ id: _id, ...k }) => k),
        ...(sistem && { sourceTable: form.tur, statusFilter: form.durum || undefined, ruleId: form.kural || undefined, periodMode: form.donem, kapsam: form.kapsam }),
    });
    const calistir = async (hata: string, is: () => Promise<void>) => {
        setBekliyor(true);
        try { await is(); } catch (e) { showToast(getUserErrorMessage(e, hata), 'error'); } finally { setBekliyor(false); }
    };

    const ileri = () => {
        if (adim === 'KAYNAK') {
            if (!form.denetim) return showToast('Denetim seçin.', 'error');
            if (!form.ad.trim()) return showToast('Örnekleme bir ad verin.', 'error');
            if (!sistem && !dosya) return showToast('Kayıtların bulunduğu dosyayı yükleyin.', 'error');
            if (ilk) return setSira(1);
            return calistir('Kayıtlar okunamadı.', async () => {
                const o = await orneklemApi.onizle({ ...istek(), rules: [] }, dosya);
                setIlk(o); setEvren(o); setSira(1);
            });
        }
        if (adim === 'FILTRE') {
            const eksik = eksikFiltre(kurallar, ilk?.kolonlar ?? []);
            if (eksik) return showToast(`"${eksik.column}" filtresinin değerini girin ya da filtreyi kaldırın.`, 'error');
            return calistir('Filtre uygulanamadı.', async () => {
                const o = kurallar.some(k => k.type === 'filter') ? await orneklemApi.onizle(istek(), dosya) : ilk;
                if (!o?.kalan) return showToast('Filtreye uyan kayıt yok.', 'error');
                setEvren(o); setSira(2);
                if (sistem && !form.tutar) degistir({ tutar: o.kolonlar.find(k => k.ad === tur.tutar)?.ad ?? '' });
            });
        }
        if (gruplu && !form.grup) return showToast('Gruplama sütununu seçin.', 'error');
        if (parasal && !form.tutar) return showToast('Tutar sütununu seçin.', 'error');
        setSira(s => s + 1);
    };

    const olustur = () => {
        const n = Number(form.buyukluk);
        if (!Number.isInteger(n) || n < 1) return showToast('İncelenecek kayıt sayısını girin.', 'error');
        calistir('Örneklem oluşturulamadı.', async () => onCreated(await orneklemApi.olustur({
            ...istek(), auditId: form.denetim, title: form.ad.trim(), method: yontem, sampleSize: n,
            grupKolonu: gruplu ? form.grup : undefined, tutarKolonu: parasal ? form.tutar : undefined,
            ...(y.genellenir && { confidenceLevel: Number(buyukluk.guven), siklik: buyukluk.siklik || undefined }),
            ...(y.genellenir && (parasal ? { tolereTutar: Number(buyukluk.sinirTutar), beklenenTutar: Number(buyukluk.beklenenTutar) || 0 } : { errorRate: Number(buyukluk.sinir), expectedErrorRate: Number(buyukluk.beklenen) || 0 })),
        }, dosya)));
    };

    const evrenYazisi = evren && `${kalan < evren.toplam ? `${adet(evren.toplam)} kaydın ${adet(kalan)} tanesi filtreye uyuyor` : `${adet(kalan)} kayıt`}`;

    return (
        <Modal
            isOpen onClose={onClose} title="Yeni Örneklem" altBaslik={form.ad || undefined} size="xl" isBusy={bekliyor} kaydedilmemis={Boolean(dosya || form.denetim)}
            footer={
                <ModalFooter
                    onCancel={onClose} extraLeft={sira > 0 ? <Button variant="secondary" onClick={() => setSira(s => s - 1)} bekle={bekliyor}>Geri</Button> : undefined}
                    onSubmit={adim === 'BUYUKLUK' ? olustur : ileri} submitText={adim === 'BUYUKLUK' ? 'Örneklemi Oluştur' : 'İleri'} loading={bekliyor}
                />
            }
        >
            <WorkflowStepper steps={adimlar.map(a => ADIM_ADI[a])} currentIndex={sira} sonAsamaIs className="mb-5" />

            {/* Geri dönülünce seçilen dosya kaybolmasın diye adım kapanmaz, gizlenir. */}
            <div className={adim === 'KAYNAK' ? 'space-y-5' : 'hidden'}>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <CustomSelect
                        label="Denetim" required isSearchable value={form.denetim} onChange={v => degistir({ denetim: v as string })} placeholder={hazirlik && !hazirlik.denetimler.length ? 'Görevli olduğunuz açık denetim yok' : 'Denetim seçin'}
                        options={(hazirlik?.denetimler ?? []).map(d => ({ value: d.id, label: [d.auditCode, d.title].filter(Boolean).join(' · ') }))}
                    />
                    <FormInput label="Örneklem Adı" required maxLength={250} placeholder="Örn. 2026 1. çeyrek cayma kayıtları" value={form.ad} onChange={e => degistir({ ad: e.target.value })} />
                </div>
                <RadioGroup
                    label="Kayıtlar Nereden Alınacak" kart value={form.kaynak} onChange={v => kaynakDegistir({ kaynak: v as 'DOSYA' | 'SISTEM' })}
                    options={[
                        { value: 'DOSYA', label: 'Dosyadan', description: 'Birimden aldığınız Excel ya da CSV listesi' },
                        { value: 'SISTEM', label: 'Sistemdeki kayıtlardan', description: 'Sözleşme, teslimat ve ödemeler. Kayıtların tamamı mevzuat ya da suistimal kurallarına göre taranır.' },
                    ]}
                />
                <div className={sistem ? 'hidden' : 'space-y-2'}>
                    <FileUpload
                        multiple={false} maxSizeMB={50} accept=".xlsx,.xls,.csv" label="Dosya" required description="Excel ya da CSV. İlk satırda sütun adları yer alsın."
                        onFileSelect={l => { const d = l?.[0] ?? null; setDosya(d); kaynakDegistir({ kaynak: 'DOSYA', ...(d && !form.ad && { ad: d.name.replace(/\.[^.]+$/, '') }) }); }}
                    />
                </div>
                {sistem && (
                    <>
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <CustomSelect label="Kayıt Türü" value={form.tur} onChange={v => kaynakDegistir({ tur: v as VeriKaynagi, durum: '', kural: '' })} options={Object.entries(TURLER).map(([value, { ad }]) => ({ value, label: ad }))} />
                            {tur.daraltma && <CustomSelect label={tur.daraltma.ad} value={form.durum} onChange={v => kaynakDegistir({ durum: v as string })} options={[{ value: '', label: 'Tümü' }, ...tur.daraltma.secenekler]} />}
                            <CustomSelect
                                label="Taranacak Kural" isSearchable value={form.kural} onChange={v => kaynakDegistir({ kural: v as string })}
                                options={[
                                    { value: '', label: 'Bütün mevzuat kuralları' }, { value: 'BUTUN_SUISTIMAL', label: 'Bütün suistimal ve gelir kaybı kuralları' },
                                    ...(hazirlik?.kurallar ?? []).filter(k => k.sourceTables.includes(form.tur)).map(k => ({ value: k.id, label: `${k.code} ${k.title}` })),
                                ]}
                            />
                            <CustomSelect
                                label="Kural Dönemi" value={form.donem} onChange={v => kaynakDegistir({ donem: v as string })}
                                options={[{ value: 'AUTO', label: 'Sözleşme tarihine göre' }, { value: 'PRE_2025', label: '30.05.2025 öncesi' }, { value: 'POST_2025', label: '30.05.2025 ve sonrası' }]}
                            />
                        </div>
                        {kural && <p className="rounded-lg bg-slate-50 px-3.5 py-3 text-sm text-slate-700"><strong>{kural.tur ? 'İncelenecek kayıt:' : 'Aykırı sayılan kayıt:'}</strong> {kural.aykirilik}</p>}
                        <RadioGroup label="Hangi Kayıtlar İncelenecek" value={form.kapsam} onChange={v => kaynakDegistir({ kapsam: v as Kapsam })} options={KAPSAMLAR} />
                    </>
                )}
            </div>

            {adim === 'FILTRE' && ilk && (
                <div className="space-y-4">
                    <p className="text-sm text-slate-700" role="status">
                        {ilk.tarama
                            ? <><strong>{adet(ilk.tarama.taranan)} kayıt tarandı:</strong> {adet(ilk.tarama.aykiri)} aykırı, {adet(ilk.tarama.eksik)} bilgisi eksik{ilk.tarama.kapsamDisi ? `, ${adet(ilk.tarama.kapsamDisi)} kural kapsamı dışında` : ''}.</>
                            : <strong>Dosyada {adet(ilk.toplam)} kayıt, {adet(ilk.kolonlar.length)} sütun var.</strong>}
                    </p>
                    <FiltreAlanlari kurallar={kurallar} sutunlar={ilk.kolonlar} onChange={setKurallar} />
                </div>
            )}

            {adim === 'YONTEM' && (
                <div className="space-y-5">
                    <RadioGroup
                        label="Kayıtlar Nasıl Seçilsin" kart value={form.yontem} onChange={v => { degistir({ yontem: v as OrneklemeYontemi, buyukluk: '' }); setElleYazildi(false); }}
                        options={Object.entries(YONTEMLER).map(([value, t]) => ({
                            value, label: t.ad,
                            description: <><p>{t.nasil}</p><p className="mt-1.5"><span className="font-semibold text-slate-700">Ne zaman:</span> {t.neZaman}.</p><p className="mt-1.5 font-medium text-slate-700">{t.sonuc}</p></>,
                        }))}
                    />
                    <div className="grid grid-cols-1 gap-4 empty:hidden sm:grid-cols-2">
                        {gruplu && <CustomSelect label="Gruplama Sütunu" required isSearchable value={form.grup} onChange={v => degistir({ grup: v as string })} placeholder="Sütun seçin" options={(evren?.kolonlar ?? []).filter(k => k.grup > 1 && k.grup < kalan).map(k => ({ value: k.ad, label: k.ad, subtitle: `${adet(k.grup)} grup` }))} />}
                        {parasal && <CustomSelect label="Tutar Sütunu" required isSearchable value={form.tutar} onChange={v => degistir({ tutar: v as string })} placeholder="Sütun seçin" options={(evren?.kolonlar ?? []).filter(k => k.tur === 'sayi').map(k => ({ value: k.ad, label: k.ad, subtitle: `Toplam ${hucre(k.toplam, 'tutar')} TL` }))} />}
                    </div>
                </div>
            )}

            {adim === 'BUYUKLUK' && (
                <div className="space-y-5">
                    <p className="text-sm text-slate-700">{evrenYazisi}{parasal && `, toplam ${hucre(tutarToplami, 'tutar')} TL`}. Yöntem: <strong>{y.ad}</strong>. {tumu ? (evren && kalan < evren.toplam ? y.sonuc.replace('bütün kayıtlar', 'filtreye uyan bütün kayıtlar') : y.sonuc) : 'Kayıtlar taramada öne çıkanlardan seçildiği için sonuç yalnız incelenen kayıtlar için geçerlidir.'}</p>
                    {y.genellenir && (
                        <BuyuklukAlanlari
                            parasal={parasal} deger={buyukluk} onChange={setBuyukluk} evren={kalan} evrenTutari={tutarToplami} sikliklar={hazirlik?.sikliklar}
                            onHesap={n => { if (!elleYazildi) degistir({ buyukluk: n ? String(n) : '' }); }}
                        />
                    )}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <FormInput
                            label="İncelenecek Kayıt Sayısı" required type="number" min="1" max={Math.min(5000, kalan)} value={form.buyukluk} onChange={e => { setElleYazildi(e.target.value !== ''); degistir({ buyukluk: e.target.value }); }}
                            helperText={yontem === 'Küme' ? 'Seçilen grupların bütün kayıtları alındığı için sayı biraz değişebilir.' : yontem === 'Yargısal' && sistem && !kurallar.some(k => k.type === 'sort') ? 'Yüksek tutarlı kayıtlardan başlanır.' : undefined}
                        />
                    </div>
                    {yontem === 'Yargısal' && !sirali && Number(form.buyukluk) < kalan && <p className="text-sm text-amber-700">Filtreye uyan kayıtların hepsini almayacaksanız Filtre adımında bir sıralama ekleyin. Kayıtlar listenin başından alınır.</p>}
                </div>
            )}
        </Modal>
    );
}
