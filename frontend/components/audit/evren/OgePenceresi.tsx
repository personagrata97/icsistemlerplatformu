'use client';

import React, { useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { secenekler } from '@/lib/alanlar';
import { getUserErrorMessage } from '@/lib/error-utils';
import { evrenApi, type AlinabilirKontrol, type Oge, type SurecBilgisi, type SurecKontroluBilgisi, type SurecRiskiBilgisi } from '@/lib/evren';
import { KONTROL_TURLERI, PUANLAR, SIKLIKLAR, UYGULAMA_BICIMLERI } from '@/lib/kontrol';
import { yazin } from '@/lib/kapali';

type Bilgi = SurecBilgisi & SurecRiskiBilgisi & SurecKontroluBilgisi;
const BASLIK: Record<Oge, [string, string]> = { surec: ['Yeni Süreç', 'Süreci Düzenle'], risk: ['Yeni Risk', 'Riski Düzenle'], kontrol: ['Yeni Kontrol', 'Kontrolü Düzenle'] };
const ALANLAR: Record<Oge, (keyof Bilgi)[]> = { surec: ['name', 'description', 'owner'], risk: ['name', 'description', 'olasilik', 'etki'], kontrol: ['name', 'description', 'owner', 'type', 'frequency', 'method', 'controlItemId'] };

interface Props {
    oge: Oge;
    birimId: string;
    /** Yeni süreçte birimin, yeni riskte sürecin, yeni kontrolde riskin kimliği */
    ustId: string;
    altBaslik: string;
    ilk?: Partial<Bilgi> & { id: string };
    onClose: () => void;
    onKaydedildi: () => void;
}

/** Birimin süreci, riski ya da kontrolü */
export default function OgePenceresi({ oge, birimId, ustId, altBaslik, ilk, onClose, onKaydedildi }: Props) {
    const { showToast } = useToast();
    const [b, setB] = useState<Partial<Bilgi>>(() => Object.fromEntries(ALANLAR[oge].map(a => [a, ilk?.[a] ?? (a === 'name' ? '' : null)])));
    const [envanter, setEnvanter] = useState<AlinabilirKontrol[]>([]);
    const [bekliyor, setBekliyor] = useState(false);
    useEffect(() => {
        if (oge === 'kontrol') evrenApi.alinabilir(birimId).then(a => setEnvanter(a.envanter.filter(k => !k.ekli || k.anahtar === ilk?.controlItemId))).catch(e => showToast(getUserErrorMessage(e, 'Kontroller okunamadı.'), 'error'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [oge, birimId, showToast]);

    const yaz = (degisen: Partial<Bilgi>) => setB(x => ({ ...x, ...degisen }));
    const metin = (alan: 'name' | 'description' | 'owner') => ({ value: b[alan] ?? '', onChange: (e: { target: { value: string } }) => yaz({ [alan]: e.target.value }) });
    const secim = (alan: 'type' | 'frequency' | 'method', degerler: string[]) => ({ value: b[alan] ?? '', onChange: (v: string | string[]) => yaz({ [alan]: v || null }), options: [{ value: '', label: 'Belirlenmedi' }, ...secenekler(degerler)] });
    const puan = (alan: 'olasilik' | 'etki') => ({ value: String(b[alan] ?? ''), onChange: (v: string | string[]) => yaz({ [alan]: v ? Number(v) : null }), options: [{ value: '', label: 'Belirlenmedi' }, ...PUANLAR] });
    const bagli = !!b.controlItemId;

    const kaydet = async () => {
        setBekliyor(true);
        try {
            await (ilk ? evrenApi.ogeGuncelle(oge, ilk.id, b) : evrenApi.ogeEkle(oge, ustId, b));
            showToast('Kaydedildi.', 'success');
            onKaydedildi();
            onClose();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Kayıt yapılamadı.'), 'error');
            setBekliyor(false);
        }
    };

    return (
        <Modal isOpen onClose={onClose} title={BASLIK[oge][ilk ? 1 : 0]} altBaslik={altBaslik} size={oge === 'kontrol' ? 'lg' : 'md'} isBusy={bekliyor} footer={<ModalFooter onCancel={onClose} loading={bekliyor} disabled={yazin(b.name, { surec: 'Sürecin adını', risk: 'Riskin adını', kontrol: 'Kontrolün adını' }[oge])} onSubmit={kaydet} />}>
            <div className="space-y-4">
                {oge === 'kontrol' && (envanter.length > 0 || bagli) && (
                    <>
                        <CustomSelect
                            label="İç Kontrol Envanterindeki Kontrol" isSearchable value={b.controlItemId ?? ''} options={[{ value: '', label: 'Envantere bağlı değil' }, ...envanter.map(k => ({ value: k.anahtar, label: `${k.kod} ${k.kontrol}` }))]}
                            onChange={v => { const k = envanter.find(x => x.anahtar === v); yaz({ controlItemId: k?.anahtar ?? null, ...(k && { name: k.kontrol }) }); }}
                        />
                        {bagli && <p className="text-sm text-slate-600">Kontrolün bilgileri İç Kontrol envanterinden gelir. Orada değişirse burada da değişir.</p>}
                    </>
                )}
                {!bagli && (
                    <>
                        <FormInput label={{ surec: 'Sürecin Adı', risk: 'Riskin Adı', kontrol: 'Kontrolün Adı' }[oge]} required maxLength={{ surec: 200, risk: 300, kontrol: 250 }[oge]} {...metin('name')} />
                        <FormTextarea label={oge === 'kontrol' ? 'Nasıl Uygulanır?' : 'Açıklama'} rows={3} maxLength={oge === 'kontrol' ? 4000 : 2000} {...metin('description')} />
                        {oge === 'surec' && <FormInput label="Süreç Sahibi" maxLength={200} placeholder="Süreçten sorumlu kişi ya da görev" {...metin('owner')} />}
                        {oge === 'risk' && (
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <CustomSelect label="Olasılık" {...puan('olasilik')} />
                                <CustomSelect label="Etki" {...puan('etki')} />
                            </div>
                        )}
                        {oge === 'kontrol' && (
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <CustomSelect label="Tür" {...secim('type', KONTROL_TURLERI)} />
                                <CustomSelect label="Uygulama Biçimi" {...secim('method', UYGULAMA_BICIMLERI)} />
                                <CustomSelect label="Uygulama Sıklığı" {...secim('frequency', SIKLIKLAR)} />
                                <FormInput label="Kontrol Sorumlusu" maxLength={200} {...metin('owner')} />
                            </div>
                        )}
                    </>
                )}
            </div>
        </Modal>
    );
}
