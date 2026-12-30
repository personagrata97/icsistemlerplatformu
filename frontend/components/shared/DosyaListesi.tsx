'use client';

import { useState } from 'react';
import { Download, FileText, Paperclip } from 'lucide-react';
import { useToast } from '@/components/Toast';
import BelgeGoruntule, { goruntulenebilir } from '@/components/shared/BelgeGoruntule';
import Button from '@/components/ui/Button';
import { getUserErrorMessage } from '@/lib/error-utils';

export interface ListeDosyasi { ad: string; alt?: string; indir: () => Promise<unknown>; /** Verilirse PDF, Word, resim ve metin dosyaları indirilmeden de açılır */ oku?: () => Promise<Blob> }

/** Pencerelerde başlıklı dosya listesi: e-postanın ekleri, birimin gönderdiği belgeler */
export default function DosyaListesi({ baslik, dosyalar }: { baslik: string; dosyalar: ListeDosyasi[] }) {
    const { showToast } = useToast();
    const [acik, setAcik] = useState<ListeDosyasi | null>(null);
    if (!dosyalar.length) return null;
    const indir = (d: ListeDosyasi) => d.indir().catch(h => showToast(getUserErrorMessage(h, 'Dosya indirilemedi.'), 'error'));
    return (
        <section className="space-y-2">
            <p className="text-sm font-bold text-slate-800">{baslik}</p>
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {dosyalar.map((d, i) => (
                    <li key={i} className="flex items-center justify-between gap-3 px-3 py-2">
                        <span className="flex min-w-0 items-center gap-2 text-sm text-slate-700">
                            <Paperclip size={14} className="shrink-0 text-slate-400" />
                            <span className="min-w-0"><span className="block truncate">{d.ad}</span>{d.alt && <span className="block truncate text-xs text-slate-500">{d.alt}</span>}</span>
                        </span>
                        <span className="flex shrink-0 gap-2">
                            {d.oku && goruntulenebilir(d.ad) && <Button size="sm" variant="secondary" leftIcon={<FileText size={14} />} onClick={() => setAcik(d)}>Görüntüle</Button>}
                            <Button size="sm" variant="secondary" leftIcon={<Download size={14} />} onClick={() => indir(d)}>İndir</Button>
                        </span>
                    </li>
                ))}
            </ul>
            {acik?.oku && <BelgeGoruntule ad={acik.ad} dosyaAdi={acik.ad} oku={acik.oku} indir={acik.indir} onKapat={() => setAcik(null)} />}
        </section>
    );
}
