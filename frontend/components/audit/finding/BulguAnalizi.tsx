'use client';

import React, { useEffect, useState } from 'react';
import { BookOpen, Lightbulb } from 'lucide-react';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import Modal from '@/components/ui/Modal';
import ModalFooter from '@/components/ui/ModalFooter';
import { useToast } from '@/components/Toast';
import { auditApi, type Finding } from '@/lib/audit-api';
import { getRiskBadgeClass } from '@/lib/audit-utils';
import { getUserErrorMessage } from '@/lib/error-utils';

interface BulguAnaliziSonucu {
    riskLevel: 'Kritik' | 'Yüksek' | 'Orta' | 'Düşük';
    riskReason: string;
    suggestedCriteria: { text: string; source: string; category: string }[];
    titleSuggestion?: string;
    contentSuggestions?: string[];
}

interface Props {
    bulgu: Finding;
    denetimTuru?: string;
    onClose: () => void;
    /** Verilmezse öneriler yalnızca okunur */
    onUygula?: (oneri: { title: string; riskLevel: string }) => void;
}

export default function BulguAnalizi({ bulgu, denetimTuru, onClose, onUygula }: Props) {
    const { showToast } = useToast();
    const [analiz, setAnaliz] = useState<BulguAnaliziSonucu | null>(null);

    useEffect(() => {
        let gecerli = true;
        auditApi.analyzeFinding({
            findingTitle: bulgu.title, findingContent: bulgu.description || '', auditType: denetimTuru || 'Genel Denetim', department: bulgu.department,
        }).then(sonuc => { if (gecerli) setAnaliz(sonuc); }).catch(e => {
            if (!gecerli) return;
            showToast(getUserErrorMessage(e, 'Mevzuat ve risk analizi tamamlanamadı.'), 'error');
            onClose();
        });
        return () => { gecerli = false; };
        // Pencere her açılışta bir kez analiz ister
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [bulgu.id]);

    return (
            <Modal
                isOpen
                onClose={onClose}
                title="Mevzuat ve Risk Analizi"
                size="xl"
                footer={
                    <ModalFooter
                        onCancel={onClose} cancelText="Kapat" submitText={analiz && onUygula ? 'Önerileri Forma Aktar' : undefined}
                        onSubmit={() => analiz && onUygula?.({ title: analiz.titleSuggestion || bulgu.title, riskLevel: analiz.riskLevel || bulgu.riskLevel })}
                    />
                }
            >
                <div>
                    {!analiz ? (
                        <div className="flex flex-col items-center justify-center py-12 text-center">
                            <LoadingSpinner size="lg" className="mb-4" />
                            <h4 className="text-lg font-semibold text-gray-700">Bulgu Analiz Ediliyor...</h4>
                            <p className="text-gray-500 mt-2">İç mevzuat ve benzer bulgular taranıyor...</p>
                        </div>
                    ) : analiz ? (
                        <div className="space-y-6">
                            {/* Risk Assessment */}
                            <div className="flex gap-4 items-start bg-purple-50 p-4 rounded-xl border border-purple-100">
                                <div className={`px-4 py-2 rounded-lg font-bold shadow-sm flex-shrink-0 ${getRiskBadgeClass(analiz.riskLevel)}`}>
                                    {analiz.riskLevel} Risk
                                </div>
                                <div>
                                    <h4 className="font-semibold text-purple-900 mb-1">Risk Değerlendirmesi</h4>
                                    <p className="text-purple-800 text-sm leading-relaxed">{analiz.riskReason}</p>
                                </div>
                            </div>

                            {/* Related Criteria/Legislation */}
                            {analiz.suggestedCriteria && analiz.suggestedCriteria.length > 0 && (
                                <div>
                                    <h4 className="font-semibold flex items-center gap-2 mb-3 text-gray-800">
                                        <BookOpen size={18} className="text-blue-600" /> İlgili Mevzuat ve Kriterler
                                    </h4>
                                    <div className="space-y-3">
                                        {analiz.suggestedCriteria.map((criteria, i) => (
                                            <div key={i} className="bg-white border rounded-lg p-3 shadow-sm hover:shadow-md transition-shadow">
                                                <p className="text-sm text-gray-800">{criteria.text}</p>
                                                <div className="flex gap-2 mt-2">
                                                    <span className="text-xs bg-gray-100 px-2 py-0.5 rounded text-gray-600 font-medium">{criteria.source}</span>
                                                    <span className="text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded border border-blue-100">{criteria.category}</span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Suggestions */}
                            {(analiz.titleSuggestion || (analiz.contentSuggestions && analiz.contentSuggestions.length > 0)) && (
                                <div>
                                    <h4 className="font-semibold flex items-center gap-2 mb-3 text-gray-800">
                                        <Lightbulb size={18} className="text-amber-500" /> İyileştirme Önerileri
                                    </h4>
                                    <div className="space-y-3">
                                        {analiz.titleSuggestion && analiz.titleSuggestion !== bulgu.title && (
                                            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                                                <span className="text-xs font-bold text-amber-600 mb-1 block">Başlık Önerisi</span>
                                                <p className="text-sm font-medium">{analiz.titleSuggestion}</p>
                                            </div>
                                        )}
                                        {analiz.contentSuggestions?.map((sugg, i) => (
                                            <div key={i} className="flex gap-3 items-start">
                                                <div className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-2 flex-shrink-0" />
                                                <p className="text-sm text-gray-700">{sugg}</p>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    ) : null}
                </div>
            </Modal>
    );
}
