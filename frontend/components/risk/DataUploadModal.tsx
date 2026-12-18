'use client';
import FormInput from '@/components/ui/FormInput';
import { FileUpload } from '@/components/ui/FileUpload';

import React, { useEffect, useRef, useState } from 'react';
import { Upload, AlertTriangle, CheckCircle, Download, Clock } from 'lucide-react';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import Badge from '@/components/ui/Badge';
import { API_BASE_URL } from '@/lib/config';
import { useToast } from '@/components/Toast';
import { useBackgroundTasks } from '@/context/BackgroundTaskContext';
import { getUserErrorMessage } from '@/lib/error-utils';
import { downloadBalanceSheetTemplate, downloadContractPortfolioTemplate, downloadWeeklyLyoTemplate } from '@/lib/risk-templates';

interface DataQualityReport {
    dataset_type?: 'SOZLESME' | 'LIKIDITE' | 'BILANCO';
    toplam_satir: number;
    kabul_edilen: number;
    reddedilen: number;
    hatalar: string[];
    uyarilar: string[];
    eksik_bagimliliklar: string[];
    is_valid: boolean;
}

interface DataUploadModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

function formatRemaining(sec: number): string {
    const safe = Math.max(1, Math.round(sec));
    if (safe < 60) return `~${safe} sn`;
    const mins = Math.floor(safe / 60);
    const rem = safe % 60;
    return rem > 0 ? `~${mins} dk ${rem} sn` : `~${mins} dk`;
}

