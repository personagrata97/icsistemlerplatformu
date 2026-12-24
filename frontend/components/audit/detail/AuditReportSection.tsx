'use client';

import { useState } from 'react';
import { Building2, Download, FileText, FileType, PenTool, Upload } from 'lucide-react';
import { useToast } from '@/components/Toast';
import BirimNushasiPenceresi from '@/components/audit/BirimNushasiPenceresi';
import RaporImzalari from '@/components/audit/detail/RaporImzalari';
import Button from '@/components/ui/Button';
import SectionCard from '@/components/ui/SectionCard';
import { useAuth } from '@/context/AuthContext';
import { belgeIndir, type BelgeBicimi } from '@/lib/belgeler';
import type { BelgeImzasi } from '@/lib/imza-api';
import { getUserErrorMessage } from '@/lib/error-utils';

type Rapor = { id: string; name: string };

/** Denetim raporunun indirilen biçimleri ve yüklenen imzalı hali */
export default function AuditReportSection({ denetim, imzaliRaporlar, onImzaliIndir, onImzaliYukle }: {
    denetim: { id: string; title: string; status: string }; imzaliRaporlar: Rapor[]; onImzaliIndir: (rapor: Rapor) => void; onImzaliYukle: () => void;
}) {
    const { yetkili } = useAuth();
    const { showToast } = useToast();
    const [inen, setInen] = useState<BelgeBicimi | null>(null);
    const [belge, setBelge] = useState<BelgeImzasi | null>(null);
    const [nusha, setNusha] = useState(false);

    const indir = async (bicim: BelgeBicimi) => {
        setInen(bicim);
        try { await belgeIndir.denetim(denetim.id, { bicim }); } catch (e) { showToast(getUserErrorMessage(e, 'Rapor indirilemedi.'), 'error'); } finally { setInen(null); }
    };
    // Kurum raporu sistem dışında imzalıyorsa imzalı nüsha buraya yüklenir.
    const disaridaImza = belge?.yontem === 'DISARIDA';
    const satirlar = [
        ...(yetkili('AUDIT:EXPORT') ? [
            { ad: 'PDF', aciklama: 'Raporun son hali', simge: <FileText size={18} />, dugme: <Button variant="secondary" size="sm" isLoading={inen === 'pdf'} leftIcon={<Download size={14} />} onClick={() => indir('pdf')}>PDF İndir</Button> },
            { ad: 'Word', aciklama: 'Üzerinde düzenleme yapılabilen rapor', simge: <FileType size={18} />, dugme: <Button variant="secondary" size="sm" isLoading={inen === 'docx'} leftIcon={<Download size={14} />} onClick={() => indir('docx')}>Word İndir</Button> },
            { ad: 'Birim Nüshası', aciklama: 'Tek birimin bulgularını içeren rapor', simge: <Building2 size={18} />, dugme: <Button variant="secondary" size="sm" leftIcon={<Download size={14} />} onClick={() => setNusha(true)}>Birim Seç</Button> },
        ] : []),
        ...(disaridaImza || imzaliRaporlar.length ? [{ ad: 'İmzalı Rapor', aciklama: imzaliRaporlar.length ? `${imzaliRaporlar.length} dosya yüklendi` : 'Yüklenmedi', simge: <PenTool size={18} />, dugme: <Button yetki="AUDIT:EDIT" variant="secondary" size="sm" leftIcon={<Upload size={14} />} onClick={onImzaliYukle}>Yükle</Button> }] : []),
    ];
    return (
        <div className="space-y-6">
        <SectionCard title="Denetim Raporu" icon={<FileText size={16} />} noPadding>
            <ul className="divide-y divide-slate-100">
                {satirlar.map(s => (
                    <li key={s.ad} className="flex items-center gap-3 px-5 py-3.5">
                        <span className="text-slate-500 shrink-0">{s.simge}</span>
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-slate-800">{s.ad}</p>
                            <p className="text-xs text-slate-500">{s.aciklama}</p>
                        </div>
                        {s.dugme}
                    </li>
                ))}
            </ul>
            {imzaliRaporlar.length > 0 && (
                <div className="px-5 pb-4 flex flex-col items-start">
                    {imzaliRaporlar.map(r => <Button key={r.id} variant="ghost" size="sm" className="max-w-full" leftIcon={<Download size={14} />} onClick={() => onImzaliIndir(r)}><span className="truncate">{r.name}</span></Button>)}
                </div>
            )}
            {nusha && <BirimNushasiPenceresi denetim={denetim} onClose={() => setNusha(false)} />}
        </SectionCard>
        <RaporImzalari denetim={denetim} onDurum={setBelge} onIndir={() => belgeIndir.denetim(denetim.id, { bicim: 'pdf' })} />
        </div>
    );
}
