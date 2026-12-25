import Alert from '@/components/ui/Alert';
import KayitBaglantisi from '@/components/ui/KayitBaglantisi';
import type { Bekleyen } from '@/lib/erisim-api';
import { formatDateTime } from '@/lib/format-utils';

/** Kullanıcı ve rol sayfasında, onay bekleyen değişikliği gösterir. */
export default function BekleyenTalep({ bekleyen }: { bekleyen: Bekleyen[] }) {
    return <>{bekleyen.map(b => <Alert key={b.id} size="sm" variant="warning" title={`Onay bekleyen değişiklik: ${b.ad.toLocaleLowerCase('tr-TR')}`} description={`${formatDateTime(b.created_at)} tarihinde istendi.`} action={<KayitBaglantisi href={`/settings/access-requests/${b.id}`} ad="Talebi aç" />} />)}</>;
}
