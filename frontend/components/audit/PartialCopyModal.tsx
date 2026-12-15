'use client';

import { useState, useEffect } from 'react';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import { useToast } from '@/components/Toast';
import { FileText, Download, Layers, Building2 } from 'lucide-react';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import { auditApi, API_BASE_URL } from '@/lib/audit-api';
import { getAuditCode } from '@/lib/audit-utils';
import { getUserErrorMessage } from '@/lib/error-utils';

interface PartialCopyModalProps {
    isOpen: boolean;
    onClose: () => void;
    reportId?: string;
    reportTitle?: string;
}

export default function PartialCopyModal({ isOpen, onClose, reportId = 'IS.1.2026', reportTitle = 'Tasarruf Finansman Operasyonları Denetim Raporu' }: PartialCopyModalProps) {
    const { showToast } = useToast();
    const [mode, setMode] = useState<'TOPLU' | 'BOLUM' | 'BIRIM'>('BIRIM');
    const [selectedReportId, setSelectedReportId] = useState<string>(reportId);
    const [audits, setAudits] = useState<{ value: string; label: string }[]>([]);
    const [selectedUnit, setSelectedUnit] = useState<string>('tahsisat');
    const [format, setFormat] = useState<'pdf' | 'docx'>('pdf');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        auditApi.getAudits().then((res: any) => {
            const items = res?.items || (Array.isArray(res) ? res : []);
            const opts = items.map((a: any) => ({
                value: a.id,
                label: `${getAuditCode(a)} - ${a.title}`
            }));
            setAudits(opts);
            if (opts.length > 0 && (!selectedReportId || selectedReportId === 'IS.1.2026')) {
                setSelectedReportId(opts[0].value);
            }
        }).catch(() => {});
    }, [isOpen]);

    const units = [
        { value: 'tahsisat', label: 'Tahsisat ve Teslimat Operasyon Müdürlüğü' },
        { value: 'sube', label: 'Şube Operasyonları ve Satış Müdürlüğü' },
        { value: 'fon', label: 'Fon Yönetimi ve Hazine Müdürlüğü' },
        { value: 'bt', label: 'Bilgi Teknolojileri Müdürlüğü' },
        { value: 'ik', label: 'İnsan Kaynakları Müdürlüğü' },
        { value: 'mevzuat', label: 'Hukuk ve Mevzuat Uyum Müdürlüğü' },
    ];

    const handleGenerate = async () => {
        setLoading(true);
        try {
            showToast('Kısmi nüsha ve rapor kabuğu oluşturuluyor...', 'info');

            const selectedUnitObj = units.find(u => u.value === selectedUnit);
            const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;

            const response = await fetch(`${API_BASE_URL}/audit/reports/partial-copy`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({
                    reportId: selectedReportId || reportId,
                    mode,
                    format,
                    targetUnitId: selectedUnit,
                    targetUnitName: selectedUnitObj?.label,
                }),
            });

            if (!response.ok) {
                throw new Error('Nüsha oluşturma hatası');
            }

            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            const ext = format === 'docx' ? 'docx' : 'pdf';
            a.download = `Rapor_Nusha_${mode}_${selectedUnit}.${ext}`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);

            showToast('Kısmi nüsha başarıyla oluşturuldu ve indirildi.', 'success');
            onClose();
        } catch (error) {
            console.error('Nüsha oluşturma hatası:', error);
            showToast(getUserErrorMessage(error, 'Nüsha üretilirken bir hata oluştu.'), 'error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Kısmi Nüsha ve Rapor Dağıtım Sihirbazı"
            size="md"
            footer={
                <div className="flex justify-end gap-3 w-full">
                    <Button variant="secondary" onClick={onClose}>Vazgeç</Button>
                    <Button variant="primary" isLoading={loading} leftIcon={<Download size={16} />} onClick={handleGenerate}>
                        Nüsha Oluştur ve İndir
                    </Button>
                </div>
            }
        >
            <div className="space-y-6">
                <div className="bg-primary/5 p-4 rounded-xl border border-primary/10 flex items-start gap-3">
                    <Layers className="text-primary w-6 h-6 shrink-0 mt-0.5" />
                    <div>
                        <h4 className="text-xs font-bold text-primary">Kurumsal Rapor Standardı</h4>
                        <p className="text-xs text-gray-600 mt-1">
                            Birim bazlı nüshalarda kişisel verilerin korunması ve görev ayrılığı ilkesi gereği yalnızca ilgili birime özel bulgular filtrelenir.
                            Bölüm numaraları (`3.2`) ve bağlam metinleri korunur.
                        </p>
                    </div>
                </div>

                {audits.length > 0 && (
                    <div>
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">Kaynak Denetim / Rapor</label>
                        <CustomSelect
                            options={audits}
                            value={selectedReportId}
                            onChange={(val) => setSelectedReportId(val as string)}
                        />
                    </div>
                )}

                <div>
                    <label className="form-label mb-2">Çıktı Biçimi</label>
                    <SegmentedTabs
                        tabs={[
                            { id: 'BIRIM', label: 'Birim Bazlı (Kısmi)', icon: Building2 },
                            { id: 'BOLUM', label: 'Bölüm Bazlı', icon: Layers },
                            { id: 'TOPLU', label: 'Toplu (Tam Nüsha)', icon: FileText },
                        ]}
                        activeTab={mode}
                        onChange={(id) => setMode(id as any)}
                    />
                </div>

                {mode === 'BIRIM' && (
                    <div>
                        <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">Hedef Alıcı Birim</label>
                        <CustomSelect
                            options={units}
                            value={selectedUnit}
                            onChange={(val) => setSelectedUnit(val as string)}
                        />
                        <p className="text-[11px] text-gray-400 mt-1">
                            Seçilen birime türev numaralı (Örn: `İS.1.2026/TAHSİSAT`) kısmi nüsha basılacaktır.
                        </p>
                    </div>
                )}

                <div>
                    <label className="block text-xs font-semibold leading-5 text-slate-700 mb-1.5">Dosya Biçimi</label>
                    <CustomSelect
                        options={[
                            { value: 'pdf', label: 'PDF Formatı (Kurumsal Standart Rapor Kabuğu)' },
                            { value: 'docx', label: 'Word (DOCX) Düzenlenebilir Nüsha' },
                        ]}
                        value={format}
                        onChange={(val) => setFormat(val as any)}
                    />
                </div>
            </div>
        </Modal>
    );
}
