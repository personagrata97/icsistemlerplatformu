'use client';

import React from 'react';
import { CalendarClock, ClipboardList, Gauge, PlusCircle, ShieldCheck } from 'lucide-react';
import DataTable from '@/components/ui/DataTable';
import SectionCard from '@/components/ui/SectionCard';
import StatusBadge from '@/components/ui/StatusBadge';
import type { EvrenRiski, SiklikVeKalite } from '@/lib/parametre-api';
import SayiAlani from './SayiAlani';

const OLCUTLER: [keyof EvrenRiski['agirliklar'], string][] = [['maliEtki', 'Mali Etki'], ['suistimal', 'Suistimale Açıklık'], ['islemHacmi', 'İşlem Hacmi'], ['karmasiklik', 'İşin Zorluğu'], ['kritiklik', 'İş Durursa Etkisi'], ['calisan', 'Çalışan Sayısı']];
const RISKLER = ['Yüksek', 'Orta', 'Düşük'];
const Aciklama = ({ children }: { children: React.ReactNode }) => <p className="mb-4 text-sm text-slate-600">{children}</p>;

interface Props { risk: EvrenRiski; siklik: SiklikVeKalite; onRisk: (a: Partial<EvrenRiski>) => void; onSiklik: (a: Partial<SiklikVeKalite>) => void }

