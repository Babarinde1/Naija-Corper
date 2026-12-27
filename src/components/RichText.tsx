import React from 'react';

function stripMarkdownArtifacts(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1 ($2)')
    .replace(/[*`~_|<>\\]/g, '')
    .replace(/^[ \t]*#{1,6}[ \t]+/gm, '')
    .replace(/^[ \t]*[-•][ \t]+/gm, '')
    .replace(/\s*—\s*/g, ', ')
    .replace(/(\d)\s*–\s*(\d)/g, '$1-$2')
    .replace(/\s*–\s*/g, ', ')
    .trim();
}

function isPlainSectionHeading(line: string): boolean {
  if (line.length < 3 || line.length > 64) return false;
  if (/^\d+\./.test(line)) return false;
  if (/[.!?]$/.test(line)) return false;
  if (line.includes(':')) return false;
  const wordCount = line.split(/\s+/).length;
  return wordCount <= 8 && /^[A-Z]/.test(line);
}

function renderLabelLeadLine(line: string): React.ReactNode {
  const colonIdx = line.indexOf(':');
  if (colonIdx > 1 && colonIdx <= 38) {
    const label = line.slice(0, colonIdx).trim();
    const rest = line.slice(colonIdx + 1).trim();
    if (rest && !label.includes('http') && label.split(/\s+/).length <= 5) {
      return (
        <>
          <span className="font-semibold text-[#123B32]">{label}:</span> {rest}
        </>
      );
    }
  }
  return line;
}

/**
 * Safe React-only structured text renderer (zero dangerouslySetInnerHTML).
 * Strips any stray Markdown symbols and formats plain headings, numbered steps,
 * label-value lines, and clean paragraphs for effortless reading.
 */
export function RichText({ content, className = '' }: { content: string; className?: string }) {
  const cleaned = stripMarkdownArtifacts(content);
  const blocks = cleaned
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  return (
    <div className={`space-y-3 text-[15px] leading-relaxed text-[#202B28] ${className}`}>
      {blocks.map((block, bIdx) => {
        const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
        if (lines.length === 0) return null;

        // Single standalone section heading
        if (lines.length === 1 && isPlainSectionHeading(lines[0])) {
          return (
            <h4
              key={bIdx}
              className={`font-semibold text-[15px] tracking-[-0.01em] text-[#123B32] ${bIdx > 0 ? 'pt-1.5' : ''}`}
            >
              {lines[0]}
            </h4>
          );
        }

        // Heading followed immediately by paragraph or numbered list inside the same block
        const hasLeadingHeading = lines.length > 1 && isPlainSectionHeading(lines[0]);
        const headingEl = hasLeadingHeading ? (
          <h4 className="font-semibold text-[15px] tracking-[-0.01em] text-[#123B32] mb-1.5">
            {lines[0]}
          </h4>
        ) : null;
        const bodyLines = hasLeadingHeading ? lines.slice(1) : lines;

        const isNumbered = bodyLines.length > 0 && bodyLines.every((l) => /^\d+\.\s+/.test(l));
        if (isNumbered) {
          return (
            <div key={bIdx} className={bIdx > 0 && hasLeadingHeading ? 'pt-1' : ''}>
              {headingEl}
              <ol className="space-y-2 pl-0">
                {bodyLines.map((line, i) => {
                  const match = line.match(/^(\d+)\.\s+(.*)$/);
                  const num = match?.[1] ?? String(i + 1);
                  const text = match?.[2] ?? line;
                  return (
                    <li key={i} className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EAF3EE] text-[12px] font-semibold text-[#123B32] tabular-nums">
                        {num}
                      </span>
                      <span className="flex-1">{renderLabelLeadLine(text)}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          );
        }

        // Paragraph lines (with clean label styling when formatted as "Label: text")
        return (
          <div key={bIdx} className={bIdx > 0 && hasLeadingHeading ? 'pt-1' : ''}>
            {headingEl}
            <div className="space-y-1.5">
              {bodyLines.map((line, i) => (
                <p key={i}>{renderLabelLeadLine(line)}</p>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
