import { useEffect, useState } from 'react';
import Checkbox from '@/components/ui/Checkbox';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import StatusBadge from '@/components/ui/StatusBadge';
import { useToast } from '@/components/Toast';
import { auditApi, SavingsFinanceRule } from '@/lib/audit-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { ORNEKLEME_YONTEMLERI, sayiCoz, yontemBul } from '@/lib/sampling';
import SampleSizeFields, { VARSAYILAN_PARAMETRELER } from './SampleSizeFields';

type Kaynak = 'SOZLESME' | 'TESLIMAT' | 'ODEME';

const KAYNAKLAR: { value: Kaynak; label: string; gruplar: string[]; filtreAdi?: string; filtreler?: { value: string; label: string }[] }[] = [
    {
        value: 'SOZLESME', label: 'Sözleşmeler', gruplar: ['Durum', 'Finansman Konusu', 'Plan Türü', 'Müşteri Türü', 'Dönem Kural Seti'], filtreAdi: 'Sözleşme Durumu',
        filtreler: [{ value: 'AKTIF', label: 'Aktif' }, { value: 'TAKIPTE', label: 'Takipte' }, { value: 'TAMAMLANDI', label: 'Tamamlandı' }, { value: 'IPTAL', label: 'İptal' }],
    },
    { value: 'TESLIMAT', label: 'Teslimatlar', gruplar: ['Finansman Konusu', 'Plan Türü', 'Müşteri Türü', 'Dönem Kural Seti'] },
    {
        value: 'ODEME', label: 'Ödeme Hareketleri', gruplar: ['Ödeme Türü', 'Alacaklı Türü', 'Dönem Kural Seti'], filtreAdi: 'Ödeme Türü',
        filtreler: [
            { value: 'TAKSIT_ODEMESI', label: 'Taksit Ödemesi' }, { value: 'ORGANIZASYON_UCRETI', label: 'Organizasyon Ücreti' },
            { value: 'TAHSISAT_ODEMESI', label: 'Tahsisat Ödemesi' }, { value: 'CAYMA_IADESI', label: 'Cayma İadesi' }, { value: 'FESIH_IADESI', label: 'Fesih İadesi' },
        ],
    },
];

const VARSAYILAN = { kaynak: 'SOZLESME' as Kaynak, filtre: 'ALL', kural: 'ALL', donem: 'AUTO', yalnizcaAykirilar: false, yontem: 'Rastgele', grup: '', buyukluk: '' };

interface Props {
    isOpen: boolean;
    onClose: () => void;
    onCreated: (orneklem: { id: string; sampleSize: number }) => void;
    denetimler: { value: string; label: string }[];
}

