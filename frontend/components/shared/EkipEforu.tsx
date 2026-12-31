'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Briefcase, ChevronLeft, ChevronRight, Clock, GraduationCap, Hourglass } from 'lucide-react';
import EforKarari from '@/components/shared/EforKarari';
import PageTabs from '@/components/shared/PageTabs';
import { useToast } from '@/components/Toast';
import ActionLink from '@/components/ui/ActionLink';
import Alert from '@/components/ui/Alert';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import PageToolbar from '@/components/ui/PageToolbar';
import PersonCell from '@/components/ui/PersonCell';
import StatCard from '@/components/ui/StatCard';
import TableActions from '@/components/ui/TableActions';
import useListe from '@/hooks/useListe';
import { ayAdi, gunu } from '@/lib/alanlar';
import { EFOR, eforApi, saatYaz, type EforlaPersonel, type EforModulu } from '@/lib/efor-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { exportRecordsToExcel } from '@/lib/export-utils';
import type { SAYFA_SEKMELERI } from '@/lib/navigation';

const ayKaydir = (ay: string, fark: number) => { const [y, a] = ay.split('-').map(Number); return new Date(Date.UTC(y, a - 1 + fark, 1)).toISOString().slice(0, 7); };
const buAy = () => gunu(new Date()).slice(0, 7);
const BEKLEYEN = ['var'];

/** Ekibin aylık eforu ve onayı; Teftiş ve İç Kontrol aynı ekranı kullanır. */
export default function EkipEforu({ modul, sekmeler }: { modul: EforModulu; sekmeler: keyof typeof SAYFA_SEKMELERI }) {
    const { showToast } = useToast();
    const istenen = useSearchParams().get('ay');
    const [ay, setAy] = useState(istenen && /^20\d{2}-(0[1-9]|1[0-2])$/.test(istenen) ? istenen : buAy());
    const [veri, setVeri] = useState<{ ay: string; bekleyenAylar: string[]; ekip: EforlaPersonel[] } | null>(null);
    const [secili, setSecili] = useState<string | null>(null);
    const yukle = useCallback(async () => {
        try { setVeri(await eforApi.ekibin(modul, ay)); } catch (e) { showToast(getUserErrorMessage(e, 'Ekibin eforu okunamadı.'), 'error'); }
    }, [modul, ay, showToast]);
    useEffect(() => { yukle(); }, [yukle]);

    const ekip = veri?.ay === ay ? veri.ekip : [];
    const liste = useListe(ekip, {
        ara: { adSoyad: k => k.displayName, unvan: k => k.title },
        suzgec: { durum: { deger: k => (k.bekleyen ? 'var' : 'yok'), adlar: { var: 'Onay Bekleyen Var', yok: 'Onay Bekleyen Yok' } } }, yenile: yukle,
    });
    const topla = (alan: 'toplam' | 'gorev' | 'gorevDisi') => (veri ? saatYaz(Math.round(ekip.reduce((t, k) => t + k[alan], 0) * 100) / 100) : '-');
    const digerAylar = (veri?.bekleyenAylar ?? []).filter(a => a !== ay);
    const aktar = () => exportRecordsToExcel(ekip.flatMap(k => k.kayitlar.map(e => ({
        'Ad Soyad': k.displayName, 'Tarih': e.date.split('-').reverse().join('.'), 'Çalışma Türü': e.activityType, ...(modul === 'audit' && { 'Denetim': e.audit?.title ?? '-' }), 'Yapılan İş': e.description ?? '-', 'Süre (Saat)': e.hours, 'Durum': e.status,
    }))), `Ekip Eforu ${ayAdi(ay)}`);
    const kisi = ekip.find(k => k.id === secili);

    return (
        <div className="space-y-6">
            <PageTabs sekmeler={sekmeler} />
            {digerAylar.length > 0 && (
                <Alert
                    variant="warning" title="Başka aylarda onay bekleyen efor var"
                    description={<span className="flex flex-wrap gap-x-4 gap-y-1">{digerAylar.map(a => <ActionLink key={a} onClick={() => setAy(a)}>{ayAdi(a)}</ActionLink>)}</span>}
                />
            )}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCard olcu title="Toplam Efor" value={topla('toplam')} icon={Clock} infoTooltip="Onaylanan ve onay bekleyen kayıtların toplamı. Gönderilmemiş taslaklar sayılmaz." />
                <StatCard olcu title={modul === 'audit' ? 'Denetim Çalışması' : 'Kontrol Çalışması'} value={topla('gorev')} icon={Briefcase} />
                <StatCard olcu title="Eğitim ve İdari İş" value={topla('gorevDisi')} icon={GraduationCap} />
                <StatCard title="Onay Bekleyen" value={veri ? ekip.reduce((t, k) => t + k.bekleyen, 0) : '-'} icon={Hourglass} tone="warning" {...liste.kart('durum', BEKLEYEN)} />
            </div>
            <PageToolbar cubuk={liste.cubuk} showExportButton onExportClick={aktar} />
            <DataTable
                title={ayAdi(ay)} icon={Clock} loading={veri?.ay !== ay} data={liste.satirlar} rowKey="id" onRowClick={k => setSecili(k.id)} emptyTitle="Personel yok" emptyDescription="" {...liste.tablo}
                rightElement={
                    <>
                        <Button size="sm" variant="secondary" leftIcon={<ChevronLeft size={16} />} onClick={() => setAy(a => ayKaydir(a, -1))}>Önceki Ay</Button>
                        <Button size="sm" variant="secondary" rightIcon={<ChevronRight size={16} />} disabled={ay >= buAy() && 'İçinde bulunduğunuz aydasınız.'} onClick={() => setAy(a => ayKaydir(a, 1))}>Sonraki Ay</Button>
                    </>
                }
                columns={[
                    { key: 'displayName', header: 'Personel', align: 'left', sortValue: k => k.displayName, render: k => <PersonCell name={k.displayName} title={k.title ?? undefined} foto={k.photoUrl} size="sm" /> },
                    { key: 'gorev', header: modul === 'audit' ? 'Denetim' : 'Kontrol', render: k => saatYaz(k.gorev) },
                    { key: 'gorevDisi', header: 'Eğitim ve İdari İş', render: k => saatYaz(k.gorevDisi) },
                    { key: 'toplam', header: 'Toplam', render: k => <span className="font-semibold text-slate-900">{saatYaz(k.toplam)}</span> },
                    { key: 'bekleyen', header: 'Onay Bekleyen', render: k => (k.bekleyen ? <Badge variant="warning" size="sm">{k.bekleyen} kayıt</Badge> : '-') },
                    { key: 'actions', render: k => <TableActions items={[{ islem: k.bekleyen && !k.kendisi ? 'degerlendir' : 'incele', onClick: () => setSecili(k.id) }]} /> },
                ]}
            />
            {kisi && <EforKarari modul={modul} kisi={kisi} donem={ayAdi(ay)} onKapat={() => setSecili(null)} onDegisti={yukle} />}
        </div>
    );
}
