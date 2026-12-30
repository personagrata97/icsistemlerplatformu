import { Prisma } from '@prisma/client';
import { yalnizBirimMi, yetkiKapsami, yetkiliMi } from '../auth/permission.util';
import { KAPATAN_BEYAN } from './beyan';
import { EKIP_ROLU } from './denetim-ekibi';
import { birimeAcikKosulu } from './finding-visibility';

const HICBIRI = { id: { in: [] as string[] } };

/** Birim kullanıcısının adına yanıt verebileceği birimler */
const birimleri = (user: any): string[] => user.birimler ?? (user.department ? [user.department] : []);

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
    if (yalnizBirimMi(user)) {
        const department = { in: birimleri(user) };
        const bulgu = { department, isDeleted: false, isConfidential: false, ...birimeAcikKosulu() };
        return {
            isConfidential: false,
            status: { notIn: ['Taslak', 'İptal', 'Silindi'] },
            OR: [{ department }, { findings: { some: bulgu } }],
        };
    }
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
    if (yalnizBirimMi(user)) {
        return { isConfidential: false, department: { in: birimleri(user) }, ...birimeAcikKosulu() };
    }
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

/** Gerçekleşen ya da planlanan tarihi döneme değen denetimler; tarihi yoksa açılış günü esas alınır. */
export const doneminDenetimi = (bas: Date, son: Date) => ({
    OR: [
        { actualStartDate: { lte: son }, OR: [{ actualEndDate: null }, { actualEndDate: { gte: bas } }] },
        { actualStartDate: null, plannedStartDate: { lte: son }, plannedEndDate: { gte: bas } },
        { actualStartDate: null, plannedStartDate: null, created_at: { gte: bas, lte: son } },
    ],
});
