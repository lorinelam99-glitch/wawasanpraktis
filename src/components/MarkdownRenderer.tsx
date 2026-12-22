import { Fragment, type ReactNode } from 'react';
import { getHeadingAnchorId, isSafeHref, parseMarkdownBlocks } from '../utils/blogLogic';

function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(<Fragment key={key++}>{text.slice(lastIndex, match.index)}</Fragment>);
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key++} className="font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key++} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key++}
          className="font-mono text-[0.875em] px-1.5 py-0.5 rounded bg-[#EDF4F8] dark:bg-[#172D42] text-[#0B4F7A] dark:text-[#5EEAD4]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch && isSafeHref(linkMatch[2])) {
        nodes.push(
          <a
            key={key++}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#0B4F7A] dark:text-[#2DD4BF] underline underline-offset-4 hover:opacity-80 transition-opacity"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        nodes.push(<Fragment key={key++}>{token}</Fragment>);
      }
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(<Fragment key={key++}>{text.slice(lastIndex)}</Fragment>);
  }

  return nodes;
}

interface MarkdownRendererProps {
  content: string;
  textSizeClass?: string;
  lineHeightClass?: string;
}

export function MarkdownRenderer({
  content,
  textSizeClass = 'text-[17.5px] sm:text-[18.5px]',
  lineHeightClass = 'leading-[1.82]',
}: MarkdownRendererProps) {
  const blocks = parseMarkdownBlocks(content);

  return (
    <div className={`space-y-6 font-editorial ${textSizeClass} ${lineHeightClass} text-[#172A3C] dark:text-[#DDE7F0]`}>
      {blocks.map((block, idx) => {
        switch (block.type) {
          case 'heading': {
            const anchorId = getHeadingAnchorId(idx, block.text);
            if (block.level === 1) {
              return (
                <h2
                  key={idx}
                  id={anchorId}
                  className="font-display text-3xl font-semibold tracking-[-0.025em] text-[#0B1B2B] dark:text-[#F0F6FA] pt-6 scroll-mt-24"
                >
                  {renderInline(block.text)}
                </h2>
              );
            }
            if (block.level === 2) {
              return (
                <h2
                  key={idx}
                  id={anchorId}
                  className="font-display text-[1.65rem] font-semibold tracking-[-0.02em] text-[#0B1B2B] dark:text-[#F0F6FA] pt-6 scroll-mt-24"
                >
                  {renderInline(block.text)}
                </h2>
              );
            }
            return (
              <h3
                key={idx}
                id={anchorId}
                className="font-display text-xl font-semibold tracking-[-0.015em] text-[#0B1B2B] dark:text-[#F0F6FA] pt-4 scroll-mt-24"
              >
                {renderInline(block.text)}
              </h3>
            );
          }

          case 'paragraph':
            return (
              <p key={idx} className={lineHeightClass}>
                {renderInline(block.text)}
              </p>
            );

          case 'blockquote':
            return (
              <blockquote
                key={idx}
                className="my-9 py-6 border-y border-[#B8C9D7] dark:border-[#24405B] font-editorial text-[1.28rem] sm:text-[1.35rem] italic leading-[1.58] text-[#0C2940] dark:text-[#DCE8F2]"
              >
                {renderInline(block.text)}
              </blockquote>
            );

          case 'ul':
            return (
              <ul key={idx} className="list-disc pl-6 space-y-2.5 marker:text-[#0B4F7A] dark:marker:text-[#2DD4BF]">
                {block.items.map((item, i) => (
                  <li key={i} className={lineHeightClass}>
                    {renderInline(item)}
                  </li>
                ))}
              </ul>
            );

          case 'ol':
            return (
              <ol key={idx} className="list-decimal pl-6 space-y-2.5 marker:font-mono marker:text-sm marker:text-[#0B4F7A] dark:marker:text-[#2DD4BF]">
                {block.items.map((item, i) => (
                  <li key={i} className={lineHeightClass}>
                    {renderInline(item)}
                  </li>
                ))}
              </ol>
            );

          case 'table': {
            const isNumericColumn = (colIdx: number) =>
              block.rows.length > 0 &&
              block.rows.every((row) => {
                const val = (row[colIdx] || '').trim();
                return val === '' || /^~?\s*(Rp|\d|[+-]\d)/.test(val);
              });

            return (
              <div
                key={idx}
                className="my-9 overflow-x-auto border-y border-[#0B1B2B]/20 dark:border-[#F0F6FA]/20 font-sans"
              >
                <table className="w-full text-[13.5px] border-collapse">
                  <thead>
                    <tr className="border-b border-[#0B1B2B]/15 dark:border-[#F0F6FA]/15">
                      {block.headers.map((header, hIdx) => (
                        <th
                          key={hIdx}
                          scope="col"
                          className={`px-3 py-3 font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] whitespace-nowrap ${
                            isNumericColumn(hIdx) ? 'text-right' : 'text-left'
                          }`}
                        >
                          {renderInline(header)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D5DFE8] dark:divide-[#1A2D40]">
                    {block.rows.map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        className="hover:bg-[#EEF4F8]/55 dark:hover:bg-[#112233]/70 transition-colors"
                      >
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className={`px-3 py-3 text-[#263B4F] dark:text-[#D3E0EC] whitespace-nowrap ${
                              isNumericColumn(cIdx)
                                ? 'text-right font-mono tabular-nums text-[12.5px]'
                                : 'text-left'
                            }`}
                          >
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

          case 'callout':
            return (
              <aside
                key={idx}
                className="my-8 py-4 border-y border-[#D5DFE8] dark:border-[#1E344A] font-sans text-[14px] leading-relaxed text-[#344B5E] dark:text-[#B5C7D8]"
              >
                <span className="font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                  {block.label}:{' '}
                </span>
                <span>{renderInline(block.text)}</span>
              </aside>
            );

          case 'code':
            return (
              <pre
                key={idx}
                className="overflow-x-auto rounded-md bg-[#0B1B2B] dark:bg-[#050C14] border border-[#1E344A] p-5 text-[13px] font-mono leading-relaxed text-[#E2EDF4]"
              >
                <code>{block.code}</code>
              </pre>
            );

          case 'hr':
            return <hr key={idx} className="border-t border-[#D5DFE8] dark:border-[#1E344A] my-9" />;
        }
      })}
    </div>
  );
}
