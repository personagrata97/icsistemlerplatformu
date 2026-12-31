'use client';

import { useEffect, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import FormInput from '@/components/ui/FormInput';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import { cagir } from '@/lib/cagir';
import { getUserErrorMessage } from '@/lib/error-utils';

interface Sonuc { id: string; belge: string; baslik: string | null; metin: string }
interface Yanit { belgeSayisi: number; okunamayan: string[]; sonuclar: Sonuc[] }

/** Bilgi Bankası'ndaki mevzuat ve prosedürlerde arar; seçilen madde kaynağıyla birlikte Dayanak alanına eklenir. */
export default function DayanakPenceresi({ bulguMetni, onEkle, onClose }: { bulguMetni: string; onEkle: (metin: string) => void; onClose: () => void }) {
    const [aranan, setAranan] = useState('');
    const [yanit, setYanit] = useState<Yanit | null>(null);
    const [hata, setHata] = useState('');
    const [mesgul, setMesgul] = useState(false);
    const [eklenen, setEklenen] = useState<string[]>([]);

    const ara = async (metin: string) => {
        if (!metin.trim()) return;
        setMesgul(true); setHata('');
        try {
            setYanit(await cagir<Yanit>('documents/dayanak', 'Arama yapılamadı.', 'POST', { metin: metin.slice(0, 5000) }));
        } catch (e) {
            setHata(getUserErrorMessage(e, 'Arama yapılamadı.'));
        } finally {
            setMesgul(false);
        }
    };
    // Pencere, yazılmakta olan bulgunun metniyle açılır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => { ara(bulguMetni); }, []);

    const ekle = (s: Sonuc) => {
        // Madde numarası metnin başında zaten yazıyorsa yinelenmez.
        const madde = s.baslik && !s.metin.toLocaleLowerCase('tr-TR').startsWith(s.baslik.toLocaleLowerCase('tr-TR')) ? `, ${s.baslik}` : '';
        onEkle(`${s.belge}${madde}:\n${s.metin}`);
        setEklenen(l => [...l, s.id]);
    };

    return (
        <Modal isOpen onClose={onClose} title="Dayanak Bul" size="xl" sabitYukseklik>
            <div className="space-y-5">
                <form className="flex items-end gap-3" onSubmit={e => { e.preventDefault(); e.stopPropagation(); ara(aranan.trim() || bulguMetni); }}>
                    <FormInput label="Aranacak konu" placeholder={bulguMetni.trim() ? 'Boşken bulgu metnine göre aranır' : 'Teminat, cayma, tahsisat…'} value={aranan} onChange={e => setAranan(e.target.value)} />
                    <Button type="submit" className="h-[42px]" bekle={mesgul} disabled={!(aranan.trim() || bulguMetni.trim()) && 'Aranacak konuyu yazın.'}>Ara</Button>
                </form>
                {hata && <Alert variant="error" title={hata} />}
                {!!yanit?.okunamayan.length && <Alert variant="warning" title="Metni okunamayan belgeler aranmadı" description={yanit.okunamayan.join(', ')} />}
                {mesgul ? <LoadingState /> : yanit && !yanit.sonuclar.length ? (
                    yanit.belgeSayisi
                        ? <EmptyState title="Uygun madde bulunamadı" description="Konuyu farklı kelimelerle arayın." />
                        : <EmptyState title="Aranacak belge yok" description="Mevzuatı ve birim prosedürlerini Bilgi Bankası'na yükleyin." />
                ) : (
                    <ul className="space-y-3">
                        {yanit?.sonuclar.map(s => (
                            <li key={s.id} className="rounded-xl border border-slate-200 p-4">
                                <div className="flex items-start justify-between gap-4">
                                    <p className="text-sm font-semibold text-slate-900">{s.belge}{s.baslik && <span className="font-medium text-slate-500"> · {s.baslik}</span>}</p>
                                    <Button
                                        size="sm" variant="secondary" className="shrink-0" disabled={eklenen.includes(s.id) && 'Bu metni bulguya eklediniz.'} onClick={() => ekle(s)}
                                        leftIcon={eklenen.includes(s.id) ? <Check size={14} /> : <Plus size={14} />}
                                    >{eklenen.includes(s.id) ? 'Eklendi' : 'Bulguya Ekle'}</Button>
                                </div>
                                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">{s.metin}</p>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </Modal>
    );
}
