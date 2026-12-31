'use client';

import React, { useState } from 'react';
import { Users, Plus } from 'lucide-react';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import PersonCell from '@/components/ui/PersonCell';
import FormInput from '@/components/ui/FormInput';
import CustomSelect from '@/components/ui/CustomSelect';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import ConfirmModal from '@/components/ui/ConfirmModal';
import TableActions from '@/components/ui/TableActions';
import DataTable, { Column } from '@/components/ui/DataTable';
import KisiSecimi from '@/components/shared/KisiSecimi';
import Alert from '@/components/ui/Alert';
import useEkipEngelleri from '@/hooks/useEkipEngelleri';
import useCakismaOnayi from '@/hooks/useCakismaOnayi';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { auditApi } from '@/lib/audit-api';
import { getUserErrorMessage } from '@/lib/error-utils';

export interface EkipUyesi {
    id: string;
    userId: string;
    rol: string;
    planlananGun: number;
    gerceklesenGun: number;
    /** Bağımsızlık nedeniyle bu denetimde görev alamıyorsa nedeni; yalnızca ekibi değiştirebilene gelir */
    engel: string | null;
    atanmaTarihi: string;
    user: { displayName: string | null; title: string | null; photoUrl: string | null };
}

interface AuditTeamTabProps {
    auditId: string;
    denetim: { auditableUnitId?: string | null; type: string; plannedStartDate?: string | null; plannedEndDate?: string | null };
    uyeler: EkipUyesi[];
    onDegisti: () => void;
    duzenlenebilir: boolean;
}

const ROLLER = [
    { value: 'EKIP_BASKANI', label: 'Ekip Lideri', renk: 'info' },
    { value: 'EKIP_UYESI', label: 'Ekip Üyesi', renk: 'gray' },
    { value: 'GOZETIM', label: 'Gözetim Sorumlusu', renk: 'success' },
] as const;
const rolu = (rol: string) => ROLLER.find(r => r.value === rol) ?? ROLLER[1];
const BOS = { userId: '', rol: 'EKIP_UYESI', planlananGun: '' };

