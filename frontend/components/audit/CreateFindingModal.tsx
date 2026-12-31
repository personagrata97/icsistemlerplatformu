import React, { useEffect, useState } from 'react';
import { BookOpen } from 'lucide-react';
import DayanakPenceresi from '@/components/audit/finding/DayanakPenceresi';
import BirimSecimi from '@/components/shared/BirimSecimi';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Checkbox from '@/components/ui/Checkbox';
import CustomSelect from '@/components/ui/CustomSelect';
import DatePicker from '@/components/ui/DatePicker';
import { FileUpload } from '@/components/ui/FileUpload';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import MoneyInput from '@/components/ui/MoneyInput';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { RISK_DUZEYLERI, secenekler } from '@/lib/alanlar';
import { auditApi, type Audit, type Finding, type SavingsFinanceRule } from '@/lib/audit-api';
import { bulguApi, type OncekiBulgu } from '@/lib/bulgu-api';
import { enGecTermin, terminHatasi } from '@/lib/bulgu-suresi';
import { denetimKapali } from '@/lib/denetim-durumu';
import { ekipApi, type EkipKisisi } from '@/lib/ekip-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { evrenApi, surecRiski, type SurecSecimi } from '@/lib/evren';
import { formatDate } from '@/lib/format-utils';
import { kagitApi, type Kagit } from '@/lib/kagit-api';
import { KANIT_DOSYALARI } from '@/lib/kanit-api';
import { eksikler, yazin } from '@/lib/kapali';
import { ozelligi, secimler, useSecenekler } from '@/lib/listeler-api';
import { organizationApi, type Birim } from '@/lib/organization-api';
import { orneklemApi } from '@/lib/orneklem-api';
import { useParametreler } from '@/lib/parametre-api';

interface CreateFindingModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: () => void;
    preSelectedAuditId?: string | number;
    editFindingId?: string | number;
    /** Düzenlenen bulgu. editFindingId yoksa yeni bulgunun hazır gelen alanları */
    initialFinding?: Partial<Finding> | null;
}

const formaAl = (b: Partial<Finding>, auditId: string, kullanici: string) => ({
    auditId: String(b.auditId ?? auditId), title: b.title ?? '', risk: b.riskLevel ?? b.risk ?? 'Orta', department: b.department ?? '',
    categories: (b.category ?? '').split(', ').filter(Boolean), solutionCategory: b.solutionCategory ?? '', dueDate: b.dueDate?.slice(0, 10) ?? '',
    description: b.description ?? '', criteria: b.criteria ?? '', rootCause: b.rootCause ?? '', effect: b.effect ?? '', recommendation: b.recommendation ?? '',
    financialImpact: b.financialImpact == null ? '' : String(b.financialImpact), regulatoryRisk: !!b.regulatoryRisk, resolvedDuringAudit: !!b.resolvedDuringAudit,
    isRecurring: !!b.isRecurring, recurringFindingId: b.recurringFindingId ?? '', recurringNote: b.recurringNote ?? '',
    assignedUserId: b.id ? b.assignedUserId ?? '' : b.assignedUserId ?? kullanici, processId: b.processId ?? '', riskId: b.riskId ?? '', controlId: b.controlId ?? '',
    workpaperId: b.workpaperId ?? '', auditTestId: b.auditTestId ?? '', tags: (b.tags ?? []).join(', '),
});
type Form = ReturnType<typeof formaAl>;

const SECILMEDI = { value: '', label: 'Seçilmedi' };

/** Yan sütundaki alan kümesi */
function Kume({ ad, children }: { ad: string; children: React.ReactNode }) {
    return (
        <section className="space-y-3 py-4 first:pt-0 last:pb-0">
            <h4 className="text-kart font-bold text-slate-900">{ad}</h4>
            {children}
        </section>
    );
}

function Isaret({ ad, aciklama, secili, onDegis }: { ad: string; aciklama: string; secili: boolean; onDegis: (secili: boolean) => void }) {
    return (
        <Checkbox
            checked={secili} onChange={onDegis} className="!flex !items-start"
            label={<><span className="block font-semibold">{ad}</span><span className="block text-xs font-normal text-slate-500 mt-0.5">{aciklama}</span></>}
        />
    );
}

