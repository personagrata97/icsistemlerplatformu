import { useToast } from '@/components/Toast';
import { getUserErrorMessage } from '@/lib/error-utils';
import { exportRecordsToExcel } from '@/lib/export-utils';

/** Listeyi, ekrandaki arama ve süzgece uyan bütün kayıtlarıyla Excel'e aktarır. */
export default function useDisaAktar<T>(ad: string, oku: () => Promise<{ items: T[] }>, satir: (kayit: T) => Record<string, unknown>) {
    const { showToast } = useToast();
    return async () => {
        try {
            exportRecordsToExcel((await oku()).items.map(satir), ad);
        } catch (e) {
            showToast(getUserErrorMessage(e, 'Liste indirilemedi.'), 'error');
        }
    };
}
