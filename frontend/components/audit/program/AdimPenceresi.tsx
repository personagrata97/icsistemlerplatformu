'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { orneklemApi } from '@/lib/orneklem-api';
import { Download, Plus } from 'lucide-react';
import KanitEkleModal from '@/components/shared/kanit/KanitEkleModal';
import KanitListesi from '@/components/shared/kanit/KanitListesi';
import AkisIslemleri from '@/components/ui/AkisIslemleri';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import KayitBaglantisi from '@/components/ui/KayitBaglantisi';
import CodeBadge from '@/components/ui/CodeBadge';
import CustomSelect from '@/components/ui/CustomSelect';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import StatusBadge from '@/components/ui/StatusBadge';
import { useToast } from '@/components/Toast';
import { auditApi } from '@/lib/audit-api';
import { belgeIndir, type BelgeBicimi } from '@/lib/belgeler';
import type { Kanit } from '@/lib/kanit-api';
import { ADIM, ETKINLIK, programApi, TEST_SONUCU, type AdimIslemi, type AdimSonucu, type ProgramAdimi } from '@/lib/calisma-programi';
import { getUserErrorMessage } from '@/lib/error-utils';
import { surecRiski } from '@/lib/evren';
import { kimNeZaman } from '@/lib/format-utils';
import { DEGISIKLIK_YOK, ONCE_KAYDEDIN } from '@/lib/kapali';

const BASARILI: Record<AdimIslemi, string> = {
    GERI_CEK: 'Test adımı geri çekildi.',
    ONAYA_GONDER: 'Test adımı onaya gönderildi.',
    REVIZYON_ISTE: 'Test adımı revizyona gönderildi.',
    ONAYLA: 'Test adımı onaylandı.',
    YENIDEN_AC: 'Test adımı yeniden açıldı.',
};
const secenekler = (o: Record<string, string>) => Object.values(o).map(v => ({ value: v, label: v }));
const sonucAlanlari = (a: ProgramAdimi): AdimSonucu => ({
    designEffectiveness: a.designEffectiveness, operatingEffectiveness: a.operatingEffectiveness, testResult: a.testResult,
    conclusion: a.conclusion, sampleId: a.sampleId, sampleSize: a.sampleSize,
});

function Bolum({ baslik, sag, children }: { baslik: string; sag?: React.ReactNode; children: React.ReactNode }) {
    return (
        <section className="space-y-3 border-t border-slate-200 pt-5">
            <div className="flex items-center justify-between gap-3">
                <h4 className="text-sm font-bold text-slate-900">{baslik}</h4>
                {sag}
            </div>
            {children}
        </section>
    );
}

