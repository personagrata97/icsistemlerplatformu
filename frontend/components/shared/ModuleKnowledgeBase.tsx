'use client';

import { useCallback, useEffect, useState } from 'react';
import { Building2, ClipboardList, FileText, Scale, ShieldCheck } from 'lucide-react';
import { useToast } from '@/components/Toast';
import BelgeGoruntule from '@/components/shared/BelgeGoruntule';
import ConfirmModal from '@/components/ui/ConfirmModal';
import DataTable from '@/components/ui/DataTable';
import { FileUpload } from '@/components/ui/FileUpload';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import PageToolbar from '@/components/ui/PageToolbar';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import TableActions from '@/components/ui/TableActions';
import useListe from '@/hooks/useListe';
import useUrlTab from '@/hooks/useUrlTab';
import { gunu } from '@/lib/alanlar';
import { bilgiBankasi, DOKUMAN_DOSYALARI, MODUL_BOLUMLERI, type BilgiBankasiBolumu, type Dokuman, type DokumanSurumu } from '@/lib/bilgi-bankasi';
import { getUserErrorMessage } from '@/lib/error-utils';
import { dosyaBoyutu, formatDateTime, kimNeZaman } from '@/lib/format-utils';
import { eksikler, yazin } from '@/lib/kapali';
import { MODULLER } from '@/lib/navigation';

type Pencere = { tur: 'yeni' } | { tur: 'ad' | 'surum' | 'gecmis' | 'sil'; belge: Dokuman };
interface Acik { belge: Dokuman; surum: Pick<DokumanSurumu, 'surum' | 'dosyaAdi' | 'yukleyen' | 'yuklenme' | 'boyut'> }

const dosyaBasligi = (ad: string) => ad.replace(/\.[^.]+$/, '');

function YuklemePenceresi({ belge, bekliyor, onKapat, onKaydet }: { belge?: Dokuman; bekliyor: boolean; onKapat: () => void; onKaydet: (dosya: File, metin: string) => void }) {
    const [dosya, setDosya] = useState<File | null>(null);
    const [metin, setMetin] = useState('');
    const sec = (d: File | null) => { setDosya(d); if (!belge && d && !metin.trim()) setMetin(dosyaBasligi(d.name)); };
    return (
        <Modal
            isOpen onClose={onKapat} title={belge ? 'Yeni Sürüm Yükle' : 'Yeni Belge'} altBaslik={belge?.ad} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onKapat} submitText="Yükle" loading={bekliyor} disabled={eksikler(!dosya && 'Dosya seçin.', yazin(metin, belge ? 'Neyin değiştiğini' : 'Belge adını'))} onSubmit={() => dosya && onKaydet(dosya, metin.trim())} />}
        >
            <div className="space-y-5">
                <FileUpload label="Dosya" required multiple={false} maxSizeMB={50} accept={DOKUMAN_DOSYALARI} onFileSelect={d => sec(d?.[0] ?? null)} />
                {belge
                    ? <FormTextarea label="Ne Değişti?" required rows={3} maxLength={500} value={metin} onChange={e => setMetin(e.target.value)} />
                    : <FormInput label="Belge Adı" required maxLength={250} value={metin} onChange={e => setMetin(e.target.value)} />}
            </div>
        </Modal>
    );
}

function AdPenceresi({ belge, bekliyor, onKapat, onKaydet }: { belge: Dokuman; bekliyor: boolean; onKapat: () => void; onKaydet: (ad: string) => void }) {
    const [ad, setAd] = useState(belge.ad);
    return (
        <Modal
            isOpen onClose={onKapat} title="Belgeyi Düzenle" altBaslik={belge.dosyaAdi} size="md" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onKapat} submitText="Kaydet" loading={bekliyor} disabled={yazin(ad, 'Belge adını') || (ad.trim() === belge.ad && 'Adı değiştirmediniz.')} onSubmit={() => onKaydet(ad.trim())} />}
        >
            <FormInput label="Belge Adı" required maxLength={250} value={ad} onChange={e => setAd(e.target.value)} />
        </Modal>
    );
}

