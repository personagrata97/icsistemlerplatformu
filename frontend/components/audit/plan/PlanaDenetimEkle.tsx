'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Alert from '@/components/ui/Alert';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Checkbox from '@/components/ui/Checkbox';
import CustomSelect from '@/components/ui/CustomSelect';
import DataTable from '@/components/ui/DataTable';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { SearchInput } from '@/components/ui/SearchInput';
import { useToast } from '@/components/Toast';
import { getUserErrorMessage } from '@/lib/error-utils';
import { PLAN_TURU, planApi, type PlanDetayi, type PlanOnerisi } from '@/lib/denetim-plani';

/** Denetim evreninden plana birim seçimi; plana alınma nedenleri kayıtlardan çıkarılır. */
export default function PlanaDenetimEkle({ plan, onClose, onEklendi }: { plan: PlanDetayi; onClose: () => void; onEklendi: () => void }) {
    const { showToast } = useToast();
    const router = useRouter();
    const [birimler, setBirimler] = useState<PlanOnerisi[] | null>(null);
    const [secilen, setSecilen] = useState<Set<string>>(new Set());
    const [arama, setArama] = useState('');
    const [yalnizNedenli, setYalnizNedenli] = useState(false);
    const [yil, setYil] = useState(String(plan.startYear));
    const [bekliyor, setBekliyor] = useState(false);
    const cokYillik = plan.kind === PLAN_TURU.COK_YILLIK;

    useEffect(() => {
        planApi.oneriler(plan.id).then(setBirimler).catch(e => { setBirimler([]); showToast(getUserErrorMessage(e, 'Birimler okunamadı.'), 'error'); });
    }, [plan.id, showToast]);

    const gorunen = useMemo(() => {
        const ara = arama.trim().toLocaleLowerCase('tr-TR');
        return (birimler ?? []).filter(b => (!yalnizNedenli || b.nedenler.length > 0) && (!ara || `${b.name} ${b.type}`.toLocaleLowerCase('tr-TR').includes(ara)));
    }, [birimler, arama, yalnizNedenli]);

    const ekle = async () => {
        setBekliyor(true);
        try {
            const secilenler = (birimler ?? []).filter(b => secilen.has(b.id));
            await planApi.satirEkle(plan.id, secilenler.map(b => ({ auditableUnitId: b.id, year: Number(yil), rationale: b.nedenler.join(', ') })));
            showToast(`${secilenler.length} denetim plana eklendi.`, 'success');
            onEklendi();
            onClose();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Denetimler plana eklenemedi.'), 'error');
        } finally {
            setBekliyor(false);
        }
    };

    return (
        <Modal
            isOpen onClose={onClose} title="Denetim Ekle" altBaslik={plan.title} size="xl" isBusy={bekliyor}
            footer={<ModalFooter onCancel={onClose} onSubmit={ekle} submitText={secilen.size ? `Ekle (${secilen.size})` : 'Ekle'} loading={bekliyor} disabled={!secilen.size} />}
        >
            <div className="space-y-4">
                {birimler?.length === 0 ? (
                    <Alert
                        variant="warning" title="Denetim evreninde etkin birim yok" description="Plan hazırlamak için önce denetlenecek birimleri denetim evrenine ekleyin."
                        action={<Button size="sm" variant="secondary" onClick={() => router.push('/audit/universe')}>Denetim Evreni</Button>}
                    />
                ) : (
                    <>
                        <div className="flex flex-wrap items-end gap-4">
                            <div className="flex-1 min-w-[220px]"><SearchInput placeholder="Birim ara..." value={arama} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setArama(e.target.value)} /></div>
                            {cokYillik && (
                                <div className="w-40">
                                    <CustomSelect
                                        label="Denetim Yılı" value={yil} onChange={v => setYil(v as string)}
                                        options={Array.from({ length: plan.endYear - plan.startYear + 1 }, (_, i) => String(plan.startYear + i)).map(y => ({ value: y, label: y }))}
                                    />
                                </div>
                            )}
                            <div className="h-10 flex items-center"><Checkbox checked={yalnizNedenli} onChange={setYalnizNedenli} label="Yalnızca nedeni olanlar" /></div>
                        </div>
                        <DataTable<PlanOnerisi>
                            columns={[
                                {
                                    key: 'name', header: 'Birim', grow: true, align: 'left',
                                    render: b => (
                                        <div className="text-left min-w-0">
                                            <div className="cell-title">{b.name}</div>
                                            <div className="flex flex-wrap gap-1 mt-1">
                                                {b.planda && <Badge size="sm" variant="primary">Planda</Badge>}
                                                {b.nedenler.map(n => <Badge key={n} size="sm" variant="warning">{n}</Badge>)}
                                            </div>
                                        </div>
                                    ),
                                },
                                { key: 'riskLevel', header: 'Risk Düzeyi', type: 'risk', width: '120px' },
                                { key: 'lastAuditDate', header: 'Son Denetim', type: 'date', width: '140px' },
                                { key: 'onerilenGun', header: 'Tahmini Gün', type: 'number', width: '120px' },
                            ]}
                            data={gorunen} loading={birimler === null} rowKey="id" paginated itemsPerPage={8} itemUnit="birim"
                            selectable selectedKeys={secilen} onSelectionChange={setSecilen}
                            searchTerm={arama} onClearFilters={() => { setArama(''); setYalnizNedenli(false); }}
                        />
                    </>
                )}
            </div>
        </Modal>
    );
}
