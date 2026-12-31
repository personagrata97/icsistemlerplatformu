import { Prisma } from '@prisma/client';
import { yetkiKapsami, yetkiliMi } from '../auth/permission.util';
import { gunAnahtari } from '../common/is-gunu';
import { bugunYaz } from '../common/tarih';
import { ozellikliler } from '../common/listeler/listeler';
import { KAPATAN_BEYAN } from './beyan';
import { EKIP_ROLU } from './denetim-ekibi';
import { DENETIM } from './denetim-durumu';
import { YAZI_DURUMU } from './dto/iletisim.dto';
import { BELGE_TALEBI } from './yazisma/belge-talebi';
import { EKIBE_GIDEN_YAZILAR } from './yazi-metni';
import { birimeAcikKosulu } from './finding-visibility';

const HICBIRI = { id: { in: [] as string[] } };

/** Çıkar çatışması bildirilen denetim ve birim, karar olumlu sonuçlanana kadar o kişiye hiçbir ekrandan görünmez. */
const catismasiz = (user: any): Prisma.AuditWhereInput => ({
    declarations: { none: { userId: String(user?.id || ''), status: { in: KAPATAN_BEYAN } } },
    ...(user?.kapaliBirimler?.length && { OR: [{ department: null }, { department: { notIn: user.kapaliBirimler } }] }),
});

/** Kullanıcının görevli olduğu denetim: oluşturan, gözetim sorumlusu ya da ekip üyesi */
function gorevliOldugu(user: any): Prisma.AuditWhereInput[] {
    const id = String(user?.id || user?.userId || '');
    if (!id) return [HICBIRI];
    return [
        { creatorId: id },
        { supervisorId: id },
        { teamMembers: { some: { userId: id, aktif: true } } },
    ];
}

/** Kullanıcının gözetim sorumlusu olarak atandığı denetimler. Gözetim denetim bazında verilir; Müfettiş rolündeki kişi de atanabilir. */
export function gozetimindeki(user: any): Prisma.AuditWhereInput {
    const id = String(user?.id || user?.userId || '');
    return id ? { OR: [{ supervisorId: id }, { teamMembers: { some: { userId: id, aktif: true, rol: EKIP_ROLU.GOZETIM } } }] } : HICBIRI;
}

/** Kullanıcının görebileceği denetimler; liste, tek kayıt, dosya ve arama aynı koşulu kullanır. */
export function gorulebilirDenetim(user: any): Prisma.AuditWhereInput {
    const kapsam = yetkiKapsami(user, 'AUDIT:VIEW');
    if (!kapsam) return HICBIRI;

    const gorevli = gorevliOldugu(user);
    const kosullar: Prisma.AuditWhereInput[] = [catismasiz(user)];
    if (!yetkiliMi(user, 'AUDIT:CONFIDENTIAL_VIEW')) kosullar.push({ OR: [{ isConfidential: false }, ...gorevli] });
    if (kapsam === 'OWN') kosullar.push({ OR: [...gorevli, { findings: { some: { assignedUserId: user.id } } }] });
    if (kapsam === 'DEPARTMENT') {
        if (!user.department) return HICBIRI;
        kosullar.push({ OR: [...gorevli, { department: user.department }, { findings: { some: { department: user.department } } }] });
    }
    return { AND: kosullar };
}

/** Kullanıcının görebileceği bulgular */
export function gorulebilirBulgu(user: any): Prisma.FindingWhereInput {
    const kapsam = yetkiKapsami(user, 'AUDIT:VIEW');
    if (!kapsam) return HICBIRI;

    const gorevli: Prisma.FindingWhereInput[] = [
        { assignedUserId: user.id }, { submittedById: user.id }, { supervisorId: user.id }, { audit: { OR: gorevliOldugu(user) } },
    ];
    const kosullar: Prisma.FindingWhereInput[] = [{ audit: catismasiz(user) }, ...(user?.kapaliBirimler?.length ? [{ OR: [{ department: null }, { department: { notIn: user.kapaliBirimler } }] }] : [])];
    if (!yetkiliMi(user, 'AUDIT:CONFIDENTIAL_VIEW')) kosullar.push({ OR: [{ isConfidential: false, audit: { isConfidential: false } }, ...gorevli] });
    if (kapsam === 'OWN') kosullar.push({ OR: gorevli });
    if (kapsam === 'DEPARTMENT') {
        if (!user.department) return HICBIRI;
        kosullar.push({ OR: [...gorevli, { department: user.department }] });
    }
    return { AND: kosullar };
}