/** Test adımının yürütülmesi: yapılacak çalışma, sonuç, kanıt, bulgu ve onay tek penceredir. */
export default function AdimPenceresi({ auditId, no, adim, onClose, onDegisti, onBulguAc }: {
    auditId: string; no: string; adim: ProgramAdimi; onClose: () => void; onDegisti: () => void; onBulguAc?: (adim: ProgramAdimi) => void;
}) {
    const { showToast } = useToast();
    const [form, setForm] = useState<AdimSonucu>(() => sonucAlanlari(adim));
    const [kanitlar, setKanitlar] = useState<Kanit[] | null>(null);
    const [orneklemler, setOrneklemler] = useState<Array<{ id: string; title: string; sampleSize: number }>>([]);
    const [kanitEkleniyor, setKanitEkleniyor] = useState(false);
    const [bekliyor, setBekliyor] = useState(false);
    const acik = adim.sonucGirilebilir;
    const kontrolTesti = adim.controlId !== null;
    const degisti = acik && JSON.stringify(form) !== JSON.stringify(sonucAlanlari(adim));

    useEffect(() => { setForm(sonucAlanlari(adim)); }, [adim.id, adim.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps

    const kanitlariOku = useCallback(() => {
        programApi.kanitlar(adim.id).then(setKanitlar).catch(e => { setKanitlar([]); showToast(getUserErrorMessage(e, 'Kanıtlar okunamadı.'), 'error'); });
    }, [adim.id, showToast]);
    useEffect(() => { kanitlariOku(); }, [kanitlariOku, adim.status]);
    useEffect(() => {
        if (!acik) return;
        orneklemApi.liste({ auditId, pageSize: 100 })
            .then(s => setOrneklemler(s.items))
            .catch(e => showToast(getUserErrorMessage(e, 'Örneklemler okunamadı.'), 'error'));
    }, [auditId, acik, showToast]);

    const sonucuYaz = () => programApi.sonucKaydet(adim.id, { ...form, conclusion: form.conclusion?.trim() || null });
    const kaydet = async () => {
        setBekliyor(true);
        try {
            await sonucuYaz();
            showToast('Sonuç kaydedildi.', 'success');
            onDegisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Sonuç kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    const indir = (bicim: BelgeBicimi) => belgeIndir.testAdimi(adim.id, bicim).catch(e => showToast(getUserErrorMessage(e, 'Çalışma kâğıdı indirilemedi.'), 'error'));
    const sorunlu = adim.testResult === TEST_SONUCU.BASARISIZ || adim.testResult === TEST_SONUCU.KISMEN;
    const { control: kontrol } = adim;
    const salt = (etiket: string, deger: string | null) => ({ label: etiket, value: deger });

    return (
        <>
            <Modal
                isOpen size="xl" isBusy={bekliyor} onClose={onClose} kaydedilmemis={degisti} title="Test Adımı Detayı"
                altBaslik={<span className="inline-flex flex-wrap items-center gap-2">{no} {adim.title} <StatusBadge value={adim.status} size="sm" /></span>}
                footer={
                    <div className="w-full">
                        <AkisIslemleri<AdimIslemi, { islemler: ProgramAdimi['islemler'] }>
                            kayit={adim.title}
                            surum={`${adim.id}|${adim.updated_at}|${adim.islemler.map(i => `${i.islem}${i.engel ?? ''}`).join()}`}
                            oku={async () => ({ islemler: adim.islemler })}
                            uygula={async (islem, not) => {
                                if (degisti) await sonucuYaz();
                                await programApi.adimIslemi(adim.id, islem, not);
                            }}
                            basarili={BASARILI}
                            onDegisti={onDegisti}
                            silmeAciklamasi=""
                            aciklama={islem => (islem === 'YENIDEN_AC' ? 'Sonuç yeniden düzenlemeye açılır ve onay baştan alınır.' : undefined)}
                            onceki={akis => (
                                <>
                                    <Button variant="secondary" onClick={onClose}>Kapat</Button>
                                    {acik && <Button variant={akis.islemler.length ? 'secondary' : 'primary'} isLoading={bekliyor} disabled={!degisti && DEGISIKLIK_YOK} onClick={kaydet}>Kaydet</Button>}
                                </>
                            )}
                        />
                    </div>
                }
            >
                <div className="space-y-5">
                    {adim.status === ADIM.REVIZYON && adim.returnReason && <Alert variant="warning" size="sm" title="Revizyon istendi" description={adim.returnReason} />}
                    <DetailMetaGrid
                        columns={3}
                        items={[
                            salt('Sorumlu', adim.assignee?.displayName ?? null),
                            ...(adim.testedBy ? [salt('Çalışmayı Yapan', kimNeZaman(adim.testedBy.displayName, adim.testDate))] : []),
                            ...(adim.reviewer ? [salt('Onaylayan', kimNeZaman(adim.reviewer.displayName, adim.reviewedAt))] : []),
                            ...(adim.expectedEvidence ? [salt('Beklenen Kanıt', adim.expectedEvidence)] : []),
                            ...(kontrol ? [
                                { label: 'Kontrol', value: <span>{kontrol.code && <CodeBadge code={kontrol.code} size="sm" className="mr-1.5" />}{kontrol.name}</span> },
                                { label: 'Risk', value: <><StatusBadge type="risk" value={surecRiski(kontrol.risk)} size="sm" /> {kontrol.risk.name}</> },
                                salt('Süreç', kontrol.risk.process.name),
                                salt('Kontrol Türü', kontrol.type),
                                salt('Sıklık', kontrol.frequency),
                            ] : []),
                        ]}
                    />
                    {kontrol?.description && <div><p className="text-xs font-semibold text-slate-500 mb-1">Kontrol Açıklaması</p><p className="text-sm text-slate-700 whitespace-pre-line">{kontrol.description}</p></div>}
                    {adim.procedure && <div><p className="text-xs font-semibold text-slate-500 mb-1">Yapılacak Çalışma</p><p className="text-sm text-slate-700 whitespace-pre-line">{adim.procedure}</p></div>}

                    <Bolum
                        baslik="Sonuç"
                        sag={adim.status !== ADIM.PLANLANDI && (
                            <span className="flex gap-2">
                                <Button size="sm" variant="secondary" yetki="AUDIT:EXPORT" leftIcon={<Download size={14} />} disabled={degisti && ONCE_KAYDEDIN} onClick={() => indir('pdf')}>PDF İndir</Button>
                                <Button size="sm" variant="secondary" yetki="AUDIT:EXPORT" leftIcon={<Download size={14} />} disabled={degisti && ONCE_KAYDEDIN} onClick={() => indir('docx')}>Word İndir</Button>
                            </span>
                        )}
                    >
                        {acik ? (
                            <div className="space-y-4">
                                <div className={`grid grid-cols-1 gap-4 ${kontrolTesti ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
                                    {kontrolTesti && (
                                        <>
                                            <CustomSelect label="Tasarım Etkinliği" value={form.designEffectiveness ?? ''} options={secenekler(ETKINLIK)} onChange={v => setForm({ ...form, designEffectiveness: v as string })} />
                                            <CustomSelect label="İşleyiş Etkinliği" value={form.operatingEffectiveness ?? ''} options={secenekler(ETKINLIK)} onChange={v => setForm({ ...form, operatingEffectiveness: v as string })} />
                                        </>
                                    )}
                                    <CustomSelect label="Test Sonucu" value={form.testResult ?? ''} options={secenekler(TEST_SONUCU)} onChange={v => setForm({ ...form, testResult: v as string })} />
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <CustomSelect
                                        label="Örneklem" value={form.sampleId ?? ''}
                                        options={[{ value: '', label: 'Örneklem bağlanmadı' }, ...orneklemler.map(o => ({ value: o.id, label: o.title, subtitle: `${o.sampleSize} kayıt` }))]}
                                        onChange={v => setForm({ ...form, sampleId: (v as string) || null, sampleSize: orneklemler.find(o => o.id === v)?.sampleSize ?? null })}
                                    />
                                    <FormInput
                                        label="Örneklem Büyüklüğü" type="number" min={0} disabled={!!form.sampleId && 'Büyüklük, bağlı örneklemden gelir.'} value={form.sampleSize ?? ''}
                                        helperText={form.sampleId ? 'Bağlı örneklemden gelir' : undefined}
                                        onChange={e => setForm({ ...form, sampleSize: e.target.value === '' ? null : Number(e.target.value) })}
                                    />
                                </div>
                                <FormTextarea
                                    label="Yapılan Çalışma ve Sonuç" rows={5} maxLength={10000} placeholder="İncelenen kayıtlar, karşılaşılan durum ve ulaşılan sonuç"
                                    value={form.conclusion ?? ''} onChange={e => setForm({ ...form, conclusion: e.target.value })}
                                />
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {adim.sonucEngeli && <p className="text-sm text-slate-500">{adim.sonucEngeli}</p>}
                                {adim.status !== ADIM.PLANLANDI && (
                                    <>
                                        <DetailMetaGrid
                                            columns={kontrolTesti ? 4 : 2}
                                            items={[
                                                { label: 'Test Sonucu', value: adim.testResult && <StatusBadge value={adim.testResult} size="sm" /> },
                                                ...(kontrolTesti ? [
                                                    { label: 'Tasarım Etkinliği', value: adim.designEffectiveness && <StatusBadge value={adim.designEffectiveness} size="sm" /> },
                                                    { label: 'İşleyiş Etkinliği', value: adim.operatingEffectiveness && <StatusBadge value={adim.operatingEffectiveness} size="sm" /> },
                                                ] : []),
                                                salt('Örneklem', adim.sample ? `${adim.sample.title} (${adim.sample.sampleSize} kayıt)` : adim.sampleSize ? `${adim.sampleSize} kayıt` : null),
                                            ]}
                                        />
                                        {adim.conclusion && <p className="text-sm text-slate-700 whitespace-pre-line">{adim.conclusion}</p>}
                                    </>
                                )}
                            </div>
                        )}
                    </Bolum>

                    <Bolum
                        baslik={`Kanıtlar (${kanitlar?.length ?? 0})`}
                        sag={acik && <Button size="sm" variant="secondary" yetki="AUDIT:EDIT" leftIcon={<Plus size={14} />} onClick={() => setKanitEkleniyor(true)}>Kanıt Ekle</Button>}
                    >
                        {adim.status === ADIM.ONAYDA && kanitlar?.length === 0 && <Alert variant="warning" size="sm" title="Bu adıma kanıt eklenmeden onaya gönderilmiş." />}
                        {kanitlar && <KanitListesi kararYetkisi="AUDIT:FINDING_SUPERVISE" kanitlar={kanitlar} bosMetin="Bu adıma henüz kanıt eklenmedi." silinebilir={acik} onDegisti={() => { kanitlariOku(); onDegisti(); }} />}
                    </Bolum>

                    {(sorunlu || adim.findings.length > 0) && (
                        <Bolum
                            baslik={`Bulgular (${adim.findings.length})`}
                            sag={onBulguAc && <Button size="sm" variant="secondary" yetki="AUDIT:EDIT" leftIcon={<Plus size={14} />} disabled={degisti && ONCE_KAYDEDIN} onClick={() => onBulguAc(adim)}>Yeni Bulgu</Button>}
                        >
                            {adim.findings.length === 0 ? (
                                <p className="text-sm text-slate-500">Bu testten henüz bulgu yazılmadı.</p>
                            ) : (
                                <ul className="divide-y divide-slate-100">
                                    {adim.findings.map(b => (
                                        <li key={b.id} className="py-2.5 first:pt-0 last:pb-0 flex flex-wrap items-center gap-2">
                                            <KayitBaglantisi href={`/audit/findings/${b.id}`} kod={b.code} ad={b.title} className="flex-1 text-sm" />
                                            <StatusBadge type="risk" value={b.risk} size="sm" />
                                            <StatusBadge value={b.status} size="sm" />
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Bolum>
                    )}
                </div>
            </Modal>

            {kanitEkleniyor && (
                <KanitEkleModal
                    altBaslik={adim.title} onClose={() => setKanitEkleniyor(false)} yukle={(dosya, bilgi) => programApi.kanitEkle(adim.id, dosya, bilgi)}
                    onEklendi={() => { kanitlariOku(); onDegisti(); }}
                />
            )}
        </>
    );
}
