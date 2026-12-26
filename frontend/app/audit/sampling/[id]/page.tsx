'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AlertOctagon, Download, FileSpreadsheet, FileText, History, ListChecks, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import KayitPenceresi from '@/components/sampling/KayitPenceresi';
import OrneklemPdfPenceresi from '@/components/sampling/OrneklemPdfPenceresi';
import SonucPenceresi from '@/components/sampling/SonucPenceresi';
import HistoryTimeline from '@/components/shared/HistoryTimeline';
import { useToast } from '@/components/Toast';
import AkisIslemleri from '@/components/ui/AkisIslemleri';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import DataTable, { type Column } from '@/components/ui/DataTable';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import EmptyState from '@/components/ui/EmptyState';
import KayitBaglantisi from '@/components/ui/KayitBaglantisi';
import LoadingState from '@/components/ui/LoadingState';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import { useKayitBasligi } from '@/context/PageTitleContext';
import useUrlTab from '@/hooks/useUrlTab';
import { getUserErrorMessage } from '@/lib/error-utils';
import { kimNeZaman } from '@/lib/format-utils';
import { kagitApi } from '@/lib/kagit-api';
import { orneklemApi, type InceleSonucu, type OrneklemDetayi, type OrneklemIslemi, type OrneklemKaydi } from '@/lib/orneklem-api';
import { adet, hucre, INCELEME_SONUCU, kanaatAdi, onerilenSutunlar, TARAMA_SUTUNLARI, taramaSonucu, yontemAdi, yuzde } from '@/lib/sampling';
import { orneklemExcel } from '@/lib/sampling-exports';
import { YONTEMLER, type OrneklemeYontemi } from '@/lib/sampling-yontemleri';

const BASARILI: Record<OrneklemIslemi, string> = { SONUCU_KAYDET: 'Sonuç kaydedildi.', BULGU_OLUSTUR: 'Taslak bulgu oluşturuldu.', YENIDEN_AC: 'Örneklem yeniden açıldı.', SIL: 'Örneklem silindi.' };
const ACIKLAMA: Partial<Record<OrneklemIslemi, string>> = { YENIDEN_AC: 'İnceleme sonuçları kalır, kanaat silinir. Kayıtları düzeltip sonucu yeniden kaydedersiniz.', SIL: 'Seçilen kayıtlar ve inceleme sonuçları silinir.' };
type Suzgec = 'TUMU' | 'BEKLEYEN' | InceleSonucu;

