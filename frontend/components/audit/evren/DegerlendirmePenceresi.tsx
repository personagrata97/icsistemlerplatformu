'use client';

import React, { useEffect, useState } from 'react';
import { Gauge } from 'lucide-react';
import { useToast } from '@/components/Toast';
import AyarSatiri from '@/components/settings/AyarSatiri';
import Checkbox from '@/components/ui/Checkbox';
import CustomSelect from '@/components/ui/CustomSelect';
import EmptyState from '@/components/ui/EmptyState';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import RadioGroup from '@/components/ui/RadioGroup';
import { secenekler } from '@/lib/alanlar';
import { getUserErrorMessage } from '@/lib/error-utils';
import { DEGISIMLER, DUZEYLER, ETKINLIKLER, evrenApi, SEVIYELER, type Degerlendirme, type Degisim, type Etkenler, type RiskPuani } from '@/lib/evren';
import PuanDokumu from './PuanDokumu';
import { eksikler, yazin } from '@/lib/kapali';

/** Seviyelerin karşılığı yazılıdır: aynı birime bakan iki müfettiş aynı seviyeyi seçsin. */
const OLCUTLER = [
    ['maliEtki', 'Mali Etki', 'Birimdeki bir hata ya da usulsüzlük şirkete ne kadar zarar verir?', DUZEYLER, [
        'Birimden para çıkmaz, gelir de toplanmaz', 'Küçük tutarlı ödeme ya da tahsilat yapar', 'Büyük tutarlı ödeme, tahsisat ya da tahsilat yapar']],
    ['suistimal', 'Suistimale Açıklık', 'Çalışan kendisine ya da bir tanıdığına çıkar sağlayabilir mi?', DUZEYLER, [
        'Para, ücret ya da müşteri hakkında karar vermez', 'Karar verir ama her karar başka birinin onayından geçer', 'İndirim, iade, tahsisat ya da satın almada tek başına karar verebilir']],
    ['islemHacmi', 'İşlem Hacmi', 'Birim ne kadar işlem yapar?', DUZEYLER, ['Ayda birkaç işlem', 'Her hafta düzenli işlem', 'Her gün çok sayıda işlem']],
    ['karmasiklik', 'İşin Zorluğu', 'Yapılan iş hataya ne kadar açık?', DUZEYLER, [
        'Kuralı belli, her seferinde aynı yapılan iş', 'Birkaç kural, program ya da birim bir arada', 'Ayrıntılı mevzuat, elle hesaplama, sık istisna']],
    ['kritiklik', 'İş Durursa Etkisi', 'Birim birkaç gün çalışamazsa ne olur?', DUZEYLER, [
        'İş sonradan tamamlanır, kimse etkilenmez', 'Başka birimlerin işi aksar', 'Müşteri ya da yasal bildirimler etkilenir']],
    ['kontrolEtkinligi', 'Kontrol Etkinliği', 'Birimin kontrolleri ne kadar işe yarıyor?', ETKINLIKLER, [
        'Kontrol yok ya da uygulanmıyor', 'Kontrol var ama bir kısmı eksik uygulanıyor', 'Kontroller düzenli uygulanıyor, testlerde eksik çıkmadı']],
] as const;
const DEGISENLER: Record<Degisim, string> = {
    'Yönetici': 'Birimin yöneticisi değişti', 'İş Akışı': 'Yeni ürün ya da iş geldi, onay adımları ya da limitler değişti', 'Program': 'Yeni bir programa geçildi',
};
type Birim = Omit<Degerlendirme, 'degisim'> & { id: string; name: string; degisim: string | null };
const bos = (d: Birim): Degerlendirme => ({
    maliEtki: d.maliEtki, suistimal: d.suistimal, islemHacmi: d.islemHacmi, karmasiklik: d.karmasiklik, kritiklik: d.kritiklik, kontrolEtkinligi: d.kontrolEtkinligi, calisanSayisi: d.calisanSayisi,
    degisim: DEGISIMLER.filter(x => d.degisim?.split(', ').includes(x)), degerlendirmeNotu: d.degerlendirmeNotu, elleSeviye: d.elleSeviye, elleGerekce: d.elleGerekce,
});

interface Props { birim: Birim; bekliyor: boolean; onClose: () => void; onKaydet: (d: Degerlendirme) => void }

