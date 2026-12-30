'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CalendarDays, FileUp, Landmark, Scale, Wallet } from 'lucide-react';
import ConfirmModal from '@/components/ConfirmModal';
import VeriYuklemePenceresi from '@/components/risk/VeriYuklemePenceresi';
import { useToast } from '@/components/Toast';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import DatePicker from '@/components/ui/DatePicker';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import MoneyInput from '@/components/ui/MoneyInput';
import MoneyText from '@/components/ui/MoneyText';
import PageToolbar from '@/components/ui/PageToolbar';
import StatCard from '@/components/ui/StatCard';
import TableActions from '@/components/ui/TableActions';
import { getUserErrorMessage } from '@/lib/error-utils';
import { formatDate, formatDateTime } from '@/lib/format-utils';
import { riskApi } from '@/lib/risk-api';
import { hesapIletisi, type Bilanco, type BilancoGirisi } from '@/lib/risk-gosterge';
import { eksikler } from '@/lib/kapali';

/** Bilançolar ve öz kaynak */
export default function BilancoSekmesi() {
    const { showToast } = useToast();
    const [liste, setListe] = useState<Bilanco[]>([]);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [duzenlenen, setDuzenlenen] = useState<Bilanco | 'yeni' | null>(null);
    const [silinen, setSilinen] = useState<Bilanco | null>(null);
    const [gerekce, setGerekce] = useState('');
    const [yuklemeAcik, setYuklemeAcik] = useState(false);

    const oku = useCallback(async () => {
        try {
            setListe(await riskApi.getBalanceSheets());
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Bilançolar okunamadı.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [showToast]);
    useEffect(() => { oku(); }, [oku]);

    const sil = async () => {
        if (!silinen) return;
        try {
            showToast(...hesapIletisi('Bilanço silindi.', await riskApi.deleteBalanceSheet(silinen.id, gerekce.trim())));
            setSilinen(null);
            setGerekce('');
            await oku();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Bilanço silinemedi.'), 'error');
        }
    };
    const son = liste[0];

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <StatCard olcu title="Son Bilanço Dönemi" value={son ? formatDate(son.donemTarihi) : '-'} icon={CalendarDays} infoTooltip="Göstergeler bu dönemin bilançosuyla hesaplanır" />
                <StatCard olcu title="Öz Kaynak" value={son ? <MoneyText value={son.ozKaynak} compact /> : '-'} icon={Scale} infoTooltip="Sermaye, yedekler, kârlar ve sermaye benzeri kredilerin toplamından indirim kalemlerinin çıkarılmış hâli" />
                <StatCard olcu title="Ödenmiş Sermaye" value={son ? <MoneyText value={son.odenmisSermaye} compact /> : '-'} icon={Landmark} />
                <StatCard olcu title="Tasarruf Fon Havuzu" value={son?.tasarrufFonHavuzu != null ? <MoneyText value={son.tasarrufFonHavuzu} compact /> : '-'} icon={Wallet} />
            </div>

            <PageToolbar onRefresh={oku}
                noSearch leftActions={<p className="text-sm text-slate-500">Öz kaynak, finansman ve borçlanma göstergeleri son dönem bilançosundan hesaplanır.</p>}
                rightActions={
                    <>
                        <Button variant="secondary" yetki="RISK:DATA_UPLOAD" leftIcon={<FileUp size={16} />} onClick={() => setYuklemeAcik(true)}>Dosyadan Yükle</Button>
                    </>
                }
                showAddButton addButtonText="Yeni Bilanço" addYetki="RISK:DATA_UPLOAD" onAddClick={() => setDuzenlenen('yeni')}
            />

            <DataTable<Bilanco>
                data={liste} rowKey="id" loading={yukleniyor} paginated itemsPerPage={10} itemUnit="bilanço"
                columns={[
                    { key: 'donemTarihi', header: 'Dönem', width: '120px', align: 'left', sortable: true, render: b => <span className="text-sm font-medium tabular-nums text-slate-900">{formatDate(b.donemTarihi)}</span> },
                    { key: 'odenmisSermaye', header: 'Ödenmiş Sermaye', align: 'right', render: b => <MoneyText value={b.odenmisSermaye} /> },
                    { key: 'ozKaynak', header: 'Öz Kaynak', align: 'right', sortable: true, render: b => <MoneyText value={b.ozKaynak} className="font-semibold" /> },
                    { key: 'tasarrufFonHavuzu', header: 'Tasarruf Fon Havuzu', align: 'right', render: b => <MoneyText value={b.tasarrufFonHavuzu} /> },
                    { key: 'disMaliYukumluluk', header: 'Dış Mali Yükümlülük', align: 'right', render: b => <MoneyText value={b.disMaliYukumluluk} /> },
                    {
                        key: 'kaydeden', header: 'Son Kaydeden', width: '180px', align: 'left', render: b => (
                            <div className="text-sm text-slate-700">{b.kaydeden ?? '-'}<div className="text-xs text-slate-500">{formatDateTime(b.updated_at)}</div></div>
                        ),
                    },
                    {
                        key: 'actions', render: b => (
                            <TableActions items={[{ islem: 'duzenle', yetki: 'RISK:DATA_UPLOAD', onClick: () => setDuzenlenen(b) }, { islem: 'sil', yetki: 'RISK:DELETE', onClick: () => setSilinen(b) }]} />
                        ),
                    },
                ]}
                emptyIcon={Landmark} emptyTitle="Bilanço girilmemiş" emptyDescription="Bilanço girilmeden öz kaynak, finansman ve borçlanma göstergeleri hesaplanmaz."
            />

            {duzenlenen && <BilancoPenceresi bilanco={duzenlenen === 'yeni' ? null : duzenlenen} kayitli={liste} onClose={() => setDuzenlenen(null)} onKaydedildi={() => { setDuzenlenen(null); oku(); }} />}
            {yuklemeAcik && <VeriYuklemePenceresi tur="BILANCO" onClose={() => setYuklemeAcik(false)} onYuklendi={oku} />}
            <ConfirmModal requireReason reason={gerekce} onReasonChange={setGerekce} isOpen={!!silinen} onClose={() => { setSilinen(null); setGerekce(''); }} onConfirm={sil} title="Bilançoyu Sil" message={silinen ? `${formatDate(silinen.donemTarihi)} dönemi bilançosu silinecek ve göstergeler yeniden hesaplanacak.` : ''} confirmText="Sil" variant="danger" />
        </div>
    );
}

type Alan = Exclude<keyof BilancoGirisi, 'donemTarihi'>;
const OZ_KAYNAK: { alan: Alan; ad: string; isaret: 1 | -1; eksi?: boolean; aciklama?: string }[] = [
    { alan: 'odenmisSermaye', ad: 'Ödenmiş sermaye', isaret: 1 }, { alan: 'yedekAkceler', ad: 'Yedek akçeler', isaret: 1 },
    { alan: 'gecmisYilKarZarar', ad: 'Geçmiş yıl kâr veya zararı', isaret: 1, eksi: true, aciklama: 'Zararı eksi yazın' }, { alan: 'donemNetKarZarar', ad: 'Dönem net kâr veya zararı', isaret: 1, eksi: true, aciklama: 'Zararı eksi yazın' },
    { alan: 'sermayeBenzeriKrediler', ad: 'Sermaye benzeri krediler', isaret: 1 }, { alan: 'indirimKalemleri', ad: 'İndirim kalemleri', isaret: -1, aciklama: 'Öz kaynaktan düşülür' },
];
const KAYNAKLAR: { alan: Alan; ad: string }[] = [{ alan: 'tasarrufFonHavuzu', ad: 'Tasarruf fon havuzu' }, { alan: 'disMaliYukumluluk', ad: 'Banka ve dış mali yükümlülükler' }];

function BilancoPenceresi({ bilanco, kayitli, onClose, onKaydedildi }: { bilanco: Bilanco | null; kayitli: Bilanco[]; onClose: () => void; onKaydedildi: () => void }) {
    const { showToast } = useToast();
    const [donem, setDonem] = useState(bilanco?.donemTarihi.slice(0, 10) ?? '');
    const [tutar, setTutar] = useState<Record<string, string>>(() => Object.fromEntries([...OZ_KAYNAK, ...KAYNAKLAR].map(({ alan }) => [alan, bilanco?.[alan] == null ? '' : String(bilanco[alan])])));
    const [bekliyor, setBekliyor] = useState(false);
    const n = (a: Alan) => Number(tutar[a] || 0);
    const ozKaynak = OZ_KAYNAK.reduce((t, k) => t + k.isaret * n(k.alan), 0);
    const ayniDonem = !bilanco && kayitli.some(b => b.donemTarihi.slice(0, 10) === donem);
    const yaz = (alan: Alan) => (e: React.ChangeEvent<HTMLInputElement>) => setTutar(t => ({ ...t, [alan]: e.target.value }));

    const kaydet = async () => {
        setBekliyor(true);
        try {
            const bos = (a: Alan) => (tutar[a] === '' ? null : n(a));
            const giris: BilancoGirisi = {
                donemTarihi: donem, odenmisSermaye: n('odenmisSermaye'), yedekAkceler: n('yedekAkceler'), gecmisYilKarZarar: n('gecmisYilKarZarar'), donemNetKarZarar: n('donemNetKarZarar'),
                sermayeBenzeriKrediler: n('sermayeBenzeriKrediler'), indirimKalemleri: n('indirimKalemleri'), tasarrufFonHavuzu: bos('tasarrufFonHavuzu'), disMaliYukumluluk: bos('disMaliYukumluluk'),
            };
            showToast(...hesapIletisi('Bilanço kaydedildi.', await riskApi.saveBalanceSheet(giris)));
            onKaydedildi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Bilanço kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onClose} title={bilanco ? 'Bilançoyu Düzenle' : 'Yeni Bilanço'} altBaslik={bilanco ? `${formatDate(bilanco.donemTarihi)} dönemi` : undefined} size="lg" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} submitText="Kaydet" submitYetki="RISK:DATA_UPLOAD" loading={bekliyor} disabled={eksikler(!donem && 'Bilanço dönemini seçin.', n('odenmisSermaye') <= 0 && 'Ödenmiş sermayeyi yazın.')} onSubmit={kaydet} />}
        >
            <div className="space-y-4">
                {!bilanco && <div className="sm:w-1/2 sm:pr-2"><DatePicker label="Bilanço Dönemi" required value={donem} onChange={setDonem} /></div>}
                {ayniDonem && <Alert size="sm" variant="warning" title="Bu dönemin kayıtlı bir bilançosu var" description="Kaydederseniz kayıtlı tutarların yerine bunlar geçer." />}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {OZ_KAYNAK.map(k => <MoneyInput key={k.alan} label={k.ad} required={k.alan === 'odenmisSermaye'} eksiOlabilir={k.eksi} helperText={k.aciklama} value={tutar[k.alan]} onChange={yaz(k.alan)} />)}
                </div>
                <DetailMetaGrid columns={2} items={[{ label: 'Öz Kaynak', value: <MoneyText value={ozKaynak} className="text-sm font-bold" />, colSpan: 2 }]} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {KAYNAKLAR.map(k => <MoneyInput key={k.alan} label={k.ad} helperText="Boş bırakılırsa ilgili göstergeler hesaplanmaz" value={tutar[k.alan]} onChange={yaz(k.alan)} />)}
                </div>
            </div>
        </Modal>
    );
}
