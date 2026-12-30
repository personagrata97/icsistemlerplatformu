'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/Toast';
import ActionLink from '@/components/ui/ActionLink';
import CustomSelect from '@/components/ui/CustomSelect';
import DateDisplay from '@/components/ui/DateDisplay';
import DetailMetaGrid from '@/components/ui/DetailMetaGrid';
import FormTextarea from '@/components/ui/FormTextarea';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import StatusBadge from '@/components/ui/StatusBadge';
import { auditApi } from '@/lib/audit-api';
import { ADAY_DURUMU, ADAY_KAYNAGI, type BulguAdayi } from '@/lib/bulgu-adayi';
import { DENETIM_ETKIN } from '@/lib/denetim-durumu';
import { getUserErrorMessage } from '@/lib/error-utils';
import { eksikler, yazin } from '@/lib/kapali';

const RISKLER = ['Kritik', 'Yüksek', 'Orta', 'Düşük'].map(r => ({ value: r, label: r }));

/** Bulgu adayının değerlendirilmesi: bulgu açılır ya da gerekçeyle gerek görülmediği yazılır. */
export default function AdayPenceresi({ aday, onClose, onSaved }: { aday: BulguAdayi; onClose: () => void; onSaved: () => void }) {
    const router = useRouter();
    const { showToast } = useToast();
    const [karar, setKarar] = useState<'BULGU' | 'GEREK_GORULMEDI'>('BULGU');
    const [denetimler, setDenetimler] = useState<{ value: string; label: string }[] | null>(null);
    const [denetimId, setDenetimId] = useState('');
    const [risk, setRisk] = useState('');
    const [gerekce, setGerekce] = useState('');
    const [bekliyor, setBekliyor] = useState(false);
    const acik = aday.durum !== 'BULGU';
    const bulguSecili = karar === 'BULGU';

    useEffect(() => {
        if (!acik) return;
        auditApi.getAudits({ page: 1, pageSize: 200, status: DENETIM_ETKIN.join(',') })
            .then((r: any) => setDenetimler((r.items ?? []).map((d: any) => ({ value: d.id, label: [d.auditCode, d.title].filter(Boolean).join(' · ') }))))
            .catch((e: unknown) => showToast(getUserErrorMessage(e, 'Denetimler okunamadı.'), 'error'));
    }, [acik, showToast]);

    const kaydet = async () => {
        const anahtar = { kaynakTuru: aday.kaynakTuru, kaynakId: aday.kaynakId };
        setBekliyor(true);
        try {
            if (bulguSecili) {
                const bulgu = await auditApi.openFindingFromCandidate({ ...anahtar, denetimId, risk });
                showToast(`${bulgu.code ?? 'Bulgu'} taslak olarak açıldı.`, 'success');
                router.push(`/audit/findings/${bulgu.id}`);
                return;
            }
            await auditApi.dismissFindingCandidate({ ...anahtar, gerekce });
            showToast('Karar kaydedildi.', 'success');
            onSaved();
            onClose();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Karar kaydedilemedi.'), 'error');
            setBekliyor(false);
        }
    };

    return (
        <Modal sabitYukseklik
            isOpen onClose={onClose} title="Bulgu Adayı" altBaslik={aday.baslik} size="lg" isBusy={bekliyor}
            footer={acik
                ? <ModalFooter onCancel={onClose} submitText={bulguSecili ? 'Bulgu Aç' : 'Kaydet'} loading={bekliyor} disabled={bulguSecili ? eksikler(!denetimId && 'Bulgunun ekleneceği denetimi seçin.', !risk && 'Risk seviyesini seçin.') : yazin(gerekce, 'Gerekçeyi', 20)} onSubmit={kaydet} />
                : <ModalFooter onCancel={onClose} />}
        >
            <div className="space-y-5">
                <DetailMetaGrid
                    columns={3}
                    items={[
                        { label: 'Kaynak', value: [ADAY_KAYNAGI[aday.kaynakTuru], aday.kod].filter(Boolean).join(' · ') },
                        { label: 'Birim', value: aday.birim ?? '-' },
                        { label: 'Önem', value: <StatusBadge type="risk" value={aday.risk} size="sm" /> },
                        { label: 'Tarih', value: <DateDisplay date={aday.tarih} /> },
                        { label: 'Durum', value: <StatusBadge value={ADAY_DURUMU[aday.durum]} size="sm" /> },
                        ...(aday.bulgu ? [{ label: 'Açılan Bulgu', value: <ActionLink href={`/audit/findings/${aday.bulgu.id}`}>{aday.bulgu.code ?? 'Bulgu'}</ActionLink> }] : []),
                        ...(aday.kararVeren ? [{ label: 'Değerlendiren', value: <>{aday.kararVeren}, <DateDisplay date={aday.kararTarihi} format="datetime" /></> }] : []),
                    ]}
                />
                <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{aday.aciklama}</p>
                {aday.gerekce && <div><h4 className="text-sm font-semibold text-slate-800">Gerek görülmeme nedeni</h4><p className="mt-1 whitespace-pre-line text-sm text-slate-700">{aday.gerekce}</p></div>}

                {acik && (
                    <div className="space-y-4 border-t border-slate-200 pt-5">
                        {aday.durum === 'BEKLIYOR' && <SegmentedTabs activeTab={karar} onChange={id => setKarar(id as typeof karar)} tabs={[{ id: 'BULGU', label: 'Bulgu Aç' }, { id: 'GEREK_GORULMEDI', label: 'Gerek Görülmedi' }]} />}
                        {bulguSecili ? (
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                <div className="sm:col-span-2">
                                    <CustomSelect
                                        label="Denetim" required showSearch value={denetimId} onChange={v => setDenetimId(String(v))} options={denetimler ?? []}
                                        placeholder={!denetimler ? 'Yükleniyor...' : denetimler.length ? 'Seçin' : 'Görevli olduğunuz açık denetim yok'} disabled={!!denetimler && !denetimler.length && 'Görevli olduğunuz açık bir denetim yok.'} bekle={!denetimler}
                                    />
                                </div>
                                <CustomSelect label="Risk Seviyesi" required value={risk} onChange={v => setRisk(String(v))} options={RISKLER} placeholder="Seçin" />
                            </div>
                        ) : (
                            <FormTextarea label="Gerekçe" required rows={3} maxLength={2000} value={gerekce} onChange={e => setGerekce(e.target.value)} helperText="En az 20 karakter" />
                        )}
                    </div>
                )}
            </div>
        </Modal>
    );
}
