'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CalendarPlus, Mail, Plus } from 'lucide-react';
import ToplantiModal, { TOPLANTI_TURLERI } from '@/components/audit/communication/ToplantiModal';
import YaziModal from '@/components/audit/communication/YaziModal';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import ConfirmModal from '@/components/ui/ConfirmModal';
import DataTable, { type Column } from '@/components/ui/DataTable';
import EmptyState from '@/components/ui/EmptyState';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { useToast } from '@/components/Toast';
import { auditApi, type DenetimToplantisi, type DenetimYazisi } from '@/lib/audit-api';
import { yaziTuruAdi } from '@/lib/yazi-turleri';
import { belgeIndir } from '@/lib/belgeler';
import { getUserErrorMessage } from '@/lib/error-utils';

type Satir = { id: string; date: string | null; ad: string; alt: string; tur: string; status: string } & ({ yazi: DenetimYazisi; toplanti?: undefined } | { toplanti: DenetimToplantisi; yazi?: undefined });
type Pencere = { ne: 'yazi'; yazi?: DenetimYazisi; tur: string } | { ne: 'toplanti'; toplanti?: DenetimToplantisi };

/** Denetimin yazıları ve toplantıları */
export default function AuditIletisimTab({ audit, acilacakYazi, onAcildi, onDegisti }: {
    audit: any;
    /** Başka sekmeden istenen yazı türü; sekme açılınca penceresi gelir */
    acilacakYazi: string | null; onAcildi: () => void; onDegisti: () => void;
}) {
    const { showToast } = useToast();
    const [veri, setVeri] = useState<{ satirlar: Satir[]; yaziEklenir: boolean; toplantiEklenir: boolean; onerilen: string[]; eksik: string | null } | null>(null);
    const [hata, setHata] = useState('');
    const [pencere, setPencere] = useState<Pencere | null>(null);
    const [silinecek, setSilinecek] = useState<Satir | null>(null);
    const [geriAlinacak, setGeriAlinacak] = useState<Satir | null>(null);
    const [gerekce, setGerekce] = useState('');
    const [bekliyor, setBekliyor] = useState(false);

    const yukle = useCallback(async () => {
        try {
            const [yazilar, toplantilar] = await Promise.all([auditApi.getAuditCommunications(audit.id), auditApi.getAuditMeetings(audit.id)]);
            const satirlar: Satir[] = [
                ...yazilar.items.map(y => ({ id: y.id, date: y.sentAt ?? y.created_at, ad: y.subject, alt: [y.sentBy && `Gönderen: ${y.sentBy.displayName}`, y.alicilar && `Kime: ${JSON.parse(y.alicilar).kime.join(', ')}`].filter(Boolean).join(' · '), tur: yaziTuruAdi(y.type), status: y.status, yazi: y })),
                ...toplantilar.items.map(t => ({ id: t.id, date: t.meetingDate, ad: t.title || TOPLANTI_TURLERI[t.type] || 'Toplantı', alt: [t.location, t.davetTarihi && `Davet gönderildi (${t.davetliler.length} kişi)`].filter(Boolean).join(' · '), tur: 'Toplantı', status: t.status, toplanti: t })),
            ];
            setVeri({ satirlar: satirlar.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')), yaziEklenir: yazilar.duzenlenebilir, toplantiEklenir: toplantilar.duzenlenebilir, onerilen: toplantilar.onerilenDavetliler, eksik: toplantilar.eksik });
            setHata('');
        } catch (e) {
            setHata(getUserErrorMessage(e, 'Yazışmalar ve toplantılar okunamadı.'));
        }
    }, [audit.id]);
    useEffect(() => { yukle(); }, [yukle]);
    useEffect(() => {
        if (!acilacakYazi) return;
        setPencere({ ne: 'yazi', tur: acilacakYazi });
        onAcildi();
    }, [acilacakYazi, onAcildi]);

    const degisti = () => { yukle(); onDegisti(); };
    const sil = async () => {
        if (!silinecek) return;
        setBekliyor(true);
        try {
            if (silinecek.yazi) await auditApi.deleteAuditCommunication(audit.id, silinecek.id);
            else await auditApi.deleteAuditMeeting(audit.id, silinecek.id);
            showToast(silinecek.yazi ? 'Yazı silindi.' : 'Toplantı silindi.', 'success');
            setSilinecek(null);
            degisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Kayıt silinemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    const geriAl = async () => {
        if (!geriAlinacak) return;
        setBekliyor(true);
        try {
            await auditApi.withdrawAuditCommunication(audit.id, geriAlinacak.id, gerekce.trim());
            showToast('Yazı taslağa alındı.', 'success');
            setGeriAlinacak(null);
            degisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Yazı geri çekilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    const pdf = (yazi: DenetimYazisi) => belgeIndir.yazi(audit.id, { ad: yazi.type === 'OTHER' ? yazi.subject : yaziTuruAdi(yazi.type), metin: yazi.content, tarih: yazi.sentAt }).catch(e => showToast(getUserErrorMessage(e, 'PDF hazırlanamadı.'), 'error'));

    if (hata) return <EmptyState variant="error" title="Yazışmalar açılamadı" description={hata} action={{ label: 'Tekrar Dene', onClick: yukle }} />;

    const duzenlenir = (s: Satir) => Boolean(s.yazi ? veri?.yaziEklenir && s.status === 'Taslak' : veri?.toplantiEklenir);
    const duzenle = (s: Satir) => setPencere(s.yazi ? { ne: 'yazi', yazi: s.yazi, tur: s.yazi.type } : { ne: 'toplanti', toplanti: s.toplanti });
    const sutunlar: Column<Satir>[] = [
        { key: 'ad', header: 'Konu', grow: true, align: 'left', sortable: true, render: s => <div className="min-w-0"><p className="font-semibold text-slate-900 truncate">{s.ad}</p>{s.alt && <p className="text-xs text-slate-500 truncate">{s.alt}</p>}</div> },
        { key: 'tur', header: 'Tür', sortable: true, render: s => <Badge variant={s.yazi ? 'info' : 'gray'} size="sm">{s.tur}</Badge> },
        { key: 'date', header: 'Tarih', sortable: true, type: 'datetime' },
        { key: 'status', header: 'Durum', sortable: true, render: s => <StatusBadge value={s.status} size="sm" /> },
        {
            key: 'actions', render: s => (
                <TableActions items={[
                    { islem: 'pdfIndir', hidden: !s.yazi, onClick: () => { if (s.yazi) pdf(s.yazi); } },
                    { islem: 'duzenle', hidden: !duzenlenir(s), onClick: () => duzenle(s) },
                    { islem: 'geriCek', hidden: !(s.yazi && veri?.yaziEklenir && s.status === 'Gönderildi'), yetki: 'AUDIT:EDIT', onClick: () => { setGerekce(''); setGeriAlinacak(s); } },
                    { islem: 'sil', hidden: !duzenlenir(s) || s.status === 'Gerçekleşti', onClick: () => setSilinecek(s) },
                ]} />
            ),
        },
    ];

    return (
        <>
            <DataTable
                title="Yazışmalar ve Toplantılar" description="Denetimin yazıları, açılış, ara ve kapanış toplantıları" icon={Mail}
                rightElement={
                    <div className="flex flex-wrap gap-2">
                        {veri?.toplantiEklenir && <Button size="sm" variant="secondary" yetki="AUDIT:EDIT" leftIcon={<CalendarPlus size={14} />} onClick={() => setPencere({ ne: 'toplanti' })}>Yeni Toplantı</Button>}
                        {veri?.yaziEklenir && <Button size="sm" yetki="AUDIT:EDIT" leftIcon={<Plus size={14} />} onClick={() => setPencere({ ne: 'yazi', tur: 'ASSIGNMENT_LETTER' })}>Yeni Yazı</Button>}
                    </div>
                }
                data={veri?.satirlar ?? []} loading={!veri} columns={sutunlar} rowKey="id" paginated itemsPerPage={10}
                emptyIcon={Mail} emptyTitle="Yazışma ya da toplantı yok" emptyDescription="Görevlendirme yazısı, başlangıç yazısı ve toplantı kayıtları burada listelenir."
            />
            {pencere?.ne === 'yazi' && <YaziModal audit={audit} yazi={pencere.yazi} tur={pencere.tur} onClose={() => setPencere(null)} onKaydedildi={degisti} />}
            {pencere?.ne === 'toplanti' && <ToplantiModal audit={audit} toplanti={pencere.toplanti} onerilen={veri?.onerilen ?? []} eksik={veri?.eksik ?? null} onClose={() => setPencere(null)} onKaydedildi={degisti} />}
            <ConfirmModal
                isOpen={!!silinecek} onClose={() => setSilinecek(null)} onConfirm={sil} isLoading={bekliyor} type="danger" confirmText="Sil"
                title={silinecek?.yazi ? 'Yazıyı Sil' : 'Toplantıyı Sil'} message={`"${silinecek?.ad ?? ''}" silinecek.${silinecek?.toplanti?.davetliler.length ? ' Davetlilere iptal e-postası gönderilir ve toplantı takvimlerinden kalkar.' : ''}`}
            />
            <ConfirmModal
                isOpen={!!geriAlinacak} onClose={() => setGeriAlinacak(null)} onConfirm={geriAl} isLoading={bekliyor} type="warning" confirmText="Geri Çek"
                requireReason reason={gerekce} onReasonChange={setGerekce} title="Gönderilen Yazıyı Geri Çek"
                message={`"${geriAlinacak?.ad ?? ''}" taslağa alınır ve düzeltilebilir. ${geriAlinacak?.yazi?.alicilar ? 'Gönderilen e-posta geri alınamaz; düzelttikten sonra yeniden gönderin.' : 'Yazıyı sistem dışından ilettiyseniz düzeltmeyi de ayrıca iletin.'}`}
            />
        </>
    );
}
