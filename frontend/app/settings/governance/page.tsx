'use client';

import { Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, ClipboardCheck, Clock, FileText, GraduationCap, History, Layers, ShieldCheck, Users } from 'lucide-react';
import AyarSatiri from '@/components/settings/AyarSatiri';
import BulguSureleriFormu from '@/components/settings/BulguSureleriFormu';
import KagitSablonlari from '@/components/settings/KagitSablonlari';
import ParametreKaydi from '@/components/settings/ParametreKaydi';
import SayiAlani from '@/components/settings/SayiAlani';
import Surumler from '@/components/settings/Surumler';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import DataTable from '@/components/ui/DataTable';
import FormInput from '@/components/ui/FormInput';
import LoadingState from '@/components/ui/LoadingState';
import SectionCard from '@/components/ui/SectionCard';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import useParametreFormu from '@/hooks/useParametreFormu';
import useUrlTab from '@/hooks/useUrlTab';
import type { DenetimAkisi, KurumKimligi, SiklikVeKalite } from '@/lib/parametre-api';

const SEKMELER = ['akis', 'sureler', 'siklik', 'sablonlar', 'surumler'] as const;
const ONAYLAR: [keyof DenetimAkisi, string][] = [
    ['requireApprovedProgramForFieldwork', 'Saha çalışmasından önce denetim programı onaylansın'],
    ['requireWorkpaperSupervisorSignOff', 'Çalışma kâğıtlarını gözetim sorumlusu onaylasın'],
    ['requireManagerApprovalForNotification', 'Bulgu tebliğ edilmeden önce müdür onaylasın'],
    ['closingRequiresAllFindingsApproved', 'Denetim kapanmadan önce bütün bulgular onaylanmış olsun'],
    ['requireJustificationOnStatusReturn', 'İade ederken gerekçe yazılsın'],
    ['managerSignsAuditReport', 'Denetim raporunu müdür de imzalasın'],
];

function Akis({ kimlik, akis, onKimlik, onAkis }: { kimlik: KurumKimligi; akis: DenetimAkisi; onKimlik: (a: Partial<KurumKimligi>) => void; onAkis: (a: Partial<DenetimAkisi>) => void }) {
    return (
        <>
            <SectionCard title="Birim Bilgileri" icon={<Users size={16} />} compact>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <FormInput label="Birimin Adı" required maxLength={150} helperText="Raporlarda ve resmî yazılarda yazar" value={kimlik.departmentName} onChange={e => onKimlik({ departmentName: e.target.value })} />
                    <FormInput label="Yöneticinin Ünvanı" required maxLength={150} helperText="Belgelerin imza bölümünde yazar" value={kimlik.headTitle} onChange={e => onKimlik({ headTitle: e.target.value })} />
                </div>
            </SectionCard>
            <SectionCard title="Bağımsızlık" icon={<ShieldCheck size={16} />} compact>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <SayiAlani ad="Eski Birimini Denetleme Yasağı" birim="yıl" enAz={2} enCok={10} aciklama="En az 2 yıl" deger={akis.coolingOffAssignmentYears} onDegis={coolingOffAssignmentYears => onAkis({ coolingOffAssignmentYears })} />
                    <SayiAlani ad="Danışmanlık Verdiği Birimi Denetleme Yasağı" birim="yıl" enAz={1} enCok={10} aciklama="En az 1 yıl" deger={akis.coolingOffConsultingYears} onDegis={coolingOffConsultingYears => onAkis({ coolingOffConsultingYears })} />
                </div>
                <div className="mt-4 divide-y divide-slate-100">
                    <AyarSatiri ad="Saha çalışmasından önce bağımsızlık beyanı verilsin" acik={akis.requireIndependenceDeclaration} onDegis={requireIndependenceDeclaration => onAkis({ requireIndependenceDeclaration })} />
                    <AyarSatiri ad="Çatışma bildirilmeyen beyanı da müdür onaylasın" acik={akis.requireApprovalForCleanDeclaration} onDegis={requireApprovalForCleanDeclaration => onAkis({ requireApprovalForCleanDeclaration })} />
                </div>
            </SectionCard>
            <SectionCard title="Onaylar" icon={<ClipboardCheck size={16} />} compact>
                <div className="max-w-md">
                    <CustomSelect
                        label="Kritik ve Yüksek Bulguyu Kim Kapatabilir?" value={akis.criticalHighCloseMinRole} onChange={v => onAkis({ criticalHighCloseMinRole: v as DenetimAkisi['criticalHighCloseMinRole'] })}
                        options={[{ value: 'AUDIT_SUPERVISOR', label: 'Gözetim sorumlusu ve müdür' }, { value: 'AUDIT_MANAGER', label: 'Yalnızca müdür' }]}
                    />
                </div>
                <div className="mt-4 divide-y divide-slate-100">
                    {ONAYLAR.map(([alan, ad]) => <AyarSatiri key={alan} ad={ad} acik={Boolean(akis[alan])} onDegis={acik => onAkis({ [alan]: acik })} />)}
                </div>
            </SectionCard>
        </>
    );
}

