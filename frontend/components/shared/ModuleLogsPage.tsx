'use client';

import OverflowTooltip from '@/components/ui/OverflowTooltip';
import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle, Clock, Database, ShieldAlert, ShieldCheck } from 'lucide-react';
import PageToolbar from '@/components/ui/PageToolbar';
import DataTable from '@/components/ui/DataTable';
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
import useSunucuListesi, { type ListeIstegi } from '@/hooks/useSunucuListesi';
import { gunu, secenekler, TARIHSIZ } from '@/lib/alanlar';

const TUR_RENGI: Record<IslemTuru, BadgeVariant> = {
    create: 'success', update: 'info', delete: 'danger', status: 'warning', view: 'gray', login: 'gray',
};
const AZAMI_AKTARIM = 20_000;
const BOS: KayitSayfasi = { items: [], total: 0, summary: { total: 0, today: 0, critical: 0 }, kinds: [], targetTypes: [] };

export default function ModuleLogsPage({ module, modulAdi }: { module: KayitModulu; modulAdi: string }) {
    const { showToast } = useToast();
    const [secilen, setSecilen] = useState<IslemKaydi | null>(null);
    const [butunluk, setButunluk] = useState<ButunlukSonucu | null>(null);
    const [dogrulaniyor, setDogrulaniyor] = useState(false);
    const [aktariliyor, setAktariliyor] = useState(false);

    const [secenek, setSecenek] = useState<Pick<KayitSayfasi, 'kinds' | 'targetTypes'>>(BOS);
    const sorgula = ({ ara, suzgec, tarih, sortBy, sortDir }: Omit<ListeIstegi, 'page' | 'pageSize'>): KayitSorgusu => ({
        search: ara, kind: suzgec.islemTuru.join(','), targetType: suzgec.kayitTuru.join(','), critical: suzgec.islemGrubu.length > 0, from: tarih.bas, to: tarih.son, sortBy, sortDir,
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
            const kayitlar = await logsApi.getAll(module, sorgula(liste.sorgu), AZAMI_AKTARIM);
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
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Toplam Kayıt" value={ozet.total.toLocaleString('tr-TR')} icon={Database} active={!liste.suzulu} onClick={liste.temizle} />
                <StatCard title="Bugünkü İşlem" value={ozet.today.toLocaleString('tr-TR')} icon={Clock} active={bugunSecili} onClick={() => liste.tarihSec(bugunSecili ? TARIHSIZ : { bas: bugun, son: bugun })} />
                <StatCard title="Silme ve Yetki İşlemleri" value={ozet.critical.toLocaleString('tr-TR')} icon={AlertCircle} tone="warning" {...liste.kart('islemGrubu', ['Silme ve Yetki'])} />
                <StatCard
                    title="Kayıt Bütünlüğü"
                    value={dogrulaniyor ? 'Kontrol ediliyor…' : !butunluk ? 'Kontrol et' : butunluk.valid ? 'Sağlam' : `${butunluk.brokenAt?.sequence}. kayıt tutarsız`}
                    icon={!butunluk ? ShieldCheck : butunluk.valid ? CheckCircle : ShieldAlert}
                    tone={!butunluk ? 'neutral' : butunluk.valid ? 'success' : 'danger'}
                    infoTooltip="Bütün modüllerin kayıtlarını baştan sona kontrol eder; sonradan değiştirilen ya da silinen kayıt varsa gösterir."
                    onClick={dogrula}
                />
            </div>

            <PageToolbar
                cubuk={liste.cubuk}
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
                    { key: 'date', header: 'Tarih', type: 'datetime', width: '160px', align: 'center', sortable: true },
                    { key: 'user', header: 'Kullanıcı', type: 'user', width: '190px', align: 'left', sortable: true },
                    { key: 'action', header: 'İşlem', width: '180px', align: 'left', sortable: true, render: (k) => <Badge variant={TUR_RENGI[k.kind]} className="!whitespace-normal text-left">{k.actionLabel}</Badge> },
                    { key: 'targetType', header: 'Kayıt Türü', width: '140px', align: 'left', sortable: true, render: (k) => <span className="text-sm text-slate-700">{k.targetLabel}</span> },
                    { key: 'details', header: 'Açıklama', width: '34%', align: 'left', render: (k) => <div className="min-w-[280px]"><OverflowTooltip content={k.details} className="line-clamp-2 text-left text-sm text-slate-600">{k.details || '-'}</OverflowTooltip></div> },
                    { key: 'actions', header: 'İşlemler', width: '90px', align: 'center', render: (k) => <TableActions items={[{ islem: 'incele', onClick: () => setSecilen(k) }]} /> },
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
