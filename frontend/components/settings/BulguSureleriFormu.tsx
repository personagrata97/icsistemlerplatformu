'use client';

import { useEffect, useState } from 'react';
import { BellRing, CalendarOff, Clock, Plus, ShieldCheck, TimerReset } from 'lucide-react';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import DataTable from '@/components/ui/DataTable';
import FormInput from '@/components/ui/FormInput';
import SectionCard from '@/components/ui/SectionCard';
import TableActions from '@/components/ui/TableActions';
import { organizationApi } from '@/lib/organization-api';
import type { BulguSureleri, GecikmeKademesi } from '@/lib/parametre-api';
import AyarSatiri from './AyarSatiri';
import SayiAlani from './SayiAlani';

export const RISKLER = ['Kritik', 'Yüksek', 'Orta', 'Düşük'];
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'].map((label, i) => ({ value: String(i + 1), label }));

export default function BulguSureleriFormu({ deger: f, onDegis }: { deger: BulguSureleri; onDegis: (alanlar: Partial<BulguSureleri>) => void }) {
    /** Kategori adı değişince süreleri de yeni ada taşınır. */
    const adDegis = (sira: number, ad: string) => {
        const eski = f.solutionCategories[sira];
        if (f.solutionCategories.some((k, i) => i !== sira && k === ad)) return;
        onDegis({
            solutionCategories: f.solutionCategories.map((k, i) => (i === sira ? ad : k)),
            maxDaysMatrix: Object.fromEntries(Object.entries(f.maxDaysMatrix).map(([risk, gunler]) => [risk, Object.fromEntries(Object.entries(gunler).map(([k, g]) => [k === eski ? ad : k, g]))])),
        });
    };
    const ekle = () => {
        let ad = 'Yeni kategori';
        for (let i = 2; f.solutionCategories.includes(ad); i++) ad = `Yeni kategori ${i}`;
        onDegis({ solutionCategories: [...f.solutionCategories, ad], maxDaysMatrix: Object.fromEntries(RISKLER.map(r => [r, { ...f.maxDaysMatrix[r], [ad]: 30 }])) });
    };
    const cikar = (kategori: string) => onDegis({
        solutionCategories: f.solutionCategories.filter(k => k !== kategori),
        maxDaysMatrix: Object.fromEntries(Object.entries(f.maxDaysMatrix).map(([r, g]) => [r, Object.fromEntries(Object.entries(g).filter(([k]) => k !== kategori))])),
    });

    const adAlani = (k: { ad: string; sira: number }) => <FormInput aria-label="Çözüm kategorisi" maxLength={120} value={k.ad} onChange={e => adDegis(k.sira, e.target.value)} />;
    const gunAlani = (kategori: string, risk: string, tablo: boolean) => (
        <SayiAlani
            key={risk} ad={tablo ? `${kategori}, ${risk}` : risk} gizliAd={tablo} className={tablo ? 'mx-auto w-20' : undefined} enAz={0} enCok={1095} deger={f.maxDaysMatrix[risk]?.[kategori] ?? 0}
            onDegis={gun => onDegis({ maxDaysMatrix: { ...f.maxDaysMatrix, [risk]: { ...f.maxDaysMatrix[risk], [kategori]: gun } } })}
        />
    );
    const kategoriler = f.solutionCategories.map((ad, sira) => ({ ad, sira }));
    const islemler = (ad: string) => <TableActions items={[{ islem: 'cikar', hidden: f.solutionCategories.length === 1, onClick: () => cikar(ad) }]} />;

    return (
        <>
            <SectionCard
                title="Bulguyu Giderme Süreleri" subtitle="Tebliğden itibaren verilebilecek en uzun süre (gün); 0, aynı gün demektir" icon={<Clock size={16} />} compact
                actions={<Button size="sm" variant="secondary" leftIcon={<Plus size={14} />} disabled={f.solutionCategories.length >= 15} onClick={ekle}>Kategori Ekle</Button>}
            >
                <DataTable className="hidden md:block"
                    data={kategoriler} rowKey={k => String(k.sira)}
                    columns={[
                        { key: 'ad', header: 'Çözüm Kategorisi', sortable: false, align: 'left', grow: true, render: adAlani },
                        ...RISKLER.map(risk => ({
                            key: risk, header: risk, width: '110px', sortable: false,
                            render: (k: { ad: string }) => gunAlani(k.ad, risk, true),
                        })),
                        { key: 'actions', render: k => islemler(k.ad) },
                    ]}
                />
                <ul className="divide-y divide-slate-100 md:hidden">
                    {kategoriler.map(k => (
                        <li key={k.sira} className="space-y-3 py-4 first:pt-0">
                            {adAlani(k)}
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{RISKLER.map(risk => gunAlani(k.ad, risk, false))}</div>
                            <div className="flex justify-end">{islemler(k.ad)}</div>
                        </li>
                    ))}
                </ul>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <SayiAlani ad="Şubelerde En Uzun Süre" birim="gün" enAz={1} enCok={1095} deger={f.branchMaxDays} onDegis={branchMaxDays => onDegis({ branchMaxDays })} />
                    <SayiAlani ad="Kabul Edilen Pay" birim="gün" enAz={0} enCok={30} deger={f.toleranceDays} onDegis={toleranceDays => onDegis({ toleranceDays })} aciklama="Süre bu kadar aşılırsa sistem uyarmaz" />
                    <SayiAlani ad="Birimin Yanıt Süresi" birim="iş günü" enAz={1} enCok={60} deger={f.unitResponseDeadlineDays} onDegis={unitResponseDeadlineDays => onDegis({ unitResponseDeadlineDays })} />
                </div>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <GunSecimi ad="Termine Kala Hatırlatma" azalan birim=" gün kala" bos="Hatırlatılmasın" gunler={[30, 15, 10, 7, 5, 3, 2, 1]} deger={f.reminderDaysBefore} onDegis={reminderDaysBefore => onDegis({ reminderDaysBefore })} />
                    <GunSecimi ad="Termin Geçince Hatırlatma" birim=". gün" bos="Hatırlatılmasın" gunler={[1, 3, 5, 7, 10, 15, 20, 30, 45, 60, 90]} deger={f.overdueReminderDays} onDegis={overdueReminderDays => onDegis({ overdueReminderDays })} />
                </div>
            </SectionCard>

            <Kademeler deger={f.escalations} onDegis={escalations => onDegis({ escalations })} />

            <SectionCard title="Süre Uzatma" icon={<TimerReset size={16} />} compact>
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
                    <SayiAlani ad="En Fazla Uzatma" birim="kez" enAz={0} enCok={10} deger={f.maxExtensions} onDegis={maxExtensions => onDegis({ maxExtensions })} />
                    {RISKLER.map(risk => (
                        <SayiAlani
                            key={risk} ad={`${risk} Risk`} birim="gün" enAz={1} enCok={1095} deger={f.extensionDays[risk]}
                            onDegis={gun => onDegis({ extensionDays: { ...f.extensionDays, [risk]: gun } })}
                        />
                    ))}
                </div>
                <p className="mb-3 mt-2 text-xs text-slate-500">Gün sınırı ilk uzatma içindir.</p>
                <AyarSatiri ad="Sonraki uzatmalarda bağlı Genel Müdür Yardımcısının onayı aransın" acik={f.secondExtensionNeedsApproval} onDegis={secondExtensionNeedsApproval => onDegis({ secondExtensionNeedsApproval })} />
            </SectionCard>

            <SectionCard title="Risk Kabulü" icon={<ShieldCheck size={16} />} compact>
                <div className="mb-3 grid grid-cols-2 gap-4 lg:grid-cols-5">
                    <SayiAlani ad="En Uzun Süre" birim="ay" enAz={1} enCok={36} deger={f.riskAcceptanceMaxMonths} onDegis={riskAcceptanceMaxMonths => onDegis({ riskAcceptanceMaxMonths })} />
                </div>
                <AyarSatiri ad="Kritik riskte Genel Müdür Yardımcısından sonra Genel Müdür de onaylasın" acik={f.criticalRiskAcceptanceNeedsCeo} onDegis={criticalRiskAcceptanceNeedsCeo => onDegis({ criticalRiskAcceptanceNeedsCeo })} />
            </SectionCard>

            <SectionCard title="Yıl Sonu Dönemi" icon={<CalendarOff size={16} />} compact>
                <AyarSatiri ad="Bu dönemdeki günlere termin verilmesin" acik={f.yearEndBlackoutEnabled} onDegis={yearEndBlackoutEnabled => onDegis({ yearEndBlackoutEnabled })} />
                {f.yearEndBlackoutEnabled && (
                    <div className="mt-1 grid grid-cols-2 gap-4 lg:grid-cols-4">
                        <SayiAlani ad="Başlangıç Günü" enAz={1} enCok={31} deger={f.yearEndBlackoutStartDay} onDegis={yearEndBlackoutStartDay => onDegis({ yearEndBlackoutStartDay })} />
                        <CustomSelect label="Başlangıç Ayı" value={String(f.yearEndBlackoutStartMonth)} options={AYLAR} onChange={v => onDegis({ yearEndBlackoutStartMonth: Number(v) })} />
                        <SayiAlani ad="Bitiş Günü" enAz={1} enCok={31} deger={f.yearEndBlackoutEndDay} onDegis={yearEndBlackoutEndDay => onDegis({ yearEndBlackoutEndDay })} />
                        <CustomSelect label="Bitiş Ayı" value={String(f.yearEndBlackoutEndMonth)} options={AYLAR} onChange={v => onDegis({ yearEndBlackoutEndMonth: Number(v) })} />
                    </div>
                )}
            </SectionCard>
        </>
    );
}

