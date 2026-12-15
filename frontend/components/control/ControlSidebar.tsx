'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { checkRole, ROLES } from '@/lib/auth-constants';
import {
    LayoutDashboard,
    Target,
    Users,
    Layers,
    FileCheck,
    ShieldCheck,
    AlertOctagon,
    FileBarChart,
    BookOpen,
    Send,
    Shield,
    Building2,
    CheckSquare,
    UserCircle
} from 'lucide-react';

export default function ControlSidebar() {
    const pathname = usePathname();
    const { hasRole } = useAuth();

    const isControlStaff = checkRole(hasRole, ROLES.CONTROL_ALL);
    const isControlManager = checkRole(hasRole, ROLES.CONTROL_MANAGER);
    const isUnit = checkRole(hasRole, ROLES.UNIT);

    const isActive = (path: string) => pathname === path || (path !== '/control' && pathname.startsWith(`${path}/`) || pathname === path);

    return (
        <aside className="sidebar flex flex-col h-screen overflow-hidden bg-white border-r shadow-sm z-50">
            <div className="h-[64px] flex items-center justify-center bg-gray-50 border-b border-gray-200 shrink-0">
                <img src="/logo.png" alt="Logo" className="h-10 w-auto object-contain mix-blend-multiply transition-transform hover:scale-105" />
            </div>

            <div className="sidebar-content flex-1 overflow-y-auto overflow-x-hidden scrollbar-thin scrollbar-thumb-gray-200 scrollbar-track-transparent hover:scrollbar-thumb-gray-300">
                <ul className="nav-links space-y-2 px-2 py-2">
                    {/* 1. YÖNETİM & ANALİZ / BİRİM PORTALI (AuditSidebar ile birebir rol ayrımı) */}
                    {(isControlStaff || isUnit) && (
                        <li>
                            <div className="text-[11px] font-bold text-gray-400 mb-1.5 px-2">
                                {isUnit && !isControlStaff ? 'BİRİM PORTALI' : 'YÖNETİM & ANALİZ'}
                            </div>
                            <ul className="space-y-1">
                                <li className="nav-item">
                                    <Link
                                        href={isUnit && !isControlStaff ? '/control/unit' : '/control'}
                                        className={`nav-link ${(pathname === '/control/unit' || (pathname === '/control' && isControlStaff)) ? 'active' : ''}`}
                                    >
                                        <LayoutDashboard size={18} />
                                        <span>{isUnit && !isControlStaff ? 'Özet Görünüm' : 'Ana Panel'}</span>
                                    </Link>
                                </li>
                                <li className="nav-item">
                                    <Link href="/control/profile" className={`nav-link ${isActive('/control/profile') ? 'active' : ''}`}>
                                        <UserCircle size={18} />
                                        <span>Çalışma Alanım</span>
                                    </Link>
                                </li>
                                {isControlStaff && (isControlManager || hasRole('EXECUTIVE')) && (
                                    <li className="nav-item">
                                        <Link href="/control/executive" className={`nav-link ${isActive('/control/executive') ? 'active' : ''}`}>
                                            <Target size={18} />
                                            <span>Yönetici Paneli</span>
                                        </Link>
                                    </li>
                                )}
                                {isControlStaff && (
                                    <li className="nav-item">
                                        <Link href="/control/staff" className={`nav-link ${isActive('/control/staff') ? 'active' : ''}`}>
                                            <Users size={18} />
                                            <span>İç Kontrol Ekibi</span>
                                        </Link>
                                    </li>
                                )}
                            </ul>
                        </li>
                    )}

                    {/* BİRİM KULLANICISI EKRANLARI */}
                    {(!isControlStaff && isUnit) && (
                        <li className="pt-1.5 border-t border-gray-100">
                            <div className="text-[11px] font-bold text-gray-400 mb-1.5 px-2">Kontrol İşlemleri</div>
                            <ul className="space-y-1">
                                <li className="nav-item">
                                    <Link href="/control/unit/deficiencies" className={`nav-link ${isActive('/control/unit/deficiencies') ? 'active' : ''}`}>
                                        <CheckSquare size={18} />
                                        <span>Eksiklikler (Aksiyonlarım)</span>
                                    </Link>
                                </li>
                            </ul>
                        </li>
                    )}

                    {/* 2. KONTROL ÇERÇEVESİ & İZLEME */}
                    {isControlStaff && (
                        <>
                            <li className="pt-1.5 border-t border-gray-100">
                                <div className="text-[11px] font-bold text-gray-400 mb-1.5 px-2">Kontrol Çerçevesi</div>
                                <ul className="space-y-1">
                                    <li className="nav-item">
                                        <Link href="/control/inventory" className={`nav-link ${isActive('/control/inventory') ? 'active' : ''}`}>
                                            <Layers size={18} />
                                            <span>Süreç & Kontrol Envanteri</span>
                                        </Link>
                                    </li>
                                    <li className="nav-item">
                                        <Link href="/control/rcsa" className={`nav-link ${isActive('/control/rcsa') ? 'active' : ''}`}>
                                            <FileCheck size={18} />
                                            <span>Birim Öz Değerlendirmeleri</span>
                                        </Link>
                                    </li>
                                    <li className="nav-item">
                                        <Link href="/control/testing" className={`nav-link ${isActive('/control/testing') ? 'active' : ''}`}>
                                            <ShieldCheck size={18} />
                                            <span>Kontrol Testleri & Saha</span>
                                        </Link>
                                    </li>
                                </ul>
                            </li>

                            {/* 3. EKSİKLİK & RAPORLAMA */}
                            <li className="pt-1.5 border-t border-gray-100">
                                <div className="text-[11px] font-bold text-gray-400 mb-1.5 px-2">Eksiklik & Raporlama</div>
                                <ul className="space-y-1">
                                    <li className="nav-item">
                                        <Link href="/control/deficiencies" className={`nav-link ${isActive('/control/deficiencies') ? 'active' : ''}`}>
                                            <AlertOctagon size={18} />
                                            <span>Eksiklik Takibi</span>
                                        </Link>
                                    </li>
                                    <li className="nav-item">
                                        <Link href="/control/conciliation" className={`nav-link ${isActive('/control/conciliation') ? 'active' : ''}`}>
                                            <Send size={18} />
                                            <span>Mutabakat ve Tebliğ</span>
                                        </Link>
                                    </li>
                                    <li className="nav-item">
                                        <Link href="/control/reports" className={`nav-link ${isActive('/control/reports') ? 'active' : ''}`}>
                                            <FileBarChart size={18} />
                                            <span>Raporlar</span>
                                        </Link>
                                    </li>
                                </ul>
                            </li>

                            {/* 4. YETKİNLİK & EĞİTİM */}
                            <li className="pt-1.5 border-t border-gray-100">
                                <div className="text-[11px] font-bold text-gray-400 mb-1.5 px-2">Yetkinlik & Eğitim</div>
                                <ul className="space-y-1">
                                    <li className="nav-item">
                                        <Link href="/control/skills" className={`nav-link ${isActive('/control/skills') ? 'active' : ''}`}>
                                            <Shield size={18} />
                                            <span>Yetkinlik Matrisi & Kalite</span>
                                        </Link>
                                    </li>
                                    <li className="nav-item">
                                        <Link href="/control/training" className={`nav-link ${isActive('/control/training') ? 'active' : ''}`}>
                                            <BookOpen size={18} />
                                            <span>Eğitim Kataloğu & CPE</span>
                                        </Link>
                                    </li>
                                </ul>
                            </li>
                        </>
                    )}
                </ul>
            </div>
        </aside>
    );
}
