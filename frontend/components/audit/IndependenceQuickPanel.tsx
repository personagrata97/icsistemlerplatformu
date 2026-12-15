'use client';

import React, { useState, useEffect } from 'react';
import { Scale, CheckCircle, ShieldCheck } from 'lucide-react';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Checkbox from '@/components/ui/Checkbox';
import IndependenceExceptionModal from './modals/IndependenceExceptionModal';
import { auditApi } from '@/lib/audit-api';
import { useToast } from '@/components/Toast';
import { getUserErrorMessage } from '@/lib/error-utils';

interface IndependenceQuickPanelProps {
    auditId: string;
    userId?: string;
    isDeclared?: boolean;
    onDeclared: () => void;
}

export function IndependenceQuickPanel({ auditId, isDeclared: isDeclaredProp = false, onDeclared }: IndependenceQuickPanelProps) {
    const { showToast } = useToast();
    const [isAgreed, setIsAgreed] = useState(false);
    const [loading, setLoading] = useState(false);
    const [isDeclared, setIsDeclared] = useState(isDeclaredProp);
    const [isExceptionModalOpen, setIsExceptionModalOpen] = useState(false);

    useEffect(() => {
        setIsDeclared(isDeclaredProp);
    }, [isDeclaredProp]);

    const handleQuickDeclare = async () => {
        if (!isAgreed) return;

        setLoading(true);
        try {
            await auditApi.createIndependenceDeclaration({
                auditId,
                hasConflict: false,
                conflictDetails: '',
                declarationText: 'Mesleki etik kurallara ve bağımsızlık ilkelerine uygun olduğumu beyan ederim. Bu denetim süreci boyunca tarafsızlığımı koruyacağımı taahhüt ederim.'
            });
            setIsDeclared(true);
            showToast('Bağımsızlık beyanınız kaydedildi.', 'success');
            onDeclared();
        } catch (error: any) {
            console.error('Bağımsızlık beyan hatası:', error);
            showToast(getUserErrorMessage(error, 'Bağımsızlık beyanı kaydedilemedi.'), 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleExceptionSubmit = async (reason: string) => {
        setLoading(true);
        try {
            await auditApi.createIndependenceDeclaration({
                auditId,
                hasConflict: true,
                conflictDetails: reason,
                declarationText: 'İstisna bildirimi: ' + reason
            });
            setIsDeclared(true);
            setIsExceptionModalOpen(false);
            showToast('Bağımsızlık istisna bildiriminiz kaydedildi ve yönetici incelemesine iletildi.', 'warning');
            onDeclared();
        } catch (error: any) {
            console.error('İstisna beyan hatası:', error);
            showToast(getUserErrorMessage(error, 'İstisna beyanı kaydedilemedi.'), 'error');
        } finally {
            setLoading(false);
        }
    };

    if (isDeclared) {
        return (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 mb-6 flex items-center gap-3 text-emerald-800">
                <ShieldCheck className="text-emerald-600 shrink-0" size={24} />
                <div className="text-xs">
                    <span className="font-bold text-emerald-900 block text-sm">Bağımsızlık Beyanı Tamamlandı</span>
                    Bu denetim görevi için mesleki bağımsızlık beyanınız elektronik olarak imzalanıp kayda alınmıştır.
                </div>
            </div>
        );
    }

    return (
        <div className="bg-gradient-to-br from-blue-50 to-indigo-50/80 border border-blue-200 rounded-2xl p-5 mb-6 shadow-sm ring-1 ring-blue-500/10 overflow-hidden w-full">
            <div className="space-y-4 min-w-0">
                <div className="flex items-start gap-3.5 min-w-0">
                    <div className="bg-blue-600 p-2.5 rounded-xl shadow-blue-200 shadow-md text-white shrink-0">
                        <Scale size={20} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                            <h3 className="text-[15px] font-bold text-blue-950 leading-snug">Bağımsızlık Beyanı</h3>
                            <Badge variant="info" size="sm">Gerekli</Badge>
                        </div>
                        <p className="text-blue-900 text-xs leading-relaxed opacity-90 break-words">
                            Görev aldığınız bu denetim sürecine başlamadan önce, şirket içi mesleki etik kurallar ve ilgili yönetmelikler gereği, bağımsızlığınızı veya tarafsızlığınızı etkileyebilecek herhangi bir çıkar çatışması olmadığını beyan etmeniz gerekmektedir.
                        </p>
                        <p className="text-blue-800/80 text-[11px] mt-1.5 italic leading-relaxed break-words">
                            * Bu beyan, yalnızca denetim ekibinde görevli müfettişler tarafından sistem üzerinden elektronik olarak verilir. Teftiş Kurulu Müdürü veya yalnızca yönetici rolünde olup doğrudan saha görevinde bulunmayan kişilerin beyan vermesi zorunlu değildir.
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-800 bg-white/80 px-2.5 py-1.5 rounded-lg border border-blue-100 shadow-2xs">
                        <ShieldCheck size={14} className="text-blue-600 shrink-0" />
                        <span>Çıkar Çatışması Yok</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-800 bg-white/80 px-2.5 py-1.5 rounded-lg border border-blue-100 shadow-2xs">
                        <ShieldCheck size={14} className="text-blue-600 shrink-0" />
                        <span>Akrabalık / Bağ Yok</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-800 bg-white/80 px-2.5 py-1.5 rounded-lg border border-blue-100 shadow-2xs">
                        <ShieldCheck size={14} className="text-blue-600 shrink-0" />
                        <span>Eski Görev İlişkisi Yok</span>
                    </div>
                </div>

                <div className="pt-3.5 border-t border-blue-200/60 space-y-3.5 min-w-0">
                    <Checkbox
                        id="independence-agree"
                        checked={isAgreed}
                        onChange={(checked) => setIsAgreed(checked)}
                        className="w-full items-start"
                        label={
                            <span className="text-xs font-semibold text-blue-950 leading-relaxed block pl-1 break-words">
                                Mesleki etik kurallara ve bağımsızlık ilkelerine uygun olduğumu beyan ederim. Bu denetim süreci boyunca tarafsızlığımı koruyacağımı taahhüt ederim.
                            </span>
                        }
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2.5 w-full bg-blue-100/40 p-3 rounded-xl border border-blue-200/60">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setIsExceptionModalOpen(true)}
                            className="text-xs font-bold text-amber-800 hover:text-amber-900 hover:bg-amber-100/60"
                        >
                            İstisna Bildir (Risk Var)
                        </Button>
                        <Button
                            type="button"
                            onClick={handleQuickDeclare}
                            disabled={loading || !isAgreed}
                            isLoading={loading}
                            size="sm"
                            variant={isAgreed ? 'primary' : 'secondary'}
                            className="px-4 text-xs font-bold max-w-full"
                            rightIcon={<CheckCircle size={15} />}
                        >
                            {loading ? 'Kaydediliyor...' : 'Bağımsızlığı Beyan Et ve Başla'}
                        </Button>
                    </div>
                </div>
            </div>

            <IndependenceExceptionModal 
                isOpen={isExceptionModalOpen} 
                onClose={() => setIsExceptionModalOpen(false)} 
                onSubmit={handleExceptionSubmit} 
            />
        </div>
    );
}

export default IndependenceQuickPanel;
