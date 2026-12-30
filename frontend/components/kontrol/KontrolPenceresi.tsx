'use client';

import React, { useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import Checkbox from '@/components/ui/Checkbox';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { secenekler } from '@/lib/alanlar';
import { kontrolApi } from '@/lib/control-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { aralikAdi, BILESENLER, KONTROL_TURLERI, PUANLAR, SIKLIKLAR, TEST_ARALIKLARI, UYGULAMA_BICIMLERI, type FormBilgileri, type KontrolBilgisi } from '@/lib/kontrol';
import { eksikler, yazin } from '@/lib/kapali';

const BOS: KontrolBilgisi = {
    title: '', description: '', processName: '', riskTitle: '', dayanak: '', department: '', ownerId: null, type: 'Önleyici', method: 'Elle', frequency: 'Aylık', component: 'Kontrol Faaliyetleri',
    keyControl: false, likelihood: null, impact: null, testAraligi: 12,
};
/** Kaydın formda düzenlenen alanları */
export const kontrolBilgisi = (k: KontrolBilgisi) => Object.fromEntries((Object.keys(BOS) as (keyof KontrolBilgisi)[]).map(a => [a, k[a] ?? BOS[a]])) as unknown as KontrolBilgisi;

interface KontrolPenceresiProps { altBaslik?: string; ilk?: KontrolBilgisi; bekliyor: boolean; onClose: () => void; onKaydet: (k: KontrolBilgisi) => void }

/** Kontrol tanımlama ve düzenleme penceresi */
export default function KontrolPenceresi({ altBaslik, ilk, bekliyor, onClose, onKaydet }: KontrolPenceresiProps) {
    const { showToast } = useToast();
    const [k, setK] = useState<KontrolBilgisi>(ilk ?? BOS);
    const [form, setForm] = useState<FormBilgileri | null>(null);
    useEffect(() => { kontrolApi.formBilgileri().then(setForm).catch(e => showToast(getUserErrorMessage(e, 'Birimler okunamadı.'), 'error')); }, [showToast]);

    const alan = (ad: keyof KontrolBilgisi) => ({ value: String(k[ad] ?? ''), onChange: (e: { target: { value: string } }) => setK(x => ({ ...x, [ad]: e.target.value })) });
    const secim = (ad: keyof KontrolBilgisi) => ({ value: String(k[ad] ?? ''), onChange: (v: string | string[]) => setK(x => ({ ...x, [ad]: v })) });
    const puan = (ad: 'likelihood' | 'impact') => ({ value: String(k[ad] ?? ''), onChange: (v: string | string[]) => setK(x => ({ ...x, [ad]: v ? Number(v) : null })), options: [{ value: '', label: 'Belirlenmedi' }, ...PUANLAR] });
    const kisiler = form?.birimler.find(b => b.birim === k.department)?.kisiler ?? [];
    const surecler = [...new Set([...(form?.surecler ?? []), ...(k.processName ? [k.processName] : [])])];

    return (
        <Modal
            isOpen onClose={onClose} title={ilk ? 'Kontrolü Düzenle' : 'Yeni Kontrol'} altBaslik={altBaslik} size="xl" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} submitText="Kaydet" loading={bekliyor} disabled={eksikler(yazin(k.title, 'Kontrolün adını'), !k.department && 'Birim seçin.', yazin(k.processName, 'Süreci'), yazin(k.riskTitle, 'Karşıladığı riski'))} onSubmit={() => onKaydet(k)} />}
        >
            <div className="space-y-4">
                <FormInput label="Kontrolün Adı" required maxLength={250} {...alan('title')} />
                <FormTextarea label="Nasıl Uygulanır?" rows={3} maxLength={4000} {...alan('description')} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <CustomSelect label="Birim" required placeholder={form ? 'Birim seçin' : 'Birimler yükleniyor...'} value={k.department} onChange={v => setK(x => ({ ...x, department: String(v), ownerId: null }))} options={(form?.birimler ?? []).map(b => ({ value: b.birim, label: b.birim }))} />
                    <CustomSelect
                        label="Kontrol Sorumlusu" disabled={!k.department && 'Önce birim seçin.'} value={k.ownerId ?? ''} onChange={v => setK(x => ({ ...x, ownerId: v ? String(v) : null }))}
                        options={[{ value: '', label: 'Belirlenmedi' }, ...kisiler.map(p => ({ value: p.id, label: p.ad, subtitle: p.unvan ?? undefined }))]}
                    />
                    <CustomSelect label="Süreç" required isCreatable placeholder="Süreç seçin ya da yazın" {...secim('processName')} options={secenekler(surecler)} />
                    <FormInput label="Karşıladığı Risk" required maxLength={300} {...alan('riskTitle')} />
                    <CustomSelect label="Kontrol Olmasaydı Olasılık" {...puan('likelihood')} />
                    <CustomSelect label="Kontrol Olmasaydı Etki" {...puan('impact')} />
                    <CustomSelect label="Tür" required {...secim('type')} options={secenekler(KONTROL_TURLERI)} />
                    <CustomSelect label="Uygulama Biçimi" required {...secim('method')} options={secenekler(UYGULAMA_BICIMLERI)} />
                    <CustomSelect label="Uygulama Sıklığı" required {...secim('frequency')} options={secenekler(SIKLIKLAR)} />
                    <CustomSelect
                        label="Test Aralığı" required value={String(k.testAraligi)} onChange={v => setK(x => ({ ...x, testAraligi: Number(v) }))}
                        options={[...new Set([...TEST_ARALIKLARI, k.testAraligi])].sort((a, b) => a - b).map(ay => ({ value: String(ay), label: aralikAdi(ay) }))}
                    />
                    <CustomSelect label="İç Kontrol Bileşeni" required {...secim('component')} options={secenekler(BILESENLER)} />
                    <FormInput label="Dayanak" maxLength={500} placeholder="Mevzuat maddesi ya da kurum içi düzenleme" {...alan('dayanak')} />
                </div>
                <Checkbox checked={k.keyControl} onChange={keyControl => setK(x => ({ ...x, keyControl }))} label="Anahtar kontrol: çalışmazsa risk başka bir kontrolle karşılanmaz" />
            </div>
        </Modal>
    );
}
