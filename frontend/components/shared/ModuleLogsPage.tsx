'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle, Clock, Database, Eye, ShieldAlert, ShieldCheck } from 'lucide-react';
import PageHeader from '@/components/ui/PageHeader';
import PageToolbar from '@/components/ui/PageToolbar';
import DataTable from '@/components/ui/DataTable';
import DataFilterPanel from '@/components/ui/DataFilterPanel';
import DatePicker from '@/components/ui/DatePicker';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import StatCard from '@/components/ui/StatCard';
import Badge, { BadgeVariant } from '@/components/ui/Badge';
import TableActions from '@/components/ui/TableActions';
import ChangeTable from '@/components/shared/ChangeTable';
import { useToast } from '@/components/Toast';
import { formatDateTime } from '@/lib/format-utils';
import { getUserErrorMessage } from '@/lib/error-utils';
import { exportRecordsToExcel } from '@/lib/export-utils';
import { ButunlukSonucu, IslemKaydi, IslemTuru, KayitModulu, KayitSayfasi, KayitSorgusu, logsApi } from '@/lib/logs-api';

const TUR_RENGI: Record<IslemTuru, BadgeVariant> = {
    create: 'success', update: 'info', delete: 'danger', status: 'warning', view: 'gray', login: 'secondary',
};
const SAYFA_BOYU = 20;
const AZAMI_AKTARIM = 20_000;
const bugun = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(new Date());
const BOS: KayitSayfasi = { items: [], total: 0, summary: { total: 0, today: 0, critical: 0 }, kinds: [], targetTypes: [] };

