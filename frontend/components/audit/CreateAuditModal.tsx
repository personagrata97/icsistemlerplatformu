'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Calendar, FileText, Target } from 'lucide-react';
import { auditApi, type DenetimAkisi } from '@/lib/audit-api';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import DatePicker from '@/components/ui/DatePicker';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import KisiSecimi from '@/components/shared/KisiSecimi';
import useEkipEngelleri from '@/hooks/useEkipEngelleri';
import useCakismaOnayi from '@/hooks/useCakismaOnayi';
import { formatDate } from '@/lib/format-utils';
import { ozelligi, secimler, useSecenekler } from '@/lib/listeler-api';
import type { PlanSatiri } from '@/lib/denetim-plani';
import { getUserErrorMessage } from '@/lib/error-utils';
import { evrenApi, type BirimSecenegi } from '@/lib/evren';

type Sekme = 'genel' | 'kapsam' | 'takvim';

interface CreateAuditModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    /** Verilirse düzenleme */
    denetim?: any;
    /** Düzenlemede hangi bölümlerin değişebileceği; sunucu belirler */
    izin?: Pick<DenetimAkisi, 'planDuzenlenebilir' | 'ekipDuzenlenebilir'>;
    /** Yeni denetimde seçili gelen birim */
    birimId?: string;
    /** Onaylı plandan açılan denetim; birimi ve türü plandaki gibidir */
    planSatiri?: PlanSatiri;
}

const RISKLER = ['Düşük', 'Orta', 'Yüksek', 'Kritik'];
const gun = (t: Date) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
const donemOku = (metin?: string | null) => {
    const m = metin?.match(/(\d{2})\.(\d{2})\.(\d{4})\s*[-–]\s*(\d{2})\.(\d{2})\.(\d{4})/);
    return m ? { ilk: `${m[3]}-${m[2]}-${m[1]}`, son: `${m[6]}-${m[5]}-${m[4]}` } : { ilk: '', son: '' };
};

const baslangic = (denetim: any, birimId?: string, plan?: PlanSatiri) => {
    const bugun = new Date();
    const donem = denetim ? donemOku(denetim.period) : { ilk: `${bugun.getFullYear()}-01-01`, son: gun(bugun) };
    return {
        auditCode: denetim?.auditCode ?? '', title: denetim?.title ?? plan?.title ?? '', type: denetim?.type ?? plan?.auditType ?? '',
        auditableUnitId: denetim?.auditableUnitId ?? plan?.auditableUnitId ?? birimId ?? '', processId: denetim?.processId ?? '', riskLevel: denetim?.riskLevel ?? plan?.riskLevel ?? 'Orta',
        donemIlk: donem.ilk, donemSon: donem.son,
        objective: denetim?.objective ?? '', scope: denetim?.scope ?? '', methodology: denetim?.methodology ?? '', criteria: denetim?.criteria ?? '',
        plannedStartDate: (denetim?.plannedStartDate ?? plan?.startDate)?.slice(0, 10) ?? '', plannedEndDate: (denetim?.plannedEndDate ?? plan?.endDate)?.slice(0, 10) ?? '',
        supervisorId: denetim?.supervisorId ?? '', auditors: (denetim?.team ?? []).map((u: any) => u.id).filter(Boolean) as string[],
    };
};

