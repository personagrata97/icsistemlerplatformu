import { Prisma } from '@prisma/client';
import { yalnizBirimMi, yetkiKapsami, yetkiliMi } from '../auth/permission.util';
import { birimeAcikKosulu } from './finding-visibility';

const HICBIRI = { id: { in: [] as string[] } };

/** Kullanıcının görevli olduğu denetim: oluşturan, gözetim sorumlusu ya da ekip üyesi */
function gorevliOldugu(user: any): Prisma.AuditWhereInput[] {
    const id = String(user?.id || user?.userId || '');
    if (!id) return [HICBIRI];
    const adlar = [user.displayName, user.username].filter(Boolean);
    return [
        { creatorId: id },
        { supervisorId: id },
        { team: { contains: id } },
        { teamMembers: { some: { userId: id, aktif: true } } },
        ...(adlar.length ? [{ supervisorId: null, supervisor: { in: adlar } }] : []),
    ];
}

/** Kullanıcının görebileceği denetimler; liste, tek kayıt, dosya ve arama aynı koşulu kullanır. */
export function gorulebilirDenetim(user: any): Prisma.AuditWhereInput {
    if (yalnizBirimMi(user)) {
        if (!user.department) return HICBIRI;
        const bulgu = { department: user.department, isDeleted: false, isConfidential: false, ...birimeAcikKosulu() };
        return {
            isConfidential: false,
            status: { notIn: ['Taslak', 'İptal', 'Silindi'] },
            OR: [{ department: user.department }, { findings: { some: bulgu } }],
        };
    }
    const kapsam = yetkiKapsami(user, 'AUDIT:VIEW');
    if (!kapsam) return HICBIRI;

    const gorevli = gorevliOldugu(user);
    const kosullar: Prisma.AuditWhereInput[] = [];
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
        if (!user.department) return HICBIRI;
        return { isConfidential: false, department: user.department, ...birimeAcikKosulu() };
    }
    const kapsam = yetkiKapsami(user, 'AUDIT:VIEW');
    if (!kapsam) return HICBIRI;

    const gorevli: Prisma.FindingWhereInput[] = [
        { assignedUserId: user.id }, { submittedById: user.id }, { supervisorId: user.id }, { audit: { OR: gorevliOldugu(user) } },
    ];
    const kosullar: Prisma.FindingWhereInput[] = [];
    if (!yetkiliMi(user, 'AUDIT:CONFIDENTIAL_VIEW')) kosullar.push({ OR: [{ isConfidential: false, audit: { isConfidential: false } }, ...gorevli] });
    if (kapsam === 'OWN') kosullar.push({ OR: gorevli });
    if (kapsam === 'DEPARTMENT') {
        if (!user.department) return HICBIRI;
        kosullar.push({ OR: [...gorevli, { department: user.department }] });
    }
    return { AND: kosullar };
}
