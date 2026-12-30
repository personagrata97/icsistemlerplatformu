'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import Checkbox from '@/components/ui/Checkbox';
import CodeBadge from '@/components/ui/CodeBadge';
import CustomSelect from '@/components/ui/CustomSelect';
import EmptyState from '@/components/ui/EmptyState';
import FormTextarea from '@/components/ui/FormTextarea';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import StatusBadge from '@/components/ui/StatusBadge';
import { devirApi, type DevirGrubu, type DevirListesi, type DevirSonucu } from '@/lib/devir-api';
import type { EkipModulu } from '@/lib/ekip-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { eksikler, yazin } from '@/lib/kapali';

const GEREKCE_EN_AZ = 10;
const anahtar = (g: DevirGrubu) => `${g.tur}|${g.birim ?? ''}`;

/** Kişinin modüldeki açık işleri. Her grup için devralacak kişi seçilir; kişi seçilmeyen grup olduğu gibi kalır. */
export default function IsDevriPenceresi({ modul, kisiId, onKapat, onDevredildi }: { modul: EkipModulu; kisiId: string; onKapat: () => void; onDevredildi?: () => void }) {
    const { showToast } = useToast();
    const [liste, setListe] = useState<DevirListesi | null>(null);
    const [haric, setHaric] = useState<string[]>([]);
    const [devralan, setDevralan] = useState<Record<string, string>>({});
    const [gerekce, setGerekce] = useState('');
    const [kalan, setKalan] = useState<DevirSonucu['kalan']>([]);
    const [cakismaKabul, setCakismaKabul] = useState(false);
    const [mesgul, setMesgul] = useState(false);

    const oku = useCallback(async () => {
        try { setListe(await devirApi.oku(modul, kisiId)); } catch (e) { showToast(getUserErrorMessage(e, 'Açık işler okunamadı.'), 'error'); onKapat(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [modul, kisiId, showToast]);
    useEffect(() => { oku(); }, [oku]);

    const gruplar = liste?.gruplar ?? [];
    const isler = gruplar.flatMap(g => (devralan[anahtar(g)] ? g.kayitlar.filter(k => !haric.includes(k.id)).map(k => ({ tur: g.tur, id: k.id, devralanId: devralan[anahtar(g)] })) : []));
    const neden = (g: DevirGrubu, id: string) => kalan.find(k => k.tur === g.tur && k.id === id)?.neden;
    const sec = (idler: string[], secili: boolean) => setHaric(h => (secili ? h.filter(x => !idler.includes(x)) : [...new Set([...h, ...idler])]));

    const devret = async () => {
        setMesgul(true);
        try {
            const sonuc = await devirApi.devret(modul, kisiId, { isler, gerekce: gerekce.trim(), ...(cakismaKabul && { cakismaKabul }) });
            setKalan(sonuc.kalan);
            if (sonuc.kalan.length) showToast(`${sonuc.devredilen ? `${sonuc.devredilen} iş devredildi, ` : ''}${sonuc.kalan.length} iş devredilemedi. Nedeni kaydın altında yazıyor.`, 'warning');
            else showToast(`${sonuc.devredilen} iş devredildi.`, 'success');
            if (sonuc.devredilen) onDevredildi?.();
            if (!sonuc.kalan.length && isler.length === gruplar.reduce((t, g) => t + g.kayitlar.length, 0)) onKapat();
            else await oku();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İşler devredilemedi.'), 'error');
        } finally {
            setMesgul(false);
        }
    };
    return (
        <Modal
            isOpen onClose={onKapat} size="xl" title="İşleri Devret" altBaslik={liste?.kisi.displayName} isBusy={mesgul} kaydedilmemis={!!gerekce}
            footer={gruplar.length ? <ModalFooter onCancel={onKapat} submitText="Devret" loading={mesgul} disabled={eksikler(!isler.length && 'Devredilecek işleri ve devralacak kişileri seçin.', yazin(gerekce, 'Gerekçeyi', GEREKCE_EN_AZ))} onSubmit={devret} /> : <ModalFooter onCancel={onKapat} />}
        >
            {!liste ? <LoadingState /> : !gruplar.length ? <EmptyState variant="minimal" title="Devredilecek açık iş yok" /> : (
                <div className="space-y-5">
                    {gruplar.map(g => {
                        const idler = g.kayitlar.map(k => k.id), secili = idler.filter(id => !haric.includes(id)).length;
                        return (
                            <section key={anahtar(g)} className="overflow-hidden rounded-xl border border-slate-200">
                                <div className="grid grid-cols-1 items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:grid-cols-2">
                                    <Checkbox
                                        checked={secili === idler.length} indeterminate={secili > 0 && secili < idler.length} onChange={s => sec(idler, s)}
                                        label={<span className="font-semibold text-slate-800">{g.ad} <span className="font-normal text-slate-500">({secili} / {idler.length})</span></span>}
                                    />
                                    <CustomSelect
                                        ariaLabel={`${g.ad}: devralacak kişi`} showSearch value={devralan[anahtar(g)] ?? ''} onChange={v => setDevralan(d => ({ ...d, [anahtar(g)]: String(v) }))}
                                        placeholder={g.adaylar.length ? 'Devralacak kişi' : g.birim ? `${g.birim} biriminde devralabilecek kişi yok` : 'Devralabilecek kişi yok'} disabled={!g.adaylar.length ? 'Bu işi devralabilecek kişi yok.' : !secili && 'Önce soldan işi seçin.'}
                                        options={g.adaylar.map(a => ({ value: a.id, label: a.ad, subtitle: a.unvan ?? undefined }))}
                                    />
                                </div>
                                <ul className="divide-y divide-slate-100">
                                    {g.kayitlar.map(k => (
                                        <li key={k.id} className="flex items-center justify-between gap-3 px-4 py-3">
                                            <Checkbox
                                                checked={!haric.includes(k.id)} onChange={s => sec([k.id], s)} className="min-w-0"
                                                label={<span className="flex min-w-0 items-center gap-3">{k.kod && <CodeBadge code={k.kod} size="sm" />}<span className="min-w-0"><span className="cell-title block">{k.ad}</span>{k.ayrinti && <span className="cell-subtitle block">{k.ayrinti}</span>}{neden(g, k.id) && <span className="block text-xs text-red-600">{neden(g, k.id)}</span>}</span></span>}
                                            />
                                            <StatusBadge value={k.durum} />
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        );
                    })}
                    {kalan.some(k => k.cakisma) && <Checkbox checked={cakismaKabul} onChange={setCakismaKabul} label="Takvim çakışması olsa da devret" />}
                    <FormTextarea label="Gerekçe" required rows={2} maxLength={500} helperText="En az 10 karakter" value={gerekce} onChange={e => setGerekce(e.target.value)} />
                </div>
            )}
        </Modal>
    );
}
