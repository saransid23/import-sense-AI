import React from 'react';

/**
 * Render inline Markdown (**bold**, *italic*, `code`) safely as React elements.
 */
function renderInline(text) {
    if (!text) return null;
    const parts = [];
    const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
    let lastIndex = 0;
    let match;
    let key = 0;

    while ((match = regex.exec(text)) !== null) {
        if (match.index > lastIndex) {
            parts.push(text.slice(lastIndex, match.index));
        }
        const token = match[0];
        if (token.startsWith('**') && token.endsWith('**')) {
            parts.push(
                <strong key={key++} className="font-bold text-white">
                    {token.slice(2, -2)}
                </strong>
            );
        } else if (token.startsWith('`') && token.endsWith('`')) {
            parts.push(
                <code
                    key={key++}
                    className="px-1.5 py-0.5 rounded bg-black/50 text-emerald-300 font-mono text-[11px] border border-white/10"
                >
                    {token.slice(1, -1)}
                </code>
            );
        } else if (token.startsWith('*') && token.endsWith('*')) {
            parts.push(
                <em key={key++} className="italic text-white/95">
                    {token.slice(1, -1)}
                </em>
            );
        }
        lastIndex = regex.lastIndex;
    }

    if (lastIndex < text.length) {
        parts.push(text.slice(lastIndex));
    }
    return parts;
}

function isTableSeparator(line) {
    return /^\s*\|?(?:\s*:?-+:?\s*\|)+\s*:?-+:?\s*\|?\s*$/.test(line);
}

function parseTableRow(line) {
    return line
        .trim()
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((cell) => cell.trim());
}

/**
 * Lightweight, XSS-safe Markdown renderer for Emerald AI responses.
 */
export default function MarkdownMessage({ content }) {
    if (!content) return null;

    const blocks = [];
    const lines = String(content).replace(/\r\n/g, '\n').split('\n');
    let i = 0;

    while (i < lines.length) {
        const line = lines[i];
        const trimmed = line.trim();

        if (!trimmed) {
            i += 1;
            continue;
        }

        // Fenced code block
        if (trimmed.startsWith('```')) {
            const lang = trimmed.slice(3).trim();
            const codeLines = [];
            i += 1;
            while (i < lines.length && !lines[i].trim().startsWith('```')) {
                codeLines.push(lines[i]);
                i += 1;
            }
            if (i < lines.length) i += 1;
            blocks.push({ type: 'code', lang, text: codeLines.join('\n') });
            continue;
        }

        // Heading
        const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
        if (headingMatch) {
            blocks.push({
                type: 'heading',
                level: headingMatch[1].length,
                text: headingMatch[2],
            });
            i += 1;
            continue;
        }

        // Markdown table
        if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
            const headers = parseTableRow(trimmed);
            i += 2;
            const rows = [];
            while (i < lines.length && lines[i].trim().includes('|')) {
                rows.push(parseTableRow(lines[i]));
                i += 1;
            }
            blocks.push({ type: 'table', headers, rows });
            continue;
        }

        // Unordered list
        if (/^[-*•]\s+/.test(trimmed)) {
            const items = [];
            while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
                items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
                i += 1;
            }
            blocks.push({ type: 'ul', items });
            continue;
        }

        // Ordered list
        if (/^\d+\.\s+/.test(trimmed)) {
            const items = [];
            while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
                items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
                i += 1;
            }
            blocks.push({ type: 'ol', items });
            continue;
        }

        // Paragraph
        const paraLines = [];
        while (
            i < lines.length &&
            lines[i].trim() &&
            !lines[i].trim().startsWith('```') &&
            !/^(#{1,4})\s+/.test(lines[i].trim()) &&
            !/^[-*•]\s+/.test(lines[i].trim()) &&
            !/^\d+\.\s+/.test(lines[i].trim()) &&
            !(lines[i].trim().includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
        ) {
            paraLines.push(lines[i].trim());
            i += 1;
        }
        blocks.push({ type: 'p', text: paraLines.join(' ') });
    }

    return (
        <div className="space-y-2 text-xs leading-relaxed text-white/95 break-words">
            {blocks.map((block, idx) => {
                if (block.type === 'heading') {
                    const cls =
                        block.level <= 2
                            ? 'text-[13px] font-extrabold text-emerald-300 pt-1'
                            : 'text-xs font-bold text-emerald-200 pt-0.5';
                    return (
                        <div key={idx} className={cls}>
                            {renderInline(block.text)}
                        </div>
                    );
                }
                if (block.type === 'ul') {
                    return (
                        <ul key={idx} className="list-disc pl-4 space-y-1">
                            {block.items.map((item, j) => (
                                <li key={j}>{renderInline(item)}</li>
                            ))}
                        </ul>
                    );
                }
                if (block.type === 'ol') {
                    return (
                        <ol key={idx} className="list-decimal pl-4 space-y-1">
                            {block.items.map((item, j) => (
                                <li key={j}>{renderInline(item)}</li>
                            ))}
                        </ol>
                    );
                }
                if (block.type === 'code') {
                    return (
                        <pre
                            key={idx}
                            className="p-2.5 rounded-lg bg-black/60 border border-white/15 overflow-x-auto text-[11px] font-mono text-emerald-200"
                        >
                            <code>{block.text}</code>
                        </pre>
                    );
                }
                if (block.type === 'table') {
                    return (
                        <div key={idx} className="overflow-x-auto rounded-lg border border-white/15">
                            <table className="w-full text-[11px] text-left border-collapse">
                                <thead className="bg-emerald-900/50 text-emerald-200 font-bold">
                                    <tr>
                                        {block.headers.map((h, j) => (
                                            <th key={j} className="px-2 py-1.5 border-b border-white/15">
                                                {renderInline(h)}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {block.rows.map((row, rIdx) => (
                                        <tr key={rIdx} className="border-b border-white/10 last:border-b-0">
                                            {row.map((cell, cIdx) => (
                                                <td key={cIdx} className="px-2 py-1.5">
                                                    {renderInline(cell)}
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    );
                }
                return <p key={idx}>{renderInline(block.text)}</p>;
            })}
        </div>
    );
}