export default function DataUploadModal({ isOpen, onClose, onSuccess }: DataUploadModalProps) {
    const { showToast } = useToast();
    const { runTrackedJob, getTask } = useBackgroundTasks();
    const [file, setFile] = useState<File | null>(null);
    const [analyzing, setAnalyzing] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [activeJobId, setActiveJobId] = useState<string | null>(null);
    const [report, setReport] = useState<DataQualityReport | null>(null);
    const isOpenRef = useRef(isOpen);

    useEffect(() => {
        isOpenRef.current = isOpen;
    }, [isOpen]);

    const loading = analyzing || submitting;
    const activeTask = activeJobId ? getTask(activeJobId) : undefined;

    if (!isOpen) return null;

    const handleAnalyze = async () => {
        if (!file || loading) return;

        setAnalyzing(true);
        const formData = new FormData();
        formData.append('file', file);

        try {
            const token = typeof window !== 'undefined' ? (localStorage.getItem('access_token') || localStorage.getItem('token')) : null;
            // confirm=false ile sadece ön inceleme (pre-flight) yapıyoruz
            const response = await fetch(`${API_BASE_URL}/risk/upload-excel`, {
                method: 'POST',
                headers: token ? { Authorization: `Bearer ${token}` } : {},
                body: formData,
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) {
                showToast(result.message || result.mesaj || `Analiz başarısız (HTTP ${response.status})`, 'error');
                return;
            }
            
            if (result.report) {
                setReport(result.report);
            } else {
                showToast(result.mesaj || result.message || 'Analiz sırasında hata oluştu.', 'error');
            }
        } catch (error) {
            console.error(error);
            showToast(getUserErrorMessage(error, 'Sunucuya bağlanırken hata oluştu.'), 'error');
        } finally {
            setAnalyzing(false);
        }
    };

    const handleMoveToBackground = () => {
        showToast('Veri yükleme arka planda devam ediyor. Sağ alt köşeden canlı takip edebilirsiniz.', 'info');
        onClose();
    };

    const handleConfirmUpload = async () => {
        if (!file || loading) return;

        setSubmitting(true);
        await runTrackedJob({
            title: `Veri Yükleme (${file.name})`,
            initialStage: 'Dosya sunucuya aktarılıyor...',
            suppressAutoToast: false,
            execute: (jobId, helpers) => {
                setActiveJobId(jobId);
                return new Promise<any>((resolve, reject) => {
                    const token = typeof window !== 'undefined' ? (localStorage.getItem('access_token') || localStorage.getItem('token')) : null;
                    const formData = new FormData();
                    formData.append('file', file);

                    const xhr = new XMLHttpRequest();
                    xhr.open('POST', `${API_BASE_URL}/risk/upload-excel?confirm=true&jobId=${encodeURIComponent(jobId)}`);
                    if (token) {
                        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
                    }

                    xhr.upload.onprogress = (evt) => {
                        if (evt.lengthComputable && evt.total > 0) {
                            const ratio = evt.loaded / evt.total;
                            const pct = Math.max(2, Math.min(10, Math.round(ratio * 10)));
                            helpers.setLocalProgress({
                                percent: pct,
                                stage: ratio >= 1 ? 'Dosya aktarıldı, kayıtlar işleniyor...' : `Dosya sunucuya aktarılıyor (%${Math.round(ratio * 100)})...`,
                            });
                        }
                    };

                    xhr.onload = () => {
                        let parsed: any = {};
                        try {
                            parsed = JSON.parse(xhr.responseText || '{}');
                        } catch {
                            parsed = {};
                        }
                        if (xhr.status < 200 || xhr.status >= 300) {
                            reject(new Error(parsed.message || parsed.mesaj || `Yükleme başarısız (HTTP ${xhr.status})`));
                            return;
                        }
                        if (!parsed.basari) {
                            reject(new Error(parsed.mesaj || parsed.message || 'Veri yükleme tamamlanamadı.'));
                            return;
                        }
                        resolve(parsed);
                    };

                    xhr.onerror = () => {
                        reject(new Error('Sunucuya bağlanırken ağ hatası oluştu.'));
                    };

                    xhr.send(formData);
                });
            },
            onSuccess: (result) => {
                showToast(result.mesaj || 'Veri seti başarıyla yüklendi.', 'success');
                if (result.complianceSummary && result.complianceSummary.screenedCustomers > 0) {
                    const cs = result.complianceSummary;
                    showToast(
                        `Otomatik Uyum Taraması: ${cs.screenedCustomers} müşteri tarandı, ${cs.sanctionMatches} yaptırım eşleşmesi, ${cs.masakNewCases} yeni MASAK ŞİB vakası.`,
                        cs.sanctionMatches > 0 || cs.masakNewCases > 0 ? 'warning' : 'info'
                    );
                }
                onSuccess();
                if (isOpenRef.current) {
                    onClose();
                }
            },
            onError: () => {
                // Hata bildirimi BackgroundTaskContext tarafından gösterilir
            },
        });
        setSubmitting(false);
    };

    const modalTitle = (
        <span className="flex items-center gap-3 font-normal">
            <span className="p-2 bg-indigo-100 text-indigo-600 rounded-lg shrink-0 flex items-center justify-center">
                <DatabaseUploadIcon className="w-5 h-5" />
            </span>
            <span className="flex flex-col text-left">
                <span className="text-lg font-bold text-gray-900 block leading-tight">Veri Entegrasyonu</span>
                <span className="text-xs text-gray-500 font-medium block mt-0.5">Excel / CSV Veri Yükleme</span>
            </span>
        </span>
    );

    const modalFooter = (
        <ModalFooter
            onCancel={onClose}
            hideCancel={submitting}
            extraLeft={
                report ? (
                    <Button variant="secondary" onClick={() => setReport(null)} disabled={loading}>
                        Yeniden Dosya Seç
                    </Button>
                ) : (
                    <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" size="sm" leftIcon={<Download size={14} />} onClick={downloadContractPortfolioTemplate}>
                            Sözleşme Şablonu (.xlsx)
                        </Button>
                        <Button variant="secondary" size="sm" leftIcon={<Download size={14} />} onClick={downloadWeeklyLyoTemplate}>
                            Haftalık LYO Şablonu (.xlsx)
                        </Button>
                        <Button variant="secondary" size="sm" leftIcon={<Download size={14} />} onClick={downloadBalanceSheetTemplate}>
                            Bilanço Şablonu (.xlsx)
                        </Button>
                    </div>
                )
            }
            submitText={!report ? (analyzing ? 'Analiz Ediliyor...' : 'Veri Kalitesini İncele') : report.is_valid ? (submitting ? `Yükleniyor (%${activeTask?.percent ?? 5})...` : 'Veriyi Sisteme Yükle') : undefined}
            onSubmit={!report ? handleAnalyze : report.is_valid ? handleConfirmUpload : undefined}
            disabled={(!report && (!file || loading)) || (!!report && loading)}
            loading={loading}
            extraRight={
                submitting ? (
                    <Button type="button" variant="secondary" onClick={handleMoveToBackground}>
                        Arka Plana Al
                    </Button>
                ) : undefined
            }
        />
    );

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={modalTitle}
            footer={modalFooter}
            size="lg"
            isBusy={loading}
            allowBackgroundDismiss={submitting}
            onBackgroundDismiss={() => showToast('Veri yükleme arka planda devam ediyor. Sağ alt köşeden canlı takip edebilirsiniz.', 'info')}
        >
            {!report ? (
                <div className="space-y-6">
                    <FileUpload
                        multiple={false}
                        accept=".xlsx,.xls,.csv"
                        maxSizeMB={50}
                        label="Excel Dosyası Seçin"
                        description="Sütunlar otomatik olarak eşleştirilir (.xlsx, .xls, .csv)"
                        onFileSelect={(files) => {
                            if (files && files[0]) {
                                setFile(files[0]);
                            } else {
                                setFile(null);
                            }
                        }}
                    />

                    <div className="bg-blue-50 border border-blue-100 rounded-lg p-4 flex items-start gap-3">
                        <AlertTriangle className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                        <div className="text-sm text-blue-800">
                            <p className="font-semibold mb-1">Ön İnceleme (Pre-Flight Check) Devrede</p>
                            <p>Yüklediğiniz dosya doğrudan veritabanına yazılmaz. Önce sistem tarafından analiz edilir, eksik sütunlar (Gecikme Günü, Sözleşme Tutarı, LYO Pozisyonu vb.) veya tip uyuşmazlıkları tespit edilip size "Veri Kalite Raporu" sunulur.</p>
                        </div>
                    </div>

                    {/* Şablon Kılavuzu */}
                    <div className="border border-gray-150 rounded-xl p-4 bg-gray-50/50">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                            <h4 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                                TFŞ Excel Sütun & Ölçüm Rehberi
                            </h4>
                            <span className="text-[11px] text-slate-500">Sol alt butonlardan hazır Excel şablonu indirebilirsiniz</span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                            <div className="bg-white p-3 rounded-lg border border-gray-100 shadow-sm">
                                <div className="font-bold text-slate-900 mb-1 flex items-center gap-1 text-[11px]">
                                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                                    NPL, DPD & Yoğunlaşma Analizi için:
                                </div>
                                <p className="text-slate-500 mb-2 text-[10px]">Sözleşme portföyü dosyanızda aşağıdaki sütunlar olmalıdır:</p>
                                <div className="space-y-1.5">
                                    <div className="flex justify-between border-b border-gray-50 pb-1">
                                        <code className="tabular-nums text-indigo-600 font-bold">ad_soyad</code>
                                        <span className="text-slate-400">Müşteri Adı Soyadı</span>
                                    </div>
                                    <div className="flex justify-between border-b border-gray-50 pb-1">
                                        <code className="tabular-nums text-indigo-600 font-bold">sozlesme_no</code>
                                        <span className="text-slate-400">Sözleşme Numarası</span>
                                    </div>
                                    <div className="flex justify-between border-b border-gray-50 pb-1">
                                        <code className="tabular-nums text-indigo-600 font-bold">sozlesme_tutari</code>
                                        <span className="text-slate-400">Sözleşme Büyüklüğü (TL)</span>
                                    </div>
                                    <div className="flex justify-between border-b border-gray-50 pb-1">
                                        <code className="tabular-nums text-indigo-600 font-bold">vade</code>
                                        <span className="text-slate-400">Tasarruf/Finansman Vadesi (Ay)</span>
                                    </div>
                                    <div className="flex justify-between border-b border-gray-50 pb-1">
                                        <code className="tabular-nums text-indigo-600 font-bold">gecikme_gunu</code>
                                        <span className="text-slate-400">Gecikme Günü (DPD)</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <code className="tabular-nums text-indigo-600 font-bold">segment, bolge, sube</code>
                                        <span className="text-slate-400">Müşteri Türü & Şube</span>
                                    </div>
                                </div>
                            </div>

                            <div className="bg-white p-3 rounded-lg border border-gray-100 shadow-sm">
                                <div className="font-bold text-slate-900 mb-1 flex items-center gap-1 text-[11px]">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                    Haftalık LYO (Likidite Yeterlilik) Analizi için:
                                </div>
                                <p className="text-slate-500 mb-2 text-[10px]">RG 33091 Tebliğine uygun günlük pozisyon verileri için:</p>
                                <div className="space-y-1.5">
                                    <div className="flex justify-between border-b border-gray-50 pb-1">
                                        <code className="tabular-nums text-emerald-600 font-bold">tarih</code>
                                        <span className="text-slate-400">Pozisyon Tarihi (YYYY-AA-GG)</span>
                                    </div>
                                    <div className="flex justify-between border-b border-gray-50 pb-1">
                                        <code className="tabular-nums text-emerald-600 font-bold">nakit</code>
                                        <span className="text-slate-400">Kasa & Katılım Hesapları (TL)</span>
                                    </div>
                                    <div className="flex justify-between border-b border-gray-50 pb-1">
                                        <code className="tabular-nums text-emerald-600 font-bold">likit_varlik</code>
                                        <span className="text-slate-400">Likit Varlık & Org. Ücreti / Taksit Tahsilatı</span>
                                    </div>
                                    <div className="flex justify-between border-b border-gray-50 pb-1">
                                        <code className="tabular-nums text-emerald-600 font-bold">teslimat_yukumlulugu_30gun</code>
                                        <span className="text-slate-400">30 Günlük Tahsisat / Teslimatlar</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <code className="tabular-nums text-emerald-600 font-bold">kisa_vadeli_yukumluluk</code>
                                        <span className="text-slate-400">Ayrılma İadeleri & Kısa Vadeli Borç</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="space-y-6">
                    <div className={`p-4 border rounded-xl flex items-start gap-4 ${report.is_valid ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
                        <div className={`p-2 rounded-full ${report.is_valid ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>
                            {report.is_valid ? <CheckCircle className="w-6 h-6" /> : <AlertTriangle className="w-6 h-6" />}
                        </div>
                        <div className="flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <h3 className={`text-lg font-bold ${report.is_valid ? 'text-green-800' : 'text-red-800'}`}>
                                    {report.is_valid ? 'Veri Seti Onaylandı' : 'Kritik Kalite Hataları Tespit Edildi'}
                                </h3>
                                <Badge variant={report.dataset_type === 'LIKIDITE' ? 'success' : report.dataset_type === 'BILANCO' ? 'warning' : 'info'} size="sm">
                                    {report.dataset_type === 'LIKIDITE'
                                        ? 'Haftalık LYO Likidite Pozisyonu'
                                        : report.dataset_type === 'BILANCO'
                                            ? 'TFŞ Bilanço & Öz Kaynak'
                                            : 'Sözleşme Portföyü'}
                                </Badge>
                            </div>
                            <p className={`text-sm mt-1 ${report.is_valid ? 'text-green-700' : 'text-red-700'}`}>
                                Toplam {report.toplam_satir} satır okundu. {report.kabul_edilen} satır sağlıklı, {report.reddedilen} satır reddedildi.
                            </p>
                        </div>
                    </div>

                    {submitting && activeTask && (
                        <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                                    <Clock size={14} className="text-primary shrink-0" />
                                    <span>Canlı Yükleme Durumu</span>
                                </div>
                                <span className="text-xs font-bold text-primary tabular-nums">
                                    %{activeTask.percent}
                                </span>
                            </div>
                            <p className="text-xs text-slate-600">{activeTask.stage}</p>
                            <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                                <div
                                    className="h-full bg-primary rounded-full transition-all duration-300"
                                    style={{ width: `${Math.max(4, Math.min(100, activeTask.percent))}%` }}
                                />
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                                <span>
                                    {typeof activeTask.totalItems === 'number' && activeTask.totalItems > 0
                                        ? `${(activeTask.processedItems || 0).toLocaleString('tr-TR')} / ${activeTask.totalItems.toLocaleString('tr-TR')} kayıt`
                                        : 'Hazırlanıyor...'}
                                </span>
                                <span>
                                    {activeTask.etaSeconds !== null
                                        ? `Tahmini kalan: ${formatRemaining(activeTask.etaSeconds)}`
                                        : 'Kalan süre hesaplanıyor...'}
                                </span>
                            </div>
                        </div>
                    )}

                    {report.eksik_bagimliliklar.length > 0 && (
                        <div>
                            <h4 className="text-sm font-bold text-gray-900 mb-2">Eksik Bağımlılıklar (Hesaplanamayacak Modüller)</h4>
                            <ul className="space-y-2">
                                {report.eksik_bagimliliklar.map((dep, idx) => (
                                    <li key={idx} className="flex items-start gap-2 text-sm text-amber-700 bg-amber-50 p-2 rounded border border-amber-100">
                                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                        {dep}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {report.hatalar.length > 0 && (
                        <div>
                            <h4 className="text-sm font-bold text-gray-900 mb-2">Veri Hataları</h4>
                            <ul className="space-y-1">
                                {report.hatalar.map((err, idx) => (
                                    <li key={idx} className="text-sm text-red-600 flex items-center gap-2">
                                        <div className="w-1.5 h-1.5 rounded-full bg-red-500"></div>
                                        {err}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
            )}
        </Modal>
    );
}

function DatabaseUploadIcon(props: any) {
    return (
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
            <ellipse cx="12" cy="5" rx="9" ry="3"></ellipse>
            <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"></path>
            <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path>
            <path d="M21 8.5c0 1.66-4 3-9 3s-9-1.34-9-3"></path>
            <path d="M12 15v4"></path>
            <path d="M8 19h8"></path>
        </svg>
    );
}
