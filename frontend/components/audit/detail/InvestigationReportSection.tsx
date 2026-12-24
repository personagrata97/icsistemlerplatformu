'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Download, FileText, Plus, Save, ShieldAlert, Users } from 'lucide-react';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import CustomSelect from '@/components/ui/CustomSelect';
import DataTable from '@/components/ui/DataTable';
import FormInput from '@/components/ui/FormInput';
import FormTextarea from '@/components/ui/FormTextarea';
import MoneyInput from '@/components/ui/MoneyInput';
import SectionCard from '@/components/ui/SectionCard';
import TableActions from '@/components/ui/TableActions';
import { useAuth } from '@/context/AuthContext';
import { auditApi } from '@/lib/audit-api';
import { INVESTIGATION_DISCIPLINARY_OPTIONS, getAuditCode } from '@/lib/audit-utils';
import { getUserErrorMessage } from '@/lib/error-utils';
import { KISI_ROLLERI, sorusturmaRaporuIndir, type DosyaKisisi } from '@/lib/sorusturma-raporu';

const OLAY_TURLERI = ['Zimmet', 'Rüşvet ve Yolsuzluk', 'Belgede Sahtecilik', 'Çıkar Çatışması', 'Bilgi Sızdırma', 'Yetki Aşımı', 'Taciz ve Psikolojik Baskı', 'Operasyonel Hata', 'Diğer'];
const YENI_KISI: DosyaKisisi = { name: '', title: '', role: KISI_ROLLERI[0] };
const secenek = (d: readonly string[]) => d.map(x => ({ value: x, label: x }));

const kisileriOku = (ham: unknown): DosyaKisisi[] => {
    try {
        const d = typeof ham === 'string' ? JSON.parse(ham) : ham;
        return Array.isArray(d) ? d : [];
    } catch { return []; }
};
const forma = (d: any) => ({
    fraudType: d.fraudType || '', financialImpact: d.financialImpact ?? '', currency: d.currency || 'TRY', disciplinaryAction: d.disciplinaryAction || 'Karar Bekleniyor',
    investigationSummary: d.investigationSummary || '', investigationFindings: d.investigationFindings || '', investigationOpinion: d.investigationOpinion || '',
    kisiler: kisileriOku(d.involvedParties),
});