export default function OrneklemDetaySayfasi() {
    const { id } = useParams<{ id: string }>();
    const router = useRouter();
    const { showToast } = useToast();
    const [o, setO] = useState<OrneklemDetayi | null>(null);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [acik, setAcik] = useState<number | null>(null);
    const [suzgec, setSuzgec] = useState<Suzgec>('TUMU');
    const [secili, setSecili] = useState<Set<string>>(new Set());
    const [pdf, setPdf] = useState(false);
    const [islem, setIslem] = useState('');
    const [sekme, setSekme] = useUrlTab(['records', 'selection', 'history'] as const, 'records');
    const dosya = useRef<HTMLInputElement>(null);
    const ayrildi = useRef(false);

    const yukle = useCallback(async () => {
        if (ayrildi.current) return;
        try {
            setO(await orneklemApi.getir(id));
        } catch (e) {
            setO(null);
            showToast(getUserErrorMessage(e, 'Örneklem okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [id, showToast]);
    useEffect(() => { yukle(); }, [yukle]);
    useKayitBasligi(o?.audit.auditCode, o?.title);

    const say = useMemo(() => {
        const n = (f: (k: OrneklemKaydi) => boolean) => o?.kayitlar.filter(f).length ?? 0;
        return { TUMU: o?.kayitlar.length ?? 0, BEKLEYEN: n(k => !k.sonuc), AYKIRI: n(k => k.sonuc === 'AYKIRI'), INCELENEMEDI: n(k => k.sonuc === 'INCELENEMEDI'), UYGUN: n(k => k.sonuc === 'UYGUN') };
    }, [o]);

    if (yukleniyor) return <LoadingState message="Örneklem yükleniyor..." />;
    if (!o) return <EmptyState icon={AlertOctagon} title="Örneklem bulunamadı" description="Kayıt yok ya da görme yetkiniz yok." />;

    const y = YONTEMLER[o.method as OrneklemeYontemi], p = o.parametreler, parasal = o.method === 'Parasal Birim';
    const calistir = async (ad: string, hata: string, is: () => Promise<unknown>) => {
        setIslem(ad);
        try { await is(); } catch (e) { showToast(getUserErrorMessage(e, hata), 'error'); } finally { setIslem(''); }
    };
    const uygula = async (i: OrneklemIslemi, not?: string) => {
        const sonuc = await orneklemApi.islem(o.id, i, not);
        if (i === 'BULGU_OLUSTUR') { ayrildi.current = true; router.push(`/audit/findings/${sonuc.id}`); }
        if (i === 'SIL') { ayrildi.current = true; router.push('/audit/sampling'); }
    };
    const taranmis = p.kaynak === 'SISTEM' && !parasal;
    const topluIsaretle = () => calistir('toplu', 'Kayıtlar işaretlenemedi.', async () => {
        const secilen = o.kayitlar.filter(k => secili.has(String(k.sira))).map(k => ({ sira: k.sira, tarama: taranmis ? taramaSonucu(k.veri) : null }));
        if (secilen.some(k => k.tarama && !k.tarama.sonuc)) return showToast('Bilgisi eksik kayıtları tek tek inceleyin.', 'error');
        setO(await orneklemApi.incele(o.id, secilen.map(({ sira, tarama }) => ({ sira, sonuc: tarama?.sonuc ?? 'UYGUN', aciklama: tarama?.aciklama || undefined }))));
        showToast(taranmis ? `${adet(secilen.length)} kaydın tarama sonucu onaylandı.` : `${adet(secilen.length)} kayıt uygun olarak işaretlendi.`, 'success');
        setSecili(new Set());
    });
    const dogrula = (d: File) => calistir('dogrula', 'Seçim doğrulanamadı.', async () => {
        const r = await orneklemApi.dogrula(o.id, d);
        showToast(r.message, r.verified ? 'success' : 'error');
    });

    const etkin: Suzgec = say[suzgec] ? suzgec : 'TUMU';
    const kayitlar = o.kayitlar.filter(k => etkin === 'TUMU' || (suzgec === 'BEKLEYEN' ? !k.sonuc : k.sonuc === suzgec));
    const sutunlar: Column<OrneklemKaydi>[] = [
        { key: 'sira', header: 'Sıra', sortable: true, align: 'center', width: '70px' },
        ...onerilenSutunlar(o, 5).filter(a => !TARAMA_SUTUNLARI.includes(a)).map(ad => ({
            key: `veri.${ad}`, header: ad, sortable: true, sortValue: (k: OrneklemKaydi) => k.veri[ad] as string | number, render: (k: OrneklemKaydi) => { const d = hucre(k.veri[ad], ad); return <span className={d.length <= 24 ? 'whitespace-nowrap' : undefined}>{d}</span>; },
        })),
        ...(taranmis ? [{ key: 'tarama', header: 'Tarama', render: (k: OrneklemKaydi) => <StatusBadge value={taramaSonucu(k.veri)?.ad ?? '-'} size="sm" /> }] : []),
        { key: 'sonuc', header: 'Sonuç', sortable: true, render: k => <StatusBadge value={k.sonuc ? INCELEME_SONUCU[k.sonuc] : 'İncelenmedi'} size="sm" /> },
        { key: 'aciklama', header: 'Açıklama', align: 'left', render: k => <span className="line-clamp-2 min-w-[160px] whitespace-normal">{k.aciklama ?? (k.sonuc ? '-' : taramaSonucu(k.veri)?.aciklama || '-')}</span> },
    ];

    return (
        <div className="kayit-karti space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1 basis-80 space-y-2">
                    <div className="flex flex-wrap items-center gap-2"><StatusBadge value={o.status} />{o.conclusions && <StatusBadge value={kanaatAdi(o.conclusions)} />}</div>
                    <p className="text-xl font-bold text-slate-900">{o.title}</p>
                    <div className="text-sm"><KayitBaglantisi href={`/audit/audits/${o.audit.id}`} kod={o.audit.auditCode} ad={o.audit.title} /></div>
                    {o.bulgu && <div className="text-sm"><KayitBaglantisi href={`/audit/findings/${o.bulgu.id}`} kod={o.bulgu.code} ad={o.bulgu.title} /></div>}
                </div>
                <AkisIslemleri<OrneklemIslemi, { islemler: OrneklemDetayi['islemler'] }>
                    kayit={o.title} oku={async () => ({ islemler: o.islemler })} surum={JSON.stringify([o.updated_at, o.incelenen, o.deviationsFound, o.islemler])} uygula={uygula} basarili={BASARILI} onDegisti={yukle} silmeAciklamasi=""
                    aciklama={i => ACIKLAMA[i]}
                    onceki={() => (
                        <>
                            <Button variant="secondary" leftIcon={<FileSpreadsheet size={16} />} isLoading={islem === 'excel'} onClick={() => calistir('excel', 'Excel oluşturulamadı.', () => orneklemExcel(o))}>Excel</Button>
                            <Button variant="secondary" leftIcon={<FileText size={16} />} onClick={() => setPdf(true)}>PDF</Button>
                        </>
                    )}
                    pencere={({ bekliyor, kapat, calistir: yap }) => <SonucPenceresi orneklem={o} bekliyor={bekliyor} kapat={kapat} calistir={yap} />}
                />
            </div>

            <Alert
                variant={o.sonuc.oneri === 'Kabul' ? 'success' : o.sonuc.oneri === 'Red' ? 'error' : 'info'} title={o.sonuc.cumle}
                description={(o.sonuc.tarama || o.testResult) && <>{o.sonuc.tarama && <p>{o.sonuc.tarama}</p>}{o.testResult && <p className="whitespace-pre-line">Müfettişin değerlendirmesi: {o.testResult}</p>}</>}
            />
            {o.sonuc.satirlar.length > 0 && (
                <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
                    {o.sonuc.satirlar.map(s => (
                        <div key={s.ad}>
                            <dt className="text-xs font-semibold text-slate-500">{s.ad}</dt>
                            <dd className="mt-0.5 text-base font-bold tabular-nums text-slate-900">{s.deger}</dd>
                            <dd className="mt-0.5 text-xs text-slate-500">{s.aciklama}</dd>
                        </div>
                    ))}
                </dl>
            )}

            <SegmentedTabs
                activeTab={sekme} onChange={s => setSekme(s as typeof sekme)}
                tabs={[{ id: 'records', label: 'Kayıtlar', icon: ListChecks, count: o.kayitlar.length }, { id: 'selection', label: 'Seçim', icon: SlidersHorizontal }, { id: 'history', label: 'Geçmiş', icon: History }]}
            />

            {sekme === 'records' && (
                <DataTable
                    columns={sutunlar} data={kayitlar} rowKey={k => String(k.sira)} paginated itemsPerPage={20} onRowClick={k => setAcik(k.sira)}
                    title={`${adet(o.incelenen)} / ${adet(o.sampleSize)} kayıt incelendi`}
                    selectable={o.incelenebilir} selectedKeys={secili} onSelectionChange={setSecili}
                    rightElement={
                        <div className="flex flex-wrap items-center justify-end gap-2">
                            {secili.size > 0 && <Button size="sm" isLoading={islem === 'toplu'} onClick={topluIsaretle}>{adet(secili.size)} {taranmis ? 'Kaydın Tarama Sonucunu Onayla' : 'Kaydı Uygun İşaretle'}</Button>}
                            <SegmentedTabs
                                activeTab={etkin} onChange={s => { setSuzgec(s as Suzgec); setSecili(new Set()); }}
                                tabs={([['TUMU', 'Tümü'], ['BEKLEYEN', 'İncelenmedi'], ['AYKIRI', 'Aykırı'], ['INCELENEMEDI', 'İncelenemedi'], ['UYGUN', 'Uygun']] as [Suzgec, string][]).filter(([s]) => s === 'TUMU' || say[s] > 0).map(([sid, label]) => ({ id: sid, label, count: say[sid] }))}
                            />
                        </div>
                    }
                    emptyTitle="Kayıt yok" emptyDescription={o.kayitlar.length ? undefined : 'Bu örneklemin kayıt listesi saklanmamış.'}
                />
            )}
            {sekme === 'selection' && (
                <div className="space-y-5">
                    {y && <p className="text-sm text-slate-700"><strong>{y.ad}.</strong> {y.nasil} {y.sonuc}</p>}
                    <DetailMetaGrid columns={4} items={[
                        { label: 'Evrendeki Kayıt', value: adet(o.populationSize) }, { label: 'Seçilen Kayıt', value: adet(o.sampleSize) },
                        ...(y?.genellenir ? [
                            { label: 'Güven Düzeyi', value: yuzde(o.confidenceLevel) }, { label: 'Kabul Sınırı', value: parasal ? `${hucre(p.tolereTutar, 'tutar')} TL` : yuzde(o.errorRate) },
                            { label: 'Beklenen', value: parasal ? `${hucre(p.beklenenTutar, 'tutar')} TL` : yuzde(o.expectedErrorRate) },
                        ] : []),
                        ...(p.siklik ? [{ label: 'Kontrol Sıklığı', value: `${p.siklik}, en az ${p.enAzKayit} kayıt` }] : []),
                        ...(o.kural ? [{ label: 'Mevzuat Kuralı', value: `${o.kural.code} ${o.kural.title}`, colSpan: 2 as const }] : []),
                        { label: 'Oluşturan', value: kimNeZaman(o.creatorName, o.created_at) }, { label: 'Seçimin Yapılışı', value: o.notes, colSpan: 2 as const },
                        ...o.testAdimlari.map(t => ({ label: 'Bağlı Test Adımı', value: `${t.procedure ?? '-'} (${t.status})`, colSpan: 2 as const })),
                    ]} />
                    {o.populationWorkpaperId && (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="text-sm text-slate-600">Seçim, saklanan dosyayla tekrarlanıp aynı kayıtların çıktığı görülebilir.</p>
                            <div className="flex gap-2">
                                <Button variant="secondary" leftIcon={<Download size={16} />} isLoading={islem === 'evren'} onClick={() => calistir('evren', 'Dosya indirilemedi.', () => kagitApi.indir(o.populationWorkpaperId as string, `Örneklem evreni: ${o.title}`))}>Dosyayı İndir</Button>
                                <Button variant="secondary" leftIcon={<ShieldCheck size={16} />} isLoading={islem === 'dogrula'} onClick={() => dosya.current?.click()}>Seçimi Doğrula</Button>
                                <input ref={dosya} type="file" accept=".xlsx,.xls,.csv" className="hidden" aria-label="Doğrulanacak dosya" onChange={e => { const d = e.target.files?.[0]; e.target.value = ''; if (d) dogrula(d); }} />
                            </div>
                        </div>
                    )}
                </div>
            )}
            {sekme === 'history' && <HistoryTimeline logs={o.gecmis} emptyMessage="Bu örneklemde henüz bir işlem yapılmamış." />}

            {acik !== null && <KayitPenceresi key={acik} orneklem={o} sira={acik} onSec={setAcik} onKaydedildi={setO} onClose={() => setAcik(null)} />}
            {pdf && <OrneklemPdfPenceresi orneklem={o} onClose={() => setPdf(false)} />}
        </div>
    );
}
