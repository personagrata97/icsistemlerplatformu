import Badge from './Badge';
import PersonCell from './PersonCell';
import ProgressBar from './ProgressBar';
import Tooltip from './Tooltip';
import { ANLAM } from '@/lib/anlam';

interface CapacityCardProps {
    name: string;
    title?: string;
    activeCount: number;
    activeAssignments?: { title: string; role: string }[];
    maxCapacity?: number;
    onClick: () => void;
}

/** Kişinin süren görev sayısı ve kapasitesi */
export default function CapacityCard({ name, title, activeCount = 0, activeAssignments = [], maxCapacity = 4, onClick }: CapacityCardProps) {
    const oran = Math.min(Math.round((activeCount / maxCapacity) * 100), 100);
    const [durum, anlam] = activeCount >= maxCapacity ? ['Kapasitesi Dolu', 'danger'] as const : activeCount ? ['Görevde', 'info'] as const : ['Uygun', 'success'] as const;

    return (
        <button type="button" onClick={onClick} className={`flex h-full w-full flex-col text-left justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm outline-none transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary/40 ${ANLAM.info.halka}`}>
            <div className="flex items-start justify-between gap-2">
                <PersonCell name={name} title={title} />
                <Badge variant={anlam} size="sm">{durum}</Badge>
            </div>
            <div>
                <div className="mb-1.5 flex justify-between text-xs">
                    <Tooltip
                        position="top"
                        content={activeAssignments.length ? (
                            <ul className="space-y-1.5">
                                {activeAssignments.map((g, i) => <li key={i}><span className="block max-w-[220px] truncate">{g.title}</span><span className="text-2xs opacity-75">{g.role}</span></li>)}
                            </ul>
                        ) : 'Süren görevi yok'}
                    >
                        <span className="cursor-help font-medium text-slate-500">Süren görev: {activeCount}</span>
                    </Tooltip>
                    <span className="font-semibold tabular-nums text-slate-700">%{oran}</span>
                </div>
                <ProgressBar value={oran} anlam={anlam} showLabel={false} />
            </div>
        </button>
    );
}
