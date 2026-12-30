'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import DataTable from '@/components/ui/DataTable';
import { FileUpload } from '@/components/ui/FileUpload';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import TruncatedText from '@/components/ui/TruncatedText';
import { useBackgroundTasks } from '@/context/BackgroundTaskContext';
import { getUserErrorMessage } from '@/lib/error-utils';
import { riskApi } from '@/lib/risk-api';
import type { DosyaRaporu, DosyaSecimi, SutunEslesmesi, VeriSeti, YuklemeSonucu } from '@/lib/risk-gosterge';

const adet = (n: number) => n.toLocaleString('tr-TR');

/** Dosya önce incelenir, sonuç görüldükten sonra yüklenir. */
export default function VeriYuklemePenceresi({ tur = 'SOZLESME', onClose, onYuklendi }: { tur?: string; onClose: () => void; onYuklendi: () => void }) {
    const { showToast } = useToast();
    const { runTrackedJob, getTask } = useBackgroundTasks();
    const [setler, setSetler] = useState<VeriSeti[]>([]);
    const [secili, setSecili] = useState(tur);
    const [dosya, setDosya] = useState<File | null>(null);
    const [rapor, setRapor] = useState<DosyaRaporu | null>(null);
    const [secim, setSecim] = useState<DosyaSecimi>({});
    const [sonuc, setSonuc] = useState<YuklemeSonucu | null>(null);
    const [inceleniyor, setInceleniyor] = useState(false);
    const [isNo, setIsNo] = useState<string | null>(null);
    const inceleme = useRef(0);
    const acik = useRef(true);
    useEffect(() => { acik.current = true; return () => { acik.current = false; }; }, []);

    useEffect(() => { riskApi.getImportSets().then(setSetler).catch(e => showToast(getUserErrorMessage(e, 'Veri kümeleri okunamadı.'), 'error')); }, [showToast]);
    const set = setler.find(s => s.tur === secili);

    /** Seçim değişince dosya yeni eşleştirmeyle baştan incelenir; hatalar ve sayılar hep son seçime göredir. */
    const incele = async (secilen: File | null, yeniSecim: DosyaSecimi = {}) => {
        const no = ++inceleme.current;
        if (secilen !== dosya) setRapor(null);
        setDosya(secilen);
        setSecim(yeniSecim);
        if (!secilen) return setInceleniyor(false);
        setInceleniyor(true);
        try {
            const r = await riskApi.checkImport(secilen, yeniSecim);
            if (no !== inceleme.current) return;
            setRapor(r);
            if (r.tur) setSecili(r.tur);
        } catch (e) {
            if (no === inceleme.current) showToast(getUserErrorMessage(e, 'Dosya incelenemedi.'), 'error');
        } finally {
            if (no === inceleme.current) setInceleniyor(false);
        }
    };

    const yukle = async () => {
        if (!dosya) return;
        await runTrackedJob<YuklemeSonucu>({
            title: `Veri yükleme: ${dosya.name}`, initialStage: 'Dosya gönderiliyor',
            execute: id => { setIsNo(id); return riskApi.runImport(dosya, secim, id); },
            onSuccess: s => { onYuklendi(); if (acik.current) setSonuc(s); },
        });
        if (acik.current) setIsNo(null);
    };
    const sutunSec = (baslik: string, alan: string) => incele(dosya, { tur: rapor?.tur ?? undefined, sutunlar: { ...secim.sutunlar, [baslik]: alan } });
    const onayBekleyen = rapor?.sutunlar.filter(s => s.nasil === 'ONERI') ?? [];
    const onerileriOnayla = () => incele(dosya, { tur: rapor?.tur ?? undefined, sutunlar: { ...secim.sutunlar, ...Object.fromEntries(onayBekleyen.map(s => [s.baslik, s.alan!])) } });
    const eksik = !rapor ? 'Yüklenecek dosyayı seçin.' : onayBekleyen.length > 0 ? 'Sistemin önerdiği sütun eşleştirmelerini onaylayın.' : !rapor.tur ? 'Dosyanın türünü seçin.' : rapor.eksikSutunlar.length > 0 ? `Şu sütunları eşleştirin: ${rapor.eksikSutunlar.join(', ')}` : !rapor.yuklenebilir && 'Dosyada yüklenebilecek satır yok.';
    const is = isNo ? getTask(isNo) : undefined;

    return (
        <Modal sabitYukseklik
            isOpen onClose={onClose} title="Dosyadan Veri Yükle" altBaslik={sonuc?.ad ?? rapor?.ad} size="xl" isBusy={false}
            footer={sonuc ? <ModalFooter onCancel={onClose} cancelText="Kapat" /> : (
                <ModalFooter onCancel={onClose} cancelText={isNo ? 'Arka Planda Sürdür' : undefined} submitText={rapor?.yuklenebilir ? `${adet(rapor.kabul)} Kaydı Yükle` : 'Yükle'} submitYetki="RISK:DATA_UPLOAD" bekle={!!isNo || inceleniyor} disabled={eksik} onSubmit={yukle} />
            )}
        >
            {sonuc ? (
                <div className="space-y-4">
                    <Alert variant="success" title={sonuc.ileti} description="Göstergeler ve limit uyarıları yeni verilere göre güncellendi." />
                    {sonuc.tarama && (
                        <Alert
                            variant={sonuc.tarama.eslesme ? 'warning' : 'info'} title="Yaptırım taraması yapıldı"
                            description={`${adet(sonuc.tarama.musteri)} müşteri tarandı, ${sonuc.tarama.eslesme ? `${adet(sonuc.tarama.eslesme)} eşleşme MASAK Uyum ekibine iletildi` : 'eşleşme bulunmadı'}.`}
                        />
                    )}
                    {sonuc.uyarilar.map(u => <Alert key={u} variant="warning" title={u} />)}
                    {sonuc.hatalar.length > 0 && <HataTablosu rapor={sonuc} />}
                </div>
            ) : (
                <div className="space-y-5">
                    <FileUpload multiple={false} onFileSelect={f => incele(f?.[0] ?? null)} accept=".xlsx,.xls,.csv" maxSizeMB={50} label="Yüklenecek dosya" required description="Excel ya da CSV, en fazla 50 MB." />
                    {inceleniyor && !rapor && <LoadingState message="Dosya inceleniyor..." />}
                    {is && <Alert variant="info" title={`${is.stage} (%${Math.round(is.percent)})`} description="Pencereyi kapatabilirsiniz, yükleme devam eder." />}
                    {rapor && !isNo && <Inceleme rapor={rapor} setler={setler} mesgul={inceleniyor} onTur={t => incele(dosya, { tur: t })} onSutun={sutunSec} onOnayla={onerileriOnayla} />}

                    {!rapor && !inceleniyor && setler.length > 0 && (
                        <div className="space-y-3">
                            <SegmentedTabs tabs={setler.map(s => ({ id: s.tur, label: s.ad }))} activeTab={secili} onChange={setSecili} />
                            <div className="flex items-start justify-between gap-4">
                                <p className="text-sm text-slate-600">{set?.aciklama} Dosyanın türü sütun adlarından anlaşılır.</p>
                                <Button variant="secondary" size="sm" className="shrink-0" leftIcon={<Download size={14} />} onClick={() => riskApi.downloadTemplate(secili).catch(e => showToast(getUserErrorMessage(e, 'Şablon indirilemedi.'), 'error'))}>Şablonu İndir</Button>
                            </div>
                            {set && (
                                <DataTable
                                    data={set.sutunlar} rowKey="ad"
                                    columns={[
                                        { key: 'ad', header: 'Sütun', sortable: false, align: 'left', render: s => <span className="flex min-w-[240px] flex-wrap items-center gap-2 text-sm font-medium text-slate-800">{s.ad}{s.zorunlu && <Badge size="sm" variant="info">Zorunlu</Badge>}</span> },
                                        { key: 'aciklama', header: 'Açıklama', sortable: false, grow: true, align: 'left', render: s => (s.aciklama ? <span className="whitespace-normal text-sm text-slate-600">{s.aciklama}</span> : '-') },
                                    ]}
                                />
                            )}
                        </div>
                    )}
                </div>
            )}
        </Modal>
    );
}

