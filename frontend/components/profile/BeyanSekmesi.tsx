import { useState } from 'react';
import { Scale } from 'lucide-react';
import IndependenceExceptionModal, { type CatismaBildirimi } from '@/components/audit/modals/IndependenceExceptionModal';
import { useToast } from '@/components/Toast';
import Button from '@/components/ui/Button';
import Checkbox from '@/components/ui/Checkbox';
import DataTable from '@/components/ui/DataTable';
import DateDisplay from '@/components/ui/DateDisplay';
import KayitBaglantisi from '@/components/ui/KayitBaglantisi';
import SectionCard from '@/components/ui/SectionCard';
import StatusBadge from '@/components/ui/StatusBadge';
import TruncatedText from '@/components/ui/TruncatedText';
import { getUserErrorMessage } from '@/lib/error-utils';
import { profileApi, type Beyanim } from '@/lib/profile-api';

/** Yıllık beyan burada, denetime özel beyan denetimin kendi ekranında verilir. */
export default function BeyanSekmesi({ beyanlar, yenile }: { beyanlar: Beyanim[]; yenile: () => Promise<void> }) {
    const { showToast } = useToast();
    const [kabul, setKabul] = useState(false);
    const [mesgul, setMesgul] = useState(false);
    const [catisma, setCatisma] = useState(false);
    const yil = new Date().getFullYear();
    const verilen = beyanlar.find(b => b.year === yil && !b.audit);

    const gonder = async (bildirim?: CatismaBildirimi) => {
        setMesgul(true);
        try {
            if (verilen && bildirim) await profileApi.degisiklikBildir(verilen.id, bildirim);
            else await profileApi.beyanVer({ declarationType: 'Yıllık', year: yil, hasConflict: !!bildirim, ...bildirim });
            showToast(bildirim ? 'Çıkar çatışması bildiriminiz incelemeye gönderildi.' : 'Beyanınız kaydedildi.', 'success');
            setCatisma(false);
            await yenile();
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Beyan kaydedilemedi.'), 'error');
        } finally {
            setMesgul(false);
        }
    };

    return (
        <div className="space-y-6">
            {!verilen && (
                <SectionCard title={`${yil} Yılı Bağımsızlık Beyanı`} icon={<Scale />}>
                    <div className="space-y-4">
                        <Checkbox
                            checked={kabul} onChange={setKabul} className="w-full items-start"
                            label={<span className="block text-sm text-slate-700">Görev alanımdaki birimlerle ya da çalışanlarıyla mali ilişkim, akrabalığım veya tarafsızlığımı etkileyecek bir geçmiş görevim olmadığını; durum değişirse hemen bildireceğimi beyan ederim.</span>}
                        />
                        <div className="flex flex-wrap justify-end gap-2">
                            <Button variant="secondary" size="sm" disabled={mesgul} onClick={() => setCatisma(true)}>Çıkar Çatışması Bildir</Button>
                            <Button size="sm" disabled={!kabul} isLoading={mesgul && !catisma} onClick={() => gonder()}>Beyan Ver</Button>
                        </div>
                    </div>
                </SectionCard>
            )}
            <DataTable
                title="Beyanlarım" icon={Scale} data={beyanlar} rowKey="id" paginated itemsPerPage={10} emptyTitle="Verdiğiniz beyan yok"
                rightElement={verilen && <Button variant="secondary" size="sm" disabled={mesgul} onClick={() => setCatisma(true)}>Değişiklik Bildir</Button>}
                columns={[
                    { key: 'year', header: 'Yıl', sortable: true, render: b => b.year ?? '-' },
                    { key: 'audit', header: 'Kapsam', align: 'left', render: b => (b.audit ? <div className="min-w-[250px]"><KayitBaglantisi href={`/audit/audits/${b.audit.id}`} kod={b.audit.auditCode ?? undefined} ad={b.audit.title} /></div> : 'Bütün denetimler') },
                    { key: 'hasConflict', header: 'Çıkar Çatışması', sortable: true, render: b => (b.hasConflict ? 'Var' : 'Yok') },
                    ...(beyanlar.some(b => b.conflictDetails) ? [{ key: 'conflictDetails', header: 'Açıklama', align: 'left' as const, render: (b: Beyanim) => <TruncatedText text={b.conflictDetails || '-'} /> }] : []),
                    { key: 'declaredAt', header: 'Beyan Tarihi', sortable: true, render: b => <DateDisplay value={b.declaredAt} format="datetime" /> },
                    { key: 'status', header: 'Durum', sortable: true, render: b => <StatusBadge value={b.status} size="sm" /> },
                    ...(beyanlar.some(b => b.reviewNotes) ? [{ key: 'reviewNotes', header: 'Yönetici Notu', align: 'left' as const, render: (b: Beyanim) => <TruncatedText text={b.reviewNotes || '-'} /> }] : []),
                ]}
            />
            {catisma && (
                <IndependenceExceptionModal
                    bekliyor={mesgul} onClose={() => setCatisma(false)} onSubmit={gonder}
                    sonuc="İnceleme olumlu sonuçlanana kadar denetim kayıtlarını göremezsiniz."
                />
            )}
        </div>
    );
}
