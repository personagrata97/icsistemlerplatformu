'use client';
import FormInput from '@/components/ui/FormInput';
import { FileUpload } from '@/components/ui/FileUpload';

import React, { useState, useRef } from 'react';
import { Upload, AlertTriangle, CheckCircle, FileSpreadsheet, Loader2 } from 'lucide-react';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import { API_BASE_URL } from '@/lib/config';
import { useToast } from '@/components/Toast';
import { getUserErrorMessage } from '@/lib/error-utils';

interface DataQualityReport {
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

export default function DataUploadModal({ isOpen, onClose, onSuccess }: DataUploadModalProps) {
    const { showToast } = useToast();
    const [file, setFile] = useState<File | null>(null);
    const [loading, setLoading] = useState(false);
    const [report, setReport] = useState<DataQualityReport | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    if (!isOpen) return null;

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const selected = e.target.files?.[0];
        if (selected) {
            setFile(selected);
            setReport(null); // Yeni dosya seçildiğinde eski raporu sıfırla
        }
    };

    const handleAnalyze = async () => {
        if (!file) return;

        setLoading(true);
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
            setLoading(false);
        }
    };

    const handleConfirmUpload = async () => {
        if (!file) return;

        setLoading(true);
        const formData = new FormData();
        formData.append('file', file);

        try {
            const token = typeof window !== 'undefined' ? (localStorage.getItem('access_token') || localStorage.getItem('token')) : null;
            // confirm=true ile veritabanına kalıcı yazıyoruz
            const response = await fetch(`${API_BASE_URL}/risk/upload-excel?confirm=true`, {
                method: 'POST',
                headers: token ? { Authorization: `Bearer ${token}` } : {},
                body: formData,
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) {
                showToast(result.message || result.mesaj || `Yükleme başarısız (HTTP ${response.status})`, 'error');
                return;
            }
            
            if (result.basari) {
                showToast(result.mesaj || 'Veri seti başarıyla yüklendi.', 'success');
                onSuccess();
                onClose();
            } else {
                showToast('Yükleme hatası: ' + (result.mesaj || result.message || 'Bilinmeyen hata'), 'error');
            }
        } catch (error) {
            console.error(error);
            showToast(getUserErrorMessage(error, 'Yükleme sırasında hata oluştu.'), 'error');
        } finally {
            setLoading(false);
        }
    };

    const modalTitle = (
        <span className="flex items-center gap-3 font-normal">
            <span className="p-2 bg-indigo-100 text-indigo-600 rounded-lg shrink-0 flex items-center justify-center">
                <DatabaseUploadIcon className="w-5 h-5" />
            </span>
            <span className="flex flex-col text-left">
                <span className="text-lg font-bold text-gray-900 block leading-tight">Veri Entegrasyonu</span>
                <span className="text-xs text-gray-500 font-medium block mt-0.5">Excel / CSV Veri Seti Yükleme Motoru</span>
            </span>
        </span>
    );

    const modalFooter = (
        <div className="flex items-center justify-end gap-3 w-full">
            <Button variant="secondary" onClick={onClose} disabled={loading}>İptal</Button>
            
            {!report ? (
                <Button 
                    variant="primary" 
                    onClick={handleAnalyze} 
                    disabled={!file || loading}
                >
                    {loading ? (
                        <span className="flex items-center gap-2">
                            <Loader2 className="animate-spin" size={16} />
                            Analiz Ediliyor...
                        </span>
                    ) : (
                        <span className="flex items-center gap-2">
                            <Upload size={16} />
                            Veri Kalitesini İncele
                        </span>
                    )}
                </Button>
            ) : (
                <>
                    <Button variant="secondary" onClick={() => setReport(null)} disabled={loading}>
                        Yeniden Dosya Seç
                    </Button>
                    {report.is_valid && (
                        <Button 
                            variant="primary" 
                            onClick={handleConfirmUpload} 
                            disabled={loading}
                        >
                            {loading ? 'Yükleniyor...' : 'Veriyi Risk Motoruna Yükle'}
                        </Button>
                    )}
                </>
            )}
        </div>
    );

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={modalTitle}
            footer={modalFooter}
            size="lg"
        >
            {!report ? (
                <div className="space-y-6">
                    <FileUpload
                        multiple={false}
                        accept=".xlsx,.xls,.csv"
                        maxSizeMB={50}
                        label="Excel Dosyası Seçin"
                        description="Akıllı veri motoru sütunları otomatik eşleştirecektir (.xlsx, .xls, .csv)"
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
                            <p>Yüklediğiniz dosya doğrudan veritabanına yazılmaz. Önce sistem tarafından analiz edilir, eksik sütunlar (Gecikme Günü, Sözleşme Tutarı vb.) veya tip uyuşmazlıkları tespit edilip size "Veri Kalite Raporu" sunulur.</p>
                        </div>
                    </div>

                    {/* Şablon Kılavuzu */}
                    <div className="border border-gray-150 rounded-xl p-4 bg-gray-50/50">
                        <h4 className="text-xs font-bold text-slate-700 mb-3 flex items-center gap-1.5">
                            📋 Excel Sütun & Ölçüm Rehberi
                        </h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                            <div className="bg-white p-3 rounded-lg border border-gray-100 shadow-sm">
                                <div className="font-bold text-slate-900 mb-1 flex items-center gap-1 text-[11px]">
                                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                                    NPL, DPD & Yoğunlaşma Analizi için:
                                </div>
                                <p className="text-slate-500 mb-2 text-[10px]">Excel'inizde aşağıdaki sütunların bulunması zorunludur:</p>
                                <div className="space-y-1.5">
                                    <div className="flex justify-between border-b border-gray-50 pb-1">
                                        <code className="font-mono text-indigo-600 font-bold">ad_soyad</code>
                                        <span className="text-slate-400">Müşteri Adı Soyadı</span>
                                    </div>
                                    <div className="flex justify-between border-b border-gray-50 pb-1">
                                        <code className="font-mono text-indigo-600 font-bold">sozlesme_no</code>
                                        <span className="text-slate-400">Sözleşme ID / Numarası</span>
                                    </div>
                                    <div className="flex justify-between border-b border-gray-50 pb-1">
                                        <code className="font-mono text-indigo-600 font-bold">toplam_tutar</code>
                                        <span className="text-slate-400">Toplam Finansal Tutar (₺)</span>
                                    </div>
                                    <div className="flex justify-between border-b border-gray-50 pb-1">
                                        <code className="font-mono text-indigo-600 font-bold">vade</code>
                                        <span className="text-slate-400">Sözleşme Vadesi (Ay)</span>
                                    </div>
                                    <div className="flex justify-between border-b border-gray-50 pb-1">
                                        <code className="font-mono text-indigo-600 font-bold">gecikme_gunu</code>
                                        <span className="text-slate-400">Gecikme Günü (DPD)</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <code className="font-mono text-indigo-600 font-bold">segment, bolge, sube</code>
                                        <span className="text-slate-400">Lokasyon & Tip</span>
                                    </div>
                                </div>
                            </div>

                            <div className="bg-white p-3 rounded-lg border border-gray-100 shadow-sm">
                                <div className="font-bold text-slate-900 mb-1 flex items-center gap-1 text-[11px]">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                    LCR (Likidite Yeterlilik) Analizi için:
                                </div>
                                <p className="text-slate-500 mb-2 text-[10px]">Günlük nakit akışı ve likidite pozisyon verileri için:</p>
                                <div className="space-y-1.5">
                                    <div className="flex justify-between border-b border-gray-50 pb-1">
                                        <code className="font-mono text-emerald-600 font-bold">tarih</code>
                                        <span className="text-slate-400">İşlem Tarihi (YYYY-MM-DD)</span>
                                    </div>
                                    <div className="flex justify-between border-b border-gray-50 pb-1">
                                        <code className="font-mono text-emerald-600 font-bold">kasa_nakit</code>
                                        <span className="text-slate-400">Kasadaki Hazır Değer (₺)</span>
                                    </div>
                                    <div className="flex justify-between border-b border-gray-50 pb-1">
                                        <code className="font-mono text-emerald-600 font-bold">bankalar</code>
                                        <span className="text-slate-400">Bankalardaki Mevduat (₺)</span>
                                    </div>
                                    <div className="flex justify-between border-b border-gray-50 pb-1">
                                        <code className="font-mono text-emerald-600 font-bold">girişler</code>
                                        <span className="text-slate-400">Beklenen Taksit Tahsilatı (₺)</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <code className="font-mono text-emerald-600 font-bold">çıkışlar</code>
                                        <span className="text-slate-400">Planlanan Teslimat Ödemeleri</span>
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
                        <div>
                            <h3 className={`text-lg font-bold ${report.is_valid ? 'text-green-800' : 'text-red-800'}`}>
                                {report.is_valid ? 'Veri Seti Onaylandı' : 'Kritik Kalite Hataları Tespit Edildi'}
                            </h3>
                            <p className={`text-sm mt-1 ${report.is_valid ? 'text-green-700' : 'text-red-700'}`}>
                                Toplam {report.toplam_satir} satır okundu. {report.kabul_edilen} satır sağlıklı, {report.reddedilen} satır reddedildi.
                            </p>
                        </div>
                    </div>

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
