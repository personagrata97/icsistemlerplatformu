'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Award, CheckCircle2, ClipboardCheck, GraduationCap, Users, Wallet } from 'lucide-react';
import ConfirmModal from '@/components/ConfirmModal';
import EgitimAtamaPenceresi from '@/components/shared/EgitimAtamaPenceresi';
import EgitimAyrintisi from '@/components/shared/ozluk/EgitimAyrintisi';
import KatilimPenceresi from '@/components/shared/KatilimPenceresi';
import UcretAlani, { ucretEksik, ucretYaz } from '@/components/shared/ozluk/UcretAlani';
import PageTabs from '@/components/shared/PageTabs';
import { useToast } from '@/components/Toast';
import Badge from '@/components/ui/Badge';
import CustomSelect from '@/components/ui/CustomSelect';
import DataTable from '@/components/ui/DataTable';
import DateDisplay from '@/components/ui/DateDisplay';
import PageToolbar from '@/components/ui/PageToolbar';
import PersonCell from '@/components/ui/PersonCell';
import ProgressBar from '@/components/ui/ProgressBar';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import TruncatedText from '@/components/ui/TruncatedText';
import { useAuth } from '@/context/AuthContext';
import useListe from '@/hooks/useListe';
import { gunu } from '@/lib/alanlar';
import { YONETICIYI_BEKLEYEN } from '@/lib/egitim-api';
import { EKIP_YONETICISI, ekipApi, type EkipEgitimi, type EkipModulu } from '@/lib/ekip-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { exportRecordsToExcel } from '@/lib/export-utils';
import { formatDate, formatMoney, getPhotoUrl } from '@/lib/format-utils';
import type { SAYFA_SEKMELERI } from '@/lib/navigation';

const BU_YIL = Number(gunu(new Date()).slice(0, 4));
const YILLAR = Array.from({ length: 6 }, (_, i) => String(BU_YIL + 1 - i));
const saat = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 1 });
type Veri = Awaited<ReturnType<typeof ekipApi.egitimler>>;

