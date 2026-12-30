'use client';

import { useEffect, useState } from 'react';
import { Download, ShieldCheck } from 'lucide-react';
import { useToast } from '@/components/Toast';
import KanitAktarPenceresi, { kanitYeriVar } from '@/components/audit/communication/KanitAktarPenceresi';
import DosyaListesi from '@/components/shared/DosyaListesi';
import Button from '@/components/ui/Button';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import MetinBolumu from '@/components/ui/MetinBolumu';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { dosyaBoyutu, formatDateTime, kimNeZaman } from '@/lib/format-utils';
import { epostaApi, type EpostaAyrintisi } from '@/lib/yazisma-api';

/** Denetime eklenen e-posta: içeriği, ekleri ve kanıt olarak eklenmesi */
export default function EpostaPenceresi({ denetimId, id, konu, onClose, onDegisti }: { denetimId: string; id: string; konu: string; onClose: () => void; onDegisti: () => void }) {
    const { showToast } = useToast();
    const [e, setE] = useState<EpostaAyrintisi | null>(null);
    const [hata, setHata] = useState('');
    const [kanit, setKanit] = useState(false);

    useEffect(() => { epostaApi.ayrinti(denetimId, id).then(setE).catch(h => setHata(getUserErrorMessage(h, 'E-posta açılamadı.'))); }, [denetimId, id]);

    const indir = async (is: () => Promise<void>) => { try { await is(); } catch (h) { showToast(getUserErrorMessage(h, 'Dosya indirilemedi.'), 'error'); } };

    if (kanit && e) {
        return (
            <KanitAktarPenceresi
                altBaslik={konu} yerler={e} onClose={() => setKanit(false)} onEklendi={() => { setKanit(false); onDegisti(); }}
                parcalar={[{ value: 'eposta', label: 'E-postanın tamamı', subtitle: 'Ekleriyle birlikte' }, ...e.ekler.map((x, n) => ({ value: String(n), label: x.ad, subtitle: 'E-postanın eki' }))]}
                ekle={(hedef, parca) => epostaApi.kanitYap(denetimId, id, { ...hedef, ek: parca === 'eposta' ? undefined : Number(parca) })}
            />
        );
    }

    return (
        <Modal
            isOpen size="lg" onClose={onClose} title="E-posta" altBaslik={konu}
            footer={
                <ModalFooter onCancel={onClose} cancelText="Kapat">
                    {e && <Button variant="secondary" leftIcon={<Download size={16} />} onClick={() => indir(() => epostaApi.dosya(denetimId, id, `${konu}.eml`))}>E-postayı İndir</Button>}
                    {kanitYeriVar(e) && <Button yetki="AUDIT:EDIT" leftIcon={<ShieldCheck size={16} />} onClick={() => setKanit(true)}>Kanıt Olarak Ekle</Button>}
                </ModalFooter>
            }
        >
            {hata ? <EmptyState variant="error" title="E-posta açılamadı" description={hata} /> : !e ? <LoadingState /> : (
                <div className="space-y-5">
                    <DetailMetaGrid items={[
                        { label: 'Gönderen', value: e.gonderen }, { label: 'Tarih', value: e.tarih ? formatDateTime(e.tarih) : '-' },
                        { label: 'Alıcılar', value: e.alicilar, colSpan: 2 }, { label: 'Denetime Ekleyen', value: kimNeZaman(e.ekleyen, e.eklenme), colSpan: 2 },
                    ]} />
                    <DosyaListesi baslik="Ekler" dosyalar={e.ekler.map((x, i) => ({ ad: x.ad, alt: dosyaBoyutu(x.boyut), indir: () => epostaApi.ek(denetimId, id, i, x.ad) }))} />
                    <MetinBolumu baslik="Metin">{e.metin || 'E-postada yazı yok.'}</MetinBolumu>
                    {e.icIletiler.map((i, n) => <MetinBolumu key={n} baslik={`İçindeki e-posta: ${i.konu}`} alt={kimNeZaman(i.gonderen, i.tarih)}>{i.metin || 'E-postada yazı yok.'}</MetinBolumu>)}
                </div>
            )}
        </Modal>
    );
}
