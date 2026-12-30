'use client';

import React, { useMemo, useState } from 'react';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import { useAuth } from '@/context/AuthContext';
import { kullaniciApi } from '@/lib/erisim-api';
import Checkbox from '@/components/ui/Checkbox';
import CustomSelect from '@/components/ui/CustomSelect';
import FieldLabel from '@/components/ui/FieldLabel';
import FormInput from '@/components/ui/FormInput';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { getUserErrorMessage } from '@/lib/error-utils';
import { secimler, useSecenekler } from '@/lib/listeler-api';
import { modulAdi, organizationApi, YURUTULEN_MODULLER, type BirimGirdisi, type Calisan, type YonetilenBirim } from '@/lib/organization-api';
import { eksikler, yazin } from '@/lib/kapali';

const EPOSTA = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export interface BirimBaslangici { birim?: YonetilenBirim; ustId?: string | null; ad?: string }

/** Yeni birim ya da birimin düzenlenmesi */
export default function BirimPenceresi({ baslangic: { birim: b, ustId, ad }, birimler, kisiler, onClose, onKaydedildi }: { baslangic: BirimBaslangici; birimler: YonetilenBirim[]; kisiler: Calisan[]; onClose: () => void; onKaydedildi: () => void }) {
    const { showToast } = useToast();
    const { yetkili, user } = useAuth();
    const [rolVer, setRolVer] = useState(true);
    const ilk = useMemo<BirimGirdisi>(() => ({
        name: b?.name ?? ad ?? '', code: b?.code ?? '', type: b?.type ?? '', parentId: b ? b.parentId : ustId ?? null, moduller: b?.moduller ?? [],
        sorumluId: b?.sorumlu?.id ?? null, vekilId: b?.vekil?.id ?? null, eposta: b?.eposta ?? '', bilgiEpostalari: b?.bilgiEpostalari ?? [],
    }), [b, ustId, ad]);
    const turler = useSecenekler('BIRIM_TURU');
    const [form, setForm] = useState(ilk);
    const [suruyor, setSuruyor] = useState(false);
    const yaz = (alan: Partial<BirimGirdisi>) => setForm(f => ({ ...f, ...alan }));

    // Birim kendi altına bağlanamaz; liste ağaç sırasında olduğu için alt birimler hemen ardından gelir.
    const secilemez = useMemo(() => {
        const kimlikler = new Set<string>(b ? [b.id] : []);
        for (const x of birimler) if (x.parentId && kimlikler.has(x.parentId)) kimlikler.add(x.id);
        return kimlikler;
    }, [b, birimler]);
    const kisiSecenekleri = (secili: { id: string; ad: string } | null | undefined, digerId: string | null) => [
        { value: '', label: 'Seçilmedi' },
        ...(secili && !kisiler.some(k => k.id === secili.id) ? [{ value: secili.id, label: secili.ad, subtitle: 'Görevden ayrıldı' }] : []),
        ...kisiler.map(k => ({ value: k.id, label: k.ad, subtitle: [k.unvan, k.birim].filter(Boolean).join(' · ') || undefined, disabled: k.id === digerId && 'Sorumlu ve vekil aynı kişi olamaz' })),
    ];
    // Sorumlu e-postayı alır, kaydı açıp yanıtlayabilmesi için ayrıca Birim Kullanıcısı rolü gerekir.
    const yanitlayamayan = (form.sorumluId ? [[form.sorumluId, 'sorumlusu'], [form.vekilId, 'vekili']] : []).flatMap(([id, gorev]) => { const k = kisiler.find(x => x.id === id && !x.yanitlar); return k ? [{ ...k, gorev }] : []; });
    const verilecek = yetkili('ADMIN:USER_MANAGE') ? yanitlayamayan.filter(k => !k.rolBekliyor && k.id !== user?.id) : [];
    const adDegisti = !!b && form.name.trim() !== b.name;
    const bozuk = form.bilgiEpostalari.filter(e => !EPOSTA.test(e));

    const kaydet = async () => {
        setSuruyor(true);
        try {
            const s = await organizationApi.kaydet(b?.id ?? null, { ...form, name: form.name.trim(), vekilId: form.sorumluId ? form.vekilId : null });
            const adi = form.name.trim();
            for (const k of rolVer ? verilecek : []) {
                try {
                    await kullaniciApi.yanitYetkisi(k.id, `${adi} biriminin ${k.gorev} olarak tanımlandı.`);
                    showToast(`${k.ad} artık birime gelen kayıtları yanıtlayabilir.`, 'success');
                } catch (e) {
                    showToast(`Birim kaydedildi, ${k.ad} için rol verilemedi. ${getUserErrorMessage(e, '')}`, 'warning');
                }
            }
            showToast(b ? (s.degisenKayit ? `Birim güncellendi, ${s.degisenKayit.toLocaleString('tr-TR')} kayıtta adı değişti.` : 'Birim güncellendi.') : 'Birim eklendi.', 'success');
            onKaydedildi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Birim kaydedilemedi.'), 'error');
            setSuruyor(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onClose} size="lg" title={b ? 'Birimi Düzenle' : 'Yeni Birim'} altBaslik={b?.name} isBusy={suruyor} kaydedilmemis={JSON.stringify(form) !== JSON.stringify(ilk)}
            footer={<ModalFooter onCancel={onClose} submitText="Kaydet" loading={suruyor} disabled={eksikler(yazin(form.name, 'Birim adını', 2), !form.type && 'Birim türünü seçin.', bozuk.length > 0 && `E-posta adresini düzeltin: ${bozuk.join(', ')}`)} onSubmit={kaydet} />}
        >
            <div className="space-y-6">
                <Bolum baslik="Birim">
                    <div className="sm:col-span-2"><FormInput label="Birim adı" required maxLength={200} value={form.name} onChange={e => yaz({ name: e.target.value })} placeholder="Örnek: Tahsisat Servisi" helperText={adDegisti && b.kayit.toplam ? `Bu adın geçtiği ${b.kayit.toplam.toLocaleString('tr-TR')} kayıtta da ad değişir.` : undefined} /></div>
                    <CustomSelect label="Birim türü" required value={form.type} onChange={v => yaz({ type: String(v) })} placeholder="Tür seçin" options={secimler(turler, b?.type)} />
                    <FormInput label="Birim kodu" maxLength={20} value={form.code} onChange={e => yaz({ code: e.target.value.toLocaleUpperCase('tr-TR') })} placeholder="Boş bırakılırsa addan üretilir" helperText="Bulgu numaralarının başında yer alır." />
                    <div className="sm:col-span-2">
                        <CustomSelect
                            label="Bağlı olduğu birim" showSearch value={form.parentId ?? ''} onChange={v => yaz({ parentId: String(v) || null })}
                            options={[{ value: '', label: 'En üstte' }, ...birimler.filter(x => (x.isActive || x.id === b?.parentId) && !secilemez.has(x.id)).map(x => ({ value: x.id, label: x.name, subtitle: birimler.find(u => u.id === x.parentId)?.name }))]}
                        />
                    </div>
                    {(!b || b.isActive) && (
                        <div className="space-y-2 sm:col-span-2">
                            <FieldLabel label="Yürüttüğü modüller" />
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {YURUTULEN_MODULLER.map(m => {
                                    const baska = birimler.find(x => x.id !== b?.id && x.isActive && x.moduller.includes(m));
                                    return <div key={m}><Checkbox id={`modul-${m}`} disabled={baska && `Bu modülü ${baska.name} yürütüyor.`} checked={form.moduller.includes(m)} onChange={v => yaz({ moduller: v ? [...form.moduller, m] : form.moduller.filter(x => x !== m) })} label={modulAdi(m)} />{baska && <p className="pl-[30px] text-xs text-slate-500">{baska.name} yürütüyor</p>}</div>;
                                })}
                            </div>
                        </div>
                    )}
                </Bolum>
                <Bolum baslik="Sorumlular ve iletişim">
                    <CustomSelect label="Birim sorumlusu" showSearch value={form.sorumluId ?? ''} onChange={v => yaz({ sorumluId: String(v) || null })} options={kisiSecenekleri(b?.sorumlu, form.vekilId)} />
                    <CustomSelect label="Vekil" showSearch disabled={!form.sorumluId && 'Önce birim sorumlusunu seçin.'} value={form.sorumluId ? form.vekilId ?? '' : ''} onChange={v => yaz({ vekilId: String(v) || null })} options={kisiSecenekleri(b?.vekil, form.sorumluId)} />
                    {yanitlayamayan.length > 0 && (
                        <div className="space-y-2 sm:col-span-2">
                            <Alert variant="warning" size="sm" title="Birime gelen kayıtları yanıtlayamaz" description={`${yanitlayamayan.map(k => `${k.ad}${k.rolBekliyor ? ' (rol değişikliği onay bekliyor)' : ''}`).join(', ')} e-postaları alır. Kaydı portalda açıp yanıtlaması için Birim Kullanıcısı rolü de gerekir.${verilecek.length || yanitlayamayan.every(k => k.rolBekliyor) ? '' : ' Rolü kullanıcıları yöneten başka bir sistem yöneticisi verebilir.'}`} />
                            {verilecek.length > 0 && <Checkbox id="rol-ver" checked={rolVer} onChange={setRolVer} label="Kaydederken bu rolü ver" />}
                        </div>
                    )}
                    <FormInput label="Birim e-postası" type="email" maxLength={200} value={form.eposta} onChange={e => yaz({ eposta: e.target.value })} placeholder="birim@kurum.com.tr" />
                    <div>
                        <CustomSelect label="Bilgi için adresler" isMulti isCreatable value={form.bilgiEpostalari} onChange={v => yaz({ bilgiEpostalari: [v].flat().map(e => e.trim()) })} placeholder="Adres yazıp ekleyin" options={form.bilgiEpostalari.map(e => ({ value: e, label: e }))} error={bozuk.length > 0} />
                        {bozuk.length > 0 && <p className="mt-1.5 text-xs text-red-600">{bozuk[0]} geçerli bir e-posta adresi değil.</p>}
                    </div>
                </Bolum>
            </div>
        </Modal>
    );
}

const Bolum = ({ baslik, children }: { baslik: string; children: React.ReactNode }) => (
    <section className="space-y-3"><p className="text-sm font-bold text-slate-800">{baslik}</p><div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{children}</div></section>
);
