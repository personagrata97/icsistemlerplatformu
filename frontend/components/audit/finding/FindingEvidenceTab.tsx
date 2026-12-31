'use client';

import { useCallback, useEffect, useState } from 'react';
import { BookOpen, FileCheck, ListChecks, Plus, ShieldCheck } from 'lucide-react';
import KanitEkleModal from '@/components/shared/kanit/KanitEkleModal';
import KanitListesi from '@/components/shared/kanit/KanitListesi';
import Button from '@/components/ui/Button';
import CodeBadge from '@/components/ui/CodeBadge';
import ConfirmModal from '@/components/ui/ConfirmModal';
import CustomSelect from '@/components/ui/CustomSelect';
import FormInput from '@/components/ui/FormInput';
import LoadingState from '@/components/ui/LoadingState';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import SectionCard from '@/components/ui/SectionCard';
import TableActions from '@/components/ui/TableActions';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/context/AuthContext';
import { auditApi, type Finding } from '@/lib/audit-api';
import { bulguApi, type BulguDayanagi } from '@/lib/bulgu-api';
import { getUserErrorMessage } from '@/lib/error-utils';
import { BULGU, bulguDuzenlenebilir, SONUCLANMIS } from '@/lib/finding-status';
import type { Kanit } from '@/lib/kanit-api';

interface Kanitlar { directEvidences: Kanit[]; actionEvidences: Kanit[]; programStepEvidences: Kanit[] }