interface IncelemeProps { rapor: DosyaRaporu; setler: VeriSeti[]; mesgul: boolean; onTur: (tur: string) => void; onSutun: (baslik: string, alan: string) => void; onOnayla: () => void }

function Inceleme({ rapor, setler, mesgul, onTur, onSutun, onOnayla }: IncelemeProps) {
    const set = setler.find(s => s.tur === rapor.tur);
    if (!set) {
        return (
            <div className="space-y-4">
                <Alert variant="warning" title="Dosyanın türü sütun adlarından anlaşılamadı" description="Türü seçin, ardından sütunları tek tek eşleştirin." />
                <SegmentedTabs tabs={setler.map(s => ({ id: s.tur, label: s.ad }))} activeTab="" onChange={onTur} />
            </div>
        );
    }
    const onay = rapor.sutunlar.filter(s => s.nasil === 'ONERI');
    const eksik = rapor.eksikSutunlar;
    return (
        <div className="space-y-4">
            {eksik.length > 0 ? (
                <Alert variant="error" title="Zorunlu sütunlar bulunamadı" description={`${eksik.join(', ')}. Dosyada başka adla geçiyorsa aşağıdaki tablodan eşleştirin.`} />
            ) : (
                <Alert
                    variant={!rapor.yuklenebilir ? 'error' : rapor.ret ? 'warning' : 'success'} title={`${adet(rapor.toplam)} satırdan ${adet(rapor.kabul)} tanesi yüklenebilir`}
                    description={rapor.ret ? `${adet(rapor.ret)} satır aşağıdaki nedenlerle yüklenmeyecek. Dosyayı düzeltip yeniden seçebilir ya da uygun satırları yükleyebilirsiniz.` : 'Dosyada hata bulunmadı.'}
                />
            )}
            {onay.length > 0 && (
                <Alert variant="warning" title={`${onay.length} sütun onayınızı bekliyor`} description="Adları tanınan sütunlara benziyor. Doğruysa onaylayın, değilse tablodan değiştirin."
                    action={<Button size="sm" variant="secondary" isLoading={mesgul} onClick={onOnayla}>Önerileri Onayla</Button>}
                />
            )}
            <SutunTablosu rapor={rapor} set={set} mesgul={mesgul} onSutun={onSutun} />
            {rapor.hatalar.length > 0 && <HataTablosu rapor={rapor} />}
        </div>
    );
}

