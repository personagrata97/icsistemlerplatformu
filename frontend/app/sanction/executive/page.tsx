'use client';

import { Users } from 'lucide-react';
import PanelListesi from '@/components/panel/PanelListesi';
import YoneticiPaneli from '@/components/panel/YoneticiPaneli';
import KalanSure from '@/components/shared/KalanSure';
import ActionLink from '@/components/ui/ActionLink';
import Alert from '@/components/ui/Alert';
import DataTable, { type Column } from '@/components/ui/DataTable';
import PersonCell from '@/components/ui/PersonCell';
import { formatDate } from '@/lib/format-utils';
import { panelApi, type UyumYoneticiPaneli } from '@/lib/panel';

type Kisi = UyumYoneticiPaneli['ekip'][number];

export default function UyumYoneticiPaneliSayfasi() {
    return (
        <YoneticiPaneli
            modul="sanction" oku={panelApi.uyumYonetici}
            ust={({ vakalar, incelemeler, sahipsiz }) => (
                <>
                    {sahipsiz.vaka > 0 && <Alert variant="warning" title={`${sahipsiz.vaka} şüpheli işlemin sorumlusu yok`} action={<ActionLink href="/sanction/cases?sorumlu=YOK&sure=GECIKTI,YAKLASIYOR,NORMAL">Vakalara Git</ActionLink>} />}
                    {sahipsiz.inceleme > 0 && <Alert variant="warning" title={`${sahipsiz.inceleme} müşteri incelemesinin sorumlusu yok`} action={<ActionLink href="/sanction/reviews?sorumlu=YOK&durum=INCELEMEDE,ONAYDA">İncelemelere Git</ActionLink>} />}
                    <div className={`grid grid-cols-1 gap-6 ${vakalar ? 'lg:grid-cols-2' : ''}`}>
                        {vakalar && (
                            <PanelListesi
                                tur="tasks" baslik="Bildirim Süresi En Yakın Vakalar" yol="/sanction/cases?sure=GECIKTI,YAKLASIYOR,NORMAL" kayitlar={vakalar} bos="Süren vaka yok"
                                satir={v => ({ id: v.id, href: `/sanction/cases/${v.id}`, code: v.no, title: v.konu, subtitle: `${v.durum} · ${v.sorumlu ?? 'Sorumlusu yok'}`, rightContent: <span className="sm:text-right"><KalanSure sure={v.sure} /></span> })}
                            />
                        )}
                        <PanelListesi
                            tur="audits" baslik="En Uzun Süren Müşteri İncelemeleri" yol="/sanction/reviews?durum=INCELEMEDE,ONAYDA" kayitlar={incelemeler} bos="Süren inceleme yok"
                            satir={i => ({ id: i.id, href: `/sanction/reviews/${i.id}`, code: i.no, title: i.musteri, subtitle: `${formatDate(i.created_at)} · ${i.neden} · ${i.sorumlu ?? 'Sorumlusu yok'}`, status: i.durum })}
                        />
                    </div>
                </>
            )}
        >
            {panel => (
                <DataTable<Kisi>
                    title="Ekibin İş Yükü" icon={Users} data={panel.ekip} rowKey="id" paginated itemsPerPage={10} emptyTitle="Ekipte kimse yok" emptyDescription=""
                    columns={[
                        { key: 'displayName', header: 'Personel', align: 'left', sortable: true, render: k => <PersonCell name={k.displayName} title={k.title ?? undefined} foto={k.photoUrl} size="sm" /> },
                        ...(panel.vakalar ? [
                            { key: 'vaka', header: 'Süren Vaka', sortable: true, render: k => k.vaka },
                            { key: 'geciken', header: 'Bildirim Süresi Geçen', sortable: true, render: k => k.geciken },
                        ] as Column<Kisi>[] : []),
                        { key: 'inceleme', header: 'Müşteri İncelemesi', sortable: true, infoTooltip: 'Sonuçlanmamış incelemeler', render: k => k.inceleme },
                        { key: 'eslesme', header: `${panel.yil} Yılında İncelediği Eşleşme`, sortable: true, render: k => k.eslesme },
                        { key: 'egitimSaati', header: 'Eğitim Saati', sortable: true, infoTooltip: `${panel.yil} yılında tamamladığı eğitimler`, render: k => k.egitimSaati },
                    ]}
                />
            )}
        </YoneticiPaneli>
    );
}
