import { ENTITY_CONFIG, type EntityType } from '@/lib/entity-config';

interface EntityIconProps {
    type: EntityType;
    size?: number;
    className?: string;
    /** `pill`: kutu içinde, `text-only`: yalnız simge */
    variant?: 'pill' | 'text-only';
}

export default function EntityIcon({ type, size = 18, className = '', variant = 'pill' }: EntityIconProps) {
    const Simge = ENTITY_CONFIG[type]?.icon;
    if (!Simge) return null;
    if (variant === 'text-only') return <Simge className={`text-primary ${className}`} size={size} />;
    return <div className={`p-2 rounded-lg bg-primary/10 text-primary ${className}`}><Simge size={size} /></div>;
}
