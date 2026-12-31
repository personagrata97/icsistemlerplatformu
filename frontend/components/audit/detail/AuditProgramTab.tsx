'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ClipboardCheck, Download, Edit2, ListPlus, Plus } from 'lucide-react';
import ControlPickerModal from '@/components/audit/ControlPickerModal';
import AdimPenceresi from '@/components/audit/program/AdimPenceresi';
import { AdimModal, ProgramModal, type Gorevli } from '@/components/audit/program/ProgramModal';
import AkisIslemleri from '@/components/ui/AkisIslemleri';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import CodeBadge from '@/components/ui/CodeBadge';
import ConfirmModal from '@/components/ui/ConfirmModal';
import DataTable, { type Column } from '@/components/ui/DataTable';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import PersonCell from '@/components/ui/PersonCell';
import ProgressBar from '@/components/ui/ProgressBar';
import SectionCard from '@/components/ui/SectionCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import { useToast } from '@/components/Toast';
import { ADIM, programApi, type CalismaProgrami, type ProgramAdimi, type ProgramIslemi, type ProgramListesi } from '@/lib/calisma-programi';
import { belgeIndir } from '@/lib/belgeler';
import { getUserErrorMessage } from '@/lib/error-utils';
import { kimNeZaman } from '@/lib/format-utils';

const BASARILI: Record<ProgramIslemi, string> = {
    SIL: 'Program silindi.',
    GOZETIME_GONDER: 'Program gözetim onayına gönderildi.',
    MUDURE_GONDER: 'Program müdür onayına gönderildi.',
    GERI_CEK: 'Program geri çekildi.',
    REVIZYON_ISTE: 'Program revizyona gönderildi.',
    GOZETIM_ONAY: 'Gözetim onayı verildi.',
    MUDUR_ONAY: 'Program onaylandı.',
    REVIZYONA_AL: 'Program revizyona alındı.',
};
const ACIKLAMA: Partial<Record<ProgramIslemi, string>> = {
    SIL: 'Program, içindeki test adımlarıyla birlikte silinir.',
    REVIZYONA_AL: 'Program yeniden düzenlenebilir ve onayı baştan alınır. Girilmiş test sonuçları korunur.',
};

interface Props {
    auditId: string;
    unitId: string | null;
    gorevliler: Gorevli[];
    /** Test sonucundan bulgu yazma penceresini açar */
    onBulguAc?: (adim: ProgramAdimi) => void;
    /** Program ya da adım değişince denetimin ilerlemesi ve akışı yeniden okunur */
    onDegisti: () => void;
    /** Artınca program yeniden okunur */
    surum: number;
}

type Pencere =
    | { tur: 'program'; program: CalismaProgrami | null }
    | { tur: 'adim'; program: CalismaProgrami; adim: ProgramAdimi | null }
    | { tur: 'kontrol'; program: CalismaProgrami };

