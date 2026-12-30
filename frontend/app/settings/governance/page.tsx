'use client';

import { Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, ClipboardCheck, Clock, FileText, Gauge, GraduationCap, History, Layers, ShieldCheck, Users } from 'lucide-react';
import AyarSatiri from '@/components/settings/AyarSatiri';
import BulguSureleriFormu from '@/components/settings/BulguSureleriFormu';
import EvrenRiskiFormu from '@/components/settings/EvrenRiskiFormu';
import KagitSablonlari from '@/components/settings/KagitSablonlari';
import ParametreKaydi from '@/components/settings/ParametreKaydi';
import SayiAlani from '@/components/settings/SayiAlani';
import Surumler from '@/components/settings/Surumler';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import DataTable from '@/components/ui/DataTable';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import LoadingState from '@/components/ui/LoadingState';
import SectionCard from '@/components/ui/SectionCard';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import useParametreFormu from '@/hooks/useParametreFormu';
import useUrlTab from '@/hooks/useUrlTab';
import type { DenetimAkisi, KurumKimligi, SiklikVeKalite } from '@/lib/parametre-api';

const SEKMELER = ['akis', 'risk', 'sureler', 'kalite', 'sablonlar', 'surumler'] as const;
const ONAYLAR: [keyof DenetimAkisi, string][] = [
    ['requireApprovedProgramForFieldwork', 'Saha çalışmasından önce denetim programı onaylansın'],
    ['requireWorkpaperSupervisorSignOff', 'Çalışma kâğıtlarını gözetim sorumlusu onaylasın'],
    ['requireManagerApprovalForNotification', 'Bulgu tebliğ edilmeden önce müdür onaylasın'],
    ['closingRequiresAllFindingsApproved', 'Denetim kapanmadan önce bütün bulgular onaylanmış olsun'],
    ['requireJustificationOnStatusReturn', 'İade ederken gerekçe yazılsın'],
    ['managerSignsAuditReport', 'Denetim raporunu müdür de imzalasın'],
];

/** Girilen sürenin ne anlama geldiği. Süre 0 ise kural kapalıdır. */
const yasakNotu = (ay: number, birim: string) => (ay === 0 ? 'Kural kapalı. Birimde hâlâ çalışan kişi yine de görevlendirilemez'
    : `Müfettiş, ${birim} birimi ${ay} ay denetleyemez. ${ay < 12 ? 'Bu süre genelde en az 1 yıl tutulur' : 'Kuralı kaldırmak için 0 yazın'}`);