export default function ModuleLogsPage({ module, modulAdi }: { module: KayitModulu; modulAdi: string }) {
    const { showToast } = useToast();
    const [veri, setVeri] = useState<KayitSayfasi>(BOS);
    const [loading, setLoading] = useState(true);
    const [arama, setArama] = useState('');
    const [search, setSearch] = useState('');
    const [kind, setKind] = useState<string[]>([]);
    const [targetType, setTargetType] = useState<string[]>([]);
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [critical, setCritical] = useState(false);
    const [siralama, setSiralama] = useState<{ sortBy: string; sortDir: 'asc' | 'desc' }>({ sortBy: 'date', sortDir: 'desc' });
    const [page, setPage] = useState(1);
    const [secilen, setSecilen] = useState<IslemKaydi | null>(null);
    const [butunluk, setButunluk] = useState<ButunlukSonucu | null>(null);
    const [dogrulaniyor, setDogrulaniyor] = useState(false);
    const [aktariliyor, setAktariliyor] = useState(false);

    // Her tuşta sunucuya gidilmesin diye arama kısa bir beklemeden sonra başlar.
    useEffect(() => {
        const bekleme = setTimeout(() => { setSearch(arama.trim()); setPage(1); }, 350);
        return () => clearTimeout(bekleme);
    }, [arama]);

    const suz = <T,>(ayarla: (v: T) => void) => (v: T) => { ayarla(v); setPage(1); };
    const kinds = kind.join(',');
    const types = targetType.join(',');

    const sorgula = useCallback(
        (): KayitSorgusu => ({ search, kind: kinds, targetType: types, from, to, critical, ...siralama }),
        [search, kinds, types, from, to, critical, siralama],
    );

    const [yenileme, setYenileme] = useState(0);
    useEffect(() => {
        let gecerli = true;
        setLoading(true);
        logsApi.getLogs(module, { ...sorgula(), page, pageSize: SAYFA_BOYU })
            .then((sonuc) => { if (gecerli) setVeri(sonuc); })
            .catch((e) => {
                if (!gecerli) return;
                setVeri(BOS);
                showToast(getUserErrorMessage(e, 'İşlem kayıtları yüklenemedi.'), 'error');
            })
            .finally(() => { if (gecerli) setLoading(false); });
        return () => { gecerli = false; };
    }, [module, sorgula, page, showToast, yenileme]);

    const temizle = () => {
        setArama(''); setSearch(''); setKind([]); setTargetType([]); setFrom(''); setTo(''); setCritical(false); setPage(1);
    };

    const bugunSecili = from === bugun() && to === bugun();
    const bugunuSec = () => { const gun = bugunSecili ? '' : bugun(); setFrom(gun); setTo(gun); setPage(1); };

    const dogrula = async () => {
        if (dogrulaniyor) return;
        setDogrulaniyor(true);
        try {
            const sonuc = await logsApi.verify();
            setButunluk(sonuc);
            if (sonuc.valid) showToast(`${sonuc.totalChecked.toLocaleString('tr-TR')} kayıt kontrol edildi, değiştirilmiş ya da silinmiş kayıt yok.`, 'success');
            else showToast(`${sonuc.brokenAt?.sequence}. kayıtta (${formatDateTime(sonuc.brokenAt?.date)}) tutarsızlık bulundu. Kayıt sonradan değiştirilmiş ya da silinmiş olabilir; bilgi teknolojileri birimine bildirin.`, 'error');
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
            const kayitlar = await logsApi.getAll(module, sorgula(), AZAMI_AKTARIM);
            if (!kayitlar.length) return showToast('Aktarılacak kayıt yok.', 'warning');
            exportRecordsToExcel(kayitlar.map((k) => ({
                'Sıra No': k.sequence,
                'Tarih': formatDateTime(k.date),
                'Kullanıcı': k.user,
                'İşlem': k.actionLabel,
                'İşlem Türü': turAdi.get(k.kind) || '-',
                'Kayıt Türü': k.targetLabel,
                'Açıklama': k.details || '-',
                'Değişiklikler': k.changes.map((d) => (d.once !== undefined ? `${d.alan}: ${d.once} → ${d.sonra}` : `${d.alan}: ${d.sonra}`)).join('\n') || '-',
                'IP Adresi': k.ipAddress || '-',
            })), `${modulAdi} İşlem Kayıtları`, 'İşlem Kayıtları');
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
            <PageHeader title="İşlem Kayıtları" subtitle="Kimin, ne zaman, hangi kayıtta ne yaptığı" />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Toplam Kayıt" value={ozet.total.toLocaleString('tr-TR')} icon={Database} tone="total" active={!critical && !from && !to} onClick={() => { setCritical(false); setFrom(''); setTo(''); setPage(1); }} />
                <StatCard title="Bugünkü İşlem" value={ozet.today.toLocaleString('tr-TR')} icon={Clock} tone="success" active={bugunSecili} onClick={bugunuSec} />
                <StatCard title="Silme ve Yetki İşlemleri" value={ozet.critical.toLocaleString('tr-TR')} icon={AlertCircle} tone="warning" active={critical} onClick={() => suz(setCritical)(!critical)} />
                <StatCard
                    title="Kayıt Bütünlüğü"
                    value={dogrulaniyor ? 'Kontrol ediliyor…' : !butunluk ? 'Kontrol et' : butunluk.valid ? 'Sağlam' : `${butunluk.brokenAt?.sequence}. kayıt tutarsız`}
                    valueClassName="text-lg font-bold text-gray-800"
                    icon={!butunluk ? ShieldCheck : butunluk.valid ? CheckCircle : ShieldAlert}
                    tone={!butunluk ? 'neutral' : butunluk.valid ? 'success' : 'danger'}
                    infoTooltip="Bütün modüllerin kayıtlarını baştan sona kontrol eder; sonradan değiştirilen ya da silinen kayıt varsa gösterir."
                    onClick={dogrula}
                />
            </div>

            <PageToolbar
                searchPlaceholder="Kullanıcı, işlem veya açıklama ara..."
                searchValue={arama}
                onSearchChange={setArama}
                onRefresh={() => setYenileme((n) => n + 1)}
                showExportButton
                onExportClick={aktar}
                filters={
                    <DataFilterPanel<IslemKaydi>
                        data={veri.items}
                        onClear={temizle}
                        extraActiveCount={(from ? 1 : 0) + (to ? 1 : 0)}
                        fields={[
                            { id: 'kind', label: 'İşlem Türü', accessor: 'kind', value: kind, onChange: suz(setKind), staticOptions: veri.kinds },
                            { id: 'targetType', label: 'Kayıt Türü', accessor: 'targetLabel', value: targetType, onChange: suz(setTargetType), staticOptions: veri.targetTypes, showSearch: true },
                        ]}
                        extraContent={
                            <div className="grid grid-cols-2 gap-3">
                                <DatePicker label="Başlangıç" value={from} onChange={suz(setFrom)} placeholder="Tarih seçin" />
                                <DatePicker label="Bitiş" value={to} onChange={suz(setTo)} placeholder="Tarih seçin" />
                            </div>
                        }
                    />
                }
            />

            <DataTable<IslemKaydi>
                rowKey="id"
                data={veri.items}
                loading={loading}
                onRowClick={setSecilen}
                paginated
                manualPagination
                currentPage={page}
                totalItems={veri.total}
                onPageChange={setPage}
                itemsPerPage={SAYFA_BOYU}
                sortColumn={siralama.sortBy}
                sortDirection={siralama.sortDir}
                onSort={(kolon) => {
                    setSiralama((o) => ({ sortBy: kolon, sortDir: o.sortBy === kolon && o.sortDir === 'desc' ? 'asc' : 'desc' }));
                    setPage(1);
                }}
                searchTerm={search}
                onClearFilters={temizle}
                hasActiveFilters={Boolean(search || kinds || types || from || to || critical)}
                emptyTitle="Kayıt bulunamadı"
                columns={[
                    { key: 'date', header: 'Tarih', type: 'datetime', width: '160px', align: 'center', sortable: true },
                    { key: 'user', header: 'Kullanıcı', type: 'user', width: '190px', align: 'left', sortable: true },
                    { key: 'action', header: 'İşlem', width: '180px', align: 'left', sortable: true, render: (k) => <Badge variant={TUR_RENGI[k.kind]} className="!whitespace-normal text-left">{k.actionLabel}</Badge> },
                    { key: 'targetType', header: 'Kayıt Türü', width: '140px', align: 'left', sortable: true, render: (k) => <span className="text-sm text-slate-700">{k.targetLabel}</span> },
                    { key: 'details', header: 'Açıklama', width: '34%', align: 'left', render: (k) => <span className="block min-w-[280px] text-left text-sm text-slate-600 line-clamp-2" title={k.details}>{k.details || '-'}</span> },
                    { key: 'actions', header: 'İşlemler', width: '90px', align: 'center', render: (k) => <TableActions items={[{ label: 'Ayrıntı', icon: Eye, onClick: () => setSecilen(k) }]} /> },
                ]}
            />

            <Modal isOpen={!!secilen} onClose={() => setSecilen(null)} size="lg" title={secilen?.actionLabel || ''} footer={<ModalFooter onCancel={() => setSecilen(null)} cancelText="Kapat" />}>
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
                                { label: 'Sıra no', value: secilen.sequence },
                            ]}
                        />
                        {secilen.details && <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap break-words">{secilen.details}</p>}
                        <ChangeTable changes={secilen.changes} />
                    </div>
                )}
            </Modal>
        </div>
    );
}