const ESLESME: Record<NonNullable<SutunEslesmesi['nasil']>, { ad: string; anlam: 'success' | 'info' | 'warning' }> = {
    KESIN: { ad: 'Tanındı', anlam: 'success' }, KAYITLI: { ad: 'Önceki seçiminiz', anlam: 'info' }, SECILEN: { ad: 'Seçtiniz', anlam: 'info' }, ONERI: { ad: 'Onay bekliyor', anlam: 'warning' },
};
const ONCELIK = (s: SutunEslesmesi) => (s.nasil === 'ONERI' ? 0 : s.alan ? 2 : 1);

function SutunTablosu({ rapor, set, mesgul, onSutun }: { rapor: DosyaRaporu; set: VeriSeti; mesgul: boolean; onSutun: (baslik: string, alan: string) => void }) {
    const bagli = new Map(rapor.sutunlar.filter(s => s.alan).map(s => [s.alan!, s.baslik]));
    return (
        <DataTable
            title="Sütun Eşleştirmesi" description="Yaptığınız seçimler hatırlanır, aynı ad bir sonraki dosyada sorulmaz."
            data={[...rapor.sutunlar].sort((a, b) => ONCELIK(a) - ONCELIK(b))} rowKey="baslik" paginated itemsPerPage={10} itemUnit="sütun"
            columns={[
                { key: 'baslik', header: 'Dosyadaki Sütun', sortable: false, width: '210px', align: 'left', render: s => <span className="whitespace-normal text-sm font-medium text-slate-800">{s.baslik}</span> },
                { key: 'ornek', header: 'Örnek Değer', sortable: false, width: '170px', align: 'left', render: s => <TruncatedText text={s.ornek || '-'} className="text-sm text-slate-600" /> },
                {
                    key: 'alan', header: 'Sistemdeki Karşılığı', sortable: false, grow: true, align: 'left', render: s => (
                        <CustomSelect
                            value={s.alan ?? ''} size="sm" bekle={mesgul} onChange={v => onSutun(s.baslik, String(v))}
                            options={[{ value: '', label: 'Okunmayacak' }, ...set.sutunlar.map(k => {
                                const dolu = bagli.get(k.alan);
                                return { value: k.alan, label: k.zorunlu ? `${k.ad} *` : k.ad, disabled: !!dolu && dolu !== s.baslik && `"${dolu}" sütununa bağlı` };
                            })]}
                        />
                    ),
                },
                { key: 'nasil', header: 'Durum', sortable: false, width: '150px', align: 'center', render: s => { const d = s.alan && s.nasil ? ESLESME[s.nasil] : { ad: 'Okunmayacak', anlam: 'gray' as const }; return <Badge size="sm" variant={d.anlam}>{d.ad}</Badge>; } },
            ]}
        />
    );
}

function HataTablosu({ rapor }: { rapor: DosyaRaporu }) {
    return (
        <DataTable
            title="Yüklenmeyen Satırlar" description={rapor.ret > rapor.hatalar.length ? `İlk ${adet(rapor.hatalar.length)} satır gösteriliyor.` : undefined}
            data={rapor.hatalar} rowKey={h => String(h.satir)} paginated itemsPerPage={10} itemUnit="satır"
            columns={[
                { key: 'satir', header: 'Satır', width: '90px', align: 'center', render: h => <span className="tabular-nums text-sm font-medium text-slate-700">{h.satir}</span> },
                { key: 'neden', header: 'Neden', sortable: false, grow: true, align: 'left', render: h => <span className="whitespace-normal text-sm text-slate-700">{h.neden}</span> },
            ]}
        />
    );
}