/** Denetimin çalışma programı: test adımları burada planlanır, sahada yürütülür ve onaylanır. */
export default function AuditProgramTab({ auditId, unitId, gorevliler, onBulguAc, onDegisti, surum }: Props) {
    const { showToast } = useToast();
    const [liste, setListe] = useState<ProgramListesi | null>(null);
    const [hata, setHata] = useState('');
    const [pencere, setPencere] = useState<Pencere | null>(null);
    /** Açık adım adreste (?adim=) durur: bağlantıyla açılır, yenilemede kaybolmaz. */
    const acikAdim = useSearchParams().get('adim');
    const setAcikAdim = (adimId: string | null) => {
        const sorgu = new URLSearchParams(window.location.search);
        if (adimId) sorgu.set('adim', adimId); else sorgu.delete('adim');
        window.history.replaceState(null, '', `${window.location.pathname}?${sorgu}`);
    };
    const [silinecek, setSilinecek] = useState<ProgramAdimi | null>(null);
    const [bekliyor, setBekliyor] = useState(false);

    const yukle = useCallback(async () => {
        try {
            setListe(await programApi.liste(auditId));
            setHata('');
        } catch (e) {
            setHata(getUserErrorMessage(e, 'Çalışma programı okunamadı.'));
        }
    }, [auditId]);
    useEffect(() => { yukle(); }, [yukle, surum]);

    const degisti = () => { yukle(); onDegisti(); };

    const kontrolEkle = async (program: CalismaProgrami, kontroller: string[]) => {
        try {
            const { eklenen } = await programApi.adimEkle(program.id, kontroller.map(controlId => ({ controlId })));
            showToast(`${eklenen} test adımı eklendi.`, 'success');
            degisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Test adımları eklenemedi.'), 'error');
        }
    };
    const sil = async () => {
        if (!silinecek) return;
        setBekliyor(true);
        try {
            await programApi.adimSil(silinecek.id);
            showToast('Test adımı silindi.', 'success');
            setSilinecek(null);
            degisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Test adımı silinemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    const indir = (is: () => Promise<void>) => is().catch(e => showToast(getUserErrorMessage(e, 'Çalışma kâğıdı indirilemedi.'), 'error'));

    if (hata) return <Alert variant="error" title="Çalışma programı açılamadı" description={hata} action={<Button size="sm" variant="secondary" onClick={yukle}>Yeniden Dene</Button>} />;
    if (!liste) return <LoadingState message="Çalışma programı yükleniyor..." />;

    const adimlar = liste.programlar.flatMap(p => p.adimlar);
    const onayli = adimlar.filter(a => a.status === ADIM.ONAYLANDI).length;
    const secilen = liste.programlar.flatMap(p => p.adimlar.map((a, i) => ({ adim: a, no: `${p.sira}.${i + 1}` }))).find(x => x.adim.id === acikAdim);

    const sutunlar = (p: CalismaProgrami): Column<ProgramAdimi>[] => [
        { key: 'sira', header: 'No', width: '64px', render: a => <span className="tabular-nums text-slate-500">{p.sira}.{p.adimlar.indexOf(a) + 1}</span> },
        {
            key: 'title', header: 'Test Adımı', grow: true, align: 'left',
            render: a => (
                <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">{a.title}</p>
                    {(a.control || a.procedure) && (
                        <p className="text-xs text-slate-500 truncate">{a.control ? [a.control.code, a.control.risk.name].filter(Boolean).join(' · ') : a.procedure}</p>
                    )}
                </div>
            ),
        },
        { key: 'assignee', header: 'Sorumlu', sortValue: a => a.assignee?.displayName, render: a => <PersonCell size="sm" name={a.assignee?.displayName ?? undefined} foto={a.assignee?.photoUrl} /> },
        { key: 'kanitSayisi', header: 'Kanıt', align: 'center', type: 'number' },
        { key: 'findings', header: 'Bulgu', align: 'center', sortValue: a => a.findings.length, render: a => (a.findings.length ? a.findings.map(b => <CodeBadge key={b.id} code={b.code || 'Taslak'} size="sm" />) : '-') },
        { key: 'testResult', header: 'Sonuç', render: a => (a.testResult ? <StatusBadge value={a.testResult} size="sm" /> : '-') },
        { key: 'status', header: 'Durum', render: a => <StatusBadge value={a.status} size="sm" /> },
        {
            key: 'actions', header: '', render: a => (
                <TableActions items={[
                    { islem: 'incele', onClick: () => setAcikAdim(a.id) },
                    { islem: 'pdfIndir', hidden: a.status === ADIM.PLANLANDI, yetki: 'AUDIT:EXPORT', onClick: () => indir(() => belgeIndir.testAdimi(a.id, 'pdf')) },
                    { islem: 'wordIndir', hidden: a.status === ADIM.PLANLANDI, yetki: 'AUDIT:EXPORT', onClick: () => indir(() => belgeIndir.testAdimi(a.id, 'docx')) },
                    { islem: 'duzenle', hidden: !p.duzenlenebilir, yetki: 'AUDIT:EDIT', onClick: () => setPencere({ tur: 'adim', program: p, adim: a }) },
                    { islem: 'sil', hidden: !p.duzenlenebilir || a.status !== ADIM.PLANLANDI, yetki: 'AUDIT:EDIT', onClick: () => setSilinecek(a) },
                ]} />
            ),
        },
    ];

    return (
        <div className="space-y-5">
            <SectionCard
                title="Çalışma Programı"
                subtitle="Test adımları burada planlanır, sonucu ve kanıtı girilir, gözetim sorumlusu onaylar."
                icon={<ClipboardCheck />}
                actions={
                    <div className="flex flex-wrap gap-2">
                        {adimlar.some(a => a.status !== ADIM.PLANLANDI) && <Button size="sm" variant="secondary" yetki="AUDIT:EXPORT" leftIcon={<Download size={14} />} onClick={() => indir(() => belgeIndir.calismaKagitlari(auditId, 'pdf'))}>Çalışma Kâğıtları (PDF)</Button>}
                        {liste.eklenebilir && <Button size="sm" yetki="AUDIT:EDIT" leftIcon={<Plus size={14} />} onClick={() => setPencere({ tur: 'program', program: null })}>Yeni Program</Button>}
                    </div>
                }
            >
                {adimlar.length > 0 ? (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                        <p className="text-sm text-slate-600 shrink-0"><b className="tabular-nums">{adimlar.length}</b> test adımının <b className="tabular-nums">{onayli}</b> tanesi onaylandı</p>
                        <ProgressBar value={Math.round((onayli / adimlar.length) * 100)} anlam="success" />
                    </div>
                ) : (
                    <EmptyState
                        icon={ClipboardCheck} title={liste.programlar.length ? 'Test adımı eklenmedi' : 'Çalışma programı hazırlanmadı'}
                        description={liste.programlar.length ? 'Programa adım ekleyin ya da birimin risk ve kontrol matrisinden kontrol seçin.' : 'Denetimde yapılacak çalışmaları konu başlıklarına ayırıp test adımlarını ekleyin.'}
                    />
                )}
            </SectionCard>

            {liste.programlar.map(p => (
                <SectionCard
                    key={p.id} noPadding title={`${p.sira}. ${p.baslik}`} subtitle={p.aciklama ?? undefined}
                    actions={
                        <AkisIslemleri<ProgramIslemi, { islemler: CalismaProgrami['islemler'] }>
                            kayit={p.baslik} boyut="sm"
                            surum={`${p.id}|${p.updatedAt}|${p.duzenlenebilir}|${p.islemler.map(i => `${i.islem}${i.engel ?? ''}`).join()}`}
                            oku={async () => ({ islemler: p.islemler })}
                            uygula={(islem, not) => programApi.islem(p.id, islem, not)}
                            basarili={BASARILI}
                            onDegisti={degisti}
                            silmeAciklamasi=""
                            aciklama={islem => ACIKLAMA[islem]}
                            onceki={() => p.duzenlenebilir && (
                                <Button size="sm" variant="secondary" yetki="AUDIT:EDIT" leftIcon={<Edit2 size={14} />} onClick={() => setPencere({ tur: 'program', program: p })}>Düzenle</Button>
                            )}
                        />
                    }
                >
                    <div className="px-5 py-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 border-b border-slate-100">
                        <StatusBadge type="status" value={p.onayDurumu} size="sm" />
                        {p.sorumlu && <span>Sorumlu: <b>{p.sorumlu.displayName}</b></span>}
                        {p.planlananGun ? <span>Planlanan: <b>{p.planlananGun} gün</b></span> : null}
                        {p.kontrolEden && <span>Gözetim onayı: <b>{kimNeZaman(p.kontrolEden.displayName, p.kontrolTarihi)}</b></span>}
                        {p.onaylayan && <span>Müdür onayı: <b>{kimNeZaman(p.onaylayan.displayName, p.onayTarihi)}</b></span>}
                        {p.duzenlenebilir && (
                            <span className="ml-auto flex flex-wrap gap-2">
                                {unitId && <Button size="sm" variant="secondary" yetki="AUDIT:EDIT" leftIcon={<ListPlus size={14} />} onClick={() => setPencere({ tur: 'kontrol', program: p })}>Kontrol Ekle</Button>}
                                <Button size="sm" variant="secondary" yetki="AUDIT:EDIT" leftIcon={<Plus size={14} />} onClick={() => setPencere({ tur: 'adim', program: p, adim: null })}>Adım Ekle</Button>
                            </span>
                        )}
                    </div>
                    {p.duzenlenebilir && p.revisionNote && (
                        <div className="px-5 pt-4"><Alert variant="warning" size="sm" title="Revizyon gerekçesi" description={p.revisionNote} /></div>
                    )}
                    <DataTable
                        data={p.adimlar} columns={sutunlar(p)} rowKey="id" itemUnit="adım" onRowClick={a => setAcikAdim(a.id)}
                        emptyIcon={ClipboardCheck} emptyTitle="Test adımı yok" emptyDescription="Bu programa henüz test adımı eklenmedi." className="border-0 shadow-none rounded-none"
                    />
                </SectionCard>
            ))}

            {secilen && <AdimPenceresi key={secilen.adim.id} auditId={auditId} no={secilen.no} adim={secilen.adim} onClose={() => setAcikAdim(null)} onDegisti={degisti} onBulguAc={onBulguAc} />}
            {pencere?.tur === 'program' && <ProgramModal auditId={auditId} program={pencere.program} gorevliler={gorevliler} onClose={() => setPencere(null)} onKaydedildi={degisti} />}
            {pencere?.tur === 'adim' && <AdimModal program={pencere.program} adim={pencere.adim} gorevliler={gorevliler} onClose={() => setPencere(null)} onKaydedildi={degisti} />}
            {pencere?.tur === 'kontrol' && unitId && (
                <ControlPickerModal
                    birimId={unitId} haricIds={pencere.program.adimlar.flatMap(a => a.controlId ?? [])} altBaslik={pencere.program.baslik}
                    onClose={() => setPencere(null)} onEkle={k => kontrolEkle(pencere.program, k)}
                />
            )}
            <ConfirmModal
                isOpen={silinecek !== null} type="danger" title="Test Adımını Sil" confirmText="Sil" isLoading={bekliyor}
                message={`"${silinecek?.title ?? ''}" adımı programdan silinecek.`} onClose={() => setSilinecek(null)} onConfirm={sil}
            />
        </div>
    );
}
