import { useEffect, useMemo, useState } from 'react';
import { ArrowDownAZ, FileSpreadsheet, Filter, Target, Trash2 } from 'lucide-react';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import EmptyState from '@/components/ui/EmptyState';
import { FileUpload } from '@/components/ui/FileUpload';
import FormInput from '@/components/ui/FormInput';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import SectionHeader from '@/components/ui/SectionHeader';
import Tooltip from '@/components/ui/Tooltip';
import { useToast } from '@/components/Toast';
import { auditApi } from '@/lib/audit-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { adet, evrenDosyasiniOku, EvrenKolonu, ORNEKLEME_YONTEMLERI, sayiCoz, yontemBul } from '@/lib/sampling';
import SampleSizeFields, { VARSAYILAN_PARAMETRELER } from './SampleSizeFields';

interface Kural { id: number; type: 'filter' | 'sort'; column: string; operator: string; value: string; secili: string[]; enAz: string; enCok: string; direction: 'asc' | 'desc' }

interface Props {
    isOpen: boolean;
    onClose: () => void;
    onCreated: (orneklem: { id: string; sampleSize: number }) => void;
    denetimler: { value: string; label: string }[];
}

const ADIMLAR = [
    { ad: 'Evren', simge: FileSpreadsheet },
    { ad: 'Filtre ve Sıralama', simge: Filter },
    { ad: 'Seçim', simge: Target },
];

