'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import { FileUpload } from '@/components/ui/FileUpload';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import { useBackgroundTasks } from '@/context/BackgroundTaskContext';
import { getUserErrorMessage } from '@/lib/error-utils';
import { riskApi } from '@/lib/risk-api';
import type { DosyaRaporu, VeriSeti, YuklemeSonucu } from '@/lib/risk-gosterge';

const adet = (n: number) => n.toLocaleString('tr-TR');

/** Dosya önce incelenir, sonuç görüldükten sonra yüklenir. */
export default function VeriYuklemePenceresi({ tur = 'SOZLESME', onClose, onYuklendi }: { tur?: string; onClose: () => void; onYuklendi: () => void }) {
    const { showToast } = useToast();
    const { runTrackedJob, getTask } = useBackgroundTasks();
    const [setler, setSetler] = useState<VeriSeti[]>([]);
    const [secili, setSecili] = useState(tur);
    const [dosya, setDosya] = useState<File | null>(null);
    const [rapor, setRapor] = useState<DosyaRaporu | null>(null);
    const [sonuc, setSonuc] = useState<YuklemeSonucu | null>(null);
    const [inceleniyor, setInceleniyor] = useState(false);
    const [isNo, setIsNo] = useState<string | null>(null);
    const inceleme = useRef(0);
    const acik = useRef(true);
    useEffect(() => { acik.current = true; return () => { acik.current = false; }; }, []);

    useEffect(() => { riskApi.getImportSets().then(setSetler).catch(e => showToast(getUserErrorMessage(e, 'Veri kümeleri okunamadı.'), 'error')); }, [showToast]);
    const set = setler.find(s => s.tur === secili);

    const incele = async (secilen: File | null) => {
        const no = ++inceleme.current;
        setDosya(secilen);
        setRapor(null);
        if (!secilen) return setInceleniyor(false);
        setInceleniyor(true);
        try {
            const r = await riskApi.checkImport(secilen);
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
            execute: id => { setIsNo(id); return riskApi.runImport(dosya, id); },
            onSuccess: s => { onYuklendi(); if (acik.current) setSonuc(s); },
        });
        if (acik.current) setIsNo(null);
    };
    const is = isNo ? getTask(isNo) : undefined;

    return (
        <Modal
            isOpen onClose={onClose} title="Dosyadan Veri Yükle" altBaslik={sonuc?.ad ?? rapor?.ad} size="xl" isBusy={false}
            footer={sonuc ? <ModalFooter onCancel={onClose} cancelText="Kapat" /> : (
                <ModalFooter onCancel={onClose} cancelText={isNo ? 'Arka Planda Sürdür' : undefined} submitText={rapor?.yuklenebilir ? `${adet(rapor.kabul)} Kaydı Yükle` : 'Yükle'} submitYetki="RISK:DATA_UPLOAD" loading={!!isNo} disabled={!rapor?.yuklenebilir || inceleniyor} onSubmit={yukle} />
            )}
        >
            {sonuc ? (
                <div className="space-y-4">
                    <Alert variant="success" title={sonuc.ileti} description="Göstergeler ve limit uyarıları yeni verilere göre güncellendi." />
                    {sonuc.tarama && (
                        <Alert
                            variant={sonuc.tarama.eslesme || sonuc.tarama.supheliIslem ? 'warning' : 'info'} title="Uyum taraması yapıldı"
                            description={`${adet(sonuc.tarama.musteri)} müşteri tarandı; ${adet(sonuc.tarama.eslesme)} yaptırım listesi eşleşmesi ve ${adet(sonuc.tarama.supheliIslem)} yeni şüpheli işlem kaydı bulundu.${sonuc.tarama.eslesme || sonuc.tarama.supheliIslem ? ' Kayıtlar MASAK Uyum ekibine iletildi.' : ''}`}
                        />
                    )}
                    {sonuc.uyarilar.map(u => <Alert key={u} variant="warning" title={u} />)}
                    {sonuc.hatalar.length > 0 && <HataTablosu rapor={sonuc} />}
                </div>
            ) : (
                <div className="space-y-5">
                    <FileUpload onFileSelect={f => incele(f?.[0] ?? null)} accept=".xlsx,.xls,.csv" maxSizeMB={50} label="Yüklenecek dosya" description="Excel ya da CSV, en fazla 50 MB. İlk çalışma sayfası okunur." />
                    {inceleniyor && <LoadingState message="Dosya inceleniyor..." />}
                    {is && <Alert variant="info" title={`${is.stage} (%${Math.round(is.percent)})`} description="Pencereyi kapatabilirsiniz; yükleme arka planda sürer." />}
                    {rapor && !isNo && <Inceleme rapor={rapor} />}

                    {!rapor && !inceleniyor && setler.length > 0 && (
                        <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <SegmentedTabs tabs={setler.map(s => ({ id: s.tur, label: s.ad }))} activeTab={secili} onChange={setSecili} />
                                <Button variant="secondary" size="sm" leftIcon={<Download size={14} />} onClick={() => riskApi.downloadTemplate(secili).catch(e => showToast(getUserErrorMessage(e, 'Şablon indirilemedi.'), 'error'))}>Şablonu İndir</Button>
                            </div>
                            {set && (
                                <>
                                    <p className="text-sm text-slate-600">{set.aciklama} Dosyanın türü sütun adlarından anlaşılır.</p>
                                    <DataTable
                                        data={set.sutunlar} rowKey="ad"
                                        columns={[
                                            { key: 'ad', header: 'Sütun', sortable: false, width: '260px', align: 'left', render: s => <span className="text-sm font-medium text-slate-800">{s.ad}</span> },
                                            { key: 'zorunlu', header: 'Zorunlu', sortable: false, width: '110px', align: 'center', render: s => (s.zorunlu ? <Badge size="sm" variant="primary">Zorunlu</Badge> : <span className="text-slate-400">-</span>) },
                                            { key: 'aciklama', header: 'Açıklama', sortable: false, grow: true, align: 'left', render: s => <span className="whitespace-normal text-sm text-slate-600">{s.aciklama}</span> },
                                        ]}
                                    />
                                </>
                            )}
                        </div>
                    )}
                </div>
            )}
        </Modal>
    );
}

function Inceleme({ rapor }: { rapor: DosyaRaporu }) {
    if (!rapor.tur) return <Alert variant="error" title="Dosyanın türü anlaşılamadı" description="Sütun adları şablonlardan hiçbiriyle uyuşmuyor. Şablonu indirip sütun adlarını ona göre düzenleyin." />;
    return (
        <div className="space-y-4">
            <Alert
                variant={!rapor.yuklenebilir ? 'error' : rapor.ret ? 'warning' : 'success'}
                title={rapor.eksikSutunlar.length ? 'Dosyada zorunlu sütunlar eksik' : `${adet(rapor.toplam)} satırdan ${adet(rapor.kabul)} tanesi yüklenebilir`}
                description={rapor.eksikSutunlar.length ? `Eksik sütunlar: ${rapor.eksikSutunlar.join(', ')}.` : rapor.ret ? `${adet(rapor.ret)} satır aşağıdaki nedenlerle yüklenmeyecek. Dosyayı düzeltip yeniden seçebilir ya da uygun satırları yükleyebilirsiniz.` : 'Dosyada hata bulunmadı.'}
            />
            {rapor.kullanilmayanSutunlar.length > 0 && <Alert size="sm" variant="info" title="Tanınmayan sütunlar okunmayacak" description={rapor.kullanilmayanSutunlar.join(', ')} />}
            {rapor.hatalar.length > 0 && <HataTablosu rapor={rapor} />}
        </div>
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