function GecmisPenceresi({ belge, onKapat, onAc, onIndir }: { belge: Dokuman; onKapat: () => void; onAc: (s: DokumanSurumu) => void; onIndir: (s: DokumanSurumu) => void }) {
    const { showToast } = useToast();
    const [surumler, setSurumler] = useState<DokumanSurumu[] | null>(null);
    useEffect(() => { bilgiBankasi.surumler(belge.id).then(setSurumler).catch(e => { setSurumler([]); showToast(getUserErrorMessage(e), 'error'); }); }, [belge.id, showToast]);
    return (
        <Modal isOpen onClose={onKapat} title="Sürümler" altBaslik={belge.ad} size="lg" footer={<ModalFooter onCancel={onKapat} cancelText="Kapat" />}>
            {!surumler ? <LoadingState message="Sürümler yükleniyor..." /> : (
                <ul className="divide-y divide-slate-100">
                    {surumler.map(s => (
                        <li key={s.surum} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-800">{s.surum}. sürüm{s.surum === belge.surum && ' (güncel)'}</p>
                                <p className="break-words text-xs text-slate-500">{s.dosyaAdi} · {dosyaBoyutu(s.boyut)}</p>
                                {s.not && <p className="mt-1 text-sm text-slate-700">{s.not}</p>}
                                <p className="mt-1 text-xs text-slate-500">{kimNeZaman(s.yukleyen, s.yuklenme)}</p>
                            </div>
                            <TableActions items={[{ islem: 'goruntule', onClick: () => onAc(s) }, { islem: 'indir', onClick: () => onIndir(s) }]} />
                        </li>
                    ))}
                </ul>
            )}
        </Modal>
    );
}