function YardimciDugme({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
    return <Button type="button" variant="ghost" size="sm" onClick={onClick} className="!h-auto !px-0 !py-1 text-xs text-primary hover:!bg-transparent hover:underline">{children}</Button>;
}

/** Her açılışta form baştan kurulur, önceki bulgunun alanları taşınmaz. */
export default function CreateFindingModal({ isOpen, ...props }: CreateFindingModalProps) {
    return isOpen ? <BulguFormu key={String(props.editFindingId ?? 'yeni')} {...props} /> : null;
}

function BulguFormu({ onClose, onSuccess, preSelectedAuditId, editFindingId, initialFinding }: Omit<CreateFindingModalProps, 'isOpen'>) {
    const { showToast } = useToast();
    const { user, yetkili } = useAuth();
    const [form, setForm] = useState<Form>(() => formaAl(initialFinding ?? {}, String(preSelectedAuditId ?? ''), user?.id ?? ''));
    const yaz = (alanlar: Partial<Form>) => setForm(f => ({ ...f, ...alanlar }));
    const [kaydediliyor, setKaydediliyor] = useState(false);
    const [dayanakAcik, setDayanakAcik] = useState(false);
    const [kuralId, setKuralId] = useState('');
    const [dosyalar, setDosyalar] = useState<File[]>([]);

    const [denetimler, setDenetimler] = useState<Audit[]>([]);
    const [kisiler, setKisiler] = useState<EkipKisisi[]>([]);
    const [kurallar, setKurallar] = useState<SavingsFinanceRule[]>([]);
    const [birimler, setBirimler] = useState<Birim[]>([]);
    const [kagitlar, setKagitlar] = useState<Kagit[]>([]);
    const [surecler, setSurecler] = useState<SurecSecimi[]>([]);
    const [oncekiler, setOncekiler] = useState<OncekiBulgu[]>([]);
    const kategoriler = useSecenekler('BULGU_KATEGORISI'), kokNedenler = useSecenekler('KOK_NEDEN'), denetimTurleri = useSecenekler('DENETIM_TURU'), birimTurleri = useSecenekler('BIRIM_TURU');

    useEffect(() => {
        const oku = <T,>(istek: Promise<T>, yaz: (sonuc: T) => void, hata: string) => istek.then(yaz).catch(e => showToast(getUserErrorMessage(e, hata), 'error'));
        oku<Audit[]>(auditApi.getAudits({ pageSize: 1000 }).then(l => l.items), setDenetimler, 'Denetimler okunamadı.');
        oku(ekipApi.kisiler('audit'), setKisiler, 'Müfettişler okunamadı.');
        oku(orneklemApi.kurallar(), setKurallar, 'Hazır kurallar okunamadı.');
        oku(organizationApi.birimler(), setBirimler, 'Birimler okunamadı.');
    }, [showToast]);

    const denetim = denetimler.find(d => String(d.id) === form.auditId);
    // Sorumlu birim başta denetlenen birimdir, bulgu başka bir birimi ilgilendiriyorsa değiştirilir.
    useEffect(() => { if (denetim?.department) setForm(f => (f.department ? f : { ...f, department: denetim.department! })); }, [denetim?.department]);

    const denetlenen = denetim?.auditableUnitId;
    useEffect(() => {
        setSurecler([]);
        if (!denetlenen) return;
        let gecerli = true;
        evrenApi.surecler(denetlenen).then(l => { if (gecerli) setSurecler(l); }).catch(e => showToast(getUserErrorMessage(e, 'Süreçler okunamadı.'), 'error'));
        return () => { gecerli = false; };
    }, [denetlenen, showToast]);
    const riskler = surecler.find(s => s.id === form.processId)?.risks ?? [];
    const kontroller = riskler.find(r => r.id === form.riskId)?.controls ?? [];

    useEffect(() => {
        setKagitlar([]);
        if (!form.auditId) return;
        let gecerli = true;
        kagitApi.liste(form.auditId).then(k => { if (gecerli) setKagitlar(k.kagitlar); }).catch(e => showToast(getUserErrorMessage(e, 'Çalışma kâğıtları okunamadı.'), 'error'));
        return () => { gecerli = false; };
    }, [form.auditId, showToast]);

    // Başlık yazılıp alandan çıkılınca birimin eski bulguları arasında benzeri aranır.
    const [aranan, setAranan] = useState(form.title);
    useEffect(() => {
        setOncekiler([]);
        if (!form.auditId || !form.department) return;
        let gecerli = true;
        bulguApi.oncekiler({ auditId: form.auditId, birim: form.department, baslik: aranan.trim(), haric: editFindingId ? String(editFindingId) : undefined })
            .then(l => { if (gecerli) setOncekiler(l); }).catch(e => showToast(getUserErrorMessage(e, 'Önceki bulgular okunamadı.'), 'error'));
        return () => { gecerli = false; };
    }, [form.auditId, form.department, aranan, editFindingId, showToast]);
    const benzer = form.isRecurring ? undefined : oncekiler.find(b => b.benzer);

    /** Tespitte TL ile yazılmış en yüksek tutarı alana getirir, kesin değeri müfettiş yazar. */
    const metindekiTutar = () => {
        const tutarlar = Array.from(form.description.matchAll(/(\d[\d.]*(?:,\d+)?)\s*(?:TL|₺|lira)/gi), m => parseFloat(m[1].replace(/\./g, '').replace(',', '.')));
        if (!tutarlar.length) return showToast('Tespit metninde TL ile yazılmış bir tutar bulunamadı.', 'warning');
        yaz({ financialImpact: String(Math.max(...tutarlar)) });
        showToast('Metindeki en yüksek tutar yazıldı. Bulgunun mali etkisi bu tutar mı, kontrol edin.', 'info');
    };

    const kuralUygula = (id: string) => {
        setKuralId(id);
        const kural = kurallar.find(r => r.id === id);
        if (!kural) return;
        // Tespit ve kök neden boş kalır, bunları müfettiş incelemesine göre yazar.
        setForm(f => ({
            ...f, title: kural.bulgu.baslik, risk: kural.riskLevel, criteria: [kural.kural, kural.onceki].filter(Boolean).join('\n\n'), effect: kural.bulgu.etki, recommendation: kural.bulgu.oneri, regulatoryRisk: !kural.tur,
            categories: Array.from(new Set([...f.categories, ...kategoriler.filter(k => k.aktif && !kural.tur && k.ozellik === 'MEVZUAT').map(k => k.ad)])),
        }));
        setAranan(kural.bulgu.baslik);
        showToast('Başlık, dayanak, etki ve öneri kurala göre dolduruldu.', 'info');
    };

    // Açıklama isteyen neden "Ad: açıklama" biçiminde tek alanda tutulur.
    const aciklamaliNeden = kokNedenler.find(n => n.ozellik === 'ACIKLAMA' && (form.rootCause === n.ad || form.rootCause.startsWith(`${n.ad}: `)));
    const kokNeden = aciklamaliNeden?.ad ?? form.rootCause;
    const sureler = useParametreler()?.findingPolicy;
    const subeMi = (birim?: string) => !!birim && ozelligi(birimTurleri, birimler.find(b => b.name === birim)?.type) === 'SUBE';
    const sube = ozelligi(denetimTurleri, denetim?.type) === 'SUBE' || subeMi(denetim?.department) || subeMi(form.department);
    const terminUyarisi = sureler ? terminHatasi(sureler, form.dueDate, form.risk, form.solutionCategory, sube) : null;
    const enGec = sureler && form.solutionCategory ? enGecTermin(sureler, form.risk, form.solutionCategory, sube) : null;

    const kaydet = async (e: React.FormEvent) => {
        e.preventDefault();
        if (engel) return;
        setKaydediliyor(true);
        try {
            const { auditId, categories, tags, financialImpact, ...alanlar } = form;
            const govde = {
                ...alanlar, category: categories.join(', '), tags: tags.split(',').map(t => t.trim()).filter(Boolean), financialImpact: financialImpact ? parseFloat(financialImpact) : null,
                recurringFindingId: form.isRecurring ? form.recurringFindingId : '', recurringNote: form.isRecurring && !form.recurringFindingId ? form.recurringNote : '',
            };
            const id = editFindingId ? String(editFindingId) : null;
            const kayit = id ? await auditApi.updateFinding(id, govde) : await auditApi.createFinding({ ...govde, auditId });

            // Bulgu kaydedildi. Yüklenemeyen kanıt kaydı geri almaz, kanıt sekmesinden yeniden eklenir.
            const yuklenemeyen: string[] = [];
            for (const dosya of dosyalar) await auditApi.uploadFindingEvidence(id ?? String(kayit.id), dosya).catch(() => yuklenemeyen.push(dosya.name));
            if (yuklenemeyen.length) showToast(`Bulgu kaydedildi ancak şu dosyalar yüklenemedi: ${yuklenemeyen.join(', ')}`, 'warning');
            else showToast(id ? 'Bulgu güncellendi.' : 'Bulgu oluşturuldu.', 'success');
            onSuccess?.();
            onClose();
        } catch (err) {
            showToast(getUserErrorMessage(err, 'Bulgu kaydedilemedi.'), 'error');
        } finally {
            setKaydediliyor(false);
        }
    };

    const engel = eksikler(
        !form.auditId && 'Denetimi seçin.', !form.department && 'Sorumlu birimi seçin.', yazin(form.title, 'Bulgu başlığını'), yazin(form.description, 'Tespiti'),
        aciklamaliNeden && yazin(form.rootCause.slice(kokNeden.length + 2), 'Kök neden açıklamasını'),
        form.isRecurring && !form.recurringFindingId && yazin(form.recurringNote, 'Önceki tespitin hangi denetimde yapıldığını'), terminUyarisi,
    );
    const kural = kurallar.find(r => r.id === kuralId);

    return (
        <Modal
            isOpen onClose={onClose} size="2xl" isBusy={kaydediliyor}
            title={editFindingId ? 'Bulguyu Düzenle' : 'Yeni Bulgu'} altBaslik={editFindingId ? initialFinding?.code : undefined}
            footer={<ModalFooter onCancel={onClose} submitType="submit" submitForm="bulguFormu" submitText="Kaydet" loading={kaydediliyor} disabled={engel} />}
        >
            <form id="bulguFormu" onSubmit={kaydet} className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_330px] gap-6 lg:gap-8">
                <div className="space-y-5 min-w-0">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <CustomSelect
                            label="Denetim" required showSearch placeholder="Denetim seçin" value={form.auditId}
                            disabled={editFindingId ? 'Kaydedilen bulgunun denetimi değiştirilemez.' : !!preSelectedAuditId && 'Bulgu bu denetimin içinden açıldığı için denetim değiştirilemez.'}
                            onChange={v => yaz({ auditId: String(v), department: '', processId: '', riskId: '', controlId: '', workpaperId: '', recurringFindingId: '' })}
                            options={denetimler.filter(d => !denetimKapali(d.status) || String(d.id) === form.auditId).map(d => ({ value: String(d.id), label: d.title, subtitle: d.auditCode ?? undefined }))}
                        />
                        <BirimSecimi label="Sorumlu Birim" required value={form.department} onChange={department => yaz({ department, recurringFindingId: '' })} />
                    </div>
                    <CustomSelect
                        label="Hazır Kural" showSearch value={kuralId} onChange={v => kuralUygula(String(v))}
                        options={[SECILMEDI, ...kurallar.map(r => ({ value: r.id, label: r.title, subtitle: r.code }))]}
                    />
                    {kural && <p className="rounded-lg bg-slate-50 px-3.5 py-3 text-sm text-slate-700"><strong>{kural.tur ? 'İncelenecek kayıt:' : 'Aykırı sayılan kayıt:'}</strong> {kural.aykirilik}</p>}
                    <FormInput label="Bulgu Başlığı" required maxLength={300} placeholder="Bulguyu tek cümleyle özetleyin" value={form.title} onChange={e => yaz({ title: e.target.value })} onBlur={() => setAranan(form.title)} />
                    {benzer && (
                        <Alert
                            size="sm" title="Bu birimde benzer bir bulgu yazılmış"
                            description={[benzer.code, benzer.title, formatDate(benzer.tarih)].filter(Boolean).join(' · ')}
                            action={<Button type="button" size="sm" variant="secondary" onClick={() => yaz({ isRecurring: true, recurringFindingId: benzer.id })}>Tekrar Eden Bulgu Olarak Bağla</Button>}
                        />
                    )}
                    <FormTextarea
                        label="Tespit" required rows={7} maxLength={10000} placeholder="Ne tespit edildi? İncelenen örneklemi, sayıları ve tutarları yazın."
                        value={form.description} onChange={e => yaz({ description: e.target.value })}
                    />
                    <FormTextarea
                        label="Dayanak" rows={5} maxLength={10000} placeholder="Olması gereken nedir? İlgili mevzuat ya da prosedür maddesini yazın."
                        labelAction={yetkili('DOCUMENT:VIEW') && <Button type="button" size="sm" variant="ghost" className="-mt-1.5" leftIcon={<BookOpen size={14} />} onClick={() => setDayanakAcik(true)}>Dayanak Bul</Button>}
                        value={form.criteria} onChange={e => yaz({ criteria: e.target.value })}
                    />
                    <CustomSelect label="Kök Neden" value={kokNeden} onChange={v => yaz({ rootCause: String(v) })} options={[SECILMEDI, ...secimler(kokNedenler, kokNeden)]} />
                    {aciklamaliNeden && (
                        <FormTextarea label="Kök Neden Açıklaması" required rows={2} maxLength={1500} value={form.rootCause.slice(kokNeden.length + 2)} onChange={e => yaz({ rootCause: e.target.value ? `${kokNeden}: ${e.target.value}` : kokNeden })} />
                    )}
                    <FormTextarea label="Etki" rows={3} maxLength={10000} placeholder="Bu durum neye yol açtı ya da açabilir?" value={form.effect} onChange={e => yaz({ effect: e.target.value })} />
                    <FormTextarea label="Öneri" rows={3} maxLength={10000} placeholder="Birimden beklenen aksiyonu yazın." value={form.recommendation} onChange={e => yaz({ recommendation: e.target.value })} />
                    <FileUpload
                        label={editFindingId ? 'Yeni Kanıtlar' : 'Kanıtlar'} accept={KANIT_DOSYALARI} maxSizeMB={25}
                        description="Kanıt dosyalarını buraya bırakın ya da tıklayıp seçin" onFileSelect={f => setDosyalar(Array.from(f ?? []))}
                    />
                </div>

                <aside className="divide-y divide-slate-200 lg:border-l lg:border-slate-200 lg:pl-8 min-w-0">
                    <Kume ad="Değerlendirme">
                        <CustomSelect label="Risk Seviyesi" required value={form.risk} onChange={v => yaz({ risk: String(v) })} options={secenekler(RISK_DUZEYLERI)} />
                        <CustomSelect
                            label="Kategoriler" isMulti showSearch placeholder="Seçilmedi"
                            value={form.categories} onChange={v => yaz({ categories: v as string[] })} options={secimler(kategoriler, ...form.categories)}
                        />
                        <div>
                            <MoneyInput label="Tahmini Mali Etki" value={form.financialImpact} onChange={e => yaz({ financialImpact: e.target.value })} />
                            {form.description && !form.financialImpact && <YardimciDugme onClick={metindekiTutar}>Tespitteki tutarı al</YardimciDugme>}
                        </div>
                    </Kume>

                    <Kume ad="Çözüm ve Termin">
                        <CustomSelect
                            label="Çözüm Kategorisi" value={form.solutionCategory} onChange={v => yaz({ solutionCategory: String(v) })}
                            options={[SECILMEDI, ...secenekler(Array.from(new Set([...(sureler?.solutionCategories ?? []), form.solutionCategory].filter(Boolean))))]}
                        />
                        <DatePicker label="Termin Tarihi" value={form.dueDate} onChange={dueDate => yaz({ dueDate })} error={!!terminUyarisi} />
                        {terminUyarisi && <Alert size="sm" variant="error" title={terminUyarisi} />}
                        {enGec && form.dueDate !== enGec && <YardimciDugme onClick={() => yaz({ dueDate: enGec })}>En geç tarihi yaz ({formatDate(enGec)})</YardimciDugme>}
                    </Kume>

                    <Kume ad="Nitelikler">
                        <Isaret ad="Tekrar eden bulgu" aciklama="Önceki bir denetimde de tespit edilmişti" secili={form.isRecurring} onDegis={isRecurring => yaz({ isRecurring })} />
                        {form.isRecurring && oncekiler.length > 0 && (
                            <CustomSelect
                                label="Önceki Bulgu" showSearch value={form.recurringFindingId} onChange={v => yaz({ recurringFindingId: String(v) })}
                                options={[{ value: '', label: 'Listede yok' }, ...oncekiler.map(b => ({ value: b.id, label: b.title, subtitle: [b.code, formatDate(b.tarih), b.denetim].filter(Boolean).join(' · ') }))]}
                            />
                        )}
                        {form.isRecurring && !form.recurringFindingId && (
                            <FormTextarea
                                label="Önceki Tespit" required rows={3} maxLength={2000} placeholder="Hangi denetimde, hangi tarihte tespit edildiğini yazın."
                                value={form.recurringNote} onChange={e => yaz({ recurringNote: e.target.value })}
                            />
                        )}
                        <Isaret ad="İdari yaptırım riski" aciklama="Yasal ya da idari yaptırım doğurabilir" secili={form.regulatoryRisk} onDegis={regulatoryRisk => yaz({ regulatoryRisk })} />
                        <Isaret ad="Denetimde giderildi" aciklama="Onaydan sonra birime tebliğ edilmez" secili={form.resolvedDuringAudit} onDegis={resolvedDuringAudit => yaz({ resolvedDuringAudit })} />
                    </Kume>

                    <Kume ad="Diğer Bilgiler">
                        <CustomSelect
                            label="Sorumlu Müfettiş" showSearch value={form.assignedUserId} onChange={v => yaz({ assignedUserId: String(v) })} placeholder="Müfettiş seçin"
                            options={kisiler.filter(k => k.isActive || k.id === form.assignedUserId).map(k => ({ value: k.id, label: k.displayName, subtitle: k.isActive ? k.title ?? undefined : 'Pasif' }))}
                        />
                        {surecler.length > 0 && (
                            <>
                                <CustomSelect
                                    label="Süreç" showSearch value={form.processId} onChange={v => yaz({ processId: String(v), riskId: '', controlId: '' })}
                                    options={[SECILMEDI, ...surecler.map(s => ({ value: s.id, label: s.name }))]}
                                />
                                <CustomSelect
                                    label="Risk" showSearch disabled={!form.processId && 'Önce süreç seçin.'} value={form.riskId} onChange={v => yaz({ riskId: String(v), controlId: '' })}
                                    options={[SECILMEDI, ...riskler.map(r => ({ value: r.id, label: r.name, subtitle: [r.code, surecRiski(r)].filter(Boolean).join(' · ') }))]}
                                />
                                <CustomSelect
                                    label="Kontrol" showSearch disabled={!form.riskId && 'Önce risk seçin.'} value={form.controlId} onChange={v => yaz({ controlId: String(v) })}
                                    options={[SECILMEDI, ...kontroller.map(k => ({ value: k.id, label: k.name, subtitle: k.code }))]}
                                />
                            </>
                        )}
                        <CustomSelect
                            label="Çalışma Kâğıdı" showSearch value={form.workpaperId} onChange={v => yaz({ workpaperId: String(v) })}
                            disabled={!form.auditId ? 'Önce denetim seçin.' : !kagitlar.length && 'Bu denetimde henüz çalışma kâğıdı yok.'}
                            options={[SECILMEDI, ...kagitlar.map(k => ({ value: k.id, label: k.baslik }))]}
                        />
                        <FormInput label="Etiketler" maxLength={500} placeholder="Virgülle ayırarak yazın" value={form.tags} onChange={e => yaz({ tags: e.target.value })} />
                    </Kume>
                </aside>
            </form>
            {dayanakAcik && (
                <DayanakPenceresi
                    bulguMetni={`${form.title} ${form.description}`} onClose={() => setDayanakAcik(false)}
                    onEkle={metin => setForm(f => ({ ...f, criteria: [f.criteria.trim(), metin].filter(Boolean).join('\n\n') }))}
                />
            )}
        </Modal>
    );
}
