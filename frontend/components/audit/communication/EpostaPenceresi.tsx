'use client';

import { useEffect, useState } from 'react';
import { Download, Paperclip, ShieldCheck } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import EmptyState from '@/components/ui/EmptyState';
import FormTextarea from '@/components/ui/FormTextarea';
import LoadingState from '@/components/ui/LoadingState';
import MetinBolumu from '@/components/ui/MetinBolumu';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { dosyaBoyutu, formatDateTime, kimNeZaman } from '@/lib/format-utils';
import { epostaApi, type EpostaAyrintisi } from '@/lib/yazisma-api';

/** Denetime eklenen e-posta: içeriği, ekleri ve bulguya kanıt olarak eklenmesi */
export default function EpostaPenceresi({ denetimId, id, konu, onClose, onDegisti }: { denetimId: string; id: string; konu: string; onClose: () => void; onDegisti: () => void }) {
    const { showToast } = useToast();
    const [e, setE] = useState<EpostaAyrintisi | null>(null);
    const [hata, setHata] = useState('');
    const [kanit, setKanit] = useState<{ bulguId: string; parca: string; aciklama: string } | null>(null);
    const [bekliyor, setBekliyor] = useState(false);

    useEffect(() => { epostaApi.ayrinti(denetimId, id).then(setE).catch(h => setHata(getUserErrorMessage(h, 'E-posta açılamadı.'))); }, [denetimId, id]);

    const indir = async (is: () => Promise<void>) => { try { await is(); } catch (h) { showToast(getUserErrorMessage(h, 'Dosya indirilemedi.'), 'error'); } };
    const kanitEkle = async () => {
        if (!kanit) return;
        setBekliyor(true);
        try {
            await epostaApi.kanitYap(denetimId, id, { bulguId: kanit.bulguId, ek: kanit.parca === 'eposta' ? undefined : Number(kanit.parca), aciklama: kanit.aciklama.trim() || undefined });
            showToast('Kanıt eklendi.', 'success');
            setKanit(null);
            onDegisti();
        } catch (h) {
            showToast(getUserErrorMessage(h, 'Kanıt eklenemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    if (kanit && e) {
        return (
            <Modal
                key="kanit" isOpen size="lg" isBusy={bekliyor} onClose={() => setKanit(null)} title="Bulguya Kanıt Ekle" altBaslik={konu}
                footer={<ModalFooter onCancel={() => setKanit(null)} onSubmit={kanitEkle} submitText="Kanıt Ekle" loading={bekliyor} disabled={!kanit.bulguId && 'Kanıtın ekleneceği bulguyu seçin.'} />}
            >
                <div className="space-y-4">
                    <CustomSelect label="Bulgu" required showSearch placeholder="Bulgu seçin" value={kanit.bulguId} onChange={v => setKanit({ ...kanit, bulguId: v as string })} options={e.bulgular.map(b => ({ value: b.id, label: b.title, subtitle: b.code ?? undefined }))} />
                    <CustomSelect
                        label="Kanıt" required value={kanit.parca} onChange={v => setKanit({ ...kanit, parca: v as string })}
                        options={[{ value: 'eposta', label: 'E-postanın tamamı', subtitle: 'Ekleriyle birlikte' }, ...e.ekler.map((x, i) => ({ value: String(i), label: x.ad, subtitle: 'E-postanın eki' }))]}
                    />
                    <FormTextarea label="Açıklama" rows={3} maxLength={2000} value={kanit.aciklama} onChange={x => setKanit({ ...kanit, aciklama: x.target.value })} />
                </div>
            </Modal>
        );
    }

    return (
        <Modal
            isOpen size="lg" onClose={onClose} title="E-posta" altBaslik={konu}
            footer={
                <ModalFooter onCancel={onClose} cancelText="Kapat">
                    {e && <Button variant="secondary" leftIcon={<Download size={16} />} onClick={() => indir(() => epostaApi.dosya(denetimId, id, `${konu}.eml`))}>E-postayı İndir</Button>}
                    {!!e?.bulgular.length && <Button yetki="AUDIT:EDIT" leftIcon={<ShieldCheck size={16} />} onClick={() => setKanit({ bulguId: e.bulgular.length === 1 ? e.bulgular[0].id : '', parca: 'eposta', aciklama: '' })}>Bulguya Kanıt Ekle</Button>}
                </ModalFooter>
            }
        >
            {hata ? <EmptyState variant="error" title="E-posta açılamadı" description={hata} /> : !e ? <LoadingState /> : (
                <div className="space-y-5">
                    <DetailMetaGrid items={[
                        { label: 'Gönderen', value: e.gonderen }, { label: 'Tarih', value: e.tarih ? formatDateTime(e.tarih) : '-' },
                        { label: 'Alıcılar', value: e.alicilar, colSpan: 2 }, { label: 'Denetime Ekleyen', value: kimNeZaman(e.ekleyen, e.eklenme), colSpan: 2 },
                    ]} />
                    {e.ekler.length > 0 && (
                        <section className="space-y-2">
                            <p className="text-sm font-bold text-slate-800">Ekler</p>
                            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                                {e.ekler.map((x, i) => (
                                    <li key={i} className="flex items-center justify-between gap-3 px-3 py-2">
                                        <span className="flex min-w-0 items-center gap-2 text-sm text-slate-700"><Paperclip size={14} className="shrink-0 text-slate-400" /><span className="truncate">{x.ad}</span><span className="shrink-0 text-xs text-slate-500">{dosyaBoyutu(x.boyut)}</span></span>
                                        <Button size="sm" variant="secondary" leftIcon={<Download size={14} />} onClick={() => indir(() => epostaApi.ek(denetimId, id, i, x.ad))}>İndir</Button>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                    <MetinBolumu baslik="Metin">{e.metin || 'E-postada yazı yok.'}</MetinBolumu>
                    {e.icIletiler.map((i, n) => <MetinBolumu key={n} baslik={`İçindeki e-posta: ${i.konu}`} alt={kimNeZaman(i.gonderen, i.tarih)}>{i.metin || 'E-postada yazı yok.'}</MetinBolumu>)}
                </div>
            )}
        </Modal>
    );
}