/** Birime tebliğ edilmiş, gizli olmayan bulgular */
export const biriminBulgulari = (birimler: string[]): Prisma.FindingWhereInput => ({ isDeleted: false, isConfidential: false, department: { in: birimler }, ...birimeAcikKosulu() });

/** Birimden istenen belgeler. Geri çekilen talep, birimin denetimden haberdar edildiği anlamına gelmez. */
export const biriminTalepleri = (birimler: string[]): Prisma.BelgeTalebiWhereInput => ({ birim: { in: birimler }, yalnizKisi: false, durum: { not: BELGE_TALEBI.GERI_CEKILDI } });

/**
 * Birimin görebileceği denetimler. Birim, habersiz yapılacak bir denetimi önceden öğrenmesin diye denetim ancak birime
 * yazı, toplantı daveti, belge talebi ya da bulgu gittikten sonra veya denetim tamamlanınca görünür.
 * Soruşturma ve inceleme yalnızca birime tebliğ edilmiş bulgusu varsa görünür.
 */
export const biriminDenetimleri = (birimler: string[]): Prisma.AuditWhereInput => {
    const department = { in: birimler };
    return {
        isDeleted: false, isConfidential: false, status: { notIn: [DENETIM.TASLAK, DENETIM.IPTAL, DENETIM.SILME_ONAYINDA, DENETIM.SILINDI] },
        OR: [
            { findings: { some: biriminBulgulari(birimler) } },
            {
                type: { notIn: ozellikliler('DENETIM_TURU', 'SORUSTURMA') },
                OR: [
                    { belgeTalepleri: { some: biriminTalepleri(birimler) } },
                    { department, OR: [{ status: DENETIM.TAMAMLANDI }, { communications: { some: { status: YAZI_DURUMU.GONDERILDI, type: { notIn: EKIBE_GIDEN_YAZILAR } } } }, { meetings: { some: { type: { not: 'INTERIM' }, davetTarihi: { not: null } } } }] },
                ],
            },
        ],
    };
};
/** Denetimin birime gösterilen durumu. Raporun Teftiş Kurulu içindeki aşamaları birime yazılmaz. */
export const birimeGorunenDurum = (status: string) => (status === DENETIM.PLANLANDI || status === DENETIM.TAMAMLANDI ? status : DENETIM.SAHADA);

/** Gerçekleşen ya da planlanan tarihi döneme değen denetimler; tarihi yoksa açılış günü esas alınır. */
export const doneminDenetimi = (bas: Date, son: Date) => ({
    OR: [
        { actualStartDate: { lte: son }, OR: [{ actualEndDate: null }, { actualEndDate: { gte: bas } }] },
        { actualStartDate: null, plannedStartDate: { lte: son }, plannedEndDate: { gte: bas } },
        { actualStartDate: null, plannedStartDate: null, created_at: { gte: bas, lte: son } },
    ],
});

interface DenetimTarihleri { plannedStartDate: Date | null; plannedEndDate: Date | null; actualStartDate: Date | null; actualEndDate: Date | null }
/**
 * Ekibin denetimde çalıştığı günler. Başlayan denetimde gerçek başlangıç, bitende gerçek bitiş esas alınır.
 * Süren denetim planlanan bitişine kadar, o gün geçtiyse bugüne kadar sürer.
 */
export function gorevTarihleri(d: DenetimTarihleri, bugun = bugunYaz()): { ilk: string; son: string } {
    const ilk = gunAnahtari((d.actualStartDate ?? d.plannedStartDate)!);
    const planlanan = d.plannedEndDate ? gunAnahtari(d.plannedEndDate) : ilk;
    const son = d.actualEndDate ? gunAnahtari(d.actualEndDate) : d.actualStartDate && planlanan < bugun ? bugun : planlanan;
    return { ilk, son: son < ilk ? ilk : son };
}
/** Ekibi verilen günlerde meşgul eden denetimler; `gorevTarihleri` ile aynı kural */
export const gorevDonemi = (bas: Date, son: Date, bugun = bugunYaz()) => ({
    OR: [
        { actualStartDate: { lte: new Date(son.getTime() + 86_400_000 - 1) }, actualEndDate: { gte: bas } },
        { actualStartDate: { lte: new Date(son.getTime() + 86_400_000 - 1) }, actualEndDate: null, ...(gunAnahtari(bas) > bugun && { plannedEndDate: { gte: bas } }) },
        { actualStartDate: null, plannedStartDate: { lte: son }, plannedEndDate: { gte: bas } },
    ],
});
