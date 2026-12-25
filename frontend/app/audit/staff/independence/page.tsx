'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Scale, UserX } from 'lucide-react';
import BeyanInceleme from '@/components/audit/executive/BeyanInceleme';
import PageTabs from '@/components/shared/PageTabs';
import { useToast } from '@/components/Toast';
import CustomSelect from '@/components/ui/CustomSelect';
import DataTable from '@/components/ui/DataTable';
import DateDisplay from '@/components/ui/DateDisplay';
import KayitBaglantisi from '@/components/ui/KayitBaglantisi';
import PageToolbar from '@/components/ui/PageToolbar';
import PersonCell from '@/components/ui/PersonCell';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import TruncatedText from '@/components/ui/TruncatedText';
import useListe from '@/hooks/useListe';
import { gunu } from '@/lib/alanlar';
import { auditApi, type EkipBeyani, type YilinBeyanlari } from '@/lib/audit-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { getPhotoUrl } from '@/lib/format-utils';

const BU_YIL = Number(gunu(new Date()).slice(0, 4));
const YILLAR = Array.from({ length: 5 }, (_, i) => String(BU_YIL - i));
const VERILMEDI = 'Beyan Vermedi';
const BEKLEYEN = ['Bekliyor', 'İnceleme Bekliyor'];
/** Beyan vermeyen kişinin satırında yalnızca adı ve durumu vardır. */
interface Satir { id: string; kisi: EkipBeyani['user']; durum: string; beyan?: EkipBeyani }

export default function BagimsizlikBeyanlari() {
    const { showToast } = useToast();
    const [yil, setYil] = useState(String(BU_YIL));
    const [veri, setVeri] = useState<YilinBeyanlari | null>(null);
    const [secili, setSecili] = useState<EkipBeyani | null>(null);
    const yukle = useCallback(async () => {
        try { setVeri(await auditApi.getIndependenceDeclarations(Number(yil))); } catch (e) { showToast(getUserErrorMessage(e, 'Beyanlar okunamadı.'), 'error'); }
    }, [yil, showToast]);
    useEffect(() => { yukle(); }, [yukle]);

    const satirlar: Satir[] = [
        ...(veri?.vermeyenler ?? []).map(k => ({ id: `yok-${k.id}`, kisi: k, durum: VERILMEDI })),
        ...(veri?.beyanlar ?? []).map(b => ({ id: b.id, kisi: b.user, durum: b.status, beyan: b })),
    ];
    const liste = useListe(satirlar, {
        ara: { adSoyad: s => s.kisi.displayName, denetimNo: s => s.beyan?.audit?.auditCode, denetim: s => s.beyan?.audit?.title },
        suzgec: { durum: { deger: s => s.durum }, tur: { deger: s => s.beyan?.declarationType ?? 'Yıllık' }, personel: { deger: s => s.kisi.displayName } }, yenile: yukle,
    });
    const say = (...durumlar: string[]) => satirlar.filter(s => durumlar.includes(s.durum)).length;

    return (
        <div className="space-y-6">
            <PageTabs sekmeler="denetimEkibi" />
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCard title="Yürürlükte" value={say('Onaylandı')} tone="success" icon={CheckCircle2} {...liste.kart('durum', ['Onaylandı'])} />
                <StatCard title="İnceleme Bekleyen" value={say(...BEKLEYEN)} tone="warning" icon={Clock} {...liste.kart('durum', BEKLEYEN)} />
                <StatCard title="Görevlendirme Engeli" value={say('Sorun Var', 'Reddedildi')} tone="danger" icon={AlertTriangle} {...liste.kart('durum', ['Sorun Var', 'Reddedildi'])} />
                <StatCard title="Beyan Vermeyen" value={say(VERILMEDI)} tone="warning" icon={UserX} infoTooltip="Yıllık beyanını vermeyen ekip üyeleri; müdür beyan vermez." {...liste.kart('durum', [VERILMEDI])} />
            </div>
            <PageToolbar cubuk={liste.cubuk} leftActions={<div className="w-28"><CustomSelect value={yil} onChange={y => setYil(String(y))} options={YILLAR.map(y => ({ value: y, label: y }))} /></div>} />
            <DataTable
                data={liste.satirlar} loading={!veri} rowKey="id" paginated itemsPerPage={20} itemUnit="beyan" emptyIcon={Scale} emptyTitle="Beyan yok" {...liste.tablo} onRowClick={s => s.beyan && setSecili(s.beyan)}
                columns={[
                    { key: 'kisi', header: 'Personel', align: 'left', render: s => <PersonCell name={s.kisi.displayName} title={s.kisi.title ?? undefined} avatarUrl={getPhotoUrl(s.kisi.photoUrl ?? undefined)} size="sm" /> },
                    { key: 'kapsam', header: 'Kapsam', align: 'left', grow: true, render: s => (s.beyan?.audit ? <KayitBaglantisi href={`/audit/audits/${s.beyan.audit.id}`} kod={s.beyan.audit.auditCode ?? undefined} ad={s.beyan.audit.title} /> : `${yil} yılı, bütün denetimler`) },
                    { key: 'catisma', header: 'Çıkar Çatışması', render: s => (s.beyan ? (s.beyan.hasConflict ? 'Var' : 'Yok') : '-') },
                    { key: 'tarih', header: 'Beyan Tarihi', render: s => <DateDisplay value={s.beyan?.createdAt} format="datetime" /> },
                    { key: 'durum', header: 'Durum', render: s => <StatusBadge value={s.durum} size="sm" /> },
                    { key: 'not', header: 'Yönetici Notu', align: 'left', render: s => <TruncatedText text={s.beyan?.reviewNotes || '-'} /> },
                    { key: 'actions', render: s => <TableActions items={[{ islem: BEKLEYEN.includes(s.durum) ? 'degerlendir' : 'incele', hidden: !s.beyan, onClick: () => s.beyan && setSecili(s.beyan) }]} /> },
                ]}
            />
            {secili && <BeyanInceleme beyan={secili} kisi={secili.user.displayName} onKapat={() => setSecili(null)} onDegisti={yukle} />}
        </div>
    );
}