const RISKLER = ['Yüksek', 'Orta', 'Düşük'];
function Siklik({ deger: s, onDegis }: { deger: SiklikVeKalite; onDegis: (a: Partial<SiklikVeKalite>) => void }) {
    const aralik = (risk: string, alan: 'hq' | 'branch', yil: number) => onDegis({ auditFrequencyYears: { ...s.auditFrequencyYears, [risk]: { ...s.auditFrequencyYears[risk], [alan]: yil } } });
    return (
        <>
            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
                <SectionCard title="Kaç Yılda Bir Denetlenir?" icon={<Clock size={16} />} compact>
                    <DataTable
                        data={RISKLER.map(risk => ({ risk }))} rowKey="risk"
                        columns={[
                            { key: 'risk', header: 'Birimin Riski', sortable: false, align: 'left', render: r => <StatusBadge type="risk" value={r.risk} /> },
                            ...([['hq', 'Genel Müdürlük'], ['branch', 'Şube']] as const).map(([alan, ad]) => ({
                                key: alan, header: `${ad} (yıl)`, sortable: false,
                                render: (r: { risk: string }) => <SayiAlani ad={`${r.risk}, ${ad}`} gizliAd enAz={1} enCok={20} className="mx-auto w-20" deger={s.auditFrequencyYears[r.risk][alan]} onDegis={yil => aralik(r.risk, alan, yil)} />,
                            })),
                        ]}
                    />
                </SectionCard>
                <SectionCard title="Kontrol Testinde En Az Örneklem" icon={<FileText size={16} />} compact>
                    <DataTable
                        data={Object.entries(s.minSampleSizes).map(([siklik, adet]) => ({ siklik, adet }))} rowKey="siklik"
                        columns={[
                            { key: 'siklik', header: 'Kontrolün Sıklığı', sortable: false, align: 'left', render: r => <span className="cell-title">{r.siklik}</span> },
                            { key: 'adet', header: 'Kayıt Sayısı', sortable: false, render: r => <SayiAlani ad={r.siklik} gizliAd enAz={1} enCok={1000} className="mx-auto w-24" deger={r.adet} onDegis={adet => onDegis({ minSampleSizes: { ...s.minSampleSizes, [r.siklik]: adet } })} /> },
                        ]}
                    />
                </SectionCard>
            </div>
            <SectionCard title="Kalite ve Eğitim" icon={<GraduationCap size={16} />} compact>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <SayiAlani ad="İç Kalite Değerlendirmesi Aralığı" birim="yıl" enAz={1} enCok={10} deger={s.internalQualityReviewYears} onDegis={internalQualityReviewYears => onDegis({ internalQualityReviewYears })} />
                    <SayiAlani ad="Dış Kalite Değerlendirmesi Aralığı" birim="yıl" enAz={1} enCok={10} deger={s.externalQualityReviewYears} onDegis={externalQualityReviewYears => onDegis({ externalQualityReviewYears })} />
                    <SayiAlani ad="Kişi Başı Yıllık Eğitim" birim="saat" enAz={0} enCok={500} deger={s.annualCpeTargetHours} onDegis={annualCpeTargetHours => onDegis({ annualCpeTargetHours })} />
                </div>
            </SectionCard>
        </>
    );
}

function DenetimKurallari() {
    const router = useRouter();
    const [sekme, setSekme] = useUrlTab(SEKMELER, 'akis');
    const { form, degis, degisiklik, vazgec } = useParametreFormu();
    if (!form) return <LoadingState />;
    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
            <SegmentedTabs
                activeTab={sekme} onChange={id => setSekme(id as typeof sekme)}
                tabs={[{ id: 'akis', label: 'Genel Kurallar', icon: ShieldCheck }, { id: 'sureler', label: 'Bulgu Süreleri', icon: Clock }, { id: 'siklik', label: 'Sıklık ve Kalite', icon: Layers }, { id: 'sablonlar', label: 'Şablonlar', icon: FileText }, { id: 'surumler', label: 'Sürümler', icon: History }]}
            />
            <Button variant="secondary" yetki="DOCUMENT:VIEW" leftIcon={<BookOpen size={16} />} onClick={() => router.push('/audit/regulations')}>İç Mevzuat Takibi</Button>
            </div>
            {sekme === 'akis' && <Akis kimlik={form.identity} akis={form.workflow} onKimlik={a => degis('identity', a)} onAkis={a => degis('workflow', a)} />}
            {sekme === 'sureler' && <BulguSureleriFormu deger={form.findingPolicy} onDegis={a => degis('findingPolicy', a)} />}
            {sekme === 'siklik' && <Siklik deger={form.samplingAndRisk} onDegis={a => degis('samplingAndRisk', a)} />}
            {sekme === 'sablonlar' && <KagitSablonlari />}
            {sekme === 'surumler' && <Surumler kapsam="DENETIM" />}
            <ParametreKaydi degisiklik={degisiklik} onVazgec={vazgec} />
        </div>
    );
}

export default function DenetimKurallariSayfasi() {
    return <Suspense fallback={<LoadingState />}><DenetimKurallari /></Suspense>;
}
