'use client';

import React from 'react';
import { FileText, Download, FileType, PenTool, Upload } from 'lucide-react';
import Button from '@/components/ui/Button';
import SectionHeader from '@/components/ui/SectionHeader';
import { useAuth } from '@/context/AuthContext';

interface AuditReportSectionProps {
    imzaliRaporlar: Array<{ id: string; name: string }>;
    onDownload: (rapor: { id: string; name: string }) => void;
    onGeneratePDF: () => void;
    onGenerateWord: () => void;
    onShowUploadFinalModal: () => void;
}

const AuditReportSection: React.FC<AuditReportSectionProps> = ({ imzaliRaporlar, onDownload, onGeneratePDF, onGenerateWord, onShowUploadFinalModal }) => {
    const { yetkili } = useAuth();
    const kartlar = [
        { ad: 'PDF Rapor', simge: <FileText size={18} className="text-red-500" />, aciklama: 'Kurumsal şablonla hazırlanır', dugme: <Button variant="secondary" size="sm" className="w-full" leftIcon={<Download size={14} />} onClick={onGeneratePDF}>PDF İndir</Button> },
        { ad: 'Word Rapor', simge: <FileType size={18} className="text-blue-500" />, aciklama: 'Üzerinde düzenleme yapılabilir', dugme: <Button variant="secondary" size="sm" className="w-full" leftIcon={<Download size={14} />} onClick={onGenerateWord}>Word İndir</Button> },
    ];
    return (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
            <SectionHeader title="Denetim Raporu" icon={FileText} />
            <div className="p-5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {kartlar.map(k => (
                        <div key={k.ad} className="bg-slate-50 rounded-lg p-4 border border-slate-100 flex flex-col gap-2">
                            <div className="flex items-center gap-2">{k.simge}<span className="font-semibold text-sm text-slate-800">{k.ad}</span></div>
                            <p className="text-xs text-slate-500 flex-1">{k.aciklama}</p>
                            {k.dugme}
                        </div>
                    ))}
                    <div className="bg-slate-50 rounded-lg p-4 border border-slate-100 flex flex-col gap-2">
                        <div className="flex items-center gap-2"><PenTool size={18} className="text-slate-500" /><span className="font-semibold text-sm text-slate-800">İmzalı Rapor</span></div>
                        <div className="flex-1 space-y-1">
                            {imzaliRaporlar.length === 0 && <p className="text-xs text-slate-500">Henüz yüklenmedi</p>}
                            {imzaliRaporlar.map(r => (
                                <Button key={r.id} variant="ghost" size="sm" className="w-full !justify-start" leftIcon={<Download size={14} />} onClick={() => onDownload(r)}>
                                    <span className="truncate">{r.name}</span>
                                </Button>
                            ))}
                        </div>
                        {yetkili('AUDIT:EDIT') && <Button variant="secondary" size="sm" className="w-full" onClick={onShowUploadFinalModal} leftIcon={<Upload size={14} />}>Yükle</Button>}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AuditReportSection;
