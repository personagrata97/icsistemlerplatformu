'use client';

import { useCallback, useEffect, useState } from 'react';
import { Download, FileBarChart } from 'lucide-react';
import { useToast } from '@/components/Toast';
import ImzaListesi from '@/components/shared/ImzaListesi';
import ImzaPenceresi from '@/components/shared/ImzaPenceresi';
import Button from '@/components/ui/Button';
import CodeBadge from '@/components/ui/CodeBadge';
import ConfirmModal from '@/components/ui/ConfirmModal';
import DataTable from '@/components/ui/DataTable';
import { DateDisplay } from '@/components/ui/DateDisplay';
import DatePicker from '@/components/ui/DatePicker';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import PageToolbar from '@/components/ui/PageToolbar';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { useAuth } from '@/context/AuthContext';
import useListe from '@/hooks/useListe';
import { belgeIndir, type BelgeBicimi } from '@/lib/belgeler';
import { API_BASE_URL } from '@/lib/config';
import { getUserErrorMessage, parseApiError } from '@/lib/error-utils';
import { formatDate } from '@/lib/format-utils';
import { IMZA, imzaApi, type BelgeImzasi } from '@/lib/imza-api';
import { istek } from '@/lib/http';

const SUNULDU = 'KURULA SUNULDU';
interface Rapor { id: string; no: string; ad: string; bas?: string; son?: string; tarih: string; durum: string; imza?: BelgeImzasi; hazirlayan: string; ozet: string }

const raporOku = (d: any): Rapor => {
    let icerik: any = {};
    try { icerik = JSON.parse(d.content || '{}'); } catch { /* içeriği okunamayan eski kayıt */ }
    return {
        id: d.id, no: icerik.code ?? '', ad: d.title, bas: icerik.bas, son: icerik.son, tarih: d.uploadedAt, hazirlayan: d.uploadedBy,
        durum: icerik.durum === SUNULDU ? 'Komiteye Sunuldu' : 'Taslak', ozet: icerik.ozet ?? icerik.icerik ?? '',
    };
};
const donemYaz = (r: Rapor) => (r.bas && r.son ? `${formatDate(r.bas)} - ${formatDate(r.son)}` : '-');
const gun = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Yeni rapor son tamamlanan üç aylık dönemle açılır. */
const bosForm = () => {
    const b = new Date(), ceyrek = Math.floor(b.getMonth() / 3);
    const bas = new Date(b.getFullYear(), ceyrek * 3 - 3, 1), son = new Date(b.getFullYear(), ceyrek * 3, 0);
    return { ad: `${bas.getFullYear()} Yılı ${Math.floor(bas.getMonth() / 3) + 1}. Çeyrek İç Kontrol Raporu`, bas: gun(bas), son: gun(son), ozet: '' };
};

async function gonder(yol: string, method: string, govde?: unknown) {
    const yanit = await istek(`${API_BASE_URL}/documents${yol}`, { method, ...(govde ? { body: JSON.stringify(govde) } : {}) });
    if (!yanit.ok) throw await parseApiError(yanit, 'İşlem tamamlanamadı.');
}