/** Ekibin yıl içindeki eğitim saatleri ve eğitimleri. Yönetici ekibin tamamını, diğerleri kendi kaydını görür. */
export default function EkipEgitimleri({ modul, sekmeler }: { modul: EkipModulu; sekmeler: keyof typeof SAYFA_SEKMELERI }) {
    const { showToast } = useToast();
    const { yetkili } = useAuth();
    const yonetici = yetkili(EKIP_YONETICISI[modul]);
    const adres = useSearchParams(), istenen = adres.get('egitim'), istenenYil = adres.get('yil');
    const [yil, setYil] = useState(istenenYil && /^20\d\d$/.test(istenenYil) ? istenenYil : String(BU_YIL));
    const [secili, setSecili] = useState<EkipEgitimi | null>(null);
    const acilan = useRef<string | null>(null);
    const [veri, setVeri] = useState<Veri | null>(null);
    const [girilen, setGirilen] = useState<EkipEgitimi | 'yeni' | null>(null);
    const [iptal, setIptal] = useState<EkipEgitimi | null>(null);
    const [gerekce, setGerekce] = useState('');
    const [iade, setIade] = useState<string | null>(null);
    const [mesgul, setMesgul] = useState(false);

    const yukle = useCallback(async () => {
        try { setVeri(await ekipApi.egitimler(modul, Number(yil))); } catch (e) { showToast(getUserErrorMessage(e, 'Eğitimler okunamadı.'), 'error'); }
    }, [modul, yil, showToast]);
    useEffect(() => { yukle(); }, [yukle]);

    // Bildirimden ya da iş listesinden gelince eğitim kendiliğinden açılır.
    useEffect(() => { if (istenen && istenenYil && /^20\d\d$/.test(istenenYil)) setYil(istenenYil); }, [istenen, istenenYil]);
    useEffect(() => {
        const e = istenen && acilan.current !== istenen ? veri?.egitimler.find(x => x.id === istenen) : undefined;
        if (e) { acilan.current = istenen; setSecili(e); }
    }, [istenen, veri]);

    const ucretli = (e: EkipEgitimi | null) => !!(e?.ucret ?? e?.tahminiUcret);
    const iptalEt = async () => {
        if (!iptal) return;
        setMesgul(true);
        try {
            await ekipApi.egitimIptal(modul, iptal.id, gerekce.trim(), ucretli(iptal) ? iade! : undefined);
            showToast('Eğitim iptal edildi.', 'success');
            setIptal(null);
            await yukle();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Eğitim iptal edilemedi.'), 'error');
        } finally {
            setMesgul(false);
        }
    };

    const liste = useListe(veri?.egitimler ?? [], {
        ara: { egitim: e => e.name, kurum: e => e.provider, katilimci: e => e.katilimcilar.map(k => k.displayName) },
        suzgec: { durum: { deger: e => e.status }, katilimci: { deger: e => e.katilimcilar.map(k => k.displayName) } }, yenile: yukle,
    });
    const bekliyor = (e: EkipEgitimi) => e.kararBekliyor || (e.duzenlenebilir && YONETICIYI_BEKLEYEN.includes(e.status));
    const kisiler = veri?.kisiler ?? [], hedef = veri?.hedef ?? null;
    const topla = (alan: 'tamamlanan' | 'planlanan') => kisiler.reduce((t, k) => t + k[alan], 0);
    const pay = (e: EkipEgitimi, tutar: number | null) => (tutar === null ? '-' : Math.round((tutar / e.katilimcilar.length) * 100) / 100);
    const aktar = () => exportRecordsToExcel(liste.satirlar.flatMap(e => e.katilimcilar.map(k => ({
        'Ad Soyad': k.displayName, 'Eğitim': e.name, 'Eğitimi Veren Kurum': e.provider ?? '-', 'Başlangıç': formatDate(e.startDate), 'Bitiş': formatDate(e.endDate), 'Süre (Saat)': e.hours, ...(yonetici && { 'Tahmini Ücret (Kişi Başı)': pay(e, e.tahminiUcret), 'Ödenen Ücret (Kişi Başı)': pay(e, e.ucret) }), 'Durum': k.durum,
    }))), `Mesleki Eğitimler ${yil}`);

    return (
        <div className="space-y-6">
            <PageTabs sekmeler={sekmeler} />
            <div className={`grid grid-cols-2 gap-4 ${yonetici ? (hedef ? 'lg:grid-cols-4' : 'lg:grid-cols-3') : ''}`}>
                <StatCard olcu title="Tamamlanan Eğitim Saati" value={veri ? saat(topla('tamamlanan')) : '-'} tone="success" icon={CheckCircle2} infoTooltip="Katılımı onaylanan eğitimler. Eğitim, bittiği yıla sayılır." subtext={veri && yonetici ? `Planlanan ${saat(topla('planlanan'))} saat` : undefined} />
                {!yonetici && <StatCard olcu title="Planlanan Eğitim Saati" value={veri ? saat(topla('planlanan')) : '-'} tone="neutral" icon={GraduationCap} />}
                {yonetici && <StatCard olcu title="Ödenen Eğitim Ücreti" value={veri?.ucretler ? formatMoney(veri.ucretler.harcanan) : '-'} tone="info" icon={Wallet} infoTooltip="İptal edilen ve katılınmayan eğitimlerin iade alınamayan ücretleri de dahildir." subtext={veri?.ucretler ? `Planlanan ${formatMoney(veri.ucretler.planlanan)}` : undefined} />}
                {yonetici && <StatCard title="Onay ya da Katılım Bekleyen" value={veri?.egitimler.filter(e => YONETICIYI_BEKLEYEN.includes(e.status)).length} tone="warning" icon={ClipboardCheck} {...liste.kart('durum', YONETICIYI_BEKLEYEN)} />}
                {hedef && yonetici && <StatCard olcu title="Hedefe Ulaşan" value={`${kisiler.filter(k => k.tamamlanan >= hedef).length} / ${kisiler.length}`} icon={Users} infoTooltip={`Yılda ${hedef} saatini tamamlayanlar`} />}
            </div>

            <DataTable
                title="Kişilerin Eğitim Saatleri" icon={Users} data={kisiler} loading={!veri} rowKey="id" paginated itemsPerPage={10} itemUnit="kişi" emptyTitle="Ekipte kimse yok"
                rightElement={<div className="w-28"><CustomSelect value={yil} onChange={y => setYil(String(y))} options={YILLAR.map(y => ({ value: y, label: y }))} /></div>}
                columns={[
                    { key: 'displayName', header: 'Personel', align: 'left', sortable: true, render: k => <PersonCell name={k.displayName} title={k.title ?? undefined} avatarUrl={getPhotoUrl(k.photoUrl ?? undefined)} size="sm" /> },
                    {
                        key: 'tamamlanan', header: 'Tamamlanan Saat', sortable: true, render: k => (hedef
                            ? <div className="mx-auto w-36"><div className="mb-1 whitespace-nowrap text-xs font-semibold tabular-nums text-slate-700">{saat(k.tamamlanan)} / {hedef}</div><ProgressBar value={(k.tamamlanan / hedef) * 100} anlam={k.tamamlanan >= hedef ? 'success' : 'info'} showLabel={false} /></div>
                            : <span className="tabular-nums">{saat(k.tamamlanan)}</span>),
                    },
                    { key: 'planlanan', header: 'Planlanan Saat', sortable: true, render: k => <span className="tabular-nums">{saat(k.planlanan)}</span> },
                    { key: 'oncekiYil', header: `${Number(yil) - 1} Yılı`, sortable: true, render: k => <span className="tabular-nums">{saat(k.oncekiYil)}</span> },
                    ...(yonetici ? [{ key: 'ucret', header: 'Eğitim Ücreti', infoTooltip: 'Yıl içinde ödenen. Ekip eğitiminin ücreti katılımcılara eşit bölünür.', align: 'right' as const, sortable: true, render: (k: Veri['kisiler'][number]) => formatMoney(k.ucret ?? 0) }] : []),
                    { key: 'sertifikalar', header: 'Sertifikalar', align: 'left', render: k => (k.sertifikalar.length ? <div className="flex flex-wrap gap-1">{k.sertifikalar.map(s => <Badge key={s} size="sm" variant="info">{s}</Badge>)}</div> : '-') },
                ]}
            />

            <PageToolbar cubuk={liste.cubuk} onExportClick={liste.satirlar.length ? aktar : undefined} showAddButton={yonetici} addButtonText="Eğitim Ata" onAddClick={() => setGirilen('yeni')} />
            <DataTable
                title={`${yil} Yılı Eğitimleri`} onRowClick={setSecili} icon={GraduationCap} data={liste.satirlar} loading={!veri} rowKey="id" paginated itemsPerPage={10} itemUnit="eğitim" emptyIcon={Award} emptyTitle="Eğitim kaydı yok" {...liste.tablo}
                columns={[
                    { key: 'name', header: 'Eğitim', align: 'left', sortable: true, grow: true, render: e => <div><TruncatedText text={e.name} />{e.provider && <div className="text-xs text-slate-500">{e.provider}</div>}</div> },
                    { key: 'katilimcilar', header: 'Katılımcılar', align: 'left', width: '170px', render: e => <TruncatedText text={e.katilimcilar.map(k => k.displayName).join(', ')} /> },
                    { key: 'startDate', header: 'Tarih', sortable: true, render: e => <DateDisplay value={e.startDate} endDate={e.endDate} /> },
                    { key: 'hours', header: 'Saat', sortable: true, render: e => e.hours ?? '-' },
                    { key: 'ucret', header: 'Ücret', align: 'right', sortable: true, sortValue: e => e.ucret ?? e.tahminiUcret ?? 0, render: e => ucretYaz(e) },
                    { key: 'status', header: 'Durum', sortable: true, render: e => <StatusBadge value={e.status} size="sm" /> },
                    {
                        key: 'actions', render: e => <TableActions items={[
                            { islem: e.kararBekliyor ? 'degerlendir' as const : bekliyor(e) ? 'katilimKaydet' as const : 'incele' as const, onClick: () => setSecili(e) },
                            { islem: 'duzenle' as const, hidden: !e.duzenlenebilir, onClick: () => setGirilen(e) },
                            { islem: 'iptalEt' as const, hidden: !e.duzenlenebilir, onClick: () => { setGerekce(''); setIade(null); setIptal(e); } },
                        ]} />,
                    },
                ]}
            />
            {secili && (yonetici && secili.toplu
                ? <KatilimPenceresi modul={modul} egitim={secili} onKapat={() => setSecili(null)} onKaydedildi={yukle} />
                : <EgitimAyrintisi kisi={secili.katilimcilar[0].id} id={secili.katilimcilar[0].egitimId} onKapat={() => setSecili(null)} onDegisti={yukle} />)}
            {girilen && <EgitimAtamaPenceresi modul={modul} egitim={girilen === 'yeni' ? undefined : girilen} onKapat={() => setGirilen(null)} onKaydedildi={yukle} />}
            <ConfirmModal
                isOpen={!!iptal} onClose={() => setIptal(null)} onConfirm={iptalEt} isLoading={mesgul} type="warning" title="Eğitimi İptal Et" confirmText="İptal Et" requireReason reason={gerekce} onReasonChange={setGerekce}
                message={`"${iptal?.name ?? ''}" eğitimi ${iptal?.katilimcilar.length ?? 0} katılımcı için iptal edilecek. Katılımcılara bildirim gönderilecek.`}
                disabled={ucretli(iptal) && ucretEksik(iade, 'İade alınamayan ücret olup olmadığını')}
            >
                {ucretli(iptal) && <div className="text-left"><UcretAlani key={iptal!.id} soru="İade alınamayan ücret var mı?" etiket="İade Alınamayan Ücret" aciklama="KDV dahil" deger={iade} onDegis={setIade} /></div>}
            </ConfirmModal>
        </div>
    );
}
