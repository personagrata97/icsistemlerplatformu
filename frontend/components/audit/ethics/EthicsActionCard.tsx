import React from 'react';
import { LucideIcon } from 'lucide-react';
import Button from '@/components/ui/Button';

interface EthicsActionCardProps {
    title: string;
    description: string;
    icon: LucideIcon;
    buttonText: string;
    buttonIcon: LucideIcon;
    onClick: () => void;
    variant: 'green' | 'blue';
}

export const EthicsActionCard: React.FC<EthicsActionCardProps> = ({
    title,
    description,
    icon: Icon,
    buttonText,
    buttonIcon: ButtonIcon,
    onClick,
    variant
}) => {
    const theme = {
        green: {
            bgGradient: 'from-primary/5',
            iconBg: 'bg-primary/10',
            iconColor: 'text-primary',
            buttonBg: 'bg-primary hover:bg-primary-hover',
            buttonShadow: 'shadow-primary/20'
        },
        blue: {
            bgGradient: 'from-blue-500/5',
            iconBg: 'bg-blue-100',
            iconColor: 'text-blue-600',
            buttonBg: 'bg-blue-600 hover:bg-blue-700',
            buttonShadow: 'shadow-blue-100/50'
        }
    };

    const t = theme[variant];

    return (
        <div className="group relative bg-white rounded-2xl p-6 sm:p-7 shadow-sm border border-slate-200/80 transition-all hover:shadow-md hover:border-slate-300 flex flex-col h-full">
            <div className={`absolute inset-0 bg-gradient-to-br ${t.bgGradient} to-transparent rounded-2xl pointer-events-none`} />
            <div className="relative z-10 flex flex-col flex-1">
                <div className={`w-12 h-12 ${t.iconBg} ${t.iconColor} rounded-xl flex items-center justify-center mb-4 transition-transform group-hover:scale-105`}>
                    <Icon size={24} />
                </div>
                <h2 className="text-lg font-bold text-slate-900 mb-2">{title}</h2>
                <p className="text-sm text-slate-600 mb-6 leading-relaxed flex-1">
                    {description}
                </p>
                <Button
                    onClick={onClick}
                    variant="primary"
                    className={`w-full ${variant === 'blue' ? '!bg-blue-600 hover:!bg-blue-700' : ''}`}
                    size="md"
                    leftIcon={<ButtonIcon size={16} />}
                >
                    {buttonText}
                </Button>
            </div>
        </div>
    );
};