function GunSecimi({ ad, gunler, birim, bos, deger, azalan, onDegis }: { ad: string; gunler: number[]; birim: string; bos: string; deger: number[]; azalan?: boolean; onDegis: (gunler: number[]) => void }) {
    const sirala = (g: number[]) => g.sort((a, b) => (azalan ? b - a : a - b));
    return (
        <CustomSelect
            label={ad} isMulti placeholder={bos} value={deger.map(String)} onChange={v => onDegis(sirala((v as string[]).map(Number)))}
            options={sirala([...new Set([...gunler, ...deger])]).map(g => ({ value: String(g), label: `${g}${birim}` }))}
        />
    );
}

const TEFTIS = { value: 'TEFTIS', label: 'Teftiş Kurulu yönetimi', subtitle: 'Sistem içi bildirim' }, UST_BIRIM = { value: 'UST_BIRIM', label: 'Birimin bağlı olduğu birim', subtitle: 'E-posta' };
/** Gecikme uzadıkça haberin kime gideceği */
function Kademeler({ deger, onDegis }: { deger: GecikmeKademesi[]; onDegis: (k: GecikmeKademesi[]) => void }) {
    const [birimler, setBirimler] = useState<{ id: string; name: string }[]>([]);
    useEffect(() => { organizationApi.birimler().then(l => setBirimler(l.filter(b => b.isActive))).catch(() => undefined); }, []);
    const yaz = (sira: number, alan: Partial<GecikmeKademesi>) => onDegis(deger.map((k, i) => (i === sira ? { ...k, ...alan } : k)));
    const kayitli = deger.filter(k => k.birimId && !birimler.some(b => b.id === k.birimId)).map(k => ({ id: k.birimId!, name: k.birimAdi ?? 'Kaldırılmış birim' }));
    return (
        <SectionCard
            title="Gecikmenin Bildirilmesi" subtitle="Bulgu hâlâ sonuçlanmadıysa birimin dışında kime haber verileceği" icon={<BellRing size={16} />} compact
            actions={<Button size="sm" variant="secondary" leftIcon={<Plus size={14} />} disabled={deger.length >= 5} onClick={() => onDegis([...deger, { gun: Math.min(365, Math.max(0, ...deger.map(k => k.gun)) + 30), alici: 'UST_BIRIM' }])}>Kademe Ekle</Button>}
        >
            {!deger.length && <p className="text-sm text-slate-500">Gecikme yalnızca bulgunun birimine hatırlatılır.</p>}
            <ul className="space-y-3">
                {deger.map((k, sira) => (
                    <li key={sira} className="flex flex-wrap items-end gap-3">
                        <SayiAlani className="w-40" ad="Terminden Sonra" birim="gün" enAz={1} enCok={365} deger={k.gun} onDegis={gun => yaz(sira, { gun })} />
                        <div className="min-w-[220px] flex-1">
                            <CustomSelect
                                label="Bildirilecek Yer" showSearch value={k.alici === 'BIRIM' ? k.birimId ?? '' : k.alici}
                                options={[TEFTIS, UST_BIRIM, ...[...kayitli, ...birimler].map(b => ({ value: b.id, label: b.name, subtitle: 'E-posta' }))]}
                                onChange={v => { const birim = birimler.find(b => b.id === v); yaz(sira, birim ? { alici: 'BIRIM', birimId: birim.id, birimAdi: birim.name } : { alici: v as GecikmeKademesi['alici'], birimId: null, birimAdi: null }); }}
                            />
                        </div>
                        <div className="flex h-[42px] items-center"><TableActions items={[{ islem: 'cikar', onClick: () => onDegis(deger.filter((_, i) => i !== sira)) }]} /></div>
                    </li>
                ))}
            </ul>
        </SectionCard>
    );
}