export default function AuditTeamTab({ auditId, denetim, uyeler, onDegisti, duzenlenebilir }: AuditTeamTabProps) {
    const { showToast } = useToast();
    const { user } = useAuth();
    const cakisma = useCakismaOnayi();
    /** null: pencere kapalı, 'yeni': ekleme, kayıt: düzenleme */
    const [acik, setAcik] = useState<'yeni' | EkipUyesi | null>(null);
    const [form, setForm] = useState(BOS);
    const [cikarilacak, setCikarilacak] = useState<EkipUyesi | null>(null);
    const [bekliyor, setBekliyor] = useState(false);
    const engeller = useEkipEngelleri(acik === 'yeni' ? { birimId: denetim.auditableUnitId ?? undefined, tur: denetim.type, baslangic: denetim.plannedStartDate ?? undefined, bitis: denetim.plannedEndDate ?? undefined, auditId } : null);
    const engelliler = uyeler.filter(u => u.engel);
    const duzenlenen = acik && acik !== 'yeni' ? acik : null;
    const dolu = (rol: string) => uyeler.some(u => u.rol === rol && u.id !== duzenlenen?.id);
    const planlanan = uyeler.reduce((t, u) => t + u.planlananGun, 0);
    const gerceklesen = Math.round(uyeler.reduce((t, u) => t + u.gerceklesenGun, 0) * 10) / 10;

    const ac = (uye?: EkipUyesi) => {
        setForm(uye ? { userId: uye.userId, rol: uye.rol, planlananGun: String(uye.planlananGun) } : BOS);
        setAcik(uye ?? 'yeni');
    };

    const yap = async (is: () => Promise<unknown>, mesaj: string) => {
        setBekliyor(true);
        try {
            if (!(await is())) return;
            showToast(mesaj, 'success');
            setAcik(null);
            setCikarilacak(null);
            onDegisti();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Ekip değiştirilemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    const kaydet = () => (duzenlenen
        ? yap(() => auditApi.updateTeamMemberRole(auditId, duzenlenen.id, {
            rol: form.rol, planlananGun: Number(form.planlananGun) || 0,
        }), 'Ekip üyesi güncellendi.')
        : yap(() => cakisma.calistir(kabul => auditApi.assignTeamMember(auditId, {
            userId: form.userId, rol: form.rol, planlananGun: Number(form.planlananGun) || 0, allowCapacityOverlap: kabul.allowCapacityOverlap,
        })), 'Ekip üyesi eklendi.'));

    const sutunlar: Column<EkipUyesi>[] = [
        { key: 'user', header: 'Ad Soyad', align: 'left', render: u => <PersonCell name={u.user.displayName || 'Kullanıcı'} title={u.user.title || undefined} foto={u.user.photoUrl} className="!w-auto" /> },
        { key: 'rol', header: 'Ekip Rolü', sortable: true, render: u => <Badge variant={rolu(u.rol).renk} size="sm">{rolu(u.rol).label}</Badge> },
        { key: 'planlananGun', header: 'Planlanan Gün', type: 'number', align: 'center', sortable: true },
        { key: 'gerceklesenGun', header: 'Gerçekleşen Gün', infoTooltip: 'Onaylanan efordan hesaplanır. 8 saat bir gün sayılır.', sortable: true, render: u => u.gerceklesenGun.toLocaleString('tr-TR') },
        { key: 'atanmaTarihi', header: 'Görevlendirme', type: 'date', sortable: true },
        ...(duzenlenebilir ? [{
            key: 'actions', render: (u: EkipUyesi) => (
                <TableActions
                    items={[
                        { islem: 'duzenle', onClick: () => ac(u) },
                        { islem: 'cikar', onClick: () => setCikarilacak(u) },
                    ]}
                />
            ),
        }] : []),
    ];

    return (
        <>
            {engelliler.length > 0 && (
                <Alert
                    variant="warning" size="sm" className="mb-4" title="Bağımsızlık kuralına uymayan görevlendirme"
                    description={engelliler.map(u => `${u.user.displayName}: ${u.engel}.`).join(' ')}
                />
            )}
            <DataTable
                title="Denetim Ekibi"
                description={uyeler.length ? `${uyeler.length} kişi, ${planlanan} gün planlandı, ${gerceklesen.toLocaleString('tr-TR')} gün gerçekleşti` : 'Denetimde görevli kişiler ve gün sayıları'}
                icon={Users}
                rightElement={duzenlenebilir ? <Button size="sm" onClick={() => ac()} leftIcon={<Plus size={16} />}>Ekip Üyesi Ekle</Button> : undefined}
                rowKey="id"
                data={uyeler}
                paginated={false}
                emptyIcon={Users}
                emptyTitle="Ekip Belirlenmedi"
                emptyDescription="Bu denetimde görevlendirilen kimse yok."
                columns={sutunlar}
            />

            <Modal
                isOpen={!!acik} onClose={() => setAcik(null)} size="md" isBusy={bekliyor}
                title={duzenlenen ? 'Ekip Üyesini Düzenle' : 'Ekip Üyesi Ekle'} altBaslik={duzenlenen?.user.displayName}
                footer={<ModalFooter onCancel={() => setAcik(null)} onSubmit={kaydet} submitText={duzenlenen ? 'Kaydet' : 'Ekle'} loading={bekliyor} disabled={!form.userId && 'Kişi seçin.'} />}
            >
                <div className="space-y-4">
                    {!duzenlenen && (
                        <KisiSecimi
                            label="Kişi" engeller={engeller} required value={form.userId} haric={uyeler.map(u => u.userId)} placeholder="Kişi seçin"
                            onChange={v => setForm(f => ({ ...f, userId: v as string }))}
                        />
                    )}
                    <CustomSelect
                        label="Ekip Rolü" value={form.rol} onChange={v => setForm(f => ({ ...f, rol: v as string }))}
                        disabled={duzenlenen?.rol === 'GOZETIM' ? 'Gözetim sorumlusunun rolü değişmez. Önce ekipten çıkarın, sonra yeni rolüyle ekleyin.' : !!duzenlenen && duzenlenen.userId === user?.id && 'Kendi rolünüzü değiştiremezsiniz.'}
                        options={ROLLER.map(r => ({ value: r.value, label: r.label, disabled: r.value !== 'EKIP_UYESI' && dolu(r.value) && 'Bu görevde başka biri var' }))}
                    />
                    <FormInput label="Planlanan Gün" type="number" min={0} value={form.planlananGun} onChange={e => setForm(f => ({ ...f, planlananGun: e.target.value }))} />
                    {!duzenlenen && <p className="text-xs text-slate-500">Eklenen kişiye bildirim gider.</p>}
                </div>
            </Modal>

            <ConfirmModal
                isOpen={!!cikarilacak} onClose={() => setCikarilacak(null)} isLoading={bekliyor}
                onConfirm={() => cikarilacak && yap(() => auditApi.removeTeamMember(auditId, cikarilacak.id), 'Ekip üyesi çıkarıldı.')}
                title="Ekipten Çıkar" confirmText="Çıkar" variant="danger"
                message={`${cikarilacak?.user.displayName ?? ''} denetim ekibinden çıkarılacak ve bu denetime erişimi kapanacak.`}
            />
            {cakisma.pencere}
        </>
    );
}
