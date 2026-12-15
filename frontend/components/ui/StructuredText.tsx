'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import Button from '@/components/ui/Button';

export interface StructuredTextProps {
    text?: string | null;
    emptyText?: string;
    className?: string;
    maxInitialItems?: number;
}

export function formatReadableCode(raw: string): { display: string; isCuid: boolean; raw: string } {
    const trimmed = String(raw || '').trim();
    if (/^c[a-z0-9]{20,30}$/i.test(trimmed)) {
        return {
            display: `#${trimmed.slice(-6).toUpperCase()}`,
            isCuid: true,
            raw: trimmed,
        };
    }
    return {
        display: trimmed,
        isCuid: false,
        raw: trimmed,
    };
}

interface ParsedNumberedItem {
    index: string;
    rawBody: string;
}

type Block =
    | { type: 'heading'; text: string }
    | { type: 'numbered'; items: ParsedNumberedItem[] }
    | { type: 'bullets'; items: string[] }
    | { type: 'paragraph'; text: string };

const VIOLATION_ENTRY_REGEX =
    /^([^\s(]+)\s*(?:\(([^()]*(?:\([^()]*\)[^()]*)*)\))?\s+[—–-]\s+(.+)$/;
const RULE_CODE_REGEX = /^([A-ZÇĞİÖŞÜ0-9]+(?:-[A-Z0-9]+)+):\s*(.+)$/;
const BULLET_LABEL_REGEX = /^([^:]{2,55}):\s+(.+)$/;
const INLINE_CUID_REGEX = /\b(c[a-z0-9]{20,30})\b/g;

function renderInlineText(text: string): React.ReactNode {
    const parts: React.ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    INLINE_CUID_REGEX.lastIndex = 0;

    while ((match = INLINE_CUID_REGEX.exec(text)) !== null) {
        if (match.index > lastIndex) {
            parts.push(text.slice(lastIndex, match.index));
        }
        const formatted = formatReadableCode(match[1]);
        parts.push(
            <span
                key={`${match.index}-${formatted.display}`}
                title={formatted.raw}
                className="inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold tabular-nums"
            >
                {formatted.display}
            </span>
        );
        lastIndex = match.index + match[0].length;
    }

    if (lastIndex === 0) return text;
    if (lastIndex < text.length) parts.push(text.slice(lastIndex));
    return parts;
}

function parseBlocks(rawText: string): Block[] {
    const lines = rawText.replace(/\r\n/g, '\n').split('\n');
    const blocks: Block[] = [];
    let i = 0;

    while (i < lines.length) {
        const trimmed = lines[i].trim();
        if (!trimmed) {
            i++;
            continue;
        }

        // Consecutive numbered items (e.g. "1. ...")
        const numMatch = trimmed.match(/^(\d+)\.\s+(.+)$/);
        if (numMatch) {
            const items: ParsedNumberedItem[] = [];
            while (i < lines.length) {
                const cur = lines[i].trim();
                const m = cur.match(/^(\d+)\.\s+(.+)$/);
                if (!m) break;
                items.push({ index: m[1], rawBody: m[2] });
                i++;
            }
            blocks.push({ type: 'numbered', items });
            continue;
        }

        // Consecutive bullet lines ("• ", "- ", "* ")
        const bulletMatch = trimmed.match(/^[•\-*]\s+(.+)$/);
        if (bulletMatch) {
            const items: string[] = [];
            while (i < lines.length) {
                const cur = lines[i].trim();
                const m = cur.match(/^[•\-*]\s+(.+)$/);
                if (!m) break;
                items.push(m[1]);
                i++;
            }
            blocks.push({ type: 'bullets', items });
            continue;
        }

        // Section heading ending with ":" (excluding rule lines like "TFS-KRL-01: ...")
        if (
            trimmed.endsWith(':') &&
            trimmed.length <= 120 &&
            !RULE_CODE_REGEX.test(trimmed)
        ) {
            blocks.push({ type: 'heading', text: trimmed });
            i++;
            continue;
        }

        // Merge consecutive plain lines into one clean paragraph
        const paraLines: string[] = [trimmed];
        i++;
        while (i < lines.length) {
            const nextTrimmed = lines[i].trim();
            if (
                !nextTrimmed ||
                /^(\d+)\.\s+/.test(nextTrimmed) ||
                /^[•\-*]\s+/.test(nextTrimmed) ||
                (nextTrimmed.endsWith(':') &&
                    nextTrimmed.length <= 120 &&
                    !RULE_CODE_REGEX.test(nextTrimmed))
            ) {
                break;
            }
            paraLines.push(nextTrimmed);
            i++;
        }
        blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
    }

    return blocks;
}

function renderViolationOrGenericItem(item: ParsedNumberedItem) {
    const match = item.rawBody.match(VIOLATION_ENTRY_REGEX);
    const looksLikeViolation =
        match &&
        (match[3].includes('|') ||
            /TFS-KRL-|KRL-/i.test(match[3]) ||
            RULE_CODE_REGEX.test(match[3].trim()));

    if (match && looksLikeViolation) {
        const [, refRaw, periodRaw, rulesRaw] = match;
        const formattedRef = formatReadableCode(refRaw);
        const concisePeriod = periodRaw
            ? (periodRaw.includes(':') ? periodRaw.split(':')[0].trim() : periodRaw.trim())
            : '';
        const rules = rulesRaw
            .split(/\s*\|\s*/)
            .map((r) => r.trim())
            .filter(Boolean);

        return (
            <div
                key={`${item.index}-${refRaw}`}
                className="rounded-lg border border-slate-200/80 bg-white p-3 space-y-2 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
            >
                <div className="flex flex-wrap items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-slate-800 text-white text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                        {item.index}
                    </span>
                    <span
                        title={formattedRef.raw}
                        className="bg-slate-100 text-slate-700 border border-slate-200 font-semibold text-[11px] px-2 py-0.5 rounded tabular-nums"
                    >
                        {formattedRef.display}
                    </span>
                    {concisePeriod && (
                        <span
                            title={periodRaw}
                            className="bg-blue-50/70 text-blue-700 border border-blue-200/70 text-[11px] font-medium px-2 py-0.5 rounded"
                        >
                            {concisePeriod}
                        </span>
                    )}
                </div>

                <div className="space-y-1.5 pl-7">
                    {rules.map((rule, rIdx) => {
                        const codeMatch = rule.match(RULE_CODE_REGEX);
                        if (codeMatch) {
                            return (
                                <div key={rIdx} className="flex items-start gap-2 text-xs text-slate-700 leading-relaxed">
                                    <span className="bg-rose-50 text-rose-700 border border-rose-200/80 text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 mt-0.5 tabular-nums">
                                        {codeMatch[1]}
                                    </span>
                                    <span className="break-words">{codeMatch[2]}</span>
                                </div>
                            );
                        }
                        return (
                            <div key={rIdx} className="text-xs text-slate-700 leading-relaxed break-words">
                                {renderInlineText(rule)}
                            </div>
                        );
                    })}
                </div>
            </div>
        );
    }

    return (
        <div
            key={`${item.index}-${item.rawBody.slice(0, 20)}`}
            className="flex items-start gap-2.5 text-sm text-slate-700 leading-relaxed"
        >
            <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                {item.index}
            </span>
            <div className="flex-1 min-w-0 break-words">{renderInlineText(item.rawBody)}</div>
        </div>
    );
}

function NumberedBlock({
    items,
    maxInitialItems,
}: {
    items: ParsedNumberedItem[];
    maxInitialItems: number;
}) {
    const [expanded, setExpanded] = useState(false);
    const hasOverflow = items.length > maxInitialItems;
    const visibleItems = expanded || !hasOverflow ? items : items.slice(0, maxInitialItems);
    const remainingCount = items.length - maxInitialItems;

    return (
        <div className="space-y-2">
            {visibleItems.map((item) => renderViolationOrGenericItem(item))}
            {hasOverflow && (
                <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setExpanded((prev) => !prev)}
                    leftIcon={expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    className="mt-1 text-primary border-primary/20 bg-primary/5 hover:bg-primary/10"
                >
                    {expanded ? 'Daha Az Göster' : `Tümünü Göster (+${remainingCount} kayıt daha)`}
                </Button>
            )}
        </div>
    );
}

export function StructuredText({
    text,
    emptyText,
    className = '',
    maxInitialItems = 5,
}: StructuredTextProps) {
    if (!text || !text.trim()) {
        return emptyText ? (
            <span className="text-slate-400 italic text-xs">{emptyText}</span>
        ) : null;
    }

    const blocks = parseBlocks(text);

    return (
        <div className={`space-y-3 ${className}`}>
            {blocks.map((block, idx) => {
                if (block.type === 'heading') {
                    return (
                        <div
                            key={idx}
                            className="text-xs font-bold text-slate-700 pt-2 first:pt-0 pb-1 border-b border-slate-200/70"
                        >
                            {block.text}
                        </div>
                    );
                }

                if (block.type === 'numbered') {
                    return (
                        <NumberedBlock
                            key={idx}
                            items={block.items}
                            maxInitialItems={maxInitialItems}
                        />
                    );
                }

                if (block.type === 'bullets') {
                    return (
                        <ul key={idx} className="space-y-1.5 pl-1">
                            {block.items.map((item, bIdx) => {
                                const labelMatch = item.match(BULLET_LABEL_REGEX);
                                return (
                                    <li key={bIdx} className="flex items-start gap-2 text-xs text-slate-700 leading-relaxed">
                                        <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0 mt-1.5" />
                                        <span className="break-words">
                                            {labelMatch ? (
                                                <>
                                                    <strong className="font-semibold text-slate-800">{labelMatch[1]}:</strong>{' '}
                                                    {renderInlineText(labelMatch[2])}
                                                </>
                                            ) : (
                                                renderInlineText(item)
                                            )}
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>
                    );
                }

                return (
                    <p key={idx} className="text-sm text-slate-700 leading-relaxed break-words">
                        {renderInlineText(block.text)}
                    </p>
                );
            })}
        </div>
    );
}

export default StructuredText;