export default function SamplingFileModal({ isOpen, onClose, onCreated, denetimler }: Props) {
    const { showToast } = useToast();
    const [adim, setAdim] = useState(0);
    const [denetim, setDenetim] = useState('');
    const [evrenAdi, setEvrenAdi] = useState('');
    const [dosya, setDosya] = useState<File | null>(null);
    const [okunuyor, setOkunuyor] = useState(false);
    const [evren, setEvren] = useState<{ kayitSayisi: number; kolonlar: EvrenKolonu[] } | null>(null);
    const [kurallar, setKurallar] = useState<Kural[]>([]);
    const [yontem, setYontem] = useState('Rastgele');
    const [grupKolonu, setGrupKolonu] = useState('');
    const [tutarKolonu, setTutarKolonu] = useState('');
    const [buyukluk, setBuyukluk] = useState('');
    const [parametreler, setParametreler] = useState(VARSAYILAN_PARAMETRELER);
    const [kaydediliyor, setKaydediliyor] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        setAdim(0); setDenetim(''); setEvrenAdi(''); setDosya(null); setEvren(null); setKurallar([]);
        setYontem('Rastgele'); setGrupKolonu(''); setTutarKolonu(''); setBuyukluk(''); setParametreler(VARSAYILAN_PARAMETRELER);
    }, [isOpen]);

    const kolonlar = useMemo(() => evren?.kolonlar ?? [], [evren]);
    const kolonSecenekleri = kolonlar.map(k => ({ value: k.ad, label: k.ad }));
    const kolon = (ad: string) => kolonlar.find(k => k.ad === ad);
    const secili = yontemBul(yontem)!;
    const gruplu = yontem === 'Tabakalı' || yontem === 'Küme';
    const parasal = yontem === 'Parasal Birim';
    const filtreVar = kurallar.some(k => k.type === 'filter');

    const dosyaSec = async (f: File) => {
        setOkunuyor(true); setEvren(null); setKurallar([]); setGrupKolonu(''); setTutarKolonu('');
        try {
            setEvren(await evrenDosyasiniOku(f));
            setDosya(f);
            setEvrenAdi(ad => ad || f.name.replace(/\.[^.]+$/, ''));
        } catch (e) {
            setDosya(null);
            showToast(getUserErrorMessage(e, 'Dosya okunamadı.'), 'error');
        } finally {
            setOkunuyor(false);
        }
    };

    const kuralEkle = (type: 'filter' | 'sort') => setKurallar(k => [...k, {
        id: Math.max(0, ...k.map(x => x.id)) + 1, type, column: kolonlar[0]?.ad ?? '', operator: '=', value: '', secili: [], enAz: '', enCok: '', direction: 'desc',
    }]);
    const kuralDegistir = (id: number, yeni: Partial<Kural>) => setKurallar(k => k.map(x => (x.id === id ? { ...x, ...yeni } : x)));
    const listeden = (k: Kural) => ['=', '!='].includes(k.operator) && Boolean(kolon(k.column)?.degerler?.length);

    const kuralHatasi = () => kurallar.find(k => k.type === 'filter' && (
        k.operator === 'between' ? !k.enAz.trim() && !k.enCok.trim() : listeden(k) ? k.secili.length === 0 : !k.value.trim()
    ));

    const ileri = () => {
        if (adim === 0) {
            if (!denetim) return showToast('Denetim seçin.', 'error');
            if (!evren) return showToast('Evren dosyasını yükleyin.', 'error');
            if (!evrenAdi.trim()) return showToast('Evrene bir ad verin.', 'error');
        }
        if (adim === 1) {
            const hatali = kuralHatasi();
            if (hatali) return showToast(`"${hatali.column}" filtresinin değerini girin ya da filtreyi kaldırın.`, 'error');
        }
        setAdim(a => a + 1);
    };

    const olustur = async () => {
        const n = Number(buyukluk);
        if (!Number.isInteger(n) || n < 1) return showToast('Örneklem büyüklüğünü girin.', 'error');
        if (gruplu && !grupKolonu) return showToast('Gruplama kolonunu seçin.', 'error');
        if (parasal && !tutarKolonu) return showToast('Tutar kolonunu seçin.', 'error');
        setKaydediliyor(true);
        try {
            const orneklem = await auditApi.createSampleFromFile({
                auditId: denetim,
                title: evrenAdi.trim(),
                method: yontem,
                sampleSize: n,
                rules: kurallar.map(k => (k.type === 'sort'
                    ? { type: k.type, column: k.column, direction: k.direction }
                    : { type: k.type, column: k.column, operator: k.operator, value: k.operator === 'between' ? `${k.enAz.trim()}-${k.enCok.trim()}` : listeden(k) ? k.secili : k.value.trim() })),
                ...(secili.istatistiksel && { confidenceLevel: Number(parametreler.guven), errorRate: sayiCoz(parametreler.tolere) ?? undefined, expectedErrorRate: sayiCoz(parametreler.beklenen) ?? 0 }),
                ...(gruplu && { stratifiedColumn: grupKolonu }),
                ...(parasal && { monetaryColumn: tutarKolonu }),
            }, dosya as File);
            onCreated(orneklem);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Örneklem oluşturulamadı.'), 'error');
        } finally {
            setKaydediliyor(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Dosyadan Örneklem"
            size="xl"
            footer={
                <ModalFooter
                    onCancel={onClose}
                    extraLeft={adim > 0 ? <Button variant="secondary" onClick={() => setAdim(a => a - 1)} disabled={kaydediliyor}>Geri</Button> : undefined}
                    onSubmit={adim < 2 ? ileri : olustur}
                    submitText={adim < 2 ? 'İleri' : 'Örneklemi Oluştur'}
                    loading={kaydediliyor}
                    disabled={okunuyor}
                />
            }
        >
            <ol className="flex items-center gap-2 mb-6">
                {ADIMLAR.map(({ ad, simge: Simge }, i) => (
                    <li key={ad} aria-current={i === adim ? 'step' : undefined} className={`flex flex-1 items-center gap-2 border-b-2 pb-2 text-xs font-semibold ${i <= adim ? 'border-primary text-primary' : 'border-gray-200 text-gray-400'}`}>
                        <Simge size={16} className="shrink-0" /> <span>{i + 1}. {ad}</span>
                    </li>
                ))}
            </ol>

            {adim === 0 && (
                <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <CustomSelect label="Denetim" required value={denetim} onChange={v => setDenetim(v as string)} options={denetimler} placeholder="Denetim seçin" isSearchable />
                        <FormInput label="Evren Adı" required maxLength={250} placeholder="Örn. 2026 1. Çeyrek Cayma Kayıtları" value={evrenAdi} onChange={e => setEvrenAdi(e.target.value)} />
                    </div>
                    {okunuyor ? <LoadingState message="Dosya okunuyor..." className="py-8" /> : (
                        <FileUpload
                            multiple={false}
                            hideList
                            maxSizeMB={50}
                            accept=".xlsx,.xls,.csv"
                            label={dosya ? 'Dosyayı Değiştir' : 'Evren Dosyasını Yükle'}
                            description="Excel veya CSV; ilk sayfanın ilk satırı kolon adları olmalıdır."
                            onFileSelect={l => { if (l?.[0]) dosyaSec(l[0]); }}
                        />
                    )}
                    {evren && dosya && (
                        <p className="text-sm text-slate-700" role="status"><strong>{dosya.name}</strong>: {adet(evren.kayitSayisi)} kayıt, {evren.kolonlar.length} kolon.</p>
                    )}
                </div>
            )}

            {adim === 1 && (
                <div className="space-y-4">
                    <SectionHeader
                        variant="plain"
                        title="Filtre ve Sıralama"
                        icon={Filter}
                        rightContent={
                            <div className="flex gap-2">
                                <Button variant="secondary" size="sm" onClick={() => kuralEkle('filter')}>Filtre Ekle</Button>
                                <Button variant="secondary" size="sm" onClick={() => kuralEkle('sort')} disabled={kurallar.some(k => k.type === 'sort')}>Sıralama Ekle</Button>
                            </div>
                        }
                    />
                    {kurallar.length === 0 && <EmptyState icon={Filter} title="Filtre eklenmedi" description="Seçim dosyadaki bütün kayıtlar arasından yapılır." />}
                    {kurallar.map(k => (
                        <div key={k.id} className="flex flex-col md:flex-row md:items-center gap-3 border border-gray-200 bg-white p-3 rounded-lg">
                            {k.type === 'filter' ? <Filter size={18} className="hidden md:block shrink-0 text-gray-400" /> : <ArrowDownAZ size={18} className="hidden md:block shrink-0 text-gray-400" />}
                            <div className="md:w-1/3">
                                <CustomSelect value={k.column} options={kolonSecenekleri} isSearchable onChange={v => kuralDegistir(k.id, { column: v as string, operator: '=', value: '', secili: [], enAz: '', enCok: '' })} />
                            </div>
                            {k.type === 'filter' ? (
                                <>
                                    <div className="md:w-1/4">
                                        <CustomSelect
                                            value={k.operator}
                                            onChange={v => kuralDegistir(k.id, { operator: v as string })}
                                            options={[
                                                { value: '=', label: 'Eşittir' }, { value: '!=', label: 'Eşit değildir' },
                                                ...(kolon(k.column)?.tur === 'metin' ? [{ value: 'contains', label: 'İçerir' }] : [
                                                    { value: '>', label: kolon(k.column)?.tur === 'tarih' ? 'Sonra' : 'Büyüktür' },
                                                    { value: '<', label: kolon(k.column)?.tur === 'tarih' ? 'Önce' : 'Küçüktür' },
                                                    { value: 'between', label: 'Arasında' },
                                                ]),
                                            ]}
                                        />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        {k.operator === 'between' ? (
                                            <div className="flex items-center gap-2">
                                                <FormInput aria-label="En az" placeholder="En az" value={k.enAz} onChange={e => kuralDegistir(k.id, { enAz: e.target.value })} />
                                                <FormInput aria-label="En çok" placeholder="En çok" value={k.enCok} onChange={e => kuralDegistir(k.id, { enCok: e.target.value })} />
                                            </div>
                                        ) : listeden(k) ? (
                                            <CustomSelect isMulti isSearchable placeholder="Değer seçin" value={k.secili} onChange={v => kuralDegistir(k.id, { secili: v as unknown as string[] })} options={(kolon(k.column)?.degerler ?? []).map(d => ({ value: d, label: d }))} />
                                        ) : (
                                            <FormInput aria-label="Değer" placeholder={kolon(k.column)?.tur === 'tarih' ? 'GG.AA.YYYY' : 'Değer'} value={k.value} onChange={e => kuralDegistir(k.id, { value: e.target.value })} />
                                        )}
                                    </div>
                                </>
                            ) : (
                                <div className="flex-1">
                                    <CustomSelect value={k.direction} onChange={v => kuralDegistir(k.id, { direction: v as 'asc' | 'desc' })} options={[{ value: 'desc', label: 'Büyükten küçüğe' }, { value: 'asc', label: 'Küçükten büyüğe' }]} />
                                </div>
                            )}
                            <Tooltip content="Kaldır">
                                <Button type="button" variant="ghost" size="sm" aria-label="Kaldır" onClick={() => setKurallar(l => l.filter(x => x.id !== k.id))}><Trash2 size={16} /></Button>
                            </Tooltip>
                        </div>
                    ))}
                </div>
            )}

            {adim === 2 && (
                <div className="space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <CustomSelect label="Seçim Yöntemi" value={yontem} onChange={v => { setYontem(v as string); setBuyukluk(''); }} options={ORNEKLEME_YONTEMLERI.map(({ value, label }) => ({ value, label }))} />
                            <p className="text-xs text-gray-500 mt-1.5">{secili.aciklama}</p>
                        </div>
                        {gruplu && <CustomSelect label="Gruplama Kolonu" required value={grupKolonu} onChange={v => setGrupKolonu(v as string)} options={kolonSecenekleri} placeholder="Kolon seçin" isSearchable />}
                        {parasal && <CustomSelect label="Tutar Kolonu" required value={tutarKolonu} onChange={v => setTutarKolonu(v as string)} options={kolonlar.filter(k => k.tur === 'sayi').map(k => ({ value: k.ad, label: k.ad }))} placeholder="Kolon seçin" isSearchable />}
                    </div>
                    {(secili.istatistiksel || parasal) && (
                        <div className="border border-gray-200 rounded-xl p-4">
                            <SampleSizeFields
                                key={yontem + tutarKolonu}
                                parasal={parasal}
                                deger={parametreler}
                                onChange={setParametreler}
                                evren={evren?.kayitSayisi}
                                defterDegeri={kolon(tutarKolonu)?.toplam}
                                onHesap={n => setBuyukluk(String(n))}
                            />
                            {filtreVar && <p className="text-xs text-gray-500 mt-3">Hesap, filtreden önceki {adet(evren?.kayitSayisi)} kayıt üzerinden yapılır.</p>}
                        </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <FormInput label="Örneklem Büyüklüğü" required type="number" min="1" max="5000" value={buyukluk} onChange={e => setBuyukluk(e.target.value)} />
                    </div>
                    {yontem === 'Yargısal' && !kurallar.some(k => k.type === 'sort') && (
                        <p className="text-xs text-gray-600">Filtreye uyan kayıtların tamamını seçmeyecekseniz önceki adımda bir sıralama ekleyin; listenin başındaki kayıtlar seçilir.</p>
                    )}
                </div>
            )}
        </Modal>
    );
}
