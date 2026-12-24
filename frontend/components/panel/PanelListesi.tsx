import DashboardListItem, { type DashboardListItemProps } from '@/components/ui/DashboardListItem';
import DashboardWidget, { type WidgetType } from '@/components/ui/DashboardWidget';
import EmptyState from '@/components/ui/EmptyState';

interface PanelListesiProps<T> {
    tur: WidgetType;
    baslik?: string;
    /** Tüm kayıtların bulunduğu sayfa */
    yol?: string;
    kayitlar: T[];
    satir: (kayit: T) => DashboardListItemProps & { id: string };
    bos: string;
    className?: string;
}

/** Panellerdeki kısa listeler: başlık, son kayıtlar ve tümüne giden bağlantı */
export default function PanelListesi<T>({ tur, baslik, yol, kayitlar, satir, bos, className }: PanelListesiProps<T>) {
    return (
        <DashboardWidget widgetType={tur} title={baslik} actionHref={yol} actionLabel={yol && 'Tümünü Gör'} className={className}>
            {kayitlar.length ? (
                <div className="space-y-2">{kayitlar.map(satir).map(({ id, ...s }) => <DashboardListItem key={id} {...s} />)}</div>
            ) : <EmptyState variant="minimal" title={bos} className="flex-1" />}
        </DashboardWidget>
    );
}
