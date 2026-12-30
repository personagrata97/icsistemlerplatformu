'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ClipboardCheck, Download } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import CodeBadge from '@/components/ui/CodeBadge';
import DataTable, { Column } from '@/components/ui/DataTable';
import DateDisplay from '@/components/ui/DateDisplay';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import { ErrorState } from '@/components/ui/EmptyState';
import MetinBolumu from '@/components/ui/MetinBolumu';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import PageToolbar from '@/components/ui/PageToolbar';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import useListe from '@/hooks/useListe';
import { secenekler } from '@/lib/alanlar';
import { belgeIndir } from '@/lib/belgeler';
import { useBirimEkrani, useBirimKayitlari } from '@/lib/birim-ekrani';
import { DENETIM } from '@/lib/denetim-durumu';
import { getUserErrorMessage } from '@/lib/error-utils';
import { exportRecordsToExcel } from '@/lib/export-utils';
import { formatDate } from '@/lib/format-utils';
import { ASAMA, type PortalDenetimi, portalApi, type PortalKaydi } from '@/lib/portal-api';

/** Birimde yapılan denetimler. Bulgular kendi sayfalarında yanıtlanır. */
export default function DenetimlerSayfasi() {
    const router = useRouter();
    const { showToast } = useToast();
    const { kok, secili } = useBirimEkrani();
    const [denetimler, setDenetimler] = useState<PortalDenetimi[] | null>(null);
    const [hata, setHata] = useState<string | null>(null);
    const [acikId, setAcikId] = useState<string | null>(null);
    const [indiriliyor, setIndiriliyor] = useState(false);

    const yukle = useCallback(async () => {
        try {
            setDenetimler(await portalApi.denetimler());
            setHata(null);
        } catch (e) {
            setHata(getUserErrorMessage(e, 'Denetimler okunamadı.'));
        }
    }, []);
    useEffect(() => { yukle(); }, [yukle]);

    const { satirlar, birimYazar } = useBirimKayitlari(denetimler, d => d.birimler);
    const liste = useListe(satirlar, {
        ara: { denetimNo: d => d.no, baslik: d => d.ad },
        suzgec: { durum: { deger: d => d.durum, secenekler: secenekler([DENETIM.PLANLANDI, DENETIM.SAHADA, DENETIM.TAMAMLANDI]) } },
        yenile: yukle,
    });
    const acik = satirlar.find(d => d.id === acikId) ?? null;
    /** Bir birim seçiliyken yalnızca o birimin bulguları sayılır */
    const bulgulari = (d: PortalDenetimi) => d.bulgular.filter(b => !secili || b.birim === secili);

    const ozetIndir = async (d: PortalDenetimi) => {
        setIndiriliyor(true);
        await belgeIndir.denetimOzeti(d.id).catch(e => showToast(getUserErrorMessage(e, 'Denetim özeti indirilemedi.'), 'error'));
        setIndiriliyor(false);
    };
    const kolonlar: Column<PortalDenetimi>[] = [
        { key: 'no', header: 'Denetim No', type: 'code', sortable: true, width: '150px' },
        {
            key: 'ad', header: 'Denetim', align: 'left', sortable: true, grow: true,
            render: d => <><p className="font-semibold text-slate-900">{d.ad}</p>{birimYazar && <p className="mt-0.5 text-xs text-slate-500">{d.birimler.join(', ')}</p>}</>,
        },
        { key: 'baslangic', header: 'Denetim Tarihi', sortable: true, width: '210px', render: d => <DateDisplay date={d.baslangic} endDate={d.bitis} /> },
        { key: 'bulgular', header: 'Bulgu', type: 'number', width: '100px', infoTooltip: 'Biriminize tebliğ edilen bulguların sayısı', sortable: true, sortValue: d => bulgulari(d).length, render: d => bulgulari(d).length },
        { key: 'durum', header: 'Durum', sortable: true, width: '140px', render: d => <StatusBadge value={d.durum} /> },
        { key: 'actions', render: d => <TableActions items={[{ islem: 'incele', onClick: () => setAcikId(d.id) }, { islem: 'pdfIndir', bekle: indiriliyor, onClick: () => ozetIndir(d) }]} /> },
    ];

    return (
        <div className="space-y-6">
            <PageToolbar
                cubuk={liste.cubuk} showExportButton
                onExportClick={() => exportRecordsToExcel(liste.satirlar.map(d => ({
                    'Denetim No': d.no ?? '-', Denetim: d.ad, Birim: d.birimler.join(', '), 'İncelenen Dönem': d.donem ?? '-', Başlangıç: formatDate(d.baslangic), Bitiş: formatDate(d.bitis), Bulgu: bulgulari(d).length, Durum: d.durum,
                })), 'Bizdeki Denetimler')}
            />
            {hata ? <ErrorState message={hata} onRetry={yukle} /> : (
                <DataTable
                    data={liste.satirlar} columns={kolonlar} loading={denetimler === null} rowKey="id" onRowClick={d => setAcikId(d.id)} paginated itemsPerPage={15}
                    emptyIcon={ClipboardCheck} emptyTitle="Denetim yok" emptyDescription="Teftiş Kurulu biriminize bir denetimi bildirdiğinde burada görünür." {...liste.tablo}
                />
            )}
            {acik && (
                <Modal
                    isOpen onClose={() => setAcikId(null)} title="Denetim" altBaslik={[acik.no, acik.ad].filter(Boolean).join(' · ')} size="lg"
                    footer={(
                        <ModalFooter onCancel={() => setAcikId(null)} cancelText="Kapat">
                            <Button variant="secondary" leftIcon={<Download size={16} />} isLoading={indiriliyor} onClick={() => ozetIndir(acik)}>PDF İndir</Button>
                        </ModalFooter>
                    )}
                >
                    <div className="space-y-6">
                        <DetailMetaGrid
                            columns={3}
                            items={[
                                { label: 'Durum', value: <StatusBadge value={acik.durum} /> },
                                { label: 'Denetim Tarihi', value: <DateDisplay date={acik.baslangic} endDate={acik.bitis} /> },
                                { label: 'İncelenen Dönem', value: acik.donem },
                                { label: 'Birim', value: acik.birimler.join(', ') },
                                { label: 'Denetim Ekibi', value: acik.ekip.length > 0 && <ul className="space-y-0.5">{acik.ekip.map(k => <li key={k.ad}>{k.ad}<span className="font-normal text-slate-500"> · {k.gorev}</span></li>)}</ul> },
                                { label: 'Gözetim Sorumlusu', value: acik.gozetim },
                            ]}
                        />
                        {acik.kapsam && <MetinBolumu baslik="Kapsam">{acik.kapsam}</MetinBolumu>}
                        <Bulgular bulgular={bulgulari(acik)} birimYazar={birimYazar} ac={b => router.push(`${kok}/${b.kaynak}/${b.id}`)} />
                    </div>
                </Modal>
            )}
        </div>
    );
}