/** Soruşturma ve inceleme raporu; metinler denetim kaydında tutulur, belge buradan indirilir */
export default function InvestigationReportSection({ duzenlenebilir, auditId, auditData, onBulguEkle, onKaydedildi }: {
    /** Sunucunun verdiği içerik düzenleme izni */ duzenlenebilir: boolean;
    auditId: string; auditData: any; onBulguEkle: () => void; onKaydedildi: () => void;
}) {
    const { showToast } = useToast();
    const { yetkili } = useAuth();
    const kilitli = !duzenlenebilir || !yetkili('AUDIT:EDIT');
    const [form, setForm] = useState(() => forma(auditData));
    const [kisi, setKisi] = useState(YENI_KISI);
    const [bekliyor, setBekliyor] = useState(false);
    const kayitli = JSON.stringify(forma(auditData));
    const degisti = JSON.stringify(form) !== kayitli;

    useEffect(() => { setForm(JSON.parse(kayitli)); }, [auditId, kayitli]);

    const yaz = (d: Partial<typeof form>) => setForm(f => ({ ...f, ...d }));
    const kisiEkle = () => {
        if (!kisi.name.trim()) return showToast('Ad soyad girin.', 'error');
        yaz({ kisiler: [...form.kisiler, { ...kisi, name: kisi.name.trim(), title: kisi.title.trim() }] });
        setKisi(YENI_KISI);
    };
    const kaydet = async () => {
        setBekliyor(true);
        try {
            const { kisiler, ...alanlar } = form;
            await auditApi.updateAudit(auditId, { ...alanlar, financialImpact: form.financialImpact === '' ? null : Number(form.financialImpact), involvedParties: JSON.stringify(kisiler) });
            showToast('Rapor kaydedildi.', 'success');
            onKaydedildi();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Rapor kaydedilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };
    const indir = () => sorusturmaRaporuIndir({
        no: getAuditCode(auditData, '-'), baslik: auditData.title, tur: auditData.type, gorevliler: (auditData.team ?? []).map((u: { name: string }) => u.name).join(', ') || '-', gozetim: auditData.supervisor || '-',
        olayTuru: form.fraudType, zarar: form.financialImpact === '' ? null : Number(form.financialImpact), paraBirimi: form.currency, disiplin: form.disciplinaryAction,
        kisiler: form.kisiler, olay: form.investigationSummary, inceleme: form.investigationFindings, kanaat: form.investigationOpinion,
    }).catch(e => showToast(getUserErrorMessage(e, 'Rapor indirilemedi.'), 'error'));

    return (
        <div className="space-y-6">
            <SectionCard
                title="Olay Bilgileri" icon={<ShieldAlert size={16} />}
                actions={<>
                    {!kilitli && <Button variant="secondary" size="sm" leftIcon={<AlertTriangle size={14} />} onClick={onBulguEkle}>Bulgu Ekle</Button>}
                    <Button variant="secondary" size="sm" leftIcon={<Download size={14} />} onClick={indir} disabled={degisti}>PDF İndir</Button>
                    {!kilitli && <Button size="sm" leftIcon={<Save size={14} />} onClick={kaydet} isLoading={bekliyor} disabled={!degisti}>Kaydet</Button>}
                </>}
            >
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <CustomSelect label="Olay Türü" value={form.fraudType} onChange={v => yaz({ fraudType: v as string })} options={secenek(OLAY_TURLERI.includes(form.fraudType) || !form.fraudType ? OLAY_TURLERI : [form.fraudType, ...OLAY_TURLERI])} disabled={kilitli} />
                    <MoneyInput label="Zarar Tutarı" currency={form.currency === 'TRY' ? '₺' : ''} value={form.financialImpact} onChange={e => yaz({ financialImpact: e.target.value })} disabled={kilitli} />
                    <CustomSelect label="Para Birimi" value={form.currency} onChange={v => yaz({ currency: v as string })} options={secenek(['TRY', 'USD', 'EUR'])} disabled={kilitli} />
                    <CustomSelect label="Disiplin Önerisi" value={form.disciplinaryAction} onChange={v => yaz({ disciplinaryAction: v as string })} options={INVESTIGATION_DISCIPLINARY_OPTIONS} disabled={kilitli} />
                </div>
            </SectionCard>

            <SectionCard title="Dosyadaki Kişiler" subtitle="Bildirimde bulunan kişi buraya yazılmaz" icon={<Users size={16} />} noPadding>
                {!kilitli && (
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end p-5 border-b border-slate-100">
                        <FormInput label="Ad Soyad" value={kisi.name} onChange={e => setKisi({ ...kisi, name: e.target.value })} maxLength={150} />
                        <FormInput label="Ünvan" value={kisi.title} onChange={e => setKisi({ ...kisi, title: e.target.value })} maxLength={150} />
                        <CustomSelect label="Rol" value={kisi.role} onChange={v => setKisi({ ...kisi, role: v as string })} options={secenek(KISI_ROLLERI)} />
                        <Button variant="secondary" leftIcon={<Plus size={16} />} onClick={kisiEkle}>Kişi Ekle</Button>
                    </div>
                )}
                <DataTable
                    data={form.kisiler.map((k, sira) => ({ ...k, sira }))} rowKey="sira" itemUnit="kişi" emptyTitle="Dosyaya kişi eklenmedi"
                    columns={[
                        { key: 'name', header: 'Ad Soyad' },
                        { key: 'title', header: 'Ünvan', render: (k: any) => k.title || '-' },
                        { key: 'role', header: 'Rol' },
                        ...(kilitli ? [] : [{ key: 'islemler', header: 'İşlemler', render: (k: any) => <TableActions items={[{ islem: 'cikar' as const, onClick: () => yaz({ kisiler: form.kisiler.filter((_, i) => i !== k.sira) }) }]} /> }]),
                    ]}
                />
            </SectionCard>

            <SectionCard title="Rapor Metni" icon={<FileText size={16} />}>
                <div className="space-y-5">
                    <FormTextarea label="Olay ve İddialar" rows={6} maxLength={100000} value={form.investigationSummary} onChange={e => yaz({ investigationSummary: e.target.value })} disabled={kilitli} />
                    <FormTextarea label="İnceleme ve Tespitler" rows={10} maxLength={100000} value={form.investigationFindings} onChange={e => yaz({ investigationFindings: e.target.value })} disabled={kilitli} />
                    <FormTextarea label="Sonuç ve Kanaat" rows={6} maxLength={100000} value={form.investigationOpinion} onChange={e => yaz({ investigationOpinion: e.target.value })} disabled={kilitli} />
                </div>
            </SectionCard>
        </div>
    );
}
