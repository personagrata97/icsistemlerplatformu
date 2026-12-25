import { useState } from 'react';
import { Calendar, CheckCircle2, Clock, Plus, UserCheck } from 'lucide-react';
import ConfirmModal from '@/components/ConfirmModal';
import { useToast } from '@/components/Toast';
import EkipIzinleri from '@/components/shared/EkipIzinleri';
import IzinPenceresi from '@/components/shared/IzinPenceresi';
import Button from '@/components/ui/Button';
import DataTable from '@/components/ui/DataTable';
import DateDisplay from '@/components/ui/DateDisplay';
import PersonCell from '@/components/ui/PersonCell';
import StatCard from '@/components/ui/StatCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TableActions from '@/components/ui/TableActions';
import TruncatedText from '@/components/ui/TruncatedText';
import { useAuth } from '@/context/AuthContext';
import { getUserErrorMessage } from '@/lib/error-utils';
import { IZIN_YONETICISI, izinApi, izinBekliyor, type IzinModulu } from '@/lib/izin-api';
import type { CalismaAlani } from '@/lib/profile-api';

export default function IzinSekmesi({ izin, modul, yenile }: { izin: CalismaAlani['izin']; modul: IzinModulu; yenile: () => Promise<void> }) {
    const { showToast } = useToast();
    const { yetkili } = useAuth();
    const [yeni, setYeni] = useState(false);
    const [cekilen, setCekilen] = useState<string | null>(null);

    const geriCek = async () => {
        if (!cekilen) return;
        try {
            await izinApi.geriCek(cekilen);
            showToast('İzin talebi geri çekildi.', 'success');
            await yenile();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İzin talebi geri çekilemedi.'), 'error');
        } finally {
            setCekilen(null);
        }
    };

    return (
        <div className="space-y-6">
            {yetkili(IZIN_YONETICISI[modul]) && <EkipIzinleri modul={modul} />}
            <div className="grid grid-cols-2 gap-4">
                <StatCard olcu title={`${izin.yil} Yılı Onaylı Yıllık İzin`} value={`${izin.onayli} iş günü`} icon={CheckCircle2} tone="success" />
                <StatCard olcu title="Onay Bekleyen" value={`${izin.bekleyen} iş günü`} icon={Clock} tone="warning" />
            </div>
            <DataTable
                title="İzinlerim" icon={Calendar} data={izin.kayitlar} rowKey="id" paginated itemsPerPage={10} emptyTitle="İzin kaydınız yok"
                rightElement={<Button size="sm" leftIcon={<Plus size={16} />} onClick={() => setYeni(true)}>İzin Talebi</Button>}
                columns={[
                    { key: 'type', header: 'İzin Türü', sortable: true, align: 'left', render: i => i.type },
                    { key: 'startDate', header: 'Tarih', sortable: true, render: i => <DateDisplay value={i.startDate} endDate={i.endDate} /> },
                    { key: 'workdays', header: 'İş Günü', sortable: true, render: i => i.workdays },
                    { key: 'proxyUser', header: 'Vekil', render: i => i.proxyUser?.displayName ?? '-' },
                    { key: 'status', header: 'Durum', sortable: true, render: i => <StatusBadge value={i.status} size="sm" /> },
                    { key: 'managerNote', header: 'Yönetici Notu', render: i => <TruncatedText text={i.managerNote ?? '-'} /> },
                    { key: 'actions', render: i => <TableActions items={[{ islem: 'geriCek', hidden: !izinBekliyor(i.status), onClick: () => setCekilen(i.id) }]} /> },
                ]}
            />
            {izin.vekaletler.length > 0 && (
                <DataTable
                    title="Vekâletlerim" icon={UserCheck} data={izin.vekaletler} rowKey="id"
                    columns={[
                        { key: 'user', header: 'Vekâlet Edilen', align: 'left', render: v => <PersonCell name={v.user.displayName} title={v.user.title ?? undefined} size="sm" /> },
                        { key: 'startDate', header: 'Tarih', sortable: true, render: v => <DateDisplay value={v.startDate} endDate={v.endDate} /> },
                        { key: 'workdays', header: 'İş Günü', sortable: true, render: v => v.workdays },
                    ]}
                />
            )}
            {yeni && (
                <IzinPenceresi
                    talep vekiller={izin.vekiller} onKapat={() => setYeni(false)}
                    kaydet={async talep => { await izinApi.talepEt(modul, talep); showToast('İzin talebiniz gönderildi.', 'success'); await yenile(); }}
                />
            )}
            <ConfirmModal isOpen={!!cekilen} onClose={() => setCekilen(null)} onConfirm={geriCek} title="İzin Talebini Geri Çek" message="İzin talebiniz geri çekilecek." confirmText="Geri Çek" type="danger" />
        </div>
    );
}
