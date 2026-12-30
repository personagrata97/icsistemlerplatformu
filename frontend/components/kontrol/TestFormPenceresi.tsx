'use client';

import React, { useState } from 'react';
import { KontrolSecimi } from '@/components/kontrol/EksiklikFormPenceresi';
import CustomSelect from '@/components/ui/CustomSelect';
import DatePicker from '@/components/ui/DatePicker';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { gunu, secenekler } from '@/lib/alanlar';
import { SONUC_ADI, TEST_TURU_ADI, TEST_YONTEMLERI, type TestBilgisi } from '@/lib/kontrol';
import { eksikler } from '@/lib/kapali';

interface TestFormPenceresiProps { altBaslik?: string; ilk?: TestBilgisi; controlId?: string; bekliyor: boolean; onClose: () => void; onKaydet: (t: TestBilgisi, controlId: string) => void }

/** Kontrol testi başlatma ve düzenleme penceresi. Sonuç, onaya gönderilene kadar boş bırakılabilir. */
export default function TestFormPenceresi({ altBaslik, ilk, controlId, bekliyor, onClose, onKaydet }: TestFormPenceresiProps) {
    const [kontrol, setKontrol] = useState(controlId ?? '');
    const [t, setT] = useState<TestBilgisi>(() => (ilk ? {
        donemBas: ilk.donemBas?.slice(0, 10) ?? '', donemSon: ilk.donemSon?.slice(0, 10) ?? '', testDate: ilk.testDate.slice(0, 10), testType: ilk.testType, testMethod: ilk.testMethod,
        populationSize: ilk.populationSize, sampleSize: ilk.sampleSize, deviationCount: ilk.deviationCount, result: ilk.result, description: ilk.description ?? '',
    } : { donemBas: '', donemSon: '', testDate: gunu(new Date()), testType: 'ISLEYIS', testMethod: TEST_YONTEMLERI[0], populationSize: null, sampleSize: null, deviationCount: 0, result: null, description: '' }));
    const yaz = (y: Partial<TestBilgisi>) => setT(o => ({ ...o, ...y }));
    const sayi = (ad: 'populationSize' | 'sampleSize' | 'deviationCount') => ({
        inputMode: 'numeric' as const, value: t[ad] === null ? '' : String(t[ad]),
        onChange: (e: { target: { value: string } }) => { const v = e.target.value.replace(/\D/g, '').slice(0, 9); yaz({ [ad]: v === '' ? (ad === 'deviationCount' ? 0 : null) : Number(v) }); },
    });
    const isleyis = t.testType === 'ISLEYIS';
    const oran = t.sampleSize ? Math.round((t.deviationCount / t.sampleSize) * 1000) / 10 : null;

    return (
        <Modal
            isOpen onClose={onClose} title={ilk ? 'Testi Düzenle' : 'Yeni Kontrol Testi'} altBaslik={altBaslik} size="lg" isBusy={bekliyor}
            footer={
                <ModalFooter
                    onCancel={onClose} submitText="Kaydet" loading={bekliyor} disabled={eksikler(!ilk && !kontrol && 'Kontrol seçin.', !t.donemBas && 'Test edilen dönemin başını seçin.', !t.donemSon && 'Dönemin sonunu seçin.', !t.testDate && 'Test tarihini seçin.')}
                    onSubmit={() => onKaydet({ ...t, ...(!isleyis && { populationSize: null, sampleSize: null, deviationCount: 0 }) }, kontrol)}
                />
            }
        >
            <div className="space-y-4">
                {!ilk && !controlId && <KontrolSecimi value={kontrol} onChange={setKontrol} />}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <CustomSelect
                        label="Test Türü" required value={t.testType} onChange={v => yaz({ testType: String(v) })}
                        options={[{ value: 'ISLEYIS', label: TEST_TURU_ADI.ISLEYIS, subtitle: 'Kontrol dönem boyunca uygulandı mı?' }, { value: 'TASARIM', label: TEST_TURU_ADI.TASARIM, subtitle: 'Kontrol riski karşılayacak biçimde kurulmuş mu?' }]}
                    />
                    <CustomSelect label="Yöntem" required value={t.testMethod} onChange={v => yaz({ testMethod: String(v) })} options={secenekler(TEST_YONTEMLERI)} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <DatePicker label="Test Edilen Dönem Başı" required value={t.donemBas ?? ''} onChange={donemBas => yaz({ donemBas })} />
                    <DatePicker label="Dönem Sonu" required value={t.donemSon ?? ''} onChange={donemSon => yaz({ donemSon })} />
                    <DatePicker label="Test Tarihi" required value={t.testDate} onChange={testDate => yaz({ testDate })} />
                </div>
                {isleyis && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <FormInput label="Dönemdeki İşlem Sayısı" {...sayi('populationSize')} />
                        <FormInput label="İncelenen Örnek" {...sayi('sampleSize')} />
                        <FormInput label="Sapma" helperText={oran === null ? undefined : `İncelenenlerin %${oran.toLocaleString('tr-TR')} kadarı`} {...sayi('deviationCount')} />
                    </div>
                )}
                <FormTextarea label="Yapılan Çalışma" rows={5} maxLength={10000} placeholder="Neye baktınız, örneği nasıl seçtiniz, ne gördünüz?" value={t.description ?? ''} onChange={e => yaz({ description: e.target.value })} />
                <CustomSelect label="Sonuç" value={t.result ?? ''} onChange={v => yaz({ result: v ? String(v) : null })} options={[{ value: '', label: 'Henüz belirlenmedi' }, ...secenekler(SONUC_ADI)]} />
            </div>
        </Modal>
    );
}
