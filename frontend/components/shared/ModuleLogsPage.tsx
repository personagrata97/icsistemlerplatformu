'use client';

import { MODULLER, type ModulKodu } from '@/lib/navigation';
import OverflowTooltip from '@/components/ui/OverflowTooltip';
import { useEffect, useState } from 'react';
import { Activity, AlertCircle, CheckCircle, Clock, Database, Eye, ShieldAlert, ShieldCheck } from 'lucide-react';
import PageToolbar from '@/components/ui/PageToolbar';
import DataTable from '@/components/ui/DataTable';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatCard from '@/components/ui/StatCard';
import Badge, { BadgeVariant } from '@/components/ui/Badge';
import TableActions from '@/components/ui/TableActions';
import ChangeTable from '@/components/shared/ChangeTable';
import { useToast } from '@/components/Toast';
import { formatDateTime } from '@/lib/format-utils';
import { getUserErrorMessage } from '@/lib/error-utils';
import { exportRecordsToExcel } from '@/lib/export-utils';
import { ButunlukSonucu, IslemKaydi, IslemTuru, KayitModulu, KayitSayfasi, KayitSorgusu, logsApi } from '@/lib/logs-api';
import useSunucuListesi, { type ListeIstegi } from '@/hooks/useSunucuListesi';
import { gunu, secenekler, TARIHSIZ } from '@/lib/alanlar';

const TUR_RENGI: Record<IslemTuru, BadgeVariant> = {
    create: 'success', update: 'info', delete: 'danger', status: 'warning', view: 'gray', login: 'gray', security: 'danger',
};
const AZAMI_AKTARIM = 20_000;
const BOS: KayitSayfasi = { items: [], total: 0, summary: { total: 0, today: 0, critical: 0 }, kinds: [], targetTypes: [] };

/** Kullanıcının aynı tıklamasıyla yazılan öteki kayıtlar */
function AyniIslem({ modul, kayit, onSec }: { modul: KayitModulu; kayit: IslemKaydi; onSec: (k: IslemKaydi) => void }) {
    const [kayitlar, setKayitlar] = useState<IslemKaydi[]>([]);
    useEffect(() => {
        setKayitlar([]);
        if (!kayit.requestId) return;
        let gecerli = true;
        logsApi.getLogs(modul, { requestId: kayit.requestId, pageSize: 100, sortDir: 'asc' }).then(s => gecerli && setKayitlar(s.items.filter(k => k.id !== kayit.id))).catch(() => undefined);
        return () => { gecerli = false; };
    }, [modul, kayit]);
    if (!kayitlar.length) return null;
    return (
        <DataTable<IslemKaydi>
            title="Aynı İşlemdeki Öteki Kayıtlar" rowKey="id" data={kayitlar} onRowClick={onSec} paginated={kayitlar.length > 5} itemsPerPage={5}
            columns={[
                { key: 'actionLabel', header: 'İşlem', width: '30%', align: 'left', sortable: false },
                { key: 'targetLabel', header: 'Kayıt Türü', width: '25%', align: 'left', sortable: false },
                { key: 'targetName', header: 'Kayıt', align: 'left', sortable: false, render: k => k.targetName || k.details || '-' },
            ]}
        />
    );
}

