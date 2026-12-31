import { useState } from 'react';
import IzinAyrintisi from '@/components/shared/IzinAyrintisi';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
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
import { IZIN_YONETICISI, izinApi, izinBekliyor, izinGeriCekilir, type Izin, type IzinModulu } from '@/lib/izin-api';
import type { CalismaAlani } from '@/lib/profile-api';

export default function IzinSekmesi({ izin, kisi, modul, yenile }: { izin: CalismaAlani['izin']; kisi: string; modul: IzinModulu; yenile: () => Promise<void> }) {
    const { showToast } = useToast();
    const { yetkili } = useAuth();
    const [yeni, setYeni] = useState(false);
    const [secili, setSecili] = useState<Izin | null>(null);
    const [cekilen, setCekilen] = useState<Izin | null>(null);
    const vazgecme = !!cekilen && !izinBekliyor(cekilen.status);

    const geriCek = async () => {
        if (!cekilen) return;
        try {
            await izinApi.geriCek(cekilen.id);
            showToast(vazgecme ? 'İzniniz iptal edildi, yöneticinize bildirildi.' : 'İzin talebiniz geri çekildi.', 'success');
            setSecili(null);
            await yenile();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'İşlem tamamlanamadı.'), 'error');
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
                title="İzinlerim" icon={Calendar} data={izin.kayitlar} rowKey="id" paginated itemsPerPage={10} onRowClick={setSecili} emptyTitle="İzin kaydınız yok"
                rightElement={<Button size="sm" leftIcon={<Plus size={16} />} onClick={() => setYeni(true)}>İzin Talebi</Button>}
                columns={[
                    { key: 'type', header: 'İzin Türü', sortable: true, align: 'left', render: i => i.type },
                    { key: 'startDate', header: 'Tarih', sortable: true, render: i => <DateDisplay value={i.startDate} endDate={i.endDate} /> },
                    { key: 'workdays', header: 'İş Günü', sortable: true, render: i => i.workdays },
                    { key: 'proxyUser', header: 'Vekil', render: i => i.proxyUser?.displayName ?? '-' },
                    { key: 'status', header: 'Durum', sortable: true, render: i => <StatusBadge value={i.status} size="sm" /> },
                    { key: 'managerNote', header: 'Yönetici Notu', render: i => <TruncatedText text={i.managerNote ?? '-'} /> },
                    { key: 'actions', render: i => <TableActions items={[{ islem: 'incele', onClick: () => setSecili(i) }, { islem: 'geriCek', hidden: !izinGeriCekilir(i), onClick: () => setCekilen(i) }]} /> },
                ]}
            />
            {izin.vekaletler.length > 0 && (
                <DataTable
                    title="Vekâletlerim" icon={UserCheck} data={izin.vekaletler} rowKey="id"
                    columns={[
                        { key: 'user', header: 'Vekâlet Edilen', align: 'left', render: v => <PersonCell name={v.user.displayName} title={v.user.title ?? undefined} foto={v.user.photoUrl} size="sm" /> },
                        { key: 'startDate', header: 'Tarih', sortable: true, render: v => <DateDisplay value={v.startDate} endDate={v.endDate} /> },
                        { key: 'workdays', header: 'İş Günü', sortable: true, render: v => v.workdays },
                    ]}
                />
            )}
            {yeni && (
                <IzinPenceresi
                    talep={modul} vekiller={izin.vekiller} onKapat={() => setYeni(false)}
                    kaydet={async talep => { await izinApi.talepEt(modul, talep); showToast('İzin talebiniz gönderildi.', 'success'); await yenile(); }}
                />
            )}
            {secili && (
                <Modal
                    isOpen onClose={() => setSecili(null)} size="lg" title={izinBekliyor(secili.status) ? 'İzin Talebi' : 'İzin'}
                    footer={<ModalFooter onCancel={() => setSecili(null)} cancelText="Kapat">{izinGeriCekilir(secili) && <Button variant="danger" onClick={() => setCekilen(secili)}>{izinBekliyor(secili.status) ? 'Talebi Geri Çek' : 'İzni İptal Et'}</Button>}</ModalFooter>}
                >
                    <div className="space-y-4"><IzinAyrintisi izin={secili} sahibi={kisi} onaylayanlar={izin.onaylayanlar} /></div>
                </Modal>
            )}
            <ConfirmModal isOpen={!!cekilen} onClose={() => setCekilen(null)} onConfirm={geriCek} title={vazgecme ? 'İzni İptal Et' : 'İzin Talebini Geri Çek'} message={vazgecme ? 'Onaylanan izniniz iptal edilecek, yöneticinize ve vekilinize bildirilecek.' : 'İzin talebiniz geri çekilecek, yöneticinize bildirilecek.'} confirmText={vazgecme ? 'İzni İptal Et' : 'Geri Çek'} type="warning" />
        </div>
    );
}