/** Birimin risk değerlendirmesi. Seçim yapıldıkça puan ve dökümü yanda yenilenir. */
export default function DegerlendirmePenceresi({ birim, bekliyor, onClose, onKaydet }: Props) {
    const { showToast } = useToast();
    const [d, setD] = useState(() => bos(birim));
    const [elle, setElle] = useState(!!birim.elleSeviye);
    const [hesap, setHesap] = useState<RiskPuani | null>(null);
    const yaz = (degisen: Partial<Degerlendirme>) => setD(x => ({ ...x, ...degisen }));
    const tamam = OLCUTLER.every(([alan]) => d[alan]);

    const { maliEtki, suistimal, islemHacmi, karmasiklik, kritiklik, kontrolEtkinligi, calisanSayisi, degisim } = d;
    useEffect(() => {
        if (!tamam) { setHesap(null); return; }
        let guncel = true;
        const etkenler: Etkenler = { maliEtki, suistimal, islemHacmi, karmasiklik, kritiklik, kontrolEtkinligi, calisanSayisi, degisim };
        const bekle = setTimeout(() => {
            evrenApi.onizle(birim.id, etkenler).then(y => { if (guncel) setHesap(y.hesap); }).catch(e => showToast(getUserErrorMessage(e, 'Puan hesaplanamadı.'), 'error'));
        }, 150);
        return () => { guncel = false; clearTimeout(bekle); };
    }, [birim.id, tamam, maliEtki, suistimal, islemHacmi, karmasiklik, kritiklik, kontrolEtkinligi, calisanSayisi, degisim, showToast]);

    const secilmeyen = OLCUTLER.filter(([alan]) => !d[alan]).length;
    const eksik = eksikler(secilmeyen > 0 && `${secilmeyen} ölçüt daha seçilecek.`, elle && !d.elleSeviye && 'Risk seviyesini seçin.', elle && yazin(d.elleGerekce, 'Gerekçeyi', 10));
    return (
        <Modal
            isOpen onClose={onClose} title="Risk Değerlendirmesi" altBaslik={birim.name} size="2xl" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} loading={bekliyor} disabled={eksik} onSubmit={() => onKaydet({ ...d, ...(!elle && { elleSeviye: null, elleGerekce: null }) })} />}
        >
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_330px] lg:gap-8">
                <div className="min-w-0 space-y-5">
                    {OLCUTLER.map(([alan, ad, soru, degerler, anlamlar]) => (
                        <div key={alan} role="group" aria-label={ad}>
                            <p className="mb-2 text-sm text-slate-500"><strong className="mr-2 font-semibold text-slate-900">{ad}</strong>{soru}</p>
                            <RadioGroup kart={3} value={d[alan] ?? ''} onChange={v => yaz({ [alan]: v })} options={degerler.map((x, i) => ({ value: x, label: x, description: anlamlar[i] }))} />
                        </div>
                    ))}
                    <div role="group" aria-label="Son bir yılda değişenler">
                        <p className="mb-2 text-sm text-slate-500"><strong className="mr-2 font-semibold text-slate-900">Son Bir Yılda Değişenler</strong>Hiçbiri değişmediyse boş bırakın.</p>
                        <div className="flex flex-col items-start gap-2">
                            {DEGISIMLER.map(x => <Checkbox key={x} checked={d.degisim.includes(x)} label={DEGISENLER[x]} onChange={v => yaz({ degisim: DEGISIMLER.filter(y => (y === x ? v : d.degisim.includes(y))) })} />)}
                        </div>
                    </div>
                    <FormInput
                        label="Çalışan Sayısı" type="number" min={0} max={100000} className="sm:w-1/2" value={d.calisanSayisi ?? ''}
                        onChange={e => yaz({ calisanSayisi: e.target.value ? Math.max(0, Math.trunc(Number(e.target.value))) : null })}
                    />
                    <FormTextarea label="Değerlendirme Notu" rows={3} maxLength={4000} placeholder="Seçimlerinizin nedenlerini yazın" value={d.degerlendirmeNotu ?? ''} onChange={e => yaz({ degerlendirmeNotu: e.target.value })} />
                    <div className="space-y-4 rounded-xl border border-slate-200 p-4">
                        <AyarSatiri ad="Risk Seviyesini Elle Seç" aciklama="Puan, bildiğiniz bir riski yansıtmıyorsa kullanın" acik={elle} onDegis={setElle} />
                        {elle && (
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[200px_minmax(0,1fr)]">
                                <CustomSelect label="Risk Seviyesi" required placeholder="Seviye seçin" value={d.elleSeviye ?? ''} onChange={v => yaz({ elleSeviye: v as Degerlendirme['elleSeviye'] })} options={secenekler([...SEVIYELER])} />
                                <FormTextarea label="Gerekçe" required rows={2} maxLength={1000} placeholder="En az 10 karakter" value={d.elleGerekce ?? ''} onChange={e => yaz({ elleGerekce: e.target.value })} />
                            </div>
                        )}
                    </div>
                </div>
                <aside className="min-w-0 lg:border-l lg:border-slate-200 lg:pl-8">
                    <div className="lg:sticky lg:top-0">
                        <p className="mb-3 text-kart font-bold text-slate-900">Risk Puanı</p>
                        {hesap ? <PuanDokumu hesap={hesap} elleSeviye={elle ? d.elleSeviye : null} /> : <EmptyState variant="minimal" icon={Gauge} title="Puan henüz hesaplanmadı" description="Altı ölçütün hepsini seçin." />}
                    </div>
                </aside>
            </div>
        </Modal>
    );
}
