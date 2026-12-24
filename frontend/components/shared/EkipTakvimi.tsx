'use client';

import { useCallback, useEffect, useState } from 'react';
import { Briefcase, CalendarDays, ChevronLeft, ChevronRight, GraduationCap, Users } from 'lucide-react';
import PageTabs from '@/components/shared/PageTabs';
import { useToast } from '@/components/Toast';
import ActionLink from '@/components/ui/ActionLink';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import PageHeader from '@/components/ui/PageHeader';
import PageToolbar from '@/components/ui/PageToolbar';
import SectionCard from '@/components/ui/SectionCard';
import StatCard from '@/components/ui/StatCard';
import ZamanCizelgesi, { type CizelgeTonu } from '@/components/ui/ZamanCizelgesi';
import { ekipApi, type TakvimKisisi, type TakvimTuru, type YetkinlikModulu } from '@/lib/ekip-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { exportRecordsToExcel } from '@/lib/export-utils';
import type { SAYFA_SEKMELERI } from '@/lib/navigation';

const TUR: Record<TakvimTuru, { ad: string; ton: CizelgeTonu }> = { GOREV: { ad: 'Görev', ton: 'gorev' }, IZIN: { ad: 'İzin', ton: 'izin' }, EGITIM: { ad: 'Eğitim', ton: 'egitim' } };
const ayAdi = (t: string) => new Date(t).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const ayKaydir = ([yil, ay]: [number, number], fark: number): [number, number] => { const d = new Date(Date.UTC(yil, ay - 1 + fark, 1)); return [d.getUTCFullYear(), d.getUTCMonth() + 1]; };
const buAy = (): [number, number] => [new Date().getFullYear(), new Date().getMonth() + 1];

/** Ekibin üç aylık izin, eğitim ve görev takvimi; Teftiş ve İç Kontrol aynı ekranı kullanır. */
export default function EkipTakvimi({ modul, sekmeler }: { modul: YetkinlikModulu; sekmeler: keyof typeof SAYFA_SEKMELERI }) {
    const { showToast } = useToast();
    const [donem, setDonem] = useState(buAy);
    const [veri, setVeri] = useState<{ ilk: string; son: string; ekip: TakvimKisisi[] } | null>(null);
    const [arama, setArama] = useState('');
    const [secili, setSecili] = useState<TakvimKisisi | null>(null);

    const oku = useCallback(async () => {
        try {
            setVeri(await ekipApi.takvim(modul, ...donem));
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Takvim okunamadı.'), 'error');
        }
    }, [modul, donem, showToast]);
    useEffect(() => { oku(); }, [oku]);

    const ekip = veri?.ekip ?? [];
    const topla = (alan: 'izinGunu' | 'egitimGunu' | 'gorevGunu' | 'calisilabilirGun') => ekip.reduce((t, k) => t + k[alan], 0);
    const aranan = arama.trim().toLocaleLowerCase('tr-TR');
    const gorunen = ekip.filter(k => k.displayName.toLocaleLowerCase('tr-TR').includes(aranan));
    const aktar = () => exportRecordsToExcel(gorunen.map(k => ({
        'Ad Soyad': k.displayName, 'Ünvan': k.title ?? '-', 'Çalışılabilir Gün': k.calisilabilirGun, 'Görevli Gün': k.gorevGunu, 'İzin Günü': k.izinGunu, 'Eğitim Günü': k.egitimGunu,
    })), 'Ekip Takvimi');

    return (
        <div className="space-y-6">
            <PageTabs sekmeler={sekmeler} />
            <PageHeader title="Ekip Takvimi" subtitle="İzinler, eğitimler ve görevler" />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Ekip" value={veri ? ekip.length : '-'} icon={Users} subtext={veri ? `${topla('calisilabilirGun')} çalışılabilir gün` : undefined} infoTooltip="Çalışılabilir gün: üç aydaki iş günlerinden izin ve eğitim günleri çıkarılır." />
                <StatCard title="Görevli Gün" value={veri ? topla('gorevGunu') : '-'} icon={Briefcase} subtext={veri && topla('calisilabilirGun') ? `Doluluk %${Math.round((topla('gorevGunu') / topla('calisilabilirGun')) * 100)}` : undefined} infoTooltip="Aynı güne denk gelen görevler bir gün sayılır." />
                <StatCard title="İzin Günü" value={veri ? topla('izinGunu') : '-'} icon={CalendarDays} />
                <StatCard title="Eğitim Günü" value={veri ? topla('egitimGunu') : '-'} icon={GraduationCap} />
            </div>

            <PageToolbar searchPlaceholder="Personel ara..." searchValue={arama} onSearchChange={setArama} onRefresh={oku} showExportButton onExportClick={aktar} />

            <SectionCard
                title={veri ? `${ayAdi(veri.ilk)} - ${ayAdi(veri.son)}` : 'Takvim'} icon={<CalendarDays size={18} />}
                actions={
                    <div className="flex items-center gap-2">
                        <Button size="sm" variant="secondary" leftIcon={<ChevronLeft size={16} />} onClick={() => setDonem(d => ayKaydir(d, -1))}>Önceki</Button>
                        <Button size="sm" variant="secondary" onClick={() => setDonem(buAy())}>Bugün</Button>
                        <Button size="sm" variant="secondary" rightIcon={<ChevronRight size={16} />} onClick={() => setDonem(d => ayKaydir(d, 1))}>Sonraki</Button>
                    </div>
                }
            >
                {!veri ? <LoadingState message="Takvim yükleniyor..." /> : gorunen.length ? (
                    <ZamanCizelgesi
                        ilkAy={new Date(veri.ilk)} sonAy={new Date(veri.son)}
                        satirlar={gorunen.map(k => ({
                            id: k.id, ad: k.displayName, alt: `${k.gorevGunu} / ${k.calisilabilirGun} gün görevli`, bos: 'Kayıt yok', onClick: () => setSecili(k),
                            parcalar: k.olaylar.map(o => ({ ad: o.ad, ilk: o.ilk, son: o.son, ton: TUR[o.tur].ton })),
                        }))}
                    />
                ) : <EmptyState icon={Users} title="Personel bulunamadı" />}
            </SectionCard>

            {secili && (
                <Modal isOpen onClose={() => setSecili(null)} title="Personel Takvimi" altBaslik={secili.displayName} size="lg" footer={<ModalFooter onCancel={() => setSecili(null)} />}>
                    <DataTable
                        data={secili.olaylar.map((o, i) => ({ ...o, id: i }))} rowKey="id" emptyIcon={CalendarDays} emptyTitle="Bu dönemde kayıt yok"
                        columns={[
                            { key: 'tur', header: 'Tür', width: '100px', align: 'left', render: o => TUR[o.tur].ad },
                            { key: 'ad', header: 'Kayıt', grow: true, align: 'left', render: o => (o.kayitId ? <ActionLink href={`/audit/audits/${o.kayitId}`}>{o.ad}</ActionLink> : o.ad) },
                            { key: 'ilk', header: 'Başlangıç', width: '120px', type: 'date' },
                            { key: 'son', header: 'Bitiş', width: '120px', type: 'date' },
                        ]}
                    />
                </Modal>
            )}
        </div>
    );
}