export default function ModuleLogsPage({ module }: { module: KayitModulu }) {
    const { showToast } = useToast();
    const [grup, setGrup] = useState<'islem' | 'goruntuleme'>('islem');
    const goruntuleme = grup === 'goruntuleme';
    const [secilen, setSecilen] = useState<IslemKaydi | null>(null);
    const [butunluk, setButunluk] = useState<ButunlukSonucu | null>(null);
    const [dogrulaniyor, setDogrulaniyor] = useState(false);
    const [aktariliyor, setAktariliyor] = useState(false);

    const [secenek, setSecenek] = useState<Pick<KayitSayfasi, 'kinds' | 'targetTypes'>>(BOS);
    const sorgula = ({ ara, suzgec, tarih, sortBy, sortDir }: Omit<ListeIstegi, 'page' | 'pageSize'>): KayitSorgusu => ({
        search: ara, kind: suzgec.islemTuru.join(','), targetType: suzgec.kayitTuru.join(','), critical: suzgec.islemGrubu.length > 0, grup, from: tarih.bas, to: tarih.son, sortBy, sortDir,
    });
    const liste = useSunucuListesi(
        async ({ page, pageSize, ...istek }) => {
            const sonuc = await logsApi.getLogs(module, { ...sorgula(istek), page, pageSize });
            setSecenek(sonuc);
            return sonuc;
        },
        {
            ara: ['kullanici', 'islem', 'aciklama'], sira: { sutun: 'date', yon: 'desc' }, tarih: 'islemTarihi', hata: 'İşlem kayıtları okunamadı.',
            suzgec: { islemTuru: { secenekler: secenek.kinds }, kayitTuru: { secenekler: secenek.targetTypes }, islemGrubu: { secenekler: secenekler(['Silme ve Yetki']) } },
        },
    );
    const veri = liste.veri ?? BOS;
    const { bas, son } = liste.sorgu.tarih;
    const bugun = gunu(Date.now());
    const bugunSecili = bas === bugun && son === bugun;

    useEffect(() => { logsApi.sonKontrol().then(setButunluk).catch(() => undefined); }, []);

    const dogrula = async () => {
        if (dogrulaniyor) return;
        setDogrulaniyor(true);
        try {
            const sonuc = await logsApi.kontrolEt();
            setButunluk(sonuc);
            if (sonuc.valid) showToast(`${sonuc.totalChecked.toLocaleString('tr-TR')} kayıt kontrol edildi, değiştirilmiş ya da silinmiş kayıt yok.`, 'success');
            else if (!sonuc.brokenAt) showToast('Son kayıtlardan bir bölümü veritabanında yok. Bilgi teknolojileri birimine bildirin.', 'error');
            else showToast(`${sonuc.brokenAt?.sequence}. kayıtta (${formatDateTime(sonuc.brokenAt?.date)}) tutarsızlık bulundu. Kayıt sonradan değiştirilmiş ya da silinmiş olabilir. Bilgi teknolojileri birimine bildirin.`, 'error');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Kayıt bütünlüğü doğrulanamadı.'), 'error');
        } finally {
            setDogrulaniyor(false);
        }
    };

    const aktar = async () => {
        if (aktariliyor) return;
        setAktariliyor(true);
        try {
            const turAdi = new Map(veri.kinds.map((t) => [t.value, t.label]));
            const kayitlar = await logsApi.getAll(module, sorgula(liste.sorgu), AZAMI_AKTARIM);
            if (!kayitlar.length) return showToast('Aktarılacak kayıt yok.', 'warning');
            exportRecordsToExcel(kayitlar.map((k) => ({
                'Sıra No': k.sequence,
                'Tarih': formatDateTime(k.date),
                'Kullanıcı': k.user,
                'İşlem': k.actionLabel,
                'İşlem Türü': turAdi.get(k.kind) || '-',
                'Kayıt Türü': k.targetLabel,
                'Kayıt': k.targetName || '-',
                'Açıklama': k.details || '-',
                'Değişiklikler': k.changes.map((d) => (d.once !== undefined ? `${d.alan}: ${d.once} → ${d.sonra}` : `${d.alan}: ${d.sonra}`)).join('\n') || '-',
                'IP Adresi': k.ipAddress || '-',
                'Cihaz': k.device || '-',
            })), `${MODULLER[module as ModulKodu].ad} İşlem Kayıtları`, 'İşlem Kayıtları');
            showToast(veri.total > AZAMI_AKTARIM
                ? `İlk ${AZAMI_AKTARIM.toLocaleString('tr-TR')} kayıt aktarıldı. Tamamı için tarih aralığını daraltın.`
                : `${kayitlar.length.toLocaleString('tr-TR')} kayıt Excel'e aktarıldı.`, veri.total > AZAMI_AKTARIM ? 'warning' : 'success');
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Kayıtlar aktarılamadı.'), 'error');
        } finally {
            setAktariliyor(false);
        }
    };

    const ozet = veri.summary;
    return (
        <div className="space-y-6">
            <SegmentedTabs activeTab={grup} onChange={g => { setGrup(g as typeof grup); liste.temizle(); }} tabs={[{ id: 'islem', label: 'İşlemler', icon: Activity }, { id: 'goruntuleme', label: 'Görüntülemeler', icon: Eye }]} />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <StatCard title="Toplam Kayıt" value={ozet.total.toLocaleString('tr-TR')} icon={Database} active={!liste.suzulu} onClick={liste.temizle} />
                <StatCard title={goruntuleme ? 'Bugünkü Görüntüleme' : 'Bugünkü İşlem'} value={ozet.today.toLocaleString('tr-TR')} icon={Clock} active={bugunSecili} onClick={() => liste.tarihSec(bugunSecili ? TARIHSIZ : { bas: bugun, son: bugun })} />
                {!goruntuleme && <StatCard title="Silme ve Yetki İşlemleri" value={ozet.critical.toLocaleString('tr-TR')} icon={AlertCircle} tone="warning" {...liste.kart('islemGrubu', ['Silme ve Yetki'])} />}
                <StatCard
                    title="Kayıt Bütünlüğü"
                    value={dogrulaniyor ? 'Kontrol ediliyor…' : !butunluk ? 'Kontrol et' : butunluk.valid ? 'Sağlam' : butunluk.brokenAt ? `${butunluk.brokenAt.sequence}. kayıt tutarsız` : 'Eksik kayıt var'}
                    icon={!butunluk ? ShieldCheck : butunluk.valid ? CheckCircle : ShieldAlert}
                    tone={!butunluk ? 'neutral' : butunluk.valid ? 'success' : 'danger'}
                    infoTooltip={`Değiştirilen ya da silinen kayıt olup olmadığına her gece bakılır, varsa sistem yöneticisine bildirim gider.${butunluk ? ` Son kontrol: ${formatDateTime(butunluk.date)}.` : ''}`}
                    onClick={dogrula}
                />
            </div>

            <PageToolbar
                cubuk={goruntuleme ? { ...liste.cubuk, suzgecler: liste.cubuk.suzgecler.filter(s => s.alan === 'kayitTuru') } : liste.cubuk}
                showExportButton
                onExportClick={aktar}
            />

            <DataTable<IslemKaydi>
                data={veri.items}
                rowKey="id"
                onRowClick={setSecilen}
                totalItems={veri.total}
                emptyTitle="Kayıt yok"
                columns={[
                    { key: 'date', header: 'Tarih', type: 'datetime', width: '150px', align: 'center', sortable: true },
                    { key: 'user', header: 'Kullanıcı', type: 'user', width: '150px', align: 'left', sortable: true },
                    { key: 'action', header: 'İşlem', width: '200px', baslik: true, align: 'left', sortable: true, render: (k) => <Badge variant={TUR_RENGI[k.kind]} className="!whitespace-normal text-left">{k.actionLabel}</Badge> },
                    {
                        key: 'targetType', header: 'Kayıt', width: '210px', align: 'left', sortable: true,
                        render: (k) => (
                            <div className="text-left">
                                {k.targetName && <OverflowTooltip content={k.targetName} className="line-clamp-2 min-w-[170px] text-sm font-medium text-slate-900">{k.targetName}</OverflowTooltip>}
                                <span className={k.targetName ? 'text-xs text-slate-500' : 'text-sm text-slate-700'}>{k.targetLabel}</span>
                            </div>
                        ),
                    },
                    { key: 'details', header: 'Açıklama', grow: true, align: 'left', render: (k) => <div><OverflowTooltip content={k.details} className="line-clamp-2 text-left text-sm text-slate-600">{k.details || '-'}</OverflowTooltip></div> },
                    { key: 'actions', render: (k) => <TableActions items={[{ islem: 'incele', onClick: () => setSecilen(k) }]} /> },
                ]}
                {...liste.tablo}
            />

            <Modal isOpen={!!secilen} onClose={() => setSecilen(null)} size="lg" title={secilen?.actionLabel || ''} footer={<ModalFooter onCancel={() => setSecilen(null)} />}>
                {secilen && (
                    <div className="space-y-5">
                        <DetailMetaGrid
                            columns={3}
                            items={[
                                { label: 'Tarih', value: formatDateTime(secilen.date) },
                                { label: 'Kullanıcı', value: secilen.user },
                                { label: 'IP adresi', value: secilen.ipAddress || '-' },
                                { label: 'Kayıt türü', value: secilen.targetLabel },
                                { label: 'İşlem türü', value: veri.kinds.find((t) => t.value === secilen.kind)?.label },
                                { label: 'Kayıt', value: secilen.targetName || '-' },
                                { label: 'Cihaz', value: secilen.device || '-' },
                                { label: 'Sıra no', value: secilen.sequence },
                            ]}
                        />
                        {secilen.details && <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap break-words">{secilen.details}</p>}
                        <ChangeTable changes={secilen.changes} />
                        <AyniIslem modul={module} kayit={secilen} onSec={setSecilen} />
                    </div>
                )}
            </Modal>
        </div>
    );
}