export default function SamplingDatabaseModal({ isOpen, onClose, onCreated, denetimler }: Props) {
    const { showToast } = useToast();
    const [denetim, setDenetim] = useState('');
    const [form, setForm] = useState(VARSAYILAN);
    const [parametreler, setParametreler] = useState(VARSAYILAN_PARAMETRELER);
    const [kurallar, setKurallar] = useState<SavingsFinanceRule[]>([]);
    const [kaydediliyor, setKaydediliyor] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        setDenetim(''); setForm(VARSAYILAN); setParametreler(VARSAYILAN_PARAMETRELER);
        auditApi.getSamplingRules().then(setKurallar).catch(e => showToast(getUserErrorMessage(e, 'Mevzuat kuralları yüklenemedi.'), 'error'));
    }, [isOpen, showToast]);

    const degistir = (yeni: Partial<typeof VARSAYILAN>) => setForm(f => ({ ...f, ...yeni }));
    const kaynak = KAYNAKLAR.find(k => k.value === form.kaynak)!;
    const kural = kurallar.find(k => k.id === form.kural);
    const yontem = yontemBul(form.yontem)!;
    const gruplu = !form.yalnizcaAykirilar && (form.yontem === 'Tabakalı' || form.yontem === 'Küme');

    const olustur = async () => {
        const n = Number(form.buyukluk);
        if (!denetim) return showToast('Denetim seçin.', 'error');
        if (gruplu && !form.grup) return showToast('Gruplama kolonunu seçin.', 'error');
        if (!Number.isInteger(n) || n < 1) return showToast('Örneklem büyüklüğünü girin.', 'error');
        setKaydediliyor(true);
        try {
            onCreated(await auditApi.createSampleFromDatabase({
                auditId: denetim, sourceTable: form.kaynak, method: form.yalnizcaAykirilar ? 'Yargısal' : form.yontem, sampleSize: n,
                ruleId: form.kural, periodMode: form.donem, onlyViolations: form.yalnizcaAykirilar,
                ...(form.filtre !== 'ALL' && { statusFilter: form.filtre }),
                ...(gruplu && { stratifiedColumn: form.grup }),
                ...(!form.yalnizcaAykirilar && yontem.istatistiksel && {
                    confidenceLevel: Number(parametreler.guven), errorRate: sayiCoz(parametreler.tolere) ?? undefined, expectedErrorRate: sayiCoz(parametreler.beklenen) ?? 0,
                }),
            }));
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
            title="Veritabanından Örneklem"
            size="xl"
            footer={<ModalFooter onCancel={onClose} onSubmit={olustur} submitText="Örneklemi Oluştur" loading={kaydediliyor} />}
        >
            <div className="space-y-5">
                <p className="text-sm text-slate-600">Seçtiğiniz kaynaktaki kayıtlar mevzuat kurallarına göre denetlenir, ardından örneklem seçilir. Karar için gereken bilgisi olmayan kayıtlar &quot;Veri eksik&quot; olarak işaretlenir.</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <CustomSelect label="Denetim" required value={denetim} onChange={v => setDenetim(v as string)} options={denetimler} placeholder="Denetim seçin" isSearchable />
                    <CustomSelect label="Veri Kaynağı" value={form.kaynak} onChange={v => degistir({ kaynak: v as Kaynak, kural: 'ALL', filtre: 'ALL', grup: '' })} options={KAYNAKLAR.map(({ value, label }) => ({ value, label }))} />
                    <CustomSelect
                        label="Mevzuat Kuralı"
                        value={form.kural}
                        onChange={v => degistir({ kural: v as string })}
                        options={[{ value: 'ALL', label: 'Bütün kurallar' }, ...kurallar.filter(k => k.sourceTables.includes(form.kaynak)).map(k => ({ value: k.id, label: `${k.code} ${k.title}` }))]}
                        isSearchable
                    />
                    <CustomSelect
                        label="Kural Dönemi"
                        value={form.donem}
                        onChange={v => degistir({ donem: v as string })}
                        options={[{ value: 'AUTO', label: 'Sözleşme tarihine göre' }, { value: 'PRE_2025', label: '30.05.2025 öncesi' }, { value: 'POST_2025', label: '30.05.2025 ve sonrası' }]}
                    />
                    {kaynak.filtreler && <CustomSelect label={kaynak.filtreAdi} value={form.filtre} onChange={v => degistir({ filtre: v as string })} options={[{ value: 'ALL', label: 'Tümü' }, ...kaynak.filtreler]} />}
                </div>

                {kural && (
                    <div className="border border-slate-200 rounded-xl p-4 space-y-3 text-xs text-slate-700">
                        <div className="flex items-start justify-between gap-3">
                            <span className="font-semibold text-sm text-slate-900">{kural.code} {kural.title}</span>
                            <StatusBadge type="risk" value={kural.riskLevel} size="sm" />
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {[kural.periodComparison.previousPeriod, kural.periodComparison.currentPeriod].map(d => (
                                <div key={d.periodLabel} className="bg-slate-50 rounded-lg p-3"><div className="font-semibold mb-1">{d.periodLabel}</div>{d.thresholdSummary}</div>
                            ))}
                        </div>
                        <p><span className="font-semibold">Aykırılık koşulu:</span> {kural.formulaSummary}</p>
                        {kural.ornekleDenetlenebilir === false && (
                            <p className="text-amber-700 font-semibold" role="alert">Bu kural örneklem verisiyle değil, Risk Yönetimi modülündeki hesaplamayla izlenir.</p>
                        )}
                    </div>
                )}

                <Checkbox checked={form.yalnizcaAykirilar} onChange={v => degistir({ yalnizcaAykirilar: v })} label="Yalnızca kurala aykırı kayıtları seç (en yüksek tutardan başlar, sonuç evrene genellenemez)" />
                {!form.yalnizcaAykirilar && (
                    <>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <CustomSelect label="Seçim Yöntemi" value={form.yontem} onChange={v => degistir({ yontem: v as string })} options={ORNEKLEME_YONTEMLERI.map(({ value, label }) => ({ value, label }))} />
                                <p className="text-xs text-slate-500 mt-1.5">{form.yontem === 'Yargısal' ? 'En yüksek tutarlı kayıtlar seçilir. Sonuç evrene genellenemez.' : yontem.aciklama}</p>
                            </div>
                            {gruplu && <CustomSelect label="Gruplama Kolonu" required value={form.grup} onChange={v => degistir({ grup: v as string })} options={kaynak.gruplar.map(g => ({ value: g, label: g }))} placeholder="Kolon seçin" />}
                        </div>
                        {yontem.istatistiksel && <SampleSizeFields deger={parametreler} onChange={setParametreler} onHesap={n => degistir({ buyukluk: String(n) })} />}
                    </>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormInput label="Örneklem Büyüklüğü" required type="number" min="1" max="5000" value={form.buyukluk} onChange={e => degistir({ buyukluk: e.target.value })} />
                </div>
            </div>
        </Modal>
    );
}
