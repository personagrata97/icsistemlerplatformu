'use client';

import { useState } from 'react';
import { MessageSquare, Plus, Trash2 } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import DatePicker from '@/components/ui/DatePicker';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import RadioGroup from '@/components/ui/RadioGroup';
import SectionCard from '@/components/ui/SectionCard';
import { getUserErrorMessage } from '@/lib/error-utils';
import type { AksiyonGirdisi } from '@/lib/aksiyon';
import { Gorus, portalApi, PortalDetayi } from '@/lib/portal-api';

interface Props {
    kayit: PortalDetayi;
    onSaved: (kayit: PortalDetayi, mesaj: string) => void;
}

const BOS_AKSIYON: AksiyonGirdisi = { tanim: '', termin: '', sorumlu: '' };

export default function PortalResponseForm({ kayit, onSaved }: Props) {
    const { showToast } = useToast();
    const [gorus, setGorus] = useState<Gorus | ''>('');
    const [aciklama, setAciklama] = useState('');
    const [aksiyonlar, setAksiyonlar] = useState<AksiyonGirdisi[]>([BOS_AKSIYON]);
    const [gonderiliyor, setGonderiliyor] = useState(false);

    // Risk uyarısında aksiyon, yanıttan sonra ayrıca eklenir.
    const aksiyonIster = kayit.kaynak !== 'RISK' && gorus !== '' && gorus !== 'KATILMIYOR';
    const aksiyonlarTamam = aksiyonlar.every(a => a.tanim.trim() && a.termin);
    const hazir = gorus !== '' && aciklama.trim().length >= 10 && (!aksiyonIster || aksiyonlarTamam);
    const degistir = (i: number, alan: Partial<AksiyonGirdisi>) => setAksiyonlar(aksiyonlar.map((a, j) => (j === i ? { ...a, ...alan } : a)));

    const gonder = async () => {
        if (gorus === '') return;
        setGonderiliyor(true);
        try {
            onSaved(await portalApi.respond(kayit.kaynak, kayit.id, { gorus, aciklama, ...(aksiyonIster && { aksiyonlar }) }), 'Yanıtınız gönderildi.');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Yanıt gönderilemedi.'), 'error');
            setGonderiliyor(false);
        }
    };

    return (
        <SectionCard title="Yanıt Ver" icon={<MessageSquare />} bodyClassName="space-y-5">
            <RadioGroup
                name="gorus"
                label="Tespite katılıyor musunuz?"
                value={gorus}
                onChange={v => setGorus(v as Gorus)}
                options={[
                    { value: 'KATILIYOR', label: 'Katılıyoruz' },
                    { value: 'KISMEN_KATILIYOR', label: 'Kısmen katılıyoruz' },
                    { value: 'KATILMIYOR', label: 'Katılmıyoruz' },
                ]}
            />
            <FormTextarea
                label={gorus === '' || gorus === 'KATILIYOR' ? 'Açıklama' : 'Katılmadığınız noktalar ve gerekçesi'}
                helperText="En az 10 karakter"
                rows={4}
                maxLength={4000}
                required
                value={aciklama}
                onChange={e => setAciklama(e.target.value)}
            />
            {aksiyonIster && (
                <div className="space-y-3">
                    <h4 className="text-sm font-bold text-slate-800">Aksiyon Planı</h4>
                    {aksiyonlar.map((a, i) => (
                        <div key={i} className="grid md:grid-cols-[1fr_190px_190px_auto] gap-3 items-end p-3 rounded-lg border border-slate-200">
                            <FormInput label="Yapılacak iş" required maxLength={2000} value={a.tanim} onChange={e => degistir(i, { tanim: e.target.value })} />
                            <DatePicker label="Termin" required value={a.termin} onChange={termin => degistir(i, { termin })} />
                            <FormInput label="Sorumlu" maxLength={200} value={a.sorumlu} onChange={e => degistir(i, { sorumlu: e.target.value })} />
                            <Button variant="secondary" aria-label="Aksiyonu sil" disabled={aksiyonlar.length === 1} onClick={() => setAksiyonlar(aksiyonlar.filter((_, j) => j !== i))}>
                                <Trash2 size={16} />
                            </Button>
                        </div>
                    ))}
                    <Button size="sm" variant="secondary" leftIcon={<Plus size={14} />} onClick={() => setAksiyonlar([...aksiyonlar, BOS_AKSIYON])}>Aksiyon Ekle</Button>
                </div>
            )}
            <div className="flex justify-end">
                <Button onClick={gonder} isLoading={gonderiliyor} disabled={!hazir || gonderiliyor}>Yanıtı Gönder</Button>
            </div>
        </SectionCard>
    );
}
