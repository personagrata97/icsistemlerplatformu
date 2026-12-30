'use client';

import React, { useState } from 'react';
import { GitBranch, Library, Plus } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Checkbox from '@/components/ui/Checkbox';
import CodeBadge from '@/components/ui/CodeBadge';
import ConfirmModal from '@/components/ui/ConfirmModal';
import EmptyState from '@/components/ui/EmptyState';
import SectionCard from '@/components/ui/SectionCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { getUserErrorMessage } from '@/lib/error-utils';
import { evrenApi, surecRiski, type EvrenDetayi, type Oge, type Surec, type SurecKontrolu, type SurecRiski } from '@/lib/evren';
import { formatDate } from '@/lib/format-utils';
import { SONUC_ADI } from '@/lib/kontrol';
import KontrolAlPenceresi from './KontrolAlPenceresi';
import OgePenceresi from './OgePenceresi';

const OGE_ADI: Record<Oge, string> = { surec: 'Süreç', risk: 'Risk', kontrol: 'Kontrol' };
type Pencere = { oge: Oge; ustId: string; altBaslik: string; ilk?: Surec | SurecRiski | SurecKontrolu };

/** Kontrolün son test sonuçları; Teftiş Kurulu'nun ve İç Kontrol'ün testi ayrı yazılır. */
export function TestSonuclari({ kontrol: { sonTest, controlItem } }: { kontrol: Pick<SurecKontrolu, 'sonTest' | 'controlItem'> }) {
    if (!sonTest && !controlItem?.sonTestSonucu) return <span className="text-xs text-slate-400">Test edilmedi</span>;
    return (
        <div className="flex flex-col gap-1 text-xs text-slate-500">
            {sonTest && <span className="flex flex-wrap items-center gap-1.5"><StatusBadge size="sm" value={sonTest.sonuc} />{[sonTest.denetimNo ?? 'Denetim', formatDate(sonTest.tarih)].join(' · ')}</span>}
            {controlItem?.sonTestSonucu && <span className="flex flex-wrap items-center gap-1.5"><StatusBadge size="sm" value={SONUC_ADI[controlItem.sonTestSonucu]} />{`İç Kontrol · ${formatDate(controlItem.sonTestTarihi)}`}</span>}
        </div>
    );
}