export default function KontrolRaporlari() {
    const { showToast } = useToast();
    const { user } = useAuth();
    const [raporlar, setRaporlar] = useState<Rapor[]>([]);
    const [yukleniyor, setYukleniyor] = useState(true);
    const [form, setForm] = useState<ReturnType<typeof bosForm> | null>(null);
    const [acik, setAcik] = useState<Rapor | null>(null);
    const [silinecek, setSilinecek] = useState<Rapor | null>(null);
    const [imzalanan, setImzalanan] = useState<Rapor | null>(null);
    const [bekliyor, setBekliyor] = useState(false);

    const yukle = useCallback(async () => {
        setYukleniyor(true);
        try {
            const yanit = await istek(`${API_BASE_URL}/documents?category=IC_KONTROL_RAPOR`);
            if (!yanit.ok) throw await parseApiError(yanit, 'Raporlar yüklenemedi.');
            const [veri, imzalar] = await Promise.all([yanit.json(), imzaApi.kontrolRaporlari()]);
            setRaporlar((Array.isArray(veri) ? veri : veri.items ?? []).map(raporOku).map((r: Rapor) => ({ ...r, imza: imzalar[r.id], durum: r.durum === 'Taslak' ? imzalar[r.id]?.durum ?? r.durum : r.durum })));
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Raporlar yüklenemedi.'), 'error');
        } finally {
            setYukleniyor(false);
        }
    }, [showToast]);
    useEffect(() => { yukle(); }, [yukle]);

    const yap = async (is: () => Promise<void>, basari: string, hata: string) => {
        setBekliyor(true);
        try {
            await is();
            showToast(basari, 'success');
            setForm(null); setSilinecek(null); setAcik(null);
            await yukle();
        } catch (e) {
            showToast(getUserErrorMessage(e, hata), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    const kaydet = () => yap(async () => {
        const yil = form!.son.slice(0, 4);
        const sira = Math.max(0, ...raporlar.map(r => Number(r.no.match(new RegExp(`^İKR-${yil}-(\\d+)$`))?.[1] ?? 0))) + 1;
        const no = `İKR-${yil}-${String(sira).padStart(3, '0')}`;
        const content = JSON.stringify({ code: no, bas: form!.bas, son: form!.son, ozet: form!.ozet.trim(), durum: 'TASLAK' });
        await gonder('', 'POST', { title: form!.ad.trim(), category: 'IC_KONTROL_RAPOR', fileName: `${no}.json`, fileSize: content.length, mimeType: 'application/json', content, uploadedBy: user?.displayName || user?.username });
    }, 'Rapor oluşturuldu.', 'Rapor oluşturulamadı.');
    const sun = (r: Rapor) => yap(async () => { await imzaApi.kontrolRaporunuKomiteyeGonder(r.id); }, 'Rapor komiteye sunuldu olarak işaretlendi.', 'Rapor güncellenemedi.');
    const indir = (r: Rapor, bicim: BelgeBicimi) => belgeIndir.kontrolRaporu(r.id, bicim).catch(e => showToast(getUserErrorMessage(e, 'Rapor indirilemedi.'), 'error'));

    const liste = useListe(raporlar, { ara: { raporNo: r => r.no, rapor: r => r.ad }, suzgec: { durum: { deger: r => r.durum } }, yenile: yukle });
    const tersDonem = !!form && form.bas > form.son;

    return (
        <div className="space-y-6">
            <PageToolbar cubuk={liste.cubuk} showAddButton addYetki="DOCUMENT:MANAGE" onAddClick={() => setForm(bosForm())} addButtonText="Yeni Rapor" />
            <DataTable<Rapor>
                loading={yukleniyor} data={liste.satirlar} rowKey="id" paginated itemUnit="rapor" emptyIcon={FileBarChart} emptyTitle="Rapor yok"
                columns={[
                    { key: 'no', header: 'Rapor No', sortable: true, render: r => <CodeBadge code={r.no} /> },
                    { key: 'ad', header: 'Rapor', sortable: true, align: 'left', render: r => <span className="cell-title">{r.ad}</span> },
                    { key: 'bas', header: 'Dönem', sortable: true, render: r => <span className="whitespace-nowrap text-sm tabular-nums text-slate-600">{donemYaz(r)}</span> },
                    { key: 'tarih', header: 'Oluşturulma', sortable: true, render: r => <DateDisplay value={r.tarih} /> },
                    { key: 'durum', header: 'Durum', sortable: true, render: r => <StatusBadge value={r.durum} /> },
                    {
                        key: 'actions', render: r => (
                            <TableActions items={[
                                { islem: 'incele', onClick: () => setAcik(r) },
                                { islem: 'pdfIndir', onClick: () => indir(r, 'pdf') },
                                { islem: 'wordIndir', onClick: () => indir(r, 'docx') },
                                { islem: 'imzala', hidden: !r.imza?.imzalayabilir, onClick: () => setImzalanan(r) },
                                { islem: 'imzayaGonder', yetki: 'DOCUMENT:MANAGE', hidden: !!r.imza || r.durum !== 'Taslak' || r.hazirlayan !== user?.displayName, onClick: () => yap(async () => { await imzaApi.kontrolRaporunuAc(r.id); }, 'Rapor imzaya gönderildi.', 'Rapor imzaya gönderilemedi.') },
                                { islem: 'komiteyeGonder', yetki: 'DOCUMENT:MANAGE', hidden: !(r.durum === IMZA.TAMAM || (r.durum === IMZA.BEKLIYOR && r.imza?.yontem === 'DISARIDA')), onClick: () => sun(r) },
                                { islem: 'sil', yetki: 'DOCUMENT:DELETE', onClick: () => setSilinecek(r) },
                            ]} />
                        ),
                    },
                ]}
                {...liste.tablo}
            />

            {acik && (
                <Modal
                    isOpen onClose={() => setAcik(null)} title="Rapor Detayı" altBaslik={[acik.no, acik.ad].filter(Boolean).join(' · ')} size="lg"
                    footer={<ModalFooter onCancel={() => setAcik(null)}>
                        <Button variant="secondary" leftIcon={<Download size={16} />} onClick={() => indir(acik, 'docx')}>Word İndir</Button>
                        <Button leftIcon={<Download size={16} />} onClick={() => indir(acik, 'pdf')}>PDF İndir</Button>
                    </ModalFooter>}
                >
                    <div className="space-y-5">
                        <DetailMetaGrid columns={2} items={[
                            { label: 'Dönem', value: donemYaz(acik) }, { label: 'Durum', value: <StatusBadge value={acik.durum} /> },
                            { label: 'Hazırlayan', value: acik.hazirlayan }, { label: 'Oluşturulma', value: <DateDisplay value={acik.tarih} /> },
                        ]} />
                        {acik.imza?.yontem === 'SISTEM' && (
                            <div>
                                <p className="form-label">İmzalar</p>
                                <ImzaListesi belge={acik.imza} onDegisti={() => { setAcik(null); yukle(); }} />
                            </div>
                        )}
                        <div>
                            <p className="form-label">Yönetici Özeti</p>
                            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">{acik.ozet || 'Yazılmadı.'}</p>
                        </div>
                    </div>
                </Modal>
            )}

            {imzalanan?.imza && <ImzaPenceresi belge={imzalanan.imza} onAc={() => belgeIndir.kontrolRaporu(imzalanan.id, 'pdf')} onKapat={() => setImzalanan(null)} onDegisti={yukle} />}

            {form && (
                <Modal
                    isOpen onClose={() => setForm(null)} title="Yeni İç Kontrol Raporu" size="lg" isBusy={bekliyor}
                    footer={<ModalFooter onCancel={() => setForm(null)} onSubmit={kaydet} submitText="Oluştur" loading={bekliyor} disabled={!form.ad.trim() || !form.bas || !form.son || tersDonem} />}
                >
                    <div className="space-y-5">
                        <FormInput label="Rapor Adı" required maxLength={200} value={form.ad} onChange={e => setForm({ ...form, ad: e.target.value })} />
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <DatePicker label="Dönem Başlangıcı" required value={form.bas} onChange={bas => setForm({ ...form, bas })} />
                            <DatePicker label="Dönem Bitişi" required value={form.son} onChange={son => setForm({ ...form, son })} error={tersDonem} />
                        </div>
                        <FormTextarea label="Yönetici Özeti" rows={8} maxLength={10000} value={form.ozet} onChange={e => setForm({ ...form, ozet: e.target.value })} placeholder="Dönemin sonucu, öne çıkan eksiklikler ve yönetimden beklenen karar" />
                        <p className="text-xs text-slate-500">Kontrol testleri, sonuçları ve eksiklikler dönemin kayıtlarından rapora eklenir.</p>
                    </div>
                </Modal>
            )}

            <ConfirmModal
                isOpen={!!silinecek} onClose={() => setSilinecek(null)} onConfirm={() => silinecek && yap(() => gonder(`/${silinecek.id}`, 'DELETE'), 'Rapor silindi.', 'Rapor silinemedi.')}
                title="Raporu Sil" message={`"${silinecek?.ad ?? ''}" silinecek. Bu işlem geri alınamaz.`} confirmText="Sil" variant="danger"
            />
        </div>
    );
}