function Akis({ kimlik, akis, onKimlik, onAkis }: { kimlik: KurumKimligi; akis: DenetimAkisi; onKimlik: (a: Partial<KurumKimligi>) => void; onAkis: (a: Partial<DenetimAkisi>) => void }) {
    return (
        <>
            <SectionCard title="Birim Bilgileri" icon={<Users size={16} />} compact>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <FormInput label="Birimin Adı" required maxLength={150} helperText="Raporlarda ve yazılarda yazar" value={kimlik.departmentName} onChange={e => onKimlik({ departmentName: e.target.value })} />
                    <FormInput label="Yöneticinin Ünvanı" required maxLength={150} helperText="Belgelerin imza bölümünde yazar" value={kimlik.headTitle} onChange={e => onKimlik({ headTitle: e.target.value })} />
                </div>
            </SectionCard>
            <SectionCard title="Bağımsızlık" icon={<ShieldCheck size={16} />} compact>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <SayiAlani ad="Eski Birimini Denetleme Yasağı" birim="ay" enAz={0} enCok={120} aciklama={yasakNotu(akis.coolingOffAssignmentMonths, 'ayrıldığı')} deger={akis.coolingOffAssignmentMonths} onDegis={coolingOffAssignmentMonths => onAkis({ coolingOffAssignmentMonths })} />
                    <SayiAlani ad="Danışmanlık Verdiği Birimi Denetleme Yasağı" birim="ay" enAz={0} enCok={120} aciklama={yasakNotu(akis.coolingOffConsultingMonths, 'danışmanlık verdiği')} deger={akis.coolingOffConsultingMonths} onDegis={coolingOffConsultingMonths => onAkis({ coolingOffConsultingMonths })} />
                </div>
                <div className="mt-4 divide-y divide-slate-100">
                    <AyarSatiri ad="Her yıl bağımsızlık beyanı verilsin" aciklama="Beyanını vermeyen kişi denetim kayıtlarını açamaz" acik={akis.requireIndependenceDeclaration} onDegis={requireIndependenceDeclaration => onAkis({ requireIndependenceDeclaration })} />
                    <AyarSatiri ad="Her denetimden önce o denetim için de beyan verilsin" aciklama="Ekipteki herkes beyanını vermeden saha çalışması başlatılamaz" acik={akis.requireAuditDeclaration} onDegis={requireAuditDeclaration => onAkis({ requireAuditDeclaration })} />
                    <AyarSatiri ad="Çatışma bildirilmeyen beyanı da müdür onaylasın" acik={akis.requireApprovalForCleanDeclaration} onDegis={requireApprovalForCleanDeclaration => onAkis({ requireApprovalForCleanDeclaration })} />
                </div>
                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <FormTextarea label="Yıllık Beyan Metni" required rows={6} maxLength={3000} helperText="Yeni metin bundan sonra verilen beyanlarda kullanılır" value={akis.yillikBeyanMetni} onChange={e => onAkis({ yillikBeyanMetni: e.target.value })} />
                    <FormTextarea label="Denetim Öncesi Beyan Metni" required rows={6} maxLength={3000} helperText="Ekip üyeleri denetime başlamadan önce imzalar" value={akis.denetimBeyanMetni} onChange={e => onAkis({ denetimBeyanMetni: e.target.value })} />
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

function OrneklemVeKalite({ deger: s, onDegis }: { deger: SiklikVeKalite; onDegis: (a: Partial<SiklikVeKalite>) => void }) {
    return (
        <>
            <SectionCard title="Kontrol Testinde En Az Örneklem" icon={<FileText size={16} />} compact>
                <DataTable
                    data={Object.entries(s.minSampleSizes).map(([siklik, adet]) => ({ siklik, adet }))} rowKey="siklik"
                    columns={[
                        { key: 'siklik', header: 'Kontrolün Sıklığı', sortable: false, align: 'left', render: r => <span className="cell-title">{r.siklik}</span> },
                        { key: 'adet', header: 'Kayıt Sayısı', sortable: false, render: r => <SayiAlani ad={r.siklik} gizliAd enAz={1} enCok={1000} className="mx-auto w-24" deger={r.adet} onDegis={adet => onDegis({ minSampleSizes: { ...s.minSampleSizes, [r.siklik]: adet } })} /> },
                    ]}
                />
            </SectionCard>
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
                tabs={[{ id: 'akis', label: 'Genel Kurallar', icon: ShieldCheck }, { id: 'risk', label: 'Risk ve Denetim Sıklığı', icon: Gauge }, { id: 'sureler', label: 'Bulgu Süreleri', icon: Clock }, { id: 'kalite', label: 'Örneklem ve Kalite', icon: Layers }, { id: 'sablonlar', label: 'Şablonlar', icon: FileText }, { id: 'surumler', label: 'Sürümler', icon: History }]}
            />
            <Button variant="secondary" yetki="DOCUMENT:VIEW" leftIcon={<BookOpen size={16} />} onClick={() => router.push('/audit/regulations')}>İç Mevzuat Takibi</Button>
            </div>
            {sekme === 'akis' && <Akis kimlik={form.identity} akis={form.workflow} onKimlik={a => degis('identity', a)} onAkis={a => degis('workflow', a)} />}
            {sekme === 'sureler' && <BulguSureleriFormu deger={form.findingPolicy} onDegis={a => degis('findingPolicy', a)} />}
            {sekme === 'risk' && <EvrenRiskiFormu risk={form.evrenRiski} siklik={form.samplingAndRisk} onRisk={a => degis('evrenRiski', a)} onSiklik={a => degis('samplingAndRisk', a)} />}
            {sekme === 'kalite' && <OrneklemVeKalite deger={form.samplingAndRisk} onDegis={a => degis('samplingAndRisk', a)} />}
            {sekme === 'sablonlar' && <KagitSablonlari />}
            {sekme === 'surumler' && <Surumler kapsam="DENETIM" />}
            <ParametreKaydi degisiklik={degisiklik} onVazgec={vazgec} />
        </div>
    );
}

export default function DenetimKurallariSayfasi() {
    return <Suspense fallback={<LoadingState />}><DenetimKurallari /></Suspense>;
}