/** Birimin süreçleri; her sürecin riskleri ve o riskleri karşılayan kontroller */
export default function Surecler({ birim, duzenlenebilir, onDegisti }: { birim: EvrenDetayi; duzenlenebilir: boolean; onDegisti: () => void }) {
    const { showToast } = useToast();
    const [pencere, setPencere] = useState<Pencere | null>(null);
    const [hazir, setHazir] = useState(false);
    const [cikarilan, setCikarilan] = useState<{ oge: Oge; id: string; ad: string } | null>(null);
    const [bekliyor, setBekliyor] = useState(false);
    const [tumu, setTumu] = useState(false);

    const hepsi = birim.surecler.flatMap(s => [s, ...s.risks.flatMap(r => [r, ...r.controls])]);
    const kaldirilan = hepsi.filter(o => !o.aktif).length;
    const gorunen = <T extends { aktif: boolean }>(liste: T[]) => liste.filter(o => tumu || o.aktif);

    const calistir = async (is: () => Promise<string>) => {
        setBekliyor(true);
        try {
            showToast(await is(), 'success');
            setCikarilan(null);
            onDegisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İşlem yapılamadı.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    const cikar = () => calistir(async () => {
        const { oge, id } = cikarilan!;
        const { silindi } = await evrenApi.ogeCikar(oge, id);
        return silindi ? `${OGE_ADI[oge]} silindi.` : `${OGE_ADI[oge]} listeden çıkarıldı. Kullanıldığı denetim ve bulgularda görünmeye devam eder.`;
    });
    const islemler = (oge: Oge, o: Surec | SurecRiski | SurecKontrolu, altBaslik: string) => duzenlenebilir && (
        <TableActions
            variant="ghost" items={[
                { islem: 'duzenle', hidden: !o.aktif, onClick: () => setPencere({ oge, ustId: birim.id, altBaslik, ilk: o }) },
                { islem: 'cikar', hidden: !o.aktif, onClick: () => setCikarilan({ oge, id: o.id, ad: o.name }) },
                { islem: 'geriYukle', hidden: o.aktif, onClick: () => calistir(() => evrenApi.ogeGeriAl(oge, o.id).then(() => `${OGE_ADI[oge]} geri yüklendi.`)) },
            ]}
        />
    );
    const ekle = (oge: Oge, ustId: string, altBaslik: string, ad: string) => duzenlenebilir && (
        <Button size="sm" variant="ghost" leftIcon={<Plus size={14} />} onClick={() => setPencere({ oge, ustId, altBaslik })}>{ad}</Button>
    );
    const cikarildi = (o: { aktif: boolean }) => !o.aktif && <Badge size="sm">Çıkarıldı</Badge>;

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                {kaldirilan > 0 ? <Checkbox checked={tumu} onChange={setTumu} label={`Çıkarılanları göster (${kaldirilan})`} /> : <span />}
                {duzenlenebilir && (
                    <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" leftIcon={<Library size={16} />} onClick={() => setHazir(true)}>Hazır Kayıtlardan Ekle</Button>
                        <Button leftIcon={<Plus size={16} />} onClick={() => setPencere({ oge: 'surec', ustId: birim.id, altBaslik: birim.name })}>Süreç Ekle</Button>
                    </div>
                )}
            </div>

            {!gorunen(birim.surecler).length && <EmptyState icon={GitBranch} title="Süreç yok" description="Birimin süreçlerini, risklerini ve kontrollerini ekleyin. Denetim programını bunlardan hazırlarsınız." />}
            {gorunen(birim.surecler).map(s => (
                <SectionCard
                    key={s.id} title={s.name} subtitle={[s.owner, s.description].filter(Boolean).join(' · ') || undefined} icon={<GitBranch size={16} />} collapsible compact noPadding
                    actions={<>{cikarildi(s)}{s.aktif && ekle('risk', s.id, s.name, 'Risk Ekle')}{islemler('surec', s, birim.name)}</>}
                >
                    <div className="divide-y divide-slate-100">
                        {!gorunen(s.risks).length && <p className="px-5 py-4 text-sm text-slate-500">Bu süreçte risk tanımlanmamış.</p>}
                        {gorunen(s.risks).map(r => (
                            <section key={r.id} className="space-y-3 px-5 py-4">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="min-w-0 flex-1 basis-72 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <CodeBadge code={r.code} size="sm" />
                                            {surecRiski(r) && <StatusBadge type="risk" size="sm" value={surecRiski(r)} />}
                                            {cikarildi(r)}
                                        </div>
                                        <p className="text-sm font-semibold text-slate-900">{r.name}</p>
                                        {r.description && <p className="text-xs text-slate-500">{r.description}</p>}
                                    </div>
                                    <div className="flex items-center gap-1">{s.aktif && r.aktif && ekle('kontrol', r.id, `${r.code} ${r.name}`, 'Kontrol Ekle')}{islemler('risk', r, s.name)}</div>
                                </div>
                                {gorunen(r.controls).length ? (
                                    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50/50">
                                        {gorunen(r.controls).map(k => (
                                            <li key={k.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                                                <div className="min-w-0 flex-1 basis-72 space-y-1">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <CodeBadge code={k.code} size="sm" />
                                                        {k.controlItem && <Badge size="sm" variant="info">İç Kontrol {k.controlItem.code}</Badge>}
                                                        {k.controlItem?.status === 'Pasif' && <Badge size="sm" variant="warning">Yürürlükten kaldırıldı</Badge>}
                                                        {cikarildi(k)}
                                                    </div>
                                                    <p className="text-sm font-medium text-slate-800">{k.name}</p>
                                                    <p className="text-xs text-slate-500">{[k.type, k.method, k.frequency, k.owner].filter(Boolean).join(' · ')}</p>
                                                </div>
                                                <div className="sm:w-64"><TestSonuclari kontrol={k} /></div>
                                                {islemler('kontrol', k, `${r.code} ${r.name}`)}
                                            </li>
                                        ))}
                                    </ul>
                                ) : <p className="text-sm text-slate-500">Bu riski karşılayan kontrol yok.</p>}
                            </section>
                        ))}
                    </div>
                </SectionCard>
            ))}

            {pencere && <OgePenceresi {...pencere} birimId={birim.id} onClose={() => setPencere(null)} onKaydedildi={onDegisti} />}
            {hazir && <KontrolAlPenceresi birimId={birim.id} altBaslik={birim.name} onClose={() => setHazir(false)} onEklendi={onDegisti} />}
            <ConfirmModal
                isOpen={!!cikarilan} onClose={() => setCikarilan(null)} onConfirm={cikar} isLoading={bekliyor} title={cikarilan ? `${OGE_ADI[cikarilan.oge]}${{ surec: 'i', risk: 'i', kontrol: 'ü' }[cikarilan.oge]} Çıkar` : ''} confirmText="Çıkar"
                message={`"${cikarilan?.ad ?? ''}"${cikarilan?.oge === 'surec' ? ', riskleri ve kontrolleriyle birlikte' : cikarilan?.oge === 'risk' ? ', kontrolleriyle birlikte' : ''} listeden çıkarılacak. Bir denetimde ya da bulguda kullanıldıysa orada görünmeye devam eder ve geri yüklenebilir. Hiç kullanılmadıysa silinir.`}
            />
        </div>
    );
}
