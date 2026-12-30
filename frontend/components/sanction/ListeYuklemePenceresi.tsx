'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Checkbox from '@/components/ui/Checkbox';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import { FileUpload } from '@/components/ui/FileUpload';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import StatCard from '@/components/ui/StatCard';
import { useBackgroundTasks } from '@/context/BackgroundTaskContext';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';
import { sanctionApi } from '@/lib/sanction-api';
import type { ListeRaporu, ListeYuklemeSonucu } from '@/lib/yaptirim';

const adet = (n: number) => n.toLocaleString('tr-TR');
const KAYNAKLAR = [
    { label: 'MASAK Listesi', value: 'masak.hmb.gov.tr, Malvarlığı Dondurulanlar sorgusunun Excel tablosu' },
    { label: 'BM Güvenlik Konseyi Listesi', value: 'un.org, Consolidated List, XML' },
    { label: 'OFAC Listesi', value: 'ofac.treasury.gov, SDN List, XML' },
    { label: 'Avrupa Birliği Listesi', value: 'webgate.ec.europa.eu, Consolidated Financial Sanctions List, XML 1.1' },
];

/** Dosya önce yüklü listeyle karşılaştırılır; fark görüldükten sonra yüklenir. */
export default function ListeYuklemePenceresi({ onClose, onYuklendi }: { onClose: () => void; onYuklendi: () => void }) {
    const { showToast } = useToast();
    const { runTrackedJob, getTask } = useBackgroundTasks();
    const [dosya, setDosya] = useState<File | null>(null);
    const [rapor, setRapor] = useState<ListeRaporu | null>(null);
    const [sonuc, setSonuc] = useState<ListeYuklemeSonucu | null>(null);
    const [onay, setOnay] = useState(false);
    const [inceleniyor, setInceleniyor] = useState(false);
    const [isNo, setIsNo] = useState<string | null>(null);
    const inceleme = useRef(0);
    const acik = useRef(true);
    useEffect(() => { acik.current = true; return () => { acik.current = false; }; }, []);

    const incele = async (secilen: File | null) => {
        const no = ++inceleme.current;
        setDosya(secilen);
        setRapor(null);
        setOnay(false);
        if (!secilen) return setInceleniyor(false);
        setInceleniyor(true);
        try {
            const r = await sanctionApi.checkList(secilen);
            if (no === inceleme.current) setRapor(r);
        } catch (e) {
            if (no === inceleme.current) showToast(getUserErrorMessage(e, 'Dosya incelenemedi.'), 'error');
        } finally {
            if (no === inceleme.current) setInceleniyor(false);
        }
    };

    const yukle = async () => {
        if (!dosya || !rapor) return;
        await runTrackedJob<ListeYuklemeSonucu>({
            title: `${rapor.ad} yükleme`, initialStage: 'Dosya gönderiliyor',
            execute: id => { setIsNo(id); return sanctionApi.importList(dosya, onay, id); },
            onSuccess: s => { onYuklendi(); if (acik.current) setSonuc(s); },
        });
        if (acik.current) setIsNo(null);
    };
    const is = isNo ? getTask(isNo) : undefined;

    return (
        <Modal
            isOpen onClose={onClose} title="Yaptırım Listesi Yükle" altBaslik={sonuc?.ad ?? rapor?.ad} size="xl"
            footer={sonuc ? <ModalFooter onCancel={onClose} cancelText="Kapat" /> : (
                <ModalFooter onCancel={onClose} cancelText={isNo ? 'Arka Planda Sürdür' : undefined} submitText="Listeyi Yükle" submitYetki="SANCTION:LIST_UPDATE" bekle={!!isNo} disabled={!rapor ? 'Liste dosyasını seçin.' : rapor.uyarilar.length > 0 && !onay && 'Uyarıları okuyup dosyayı kontrol ettiğinizi işaretleyin.'} onSubmit={yukle} />
            )}
        >
            {sonuc ? (
                <div className="space-y-4">
                    <Alert variant="success" title={`${adet(sonuc.kayitSayisi)} kayıt yüklendi`} description={`${adet(sonuc.eklenen)} kayıt eklendi, ${adet(sonuc.cikan)} kayıt çıktı, ${adet(sonuc.degisen)} kayıt değişti.`} />
                    {sonuc.tarama && (
                        <Alert
                            variant={sonuc.tarama.eslesmeSayisi ? 'warning' : 'info'} title={`${adet(sonuc.tarama.tarananKayitSayisi)} müşteri yeni ve değişen kayıtlarla karşılaştırıldı`}
                            description={sonuc.tarama.eslesmeSayisi ? `${adet(sonuc.tarama.eslesmeSayisi)} yeni eşleşme Tarama Sonuçları ekranında inceleme bekliyor.` : 'Yeni eşleşme bulunmadı.'}
                        />
                    )}
                </div>
            ) : (
                <div className="space-y-5">
                    <FileUpload multiple={false} onFileSelect={f => incele(f?.[0] ?? null)} accept=".xml,.json,.xlsx,.xls,.csv" maxSizeMB={100} label="Liste dosyası" required description="XML, Excel, CSV ya da JSON, en fazla 100 MB" />
                    {inceleniyor && <LoadingState message="Dosya yüklü listeyle karşılaştırılıyor..." />}
                    {is && <Alert variant="info" title={`${is.stage} (%${Math.round(is.percent)})`} description="Pencereyi kapatabilirsiniz, yükleme devam eder." />}
                    {rapor && !isNo && (
                        <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                                <StatCard olcu title="Dosyadaki Kayıt" value={adet(rapor.kayitSayisi)} subtext={rapor.yayinTarihi ? `Yayın tarihi ${formatDate(rapor.yayinTarihi)}` : undefined} />
                                <StatCard olcu title="Eklenecek" value={adet(rapor.eklenen)} />
                                <StatCard olcu title="Çıkacak" value={adet(rapor.cikan)} tone="warning" />
                                <StatCard olcu title="Değişecek" value={adet(rapor.degisen)} />
                            </div>
                            {rapor.uyarilar.length > 0 && (
                                <>
                                    <Alert variant="warning" title="Yüklemeden önce dosyayı kontrol edin" description={rapor.uyarilar.join(' ')} />
                                    <Checkbox checked={onay} onChange={setOnay} label="Dosyayı kontrol ettim, bu haliyle yüklensin" />
                                </>
                            )}
                            <Ornekler baslik="Eklenecek kayıtlardan" adlar={rapor.ornekler.eklenen} toplam={rapor.eklenen} />
                            <Ornekler baslik="Listeden çıkacak kayıtlardan" adlar={rapor.ornekler.cikan} toplam={rapor.cikan} />
                            <Ornekler baslik="Değişecek kayıtlardan" adlar={rapor.ornekler.degisen} toplam={rapor.degisen} />
                        </div>
                    )}
                    {!rapor && !inceleniyor && (
                        <div className="space-y-2">
                            <p className="text-sm font-semibold text-slate-800">Dosyaların yayımlandığı yerler</p>
                            <DetailMetaGrid items={KAYNAKLAR} columns={2} />
                        </div>
                    )}
                </div>
            )}
        </Modal>
    );
}

function Ornekler({ baslik, adlar, toplam }: { baslik: string; adlar: string[]; toplam: number }) {
    if (!adlar.length) return null;
    return (
        <div className="text-sm">
            <p className="font-semibold text-slate-800">{baslik}</p>
            <p className="mt-1 leading-6 text-slate-600">{adlar.join(', ')}{toplam > adlar.length ? ` ve ${adet(toplam - adlar.length)} kayıt daha` : ''}</p>
        </div>
    );
}