export default function CreateAuditModal({ isOpen, onClose, onSuccess, denetim, izin, birimId, planSatiri }: CreateAuditModalProps) {
    const { showToast } = useToast();
    const router = useRouter();
    const cakisma = useCakismaOnayi();
    const [sekme, setSekme] = useState<Sekme>('genel');
    const [form, setForm] = useState(() => baslangic(denetim, birimId, planSatiri));
    const [birimler, setBirimler] = useState<BirimSecenegi[] | null>(null);
    const [surecler, setSurecler] = useState<Array<{ id: string; name: string }>>([]);
    const [eksikler, setEksikler] = useState<string[]>([]);
    const [bekleyen, setBekleyen] = useState<'taslak' | 'kayit' | null>(null);
    const duzenleme = !!denetim;
    const planAcik = !duzenleme || !!izin?.planDuzenlenebilir;
    const ekipAcik = !duzenleme || !!izin?.ekipDuzenlenebilir;
    const ekipKapali = !ekipAcik && 'Bu bilgiyi gözetim sorumlusu ya da müdür değiştirir.';
    const planKapali = !planAcik && (ekipKapali || 'Saha çalışması başladığı için değiştirilemez.');

    const yaz = (degisen: Partial<typeof form>) => { setForm(f => ({ ...f, ...degisen })); setEksikler([]); };

    useEffect(() => {
        if (!isOpen) return;
        setForm(baslangic(denetim, birimId, planSatiri));
        setSekme('genel');
        setEksikler([]);
        evrenApi.secim()
            .then(liste => {
                setBirimler(liste);
                const seviye = !denetim && !planSatiri && liste.find(b => b.id === birimId)?.seviye;
                if (seviye) setForm(f => ({ ...f, riskLevel: seviye }));
            })
            .catch(e => { setBirimler([]); showToast(getUserErrorMessage(e, 'Birimler okunamadı.'), 'error'); });
    }, [isOpen, denetim, birimId, planSatiri, showToast]);

    const turler = useSecenekler('DENETIM_TURU');
    const surecDenetimi = ozelligi(turler, form.type) === 'SUREC';
    useEffect(() => {
        setSurecler([]);
        if (!isOpen || !surecDenetimi || !form.auditableUnitId) return;
        let guncel = true;
        evrenApi.surecler(form.auditableUnitId)
            .then(liste => { if (guncel) setSurecler(liste); })
            .catch(e => showToast(getUserErrorMessage(e, 'Süreçler okunamadı.'), 'error'));
        return () => { guncel = false; };
    }, [isOpen, surecDenetimi, form.auditableUnitId, showToast]);

    const engeller = useEkipEngelleri(isOpen && sekme === 'takvim' ? { birimId: form.auditableUnitId, tur: form.type, baslangic: form.plannedStartDate, bitis: form.plannedEndDate, auditId: denetim?.id } : null);
    const birim = birimler?.find(b => b.id === form.auditableUnitId);
    const eksikleriBul = (taslak: boolean): Array<[Sekme, string]> => {
        const liste: Array<[Sekme, string | false]> = [
            ['genel', !form.title.trim() && 'Denetim başlığı'],
            ['genel', !form.type && 'Denetim türü'],
            ['genel', !form.auditableUnitId && !denetim?.department && 'Denetlenecek birim'],
            ['genel', !!form.donemIlk !== !!form.donemSon && 'Denetim döneminin iki tarihi'],
            ['genel', form.donemIlk > form.donemSon && 'Bitişi başlangıcından sonra olan bir denetim dönemi'],
            ['takvim', !!form.plannedEndDate && form.plannedStartDate > form.plannedEndDate && 'Başlangıcından sonra olan bir planlanan bitiş tarihi'],
            ...(taslak || denetim?.status === 'Taslak' ? [] : [
                ['takvim', !form.plannedStartDate && 'Planlanan başlangıç'],
                ['takvim', !form.plannedEndDate && 'Planlanan bitiş'],
                ['takvim', !form.auditors.length && 'En az bir müfettiş'],
            ] as Array<[Sekme, string | false]>),
        ];
        return liste.filter((x): x is [Sekme, string] => !!x[1]);
    };

    const kaydet = async (taslak: boolean) => {
        const eksik = eksikleriBul(taslak);
        if (eksik.length) {
            setEksikler(eksik.map(x => x[1]));
            setSekme(eksik[0][0]);
            return;
        }
        const icerik = { objective: form.objective, scope: form.scope, methodology: form.methodology, criteria: form.criteria };
        const planlama = {
            title: form.title, riskLevel: form.riskLevel, supervisorId: form.supervisorId || null, auditors: form.auditors,
            period: form.donemIlk && form.donemSon ? `${formatDate(form.donemIlk)} - ${formatDate(form.donemSon)}` : '',
        };
        const sabit = {
            auditCode: form.auditCode, type: form.type, processId: surecDenetimi ? form.processId || null : null,
            ...(form.auditableUnitId ? { auditableUnitId: form.auditableUnitId } : {}),
            plannedStartDate: form.plannedStartDate || null, plannedEndDate: form.plannedEndDate || null,
        };
        setBekleyen(taslak ? 'taslak' : 'kayit');
        try {
            const sonuc = await cakisma.calistir(kabul => (duzenleme
                ? auditApi.updateAudit(denetim.id, { ...icerik, ...(ekipAcik ? planlama : {}), ...(planAcik ? sabit : {}), ...kabul })
                : auditApi.createAudit({ ...icerik, ...planlama, ...sabit, taslak, ...(planSatiri ? { planItemId: planSatiri.id } : {}), ...kabul })));
            if (!sonuc) return;
            showToast(duzenleme ? 'Denetim güncellendi.' : taslak ? 'Denetim taslak olarak kaydedildi.' : 'Denetim açıldı.', 'success');
            onSuccess();
            onClose();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Denetim kaydedilemedi.'), 'error');
        } finally {
            setBekleyen(null);
        }
    };

    return (
        <Modal sabitYukseklik
            isOpen={isOpen} onClose={onClose} size="lg" isBusy={!!bekleyen}
            title={duzenleme ? 'Denetimi Düzenle' : 'Yeni Denetim'}
            altBaslik={duzenleme ? [denetim.auditCode, denetim.title].filter(Boolean).join(' · ') : undefined}
            footer={
                <ModalFooter onCancel={onClose} onSubmit={() => kaydet(false)} submitText="Kaydet" loading={bekleyen === 'kayit'} bekle={!!bekleyen}>
                    {!duzenleme && (
                        <Button variant="secondary" onClick={() => kaydet(true)} isLoading={bekleyen === 'taslak'} bekle={!!bekleyen}>Taslak Olarak Kaydet</Button>
                    )}
                </ModalFooter>
            }
        >
            <div className="space-y-5 min-h-[440px]">
                <SegmentedTabs
                    tabs={[
                        { id: 'genel', label: 'Genel Bilgiler', icon: FileText },
                        { id: 'kapsam', label: 'Amaç ve Kapsam', icon: Target },
                        { id: 'takvim', label: 'Takvim ve Ekip', icon: Calendar },
                    ]}
                    activeTab={sekme}
                    onChange={id => setSekme(id as Sekme)}
                />
                {eksikler.length > 0 && <Alert variant="error" size="sm" title="Tamamlanması gereken alanlar" description={`${eksikler.join(', ')}.`} />}

                {sekme === 'genel' && (
                    <div className="space-y-4">
                        {!duzenleme && birimler?.length === 0 && (
                            <Alert
                                variant="warning" size="sm" title="Denetim evreninde birim yok"
                                description="Denetim açabilmek için önce denetlenecek birimleri denetim evrenine ekleyin."
                                action={<Button size="sm" variant="secondary" onClick={() => router.push('/audit/universe')}>Denetim Evreni</Button>}
                            />
                        )}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <CustomSelect
                                label="Denetim Türü" required placeholder="Tür seçin" value={form.type} disabled={planKapali || (!!planSatiri && 'Bu bilgi denetim planından gelir.')}
                                onChange={v => yaz({ type: v as string })}
                                options={secimler(turler, denetim?.type, planSatiri?.auditType)}
                            />
                            <FormInput
                                label="Denetim No" value={form.auditCode} maxLength={40} disabled={planKapali}
                                placeholder={duzenleme ? undefined : 'Boş bırakılırsa sistem verir'}
                                onChange={e => yaz({ auditCode: e.target.value })}
                            />
                            <CustomSelect
                                label="Denetlenecek Birim" required isSearchable value={form.auditableUnitId} disabled={planKapali || (!!planSatiri && 'Bu bilgi denetim planından gelir.') || (birimler?.length === 0 && 'Denetim evreninde birim yok.')} bekle={!birimler}
                                onChange={v => yaz({ auditableUnitId: v as string, processId: '' })}
                                options={(birimler ?? []).map(b => ({ value: b.id, label: b.name, subtitle: b.type }))}
                                placeholder={birimler === null ? 'Birimler okunuyor...' : denetim?.department || 'Birim seçin'}
                            />
                            <CustomSelect
                                label="Risk Seviyesi" value={form.riskLevel} disabled={ekipKapali} onChange={v => yaz({ riskLevel: v as string })}
                                options={RISKLER.map(r => ({ value: r, label: r }))}
                            />
                            {surecDenetimi && form.auditableUnitId && (
                                <div className="md:col-span-2">
                                    <CustomSelect
                                        label="Denetlenecek Süreç" isSearchable value={form.processId} disabled={planKapali || (!surecler.length && 'Bu birimde tanımlı süreç yok.')}
                                        onChange={v => {
                                            const surec = surecler.find(s => s.id === v);
                                            const oneri = form.title === '' || surecler.some(s => form.title === `${birim?.name} ${s.name} Süreci Denetimi`);
                                            yaz({ processId: v as string, ...(oneri && surec ? { title: `${birim?.name} ${surec.name} Süreci Denetimi` } : {}) });
                                        }}
                                        options={surecler.map(s => ({ value: s.id, label: s.name }))}
                                        placeholder={surecler.length ? 'Süreç seçin' : 'Bu birimde tanımlı süreç yok'}
                                    />
                                </div>
                            )}
                        </div>
                        <FormInput
                            label="Denetim Başlığı" required maxLength={300} value={form.title} disabled={ekipKapali}
                            placeholder={`Örn: Kadıköy Şubesi ${new Date().getFullYear()} Yılı Denetimi`} onChange={e => yaz({ title: e.target.value })}
                        />
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <DatePicker label="İncelenen Dönem Başlangıcı" value={form.donemIlk} disabled={ekipKapali} onChange={v => yaz({ donemIlk: v })} />
                            <DatePicker label="İncelenen Dönem Bitişi" value={form.donemSon} disabled={ekipKapali} onChange={v => yaz({ donemSon: v })} />
                        </div>
                    </div>
                )}

                {sekme === 'kapsam' && (
                    <div className="space-y-4">
                        <FormTextarea label="Amaç" rows={3} maxLength={10000} placeholder="Bu denetimle neyi öğrenmek istiyorsunuz?" value={form.objective} onChange={e => yaz({ objective: e.target.value })} />
                        <FormTextarea label="Kapsam" rows={3} maxLength={10000} placeholder="İncelenecek süreçler ve işlemler, varsa kapsam dışında kalanlar" value={form.scope} onChange={e => yaz({ scope: e.target.value })} />
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <FormTextarea label="Yöntem" rows={3} maxLength={10000} placeholder="Örnekleme, görüşme, veri analizi, yerinde inceleme" value={form.methodology} onChange={e => yaz({ methodology: e.target.value })} />
                            <FormTextarea label="Ölçütler" rows={3} maxLength={10000} placeholder="İlgili mevzuat, politika ve prosedürler" value={form.criteria} onChange={e => yaz({ criteria: e.target.value })} />
                        </div>
                    </div>
                )}

                {sekme === 'takvim' && (
                    <div className="space-y-4">
                        {duzenleme && ekipAcik && !planAcik && (
                            <p className="text-sm text-slate-600">Saha çalışması başladığı için tarihler sabittir. Bitişi ileri almak için denetim sayfasında Süre Uzat işlemini kullanın.</p>
                        )}
                        {!ekipAcik && <p className="text-sm text-slate-600">Takvimi ve ekibi gözetim sorumlusu ya da müdür değiştirir.</p>}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <DatePicker label="Planlanan Başlangıç" required value={form.plannedStartDate} disabled={planKapali} onChange={v => yaz({ plannedStartDate: v })} />
                            <DatePicker label="Planlanan Bitiş" required value={form.plannedEndDate} disabled={planKapali} onChange={v => yaz({ plannedEndDate: v })} />
                            <KisiSecimi
                                label="Gözetim Sorumlusu" engeller={engeller} value={form.supervisorId} disabled={ekipKapali} haric={form.auditors}
                                placeholder="Gözetim sorumlusu seçin" onChange={v => yaz({ supervisorId: v as string })}
                            />
                            <KisiSecimi
                                label="Müfettişler" engeller={engeller} required coklu value={form.auditors} disabled={ekipKapali} haric={form.supervisorId ? [form.supervisorId] : []}
                                placeholder="Müfettiş seçin" onChange={v => yaz({ auditors: v as string[] })}
                            />
                        </div>
                    </div>
                )}
            </div>
            {cakisma.pencere}
        </Modal>
    );
}