function Bulgular({ bulgular, birimYazar, ac }: { bulgular: PortalKaydi[]; birimYazar: boolean; ac: (b: PortalKaydi) => void }) {
    return (
        <section>
            <h4 className="mb-2 text-sm font-bold text-slate-900">Biriminize Tebliğ Edilen Bulgular</h4>
            {bulgular.length === 0 ? <p className="text-sm text-slate-500">Bu denetimde biriminize tebliğ edilmiş bulgu yok.</p> : (
                <ul className="divide-y divide-slate-100">
                    {bulgular.map(b => (
                        <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                            <div className="min-w-0 flex-1 space-y-1">
                                <p className="text-sm font-semibold text-slate-900">{b.baslik}</p>
                                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                    {b.kod && <CodeBadge code={b.kod} />}
                                    {[birimYazar && b.birim, b.sonTarih && `${b.asama === 'YANIT_BEKLIYOR' ? 'Yanıt son tarihi' : 'Termin'}: ${formatDate(b.sonTarih)}`].filter(Boolean).join(' · ')}
                                </div>
                            </div>
                            <Badge variant={ASAMA[b.asama].renk}>{ASAMA[b.asama].ad}</Badge>
                            <Button size="sm" variant="secondary" onClick={() => ac(b)}>{b.asama === 'YANIT_BEKLIYOR' ? 'Yanıtla' : 'İncele'}</Button>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
