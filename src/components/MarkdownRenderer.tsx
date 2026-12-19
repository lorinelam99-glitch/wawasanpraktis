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
        <strong key={key++} className="font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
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
          className="font-mono text-[0.875em] px-1.5 py-0.5 rounded bg-[#ECF1ED] dark:bg-[#17241D] text-[#0F5132] dark:text-[#6EE7B7]"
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
            className="text-[#0F5132] dark:text-[#34D399] underline underline-offset-4 hover:opacity-80 transition-opacity"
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
}

export function MarkdownRenderer({ content }: MarkdownRendererProps) {
  const blocks = parseMarkdownBlocks(content);

  return (
    <div className="space-y-6 text-[16px] leading-[1.8] text-[#1D2B23] dark:text-[#DFE6E2]">
      {blocks.map((block, idx) => {
        switch (block.type) {
          case 'heading': {
            const anchorId = getHeadingAnchorId(idx, block.text);
            if (block.level === 1) {
              return (
                <h1
                  key={idx}
                  id={anchorId}
                  className="font-display text-3xl font-semibold tracking-tight text-[#0F1A14] dark:text-[#F1F5F2] pt-4 scroll-mt-24"
                >
                  {renderInline(block.text)}
                </h1>
              );
            }
            if (block.level === 2) {
              return (
                <h2
                  key={idx}
                  id={anchorId}
                  className="font-display text-2xl font-semibold tracking-tight text-[#0F1A14] dark:text-[#F1F5F2] pt-5 scroll-mt-24"
                >
                  {renderInline(block.text)}
                </h2>
              );
            }
            return (
              <h3
                key={idx}
                id={anchorId}
                className="font-display text-xl font-semibold tracking-tight text-[#0F1A14] dark:text-[#F1F5F2] pt-3 scroll-mt-24"
              >
                {renderInline(block.text)}
              </h3>
            );
          }

          case 'paragraph':
            return (
              <p key={idx} className="leading-[1.8]">
                {renderInline(block.text)}
              </p>
            );

          case 'blockquote':
            return (
              <blockquote
                key={idx}
                className="my-8 py-5 px-6 rounded-xl bg-[#ECF1ED]/70 dark:bg-[#121D17] border border-[#E2E6E3] dark:border-[#1F2D25] font-display text-lg italic leading-relaxed text-[#0F2A1C] dark:text-[#DCE6E0]"
              >
                {renderInline(block.text)}
              </blockquote>
            );

          case 'ul':
            return (
              <ul key={idx} className="list-disc pl-6 space-y-2.5 marker:text-[#0F5132] dark:marker:text-[#34D399]">
                {block.items.map((item, i) => (
                  <li key={i} className="leading-[1.75]">
                    {renderInline(item)}
                  </li>
                ))}
              </ul>
            );

          case 'ol':
            return (
              <ol key={idx} className="list-decimal pl-6 space-y-2.5 marker:font-mono marker:text-sm marker:text-[#0F5132] dark:marker:text-[#34D399]">
                {block.items.map((item, i) => (
                  <li key={i} className="leading-[1.75]">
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
                className="my-8 overflow-x-auto rounded-xl border border-[#E2E6E3] dark:border-[#1F2D25] bg-white dark:bg-[#101914]"
              >
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-[#ECF1ED]/75 dark:bg-[#131F18] border-b border-[#E2E6E3] dark:border-[#1F2D25]">
                      {block.headers.map((header, hIdx) => (
                        <th
                          key={hIdx}
                          scope="col"
                          className={`px-4 py-3 font-semibold text-[#0F1A14] dark:text-[#F1F5F2] whitespace-nowrap ${
                            isNumericColumn(hIdx) ? 'text-right' : 'text-left'
                          }`}
                        >
                          {renderInline(header)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E6E3]/70 dark:divide-[#1F2D25]/80">
                    {block.rows.map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        className="hover:bg-[#F8F9F8] dark:hover:bg-[#142019] transition-colors"
                      >
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className={`px-4 py-3 text-[#2D3B33] dark:text-[#D5DFD9] whitespace-nowrap ${
                              isNumericColumn(cIdx)
                                ? 'text-right font-mono tabular-nums'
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
                className="my-8 rounded-xl bg-[#ECF1ED]/60 dark:bg-[#121D17] border border-[#E2E6E3] dark:border-[#1F2D25] px-5 py-4 text-sm leading-relaxed text-[#36463D] dark:text-[#B8C6BE]"
              >
                <span className="font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
                  {block.label}:{' '}
                </span>
                <span>{renderInline(block.text)}</span>
              </aside>
            );

          case 'code':
            return (
              <pre
                key={idx}
                className="overflow-x-auto rounded-xl bg-[#0F1A14] dark:bg-[#060A08] border border-[#1E2E25] p-5 text-sm font-mono leading-relaxed text-[#E2ECE6]"
              >
                <code>{block.code}</code>
              </pre>
            );

          case 'hr':
            return <hr key={idx} className="border-t border-[#E2E6E3] dark:border-[#1F2D25] my-8" />;
        }
      })}
    </div>
  );
}
