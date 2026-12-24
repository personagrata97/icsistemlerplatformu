import { useMemo } from 'react';

export function useExecutiveCalculations(stats: any) {
    return useMemo(() => {
        // İzinler ve beyanlar
        const pendingLeaves: any[] = [];
        const activeLeaves: any[] = [];
        const upcomingLeaves: any[] = [];
        const pendingDeclarations: any[] = [];
        const now = new Date();
        
        if (stats?.staffs) {
            stats.staffs.forEach((staff: any) => {
                const name = staff.displayName || staff.user?.displayName || staff.firstName || 'Personel';
                if (staff.leaves) {
                    staff.leaves.forEach((leave: any) => {
                        if (leave.status === 'İptal Edildi') return;
                        const sDate = new Date(leave.startDate);
                        const eDate = new Date(leave.endDate);
                        if (['Planlandı', 'Beklemede'].includes(leave.status)) {
                            pendingLeaves.push({
                                ...leave,
                                name,
                                staffId: staff.id,
                                staffTitle: staff.title || '',
                                staffDepartment: staff.department || '',
                                staffRegisterNumber: staff.registerNumber || '',
                                staffEmail: staff.email || '',
                            });
                        }
                        if (now >= sDate && now <= eDate) activeLeaves.push({ ...leave, name, type: leave.type, eDate, status: leave.status });
                        else if (sDate > now && (sDate.getTime() - now.getTime()) < 30 * 24 * 60 * 60 * 1000) upcomingLeaves.push({ ...leave, name, type: leave.type, sDate, eDate, status: leave.status });
                    });
                }
                if (staff.declarations) {
                    staff.declarations.forEach((decl: any) => {
                        if (['Bekliyor', 'İnceleme Bekliyor'].includes(decl.status)) {
                            pendingDeclarations.push({
                                ...decl,
                                name,
                                staffId: staff.id,
                                staffTitle: staff.title || '',
                                staffDepartment: staff.department || '',
                            });
                        }
                    });
                }
            });
        }

        return {
            pendingLeaves,
            activeLeaves,
            upcomingLeaves,
            pendingDeclarations
        };
    }, [stats]);
}
