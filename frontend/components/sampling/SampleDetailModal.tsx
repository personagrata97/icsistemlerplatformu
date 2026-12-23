import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Download, Eye, FileSpreadsheet, FileText, ShieldCheck } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import DataTable from '@/components/ui/DataTable';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import { useToast } from '@/components/Toast';
import { auditApi } from '@/lib/audit-api';
import { formatDateTime } from '@/lib/audit-utils';
import { getUserErrorMessage } from '@/lib/error-utils';
import {
    adet, hucre, kanaatAdi, KANAATLER, Orneklem, ORNEKLEME_ACIK_DURUMLAR, sapmaBelli, secilenKayitlar, secimKaynagi, yontemBul, yuzde,
} from '@/lib/sampling';
import { orneklemExcel, orneklemPdf } from '@/lib/sampling-exports';

const SONUC = { AYKIRI: { renk: 'danger', ad: 'Aykırı' }, UYGUN: { renk: 'success', ad: 'Uygun' }, 'VERİ EKSİK': { renk: 'warning', ad: 'Veri eksik' } } as const;

interface Props { id: string | null; onClose: () => void; onChanged: () => void; duzenleyebilir: boolean }

export default function SampleDetailModal({ id, onClose, onChanged, duzenleyebilir }: Props) {
    const router = useRouter();
    const { showToast } = useToast();
    const [orneklem, setOrneklem] = useState<Orneklem | null>(null);
    const [form, setForm] = useState({ sapma: '', kanaat: '', degerlendirme: '' });
    const [islem, setIslem] = useState('');
    const dogrulamaDosyasi = useRef<HTMLInputElement>(null);

    const doldur = (o: Orneklem) => {
        setOrneklem(o);
        setForm({ sapma: sapmaBelli(o) && o.deviationsFound != null ? String(o.deviationsFound) : '', kanaat: o.conclusions ?? '', degerlendirme: o.testResult ?? '' });
    };

    useEffect(() => {
        setOrneklem(null);
        if (!id) return;
        let guncel = true;
        auditApi.getSample(id).then(o => { if (guncel) doldur(o); }).catch(e => {
            if (!guncel) return;
            showToast(getUserErrorMessage(e, 'Örneklem açılamadı.'), 'error');
            onClose();
        });
        return () => { guncel = false; };
        // onClose her çizimde yenilenir; yalnızca kayıt değişince yüklenir.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);

    const kayitlar = useMemo(() => (orneklem ? secilenKayitlar(orneklem).map((k, i) => ({ ...k, '#': i + 1 } as Record<string, unknown>)) : []), [orneklem]);
    const kolonlar = useMemo(() => (kayitlar.length === 0 ? [] : ['#', ...Object.keys(kayitlar[0]).filter(k => k !== '#')].map(ad => ({
        key: ad,
        header: ad,
        sortable: true,
        render: (satir: Record<string, unknown>) => {
            const sonuc = ad === 'Kural Kontrol Sonucu' ? SONUC[satir[ad] as keyof typeof SONUC] : undefined;
            if (sonuc) return <Badge variant={sonuc.renk} size="sm">{sonuc.ad}</Badge>;
            const uzun = ad === 'Tespit Edilen Kural İhlali' || ad === 'Eksik Veri';
            return <span className={uzun ? 'block min-w-[280px] whitespace-normal text-left text-xs' : 'whitespace-nowrap'}>{hucre(satir[ad], ad)}</span>;
        },
    }))), [kayitlar]);

    const calistir = async (ad: string, hata: string, is: () => Promise<void>) => {
        setIslem(ad);
        try { await is(); } catch (e) { showToast(getUserErrorMessage(e, hata), 'error'); } finally { setIslem(''); }
    };

    const o = orneklem;
    const yontem = yontemBul(o?.method);
    const acik = Boolean(o && duzenleyebilir && !o.findingId && ORNEKLEME_ACIK_DURUMLAR.includes(o.audit?.status ?? ''));

    const sonucKaydet = () => {
        const sapma = Number(form.sapma);
        if (form.sapma === '' || !Number.isInteger(sapma) || sapma < 0) return showToast('Bulunan sapma sayısını girin.', 'error');
        if (sapma > (o as Orneklem).sampleSize) return showToast('Sapma sayısı örneklem büyüklüğünü aşamaz.', 'error');
        calistir('kaydet', 'Sonuç kaydedilemedi.', async () => {
            await auditApi.recordSampleResults((o as Orneklem).id, { deviationsFound: sapma, conclusions: form.kanaat, testResult: form.degerlendirme });
            doldur(await auditApi.getSample((o as Orneklem).id));
            showToast('Sonuç kaydedildi.', 'success');
            onChanged();
        });
    };

    const bulguOlustur = () => calistir('bulgu', 'Bulgu oluşturulamadı.', async () => {
        const bulgu = await auditApi.convertSampleToFinding((o as Orneklem).id);
        showToast('Taslak bulgu oluşturuldu.', 'success');
        onChanged();
        router.push(`/audit/findings/${bulgu.id}`);
    });

    const dogrula = (dosya: File) => calistir('dogrula', 'Seçim doğrulanamadı.', async () => {
        const r = await auditApi.verifySampleSelection((o as Orneklem).id, dosya);
        showToast(r.message, r.verified ? 'success' : 'error');
    });

    const ustSinirAsildi = o?.upperDeviationRate != null && o.errorRate != null && Number(o.upperDeviationRate) > Number(o.errorRate);

    return (
        <Modal
            isOpen={Boolean(id)}
            onClose={onClose}
            title={o?.title ?? 'Örneklem'}
            size="2xl"
            footer={
                <div className="flex flex-wrap justify-end w-full gap-2">
                    {o?.populationWorkpaperId && (
                        <>
                            <input
                                ref={dogrulamaDosyasi} type="file" accept=".xlsx,.xls,.csv" className="hidden" aria-label="Doğrulanacak evren dosyası"
                                onChange={e => { const d = e.target.files?.[0]; e.target.value = ''; if (d) dogrula(d); }}
                            />
                            {secimKaynagi(o) === 'DOSYA' && (
                                <Button variant="secondary" leftIcon={<ShieldCheck size={16} />} isLoading={islem === 'dogrula'} onClick={() => dogrulamaDosyasi.current?.click()}>Seçimi Doğrula</Button>
                            )}
                            <Button variant="secondary" leftIcon={<Download size={16} />} onClick={() => calistir('evren', 'Evren dosyası indirilemedi.', () => auditApi.downloadWorkpaper(o.populationWorkpaperId as string, `Evren - ${o.title}.xlsx`))}>Evren Dosyası</Button>
                        </>
                    )}
                    <Button variant="secondary" leftIcon={<FileSpreadsheet size={16} />} disabled={!o} isLoading={islem === 'excel'} onClick={() => calistir('excel', 'Excel oluşturulamadı.', () => orneklemExcel(o as Orneklem))}>Excel İndir</Button>
                    <Button variant="secondary" leftIcon={<FileText size={16} />} disabled={!o} isLoading={islem === 'pdf'} onClick={() => calistir('pdf', 'PDF oluşturulamadı.', () => orneklemPdf(o as Orneklem))}>PDF İndir</Button>
                    <Button variant="secondary" onClick={onClose}>Kapat</Button>
                </div>
            }
        >
            {!o ? <LoadingState message="Örneklem yükleniyor..." className="py-16" /> : (
                <div className="space-y-6">
                    <dl className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        {[
                            ['Denetim', [o.audit?.auditCode, o.audit?.title].filter(Boolean).join(' - ') || '-'],
                            ['Durum', o.status],
                            ['Yöntem', yontem?.label ?? o.method],
                            ['Evren / Örneklem', `${adet(o.populationSize)} / ${adet(o.sampleSize)}`],
                            ...(yontem?.istatistiksel ? [
                                ['Güven Düzeyi', yuzde(o.confidenceLevel)],
                                ['Tolere Edilebilir Sapma', yuzde(o.errorRate)],
                                ['Beklenen Sapma', yuzde(o.expectedErrorRate)],
                            ] : []),
                            ['Oluşturan', `${o.creatorName || 'Sistem'}, ${formatDateTime(o.created_at)}`],
                        ].map(([ad, deger]) => (
                            <div key={ad}><dt className="text-xs text-gray-500">{ad}</dt><dd className="text-sm font-semibold text-gray-900 mt-0.5">{deger}</dd></div>
                        ))}
                    </dl>
                    {o.notes && <p className="text-sm text-gray-600 border-l-2 border-gray-200 pl-3">{o.notes}</p>}

                    <section className="space-y-3">
                        <h4 className="text-sm font-bold text-gray-900">Seçilen Kayıtlar</h4>
                        <DataTable columns={kolonlar} data={kayitlar} rowKey={s => String(s['#'])} paginated itemsPerPage={10} emptyTitle="Seçilen kayıt bulunamadı" emptyDescription="Bu örneklemde kayıt listesi tutulmamış." />
                    </section>

                    <section className="space-y-4 border-t border-gray-200 pt-5">
                        <h4 className="text-sm font-bold text-gray-900">Sonuç</h4>
                        <dl className="grid grid-cols-2 md:grid-cols-4 gap-4">
                            {[
                                ['Bulunan Sapma', sapmaBelli(o) ? adet(o.deviationsFound) : 'Girilmedi', ''],
                                ['Gözlenen Sapma Oranı', yuzde(o.observedDeviationRate), ''],
                                ['Üst Sapma Sınırı', yuzde(o.upperDeviationRate), o.upperDeviationRate == null ? '' : ustSinirAsildi ? 'text-red-600' : 'text-green-600'],
                                ['Evrende En Çok', o.projectedPopulationErrors == null ? '-' : `${adet(o.projectedPopulationErrors)} sapma`, ''],
                                ['Örneklem Yeterliliği', o.sampleAdequacy ?? '-', ''],
                                ['Kanaat', kanaatAdi(o.conclusions), ''],
                            ].map(([ad, deger, renk]) => (
                                <div key={ad}><dt className="text-xs text-gray-500">{ad}</dt><dd className={`text-base font-bold mt-0.5 ${renk || 'text-gray-900'}`}>{deger}</dd></div>
                            ))}
                        </dl>
                        {o.upperDeviationRate == null && sapmaBelli(o) && (
                            <p className="text-xs text-gray-500">{yontem?.istatistiksel ? 'Yalnızca aykırı kayıtlar seçildiği ya da verisi eksik kayıt bulunduğu için evrene ilişkin oran hesaplanmadı.' : 'Bu yöntemin sonucu evrene genellenemez.'}</p>
                        )}

                        {acik ? (
                            <div className="space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <FormInput label="Bulunan Sapma Sayısı" required type="number" min="0" max={o.sampleSize} value={form.sapma} onChange={e => setForm({ ...form, sapma: e.target.value })} />
                                    <CustomSelect
                                        label="Kanaat"
                                        value={form.kanaat}
                                        onChange={v => setForm({ ...form, kanaat: v as string })}
                                        options={[...(yontem?.istatistiksel ? [{ value: '', label: 'Hesaplanan sonuca göre' }] : []), ...KANAATLER]}
                                        placeholder="Kanaat seçin"
                                    />
                                </div>
                                <FormTextarea label="Değerlendirme" value={form.degerlendirme} maxLength={4000} onChange={e => setForm({ ...form, degerlendirme: e.target.value })} placeholder="Sapmaların nedeni ve kanaatinizin gerekçesi" />
                                <div className="flex justify-end"><Button variant="primary" onClick={sonucKaydet} isLoading={islem === 'kaydet'}>Sonucu Kaydet</Button></div>
                            </div>
                        ) : o.testResult && <p className="text-sm text-gray-700 whitespace-pre-line">{o.testResult}</p>}

                        {sapmaBelli(o) && Number(o.deviationsFound) > 0 && (o.findingId ? (
                            <Button variant="secondary" leftIcon={<Eye size={16} />} onClick={() => router.push(`/audit/findings/${o.findingId}`)}>Oluşturulan Bulguyu Aç</Button>
                        ) : acik && (
                            <div className="flex flex-wrap items-center justify-between gap-3 border border-rose-200 bg-rose-50 rounded-lg p-3">
                                <p className="text-sm font-semibold text-rose-800">{adet(o.deviationsFound)} sapma var. Taslak bulgu oluşturabilirsiniz.</p>
                                <Button variant="danger" size="sm" leftIcon={<AlertCircle size={14} />} onClick={bulguOlustur} isLoading={islem === 'bulgu'}>Bulgu Oluştur</Button>
                            </div>
                        ))}
                    </section>
                </div>
            )}
        </Modal>
    );
}