/** Denetim evrenindeki risk puanının nasıl hesaplanacağı ve seviyeye göre denetim aralığı */
export default function EvrenRiskiFormu({ risk: r, siklik: s, onRisk, onSiklik }: Props) {
    const { Kritik, Yüksek, Orta } = r.seviyeEsikleri;
    const puan = (ad: string, deger: number, onDegis: (n: number) => void) => <SayiAlani key={ad} ad={ad} birim="puan" enAz={0} enCok={100} deger={deger} onDegis={onDegis} />;
    const aralik = (seviye: string, alan: 'hq' | 'branch', yil: number) => onSiklik({ auditFrequencyYears: { ...s.auditFrequencyYears, [seviye]: { ...s.auditFrequencyYears[seviye], [alan]: yil } } });

    return (
        <>
            <SectionCard title="1. Değerlendirme Ölçütleri" icon={<ClipboardList size={16} />} compact>
                <Aciklama>Ağırlığı büyük olan ölçüt puanı daha çok etkiler. Bir ölçütü hesaptan çıkarmak için 0 yazın.</Aciklama>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                    {OLCUTLER.map(([alan, ad]) => <SayiAlani key={alan} ad={ad} enAz={0} enCok={10} deger={r.agirliklar[alan]} onDegis={n => onRisk({ agirliklar: { ...r.agirliklar, [alan]: n } })} />)}
                </div>
                <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-3">
                    <SayiAlani ad="Orta Sayılan Çalışan Sayısı" birim="ve üstü" enAz={1} enCok={100000} deger={r.calisanEsikleri.orta} onDegis={orta => onRisk({ calisanEsikleri: { ...r.calisanEsikleri, orta } })} />
                    <SayiAlani ad="Yüksek Sayılan Çalışan Sayısı" birim="ve üstü" enAz={1} enCok={100000} deger={r.calisanEsikleri.yuksek} onDegis={yuksek => onRisk({ calisanEsikleri: { ...r.calisanEsikleri, yuksek } })} />
                    <SayiAlani ad="Yöneticisi, İşi ya da Programı Değişen Birimde Artış" birim="%" enAz={0} enCok={100} deger={r.degisimArtisi} onDegis={degisimArtisi => onRisk({ degisimArtisi })} />
                </div>
            </SectionCard>

            <SectionCard title="2. Kontrol Etkinliği" icon={<ShieldCheck size={16} />} compact>
                <Aciklama>Kontroller ne kadar iyi çalışıyorsa riskin o kadar azı kalır.</Aciklama>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    {(['Zayıf', 'Orta', 'Güçlü'] as const).map(e => <SayiAlani key={e} ad={`${e} Kontrolde Kalan Risk`} birim="%" enAz={0} enCok={100} deger={r.kalanRiskOrani[e]} onDegis={n => onRisk({ kalanRiskOrani: { ...r.kalanRiskOrani, [e]: n } })} />)}
                </div>
            </SectionCard>

            <SectionCard title="3. Kayıtlardan Eklenen Puan" icon={<PlusCircle size={16} />} compact>
                <Aciklama>Birimin bulguları, etkin çıkmayan kontrolleri ve risk uyarıları puana kendiliğinden eklenir. Gizli denetimler, etik bildirimler ve MASAK vakaları eklenmez.</Aciklama>
                <div className="space-y-5 divide-y divide-slate-100 [&>*+*]:pt-5">
                    <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
                        {(['Kritik', 'Yüksek', 'Orta', 'Düşük'] as const).map(b => puan(`${b} Açık Bulgu`, r.acikBulguPuani[b], n => onRisk({ acikBulguPuani: { ...r.acikBulguPuani, [b]: n } })))}
                        {puan('Açık Bulgulardan En Çok', r.acikBulguTavani, acikBulguTavani => onRisk({ acikBulguTavani }))}
                    </div>
                    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                        {(['Kritik', 'Yüksek'] as const).map(b => puan(`${b} Kapanan Bulgu`, r.kapananBulguPuani[b], n => onRisk({ kapananBulguPuani: { ...r.kapananBulguPuani, [b]: n } })))}
                        {puan('Kapanan Bulgulardan En Çok', r.kapananBulguTavani, kapananBulguTavani => onRisk({ kapananBulguTavani }))}
                        <SayiAlani ad="Kapanan Bulgunun Sayılacağı Süre" birim="yıl" enAz={1} enCok={10} deger={r.kapananBulguYili} onDegis={kapananBulguYili => onRisk({ kapananBulguYili })} />
                    </div>
                    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                        {puan('Etkin Olmayan Kontrol', r.kontrolPuani, kontrolPuani => onRisk({ kontrolPuani }))}
                        {puan('Kontrollerden En Çok', r.kontrolTavani, kontrolTavani => onRisk({ kontrolTavani }))}
                        {puan('Açık Risk Uyarısı', r.uyariPuani, uyariPuani => onRisk({ uyariPuani }))}
                        {puan('Risk Uyarılarından En Çok', r.uyariTavani, uyariTavani => onRisk({ uyariTavani }))}
                    </div>
                </div>
            </SectionCard>

            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
                <SectionCard title="4. Risk Seviyeleri" icon={<Gauge size={16} />} compact>
                    <DataTable
                        data={[
                            { seviye: 'Kritik' as const, son: 100 }, { seviye: 'Yüksek' as const, son: Kritik - 1 }, { seviye: 'Orta' as const, son: Yüksek - 1 }, { seviye: 'Düşük' as const, son: Orta - 1 },
                        ]} rowKey="seviye"
                        columns={[
                            { key: 'seviye', header: 'Seviye', sortable: false, align: 'left', render: x => <StatusBadge type="risk" value={x.seviye} /> },
                            { key: 'ilk', header: 'Başladığı Puan', sortable: false, render: x => { const { seviye } = x; return seviye === 'Düşük' ? <span className="tabular-nums">0</span> : <SayiAlani ad={`${seviye} seviyesinin başladığı puan`} gizliAd enAz={1} enCok={100} className="mx-auto w-20" deger={r.seviyeEsikleri[seviye]} onDegis={n => onRisk({ seviyeEsikleri: { ...r.seviyeEsikleri, [seviye]: n } })} />; } },
                            { key: 'son', header: 'Bittiği Puan', sortable: false, render: x => <span className="tabular-nums text-slate-600">{x.son}</span> },
                        ]}
                    />
                </SectionCard>
                <SectionCard title="Kaç Yılda Bir Denetlenir?" icon={<CalendarClock size={16} />} compact>
                    <DataTable
                        data={RISKLER.map(seviye => ({ seviye }))} rowKey="seviye"
                        columns={[
                            { key: 'seviye', header: 'Risk Seviyesi', sortable: false, align: 'left', render: x => (x.seviye === 'Yüksek' ? <span className="flex flex-wrap gap-1"><StatusBadge type="risk" value="Kritik" /><StatusBadge type="risk" value="Yüksek" /></span> : <StatusBadge type="risk" value={x.seviye} />) },
                            ...([['hq', 'Genel Müdürlük'], ['branch', 'Şube']] as const).map(([alan, ad]) => ({
                                key: alan, header: `${ad} (yıl)`, sortable: false,
                                render: (x: { seviye: string }) => <SayiAlani ad={`${x.seviye}, ${ad}`} gizliAd enAz={1} enCok={20} className="mx-auto w-20" deger={s.auditFrequencyYears[x.seviye][alan]} onDegis={yil => aralik(x.seviye, alan, yil)} />,
                            })),
                        ]}
                    />
                    <div className="mt-5 border-t border-slate-100 pt-5">
                        <SayiAlani ad="Risk Değerlendirmesi Kaç Ayda Bir Yenilensin?" birim="ay" enAz={1} enCok={60} aciklama="Süresi dolan birimler “Değerlendirme Bekleyen” olarak görünür" deger={r.degerlendirmeAyi} onDegis={degerlendirmeAyi => onRisk({ degerlendirmeAyi })} />
                    </div>
                </SectionCard>
            </div>
        </>
    );
}