/** Birimin prosedürleri, mevzuat ve şablonlar; bütün modüllerde aynı sayfa. */
export default function ModuleKnowledgeBase({ modul }: { modul: keyof typeof MODUL_BOLUMLERI }) {
    const [birimin, sablonlar] = MODUL_BOLUMLERI[modul];
    const tabs = [
        { id: birimin, label: MODULLER[modul].ad, icon: ShieldCheck }, { id: 'DIGER_BIRIMLER', label: 'Diğer Birimler', icon: Building2 },
        { id: 'MEVZUAT', label: 'Mevzuat', icon: Scale }, { id: sablonlar, label: 'Şablonlar', icon: ClipboardList },
    ] satisfies { id: BilgiBankasiBolumu; label: string; icon: unknown }[];
    const { showToast } = useToast();
    const [bolum, setBolum] = useUrlTab<BilgiBankasiBolumu>(tabs.map(t => t.id), birimin);
    const [veri, setVeri] = useState<{ bolum: BilgiBankasiBolumu; yonetir: boolean; belgeler: Dokuman[] } | null>(null);
    const [pencere, setPencere] = useState<Pencere | null>(null);
    const [acik, setAcik] = useState<Acik | null>(null);
    const [gerekce, setGerekce] = useState('');
    const [bekliyor, setBekliyor] = useState(false);

    const yukle = useCallback(async () => {
        try { setVeri({ bolum, ...await bilgiBankasi.liste(bolum) }); } catch (e) {
            setVeri({ bolum, yonetir: false, belgeler: [] });
            showToast(getUserErrorMessage(e), 'error');
        }
    }, [bolum, showToast]);
    useEffect(() => { yukle(); }, [yukle]);

    const kapat = () => { setPencere(null); setGerekce(''); };
    const yap = async (is: Promise<unknown>, ileti: string) => {
        setBekliyor(true);
        try { await is; showToast(ileti, 'success'); kapat(); await yukle(); } catch (e) { showToast(getUserErrorMessage(e), 'error'); } finally { setBekliyor(false); }
    };
    const indir = (d: Dokuman, surum?: number) => bilgiBankasi.indir(d.id, d.ad, surum).catch(e => showToast(getUserErrorMessage(e), 'error'));

    const guncel = veri?.bolum === bolum ? veri : null;
    const liste = useListe(guncel?.belgeler ?? [], {
        ara: { dokuman: d => `${d.ad} ${d.dosyaAdi}`, yukleyen: d => d.yukleyen },
        suzgec: { yukleyen: { deger: d => d.yukleyen }, yil: { deger: d => gunu(d.yuklenme).slice(0, 4) } },
        yenile: yukle,
    });
    const yonetir = !!guncel?.yonetir;

    return (
        <div className="space-y-6">
            <SegmentedTabs tabs={tabs} activeTab={bolum} onChange={id => setBolum(id as BilgiBankasiBolumu)} />
            <PageToolbar cubuk={liste.cubuk} showAddButton={yonetir} addYetki="DOCUMENT:MANAGE" addButtonText="Yeni Belge" onAddClick={() => setPencere({ tur: 'yeni' })} />

            <DataTable<Dokuman>
                data={liste.satirlar} rowKey="id" loading={!guncel} paginated itemUnit="belge" emptyIcon={FileText} emptyTitle="Belge yok"
                onRowClick={d => setAcik({ belge: d, surum: d })}
                columns={[
                    {
                        key: 'ad', header: 'Belge', sortable: true, align: 'left',
                        render: d => (
                            <div>
                                <p className="cell-title">{d.ad}</p>
                                {dosyaBasligi(d.dosyaAdi) !== d.ad && <p className="cell-subtitle">{d.dosyaAdi}</p>}
                            </div>
                        ),
                    },
                    { key: 'surum', header: 'Sürüm', sortable: true, width: '100px', align: 'center' },
                    { key: 'boyut', header: 'Boyut', type: 'filesize', sortable: true, width: '110px' },
                    { key: 'yukleyen', header: 'Yükleyen', type: 'user', sortable: true, width: '200px' },
                    { key: 'yuklenme', header: 'Yüklenme', type: 'datetime', sortable: true, width: '170px' },
                    {
                        key: 'actions', render: d => (
                            <TableActions items={[
                                { islem: 'goruntule', onClick: () => setAcik({ belge: d, surum: d }) },
                                { islem: 'surumler', hidden: d.surum === 1, onClick: () => setPencere({ tur: 'gecmis', belge: d }) },
                                { islem: 'indir', onClick: () => indir(d) },
                                { islem: 'duzenle', yetki: 'DOCUMENT:MANAGE', hidden: !yonetir, onClick: () => setPencere({ tur: 'ad', belge: d }) },
                                { islem: 'surumYukle', yetki: 'DOCUMENT:MANAGE', hidden: !yonetir, onClick: () => setPencere({ tur: 'surum', belge: d }) },
                                { islem: 'sil', yetki: 'DOCUMENT:DELETE', hidden: !yonetir, onClick: () => setPencere({ tur: 'sil', belge: d }) },
                            ]} />
                        ),
                    },
                ]}
                {...liste.tablo}
            />

            {pencere?.tur === 'yeni' && <YuklemePenceresi bekliyor={bekliyor} onKapat={kapat} onKaydet={(d, ad) => yap(bilgiBankasi.ekle(bolum, d, ad), 'Belge yüklendi.')} />}
            {pencere?.tur === 'surum' && <YuklemePenceresi belge={pencere.belge} bekliyor={bekliyor} onKapat={kapat} onKaydet={(d, not) => yap(bilgiBankasi.yeniSurum(pencere.belge.id, d, not), 'Yeni sürüm yüklendi.')} />}
            {pencere?.tur === 'ad' && <AdPenceresi belge={pencere.belge} bekliyor={bekliyor} onKapat={kapat} onKaydet={ad => yap(bilgiBankasi.adiniDegistir(pencere.belge.id, ad), 'Belge adı değiştirildi.')} />}
            {pencere?.tur === 'gecmis' && <GecmisPenceresi belge={pencere.belge} onKapat={kapat} onAc={s => setAcik({ belge: pencere.belge, surum: s })} onIndir={s => indir(pencere.belge, s.surum)} />}
            {pencere?.tur === 'sil' && (
                <ConfirmModal
                    isOpen onClose={kapat} title="Belgeyi Sil" message={`"${pencere.belge.ad}" bütün sürümleriyle silinecek. Bu işlem geri alınamaz.`} confirmText="Sil" variant="danger" isLoading={bekliyor}
                    requireReason reason={gerekce} onReasonChange={setGerekce} onConfirm={() => yap(bilgiBankasi.sil(pencere.belge.id, gerekce), 'Belge silindi.')}
                />
            )}
            {acik && (
                <BelgeGoruntule
                    ad={acik.belge.ad} dosyaAdi={acik.surum.dosyaAdi} bilgi={`${acik.surum.surum}. sürüm · ${acik.surum.yukleyen}, ${formatDateTime(acik.surum.yuklenme)} · ${dosyaBoyutu(acik.surum.boyut)}`}
                    oku={() => bilgiBankasi.icerik(acik.belge.id, acik.surum.surum)} indir={() => bilgiBankasi.indir(acik.belge.id, acik.belge.ad, acik.surum.surum)} onKapat={() => setAcik(null)}
                />
            )}
        </div>
    );
}