/** Bulguya bağlanacak kurum içi düzenlemenin ve maddesinin seçimi */
function DayanakEklePenceresi({ bulguId, onClose, onEklendi }: { bulguId: string; onClose: () => void; onEklendi: () => void }) {
    const { showToast } = useToast();
    const [duzenlemeler, setDuzenlemeler] = useState<Array<{ id: string; kod: string; ad: string; tur: string; versiyon: string }> | null>(null);
    const [dokumanId, setDokumanId] = useState('');
    const [aciklama, setAciklama] = useState('');
    const [mesgul, setMesgul] = useState(false);
    useEffect(() => {
        auditApi.getCompanyDocuments().then(setDuzenlemeler).catch(e => { setDuzenlemeler([]); showToast(getUserErrorMessage(e, 'Kurum içi düzenlemeler okunamadı.'), 'error'); });
    }, [showToast]);

    const ekle = async () => {
        setMesgul(true);
        try {
            await bulguApi.dayanakEkle(bulguId, { dokumanId, aciklama: aciklama.trim() });
            showToast('Dayanak eklendi.', 'success');
            onEklendi();
            onClose();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Dayanak eklenemedi.'), 'error');
        } finally {
            setMesgul(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onClose} title="Dayanak Ekle" size="md" isBusy={mesgul}
            footer={<ModalFooter onCancel={onClose} onSubmit={ekle} submitText="Ekle" loading={mesgul} disabled={!dokumanId && 'Kurum içi düzenlemeyi seçin.'} />}
        >
            <div className="space-y-4">
                <CustomSelect
                    label="Kurum İçi Düzenleme" required showSearch value={dokumanId} onChange={v => setDokumanId(String(v))} bekle={!duzenlemeler}
                    disabled={duzenlemeler?.length === 0 && 'Henüz kurum içi düzenleme yüklenmemiş.'} placeholder="Düzenleme seçin"
                    options={(duzenlemeler ?? []).map(d => ({ value: d.id, label: d.ad, subtitle: `${d.kod} · ${d.tur} · Sürüm ${d.versiyon}` }))}
                />
                <FormInput label="Madde ve Not" maxLength={500} value={aciklama} onChange={e => setAciklama(e.target.value)} placeholder="Madde 14/B, tahsisat onay limiti" />
            </div>
        </Modal>
    );
}

/** Bulgunun kanıtları ve dayandığı kurum içi düzenlemeler */
export default function FindingEvidenceTab({ bulgu }: { bulgu: Finding }) {
    const { yetkili } = useAuth();
    const { showToast } = useToast();
    const id = String(bulgu.id), ekleyebilir = yetkili('AUDIT:EDIT');
    const dayanakDegisir = ekleyebilir && ![...SONUCLANMIS, BULGU.SILME_ONAYINDA].includes(bulgu.status);
    const [kanitlar, setKanitlar] = useState<Kanitlar | null>(null);
    const [dayanaklar, setDayanaklar] = useState<BulguDayanagi[]>([]);
    const [acik, setAcik] = useState<'kanit' | 'dayanak' | null>(null);
    const [cikarilan, setCikarilan] = useState<BulguDayanagi | null>(null);
    const [mesgul, setMesgul] = useState(false);

    const oku = useCallback(async () => {
        try {
            const [k, d] = await Promise.all([auditApi.getEvidenceChain(id) as Promise<Kanitlar>, bulguApi.dayanaklar(id)]);
            setKanitlar(k);
            setDayanaklar(d);
        } catch (e) {
            setKanitlar(onceki => onceki ?? { directEvidences: [], actionEvidences: [], programStepEvidences: [] });
            showToast(getUserErrorMessage(e, 'Kanıtlar okunamadı.'), 'error');
        }
    }, [id, showToast]);
    useEffect(() => { oku(); }, [oku]);

    const cikar = async () => {
        if (!cikarilan) return;
        setMesgul(true);
        try {
            await bulguApi.dayanakCikar(id, cikarilan.id);
            showToast('Dayanak çıkarıldı.', 'success');
            setCikarilan(null);
            await oku();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Dayanak çıkarılamadı.'), 'error');
        } finally {
            setMesgul(false);
        }
    };

    if (!kanitlar) return <LoadingState message="Kanıtlar yükleniyor..." />;
    const liste = (kayitlar: Kanit[], bosMetin = '', silinebilir = false) => <KanitListesi kararYetkisi="AUDIT:FINDING_SUPERVISE" kanitlar={kayitlar} bosMetin={bosMetin} onDegisti={oku} silinebilir={silinebilir} />;

    return (
        <div className="space-y-6">
            <SectionCard
                title={`Bulgu Kanıtları (${kanitlar.directEvidences.length})`} icon={<ShieldCheck />}
                actions={ekleyebilir && <Button size="sm" variant="secondary" leftIcon={<Plus size={14} />} onClick={() => setAcik('kanit')}>Kanıt Ekle</Button>}
            >
                {liste(kanitlar.directEvidences, 'Bu bulguya henüz kanıt eklenmedi.', ekleyebilir && bulguDuzenlenebilir(bulgu))}
            </SectionCard>
            {kanitlar.programStepEvidences.length > 0 && (
                <SectionCard title={`Test Adımı Kanıtları (${kanitlar.programStepEvidences.length})`} subtitle="Bulgunun çıktığı test adımına eklenen kanıtlar" icon={<FileCheck />}>{liste(kanitlar.programStepEvidences)}</SectionCard>
            )}
            {kanitlar.actionEvidences.length > 0 && (
                <SectionCard title={`Aksiyon Belgeleri (${kanitlar.actionEvidences.length})`} subtitle="Birimin aksiyonları için eklediği belgeler" icon={<ListChecks />}>{liste(kanitlar.actionEvidences)}</SectionCard>
            )}
            <SectionCard
                title={`Dayanak Düzenlemeler (${dayanaklar.length})`} subtitle="Bulgunun aykırı olduğu kurum içi düzenlemeler" icon={<BookOpen />}
                actions={dayanakDegisir && yetkili('DOCUMENT:VIEW') && <Button size="sm" variant="secondary" leftIcon={<Plus size={14} />} onClick={() => setAcik('dayanak')}>Dayanak Ekle</Button>}
            >
                {dayanaklar.length === 0 ? <p className="text-sm text-slate-500">Bu bulguya henüz kurum içi düzenleme eklenmedi.</p> : (
                    <ul className="divide-y divide-slate-100">
                        {dayanaklar.map(d => (
                            <li key={d.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                                <div className="min-w-0 space-y-1">
                                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-800"><CodeBadge code={d.kod} size="sm" />{d.ad}</p>
                                    <p className="text-xs text-slate-500">{d.tur} · Sürüm {d.surum}</p>
                                    {d.aciklama && <p className="text-sm text-slate-700">{d.aciklama}</p>}
                                </div>
                                {dayanakDegisir && <TableActions items={[{ islem: 'cikar', onClick: () => setCikarilan(d) }]} />}
                            </li>
                        ))}
                    </ul>
                )}
            </SectionCard>

            {acik === 'kanit' && <KanitEkleModal onClose={() => setAcik(null)} onEklendi={oku} yukle={(dosya, bilgi) => auditApi.uploadFindingEvidence(id, dosya, bilgi)} />}
            {acik === 'dayanak' && <DayanakEklePenceresi bulguId={id} onClose={() => setAcik(null)} onEklendi={oku} />}
            <ConfirmModal
                isOpen={!!cikarilan} onClose={() => setCikarilan(null)} onConfirm={cikar} isLoading={mesgul} type="warning"
                title="Dayanağı Çıkar" message={cikarilan ? `${cikarilan.kod} ${cikarilan.ad} bulgunun dayanaklarından çıkarılacak.` : ''} confirmText="Çıkar"
            />
        </div>
    );
}
