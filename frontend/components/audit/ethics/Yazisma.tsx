'use client';

import React, { useState } from 'react';
import { Send } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import FormTextarea from '@/components/ui/FormTextarea';
import { getUserErrorMessage } from '@/lib/error-utils';
import { kimNeZaman } from '@/lib/format-utils';
import { yazin } from '@/lib/kapali';

export interface YazismaMesaji { id: string; metin: string; /** Ekrana bakan taraf mı yazdı? */ benden: boolean; yazan: string; tarih: string }

/** Kurum ile bildirim sahibinin yazışması. İki taraf da aynı görünümü kullanır. */
export default function Yazisma({ mesajlar, bosMetin, gonder, yardim, onGonderildi }: { mesajlar: YazismaMesaji[]; bosMetin: string; /** Verilmezse yazılamaz */ gonder?: (metin: string) => Promise<unknown>; yardim?: string; onGonderildi: () => void }) {
    const { showToast } = useToast();
    const [metin, setMetin] = useState('');
    const [bekliyor, setBekliyor] = useState(false);
    const yolla = async () => {
        setBekliyor(true);
        try {
            await gonder!(metin.trim());
            setMetin('');
            showToast('Mesaj gönderildi.', 'success');
            onGonderildi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Mesaj gönderilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    return (
        <div className="space-y-5">
            {mesajlar.length === 0 ? <EmptyState variant="minimal" title={bosMetin} /> : (
                <ul className="space-y-3">
                    {mesajlar.map(m => (
                        <li key={m.id} className={`flex ${m.benden ? 'justify-end' : 'justify-start'}`}>
                            <div className={`max-w-[85%] rounded-xl border px-4 py-3 ${m.benden ? 'border-primary/20 bg-primary/5' : 'border-slate-200 bg-slate-50'}`}>
                                <p className="text-xs text-slate-500">{kimNeZaman(m.yazan, m.tarih)}</p>
                                <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-800 [overflow-wrap:anywhere]">{m.metin}</p>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
            {gonder && (
                <div className="space-y-3 border-t border-slate-100 pt-5">
                    <FormTextarea label="Yeni Mesaj" rows={4} maxLength={2000} helperText={yardim} value={metin} onChange={e => setMetin(e.target.value)} />
                    <div className="flex justify-end"><Button leftIcon={<Send size={16} />} isLoading={bekliyor} disabled={yazin(metin, 'Mesajınızı', 2)} onClick={yolla}>Gönder</Button></div>
                </div>
            )}
        </div>
    );
}
