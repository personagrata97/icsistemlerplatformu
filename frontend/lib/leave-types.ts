// ============================================================
// MERKEZİ İZİN VE GEÇİCİ GÖREVLENDİRME TÜRLERİ
// ============================================================
// Personel yönetimi (LeaveModal), Çalışma Alanım (ProfileLeavesTab)
// ve Yönetici Onay ekranlarının tamamı bu tek kaynaktan beslenir.
// ============================================================

export const STAFF_LEAVE_TYPES = [
    'Yıllık İzin',
    'Geçici Görevlendirme (Birim / Şube / Kurul İçi)',
    'Mesleki Eğitim / Seminer Görevlendirmesi',
    'Sağlık Raporu (Hastalık)',
    'Mazeret İzni',
    'Doğum / Babalık İzni',
    'Evlilik İzni',
    'Ölüm İzni',
    'Ücretsiz İzin',
    'İdari İzin',
] as const;

export type StaffLeaveType = (typeof STAFF_LEAVE_TYPES)[number];

export const STAFF_LEAVE_TYPE_OPTIONS = STAFF_LEAVE_TYPES.map((type) => ({
    value: type,
    label: type,
}));

export const STAFF_LEAVE_STATUS_OPTIONS = [
    { value: 'Beklemede', label: 'Beklemede' },
    { value: 'Planlandı', label: 'Planlandı' },
    { value: 'Onaylandı', label: 'Onaylandı' },
    { value: 'İptal Edildi', label: 'İptal Edildi' },
];
