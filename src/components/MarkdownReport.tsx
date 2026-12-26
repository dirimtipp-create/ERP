import React from 'react';
import { ExternalLink } from 'lucide-react';
import type { SourceLink } from '../types/market';

function renderInline(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {token.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{token}</React.Fragment>;
  });
}

interface MarkdownReportProps {
  content: string;
  compact?: boolean;
}

export function MarkdownReport({ content, compact = false }: MarkdownReportProps) {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let orderedItems: string[] = [];
  let keyCounter = 0;

  const flushLists = () => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={`ul-${keyCounter++}`} className="space-y-2 my-3 pl-5 list-disc marker:text-slate-400">
          {listItems.map((item, i) => (
            <li key={i} className={`${compact ? 'text-sm' : 'text-[15px]'} leading-relaxed text-slate-700`}>
              {renderInline(item)}
            </li>
          ))}
        </ul>
      );
      listItems = [];
    }
    if (orderedItems.length > 0) {
      blocks.push(
        <ol key={`ol-${keyCounter++}`} className="space-y-2 my-3 pl-5 list-decimal marker:text-slate-500 marker:font-medium">
          {orderedItems.map((item, i) => (
            <li key={i} className={`${compact ? 'text-sm' : 'text-[15px]'} leading-relaxed text-slate-700`}>
              {renderInline(item)}
            </li>
          ))}
        </ol>
      );
      orderedItems = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) {
      flushLists();
      continue;
    }

    if (line.startsWith('## ')) {
      flushLists();
      blocks.push(
        <h3
          key={`h2-${keyCounter++}`}
          className={`${compact ? 'text-base mt-5 mb-2' : 'text-lg mt-7 mb-2.5 pt-5 border-t border-slate-100 first:mt-0 first:pt-0 first:border-t-0'} font-semibold tracking-tight text-slate-900`}
        >
          {line.replace(/^##\s+/, '')}
        </h3>
      );
      continue;
    }

    if (line.startsWith('### ')) {
      flushLists();
      blocks.push(
        <h4
          key={`h3-${keyCounter++}`}
          className="text-sm font-semibold text-slate-800 mt-4 mb-1.5"
        >
          {line.replace(/^###\s+/, '')}
        </h4>
      );
      continue;
    }

    if (line.startsWith('- ') || line.startsWith('* ')) {
      if (orderedItems.length > 0) flushLists();
      listItems.push(line.slice(2).trim());
      continue;
    }

    const orderedMatch = line.match(/^\d+\.\s+(.*)$/);
    if (orderedMatch) {
      if (listItems.length > 0) flushLists();
      orderedItems.push(orderedMatch[1].trim());
      continue;
    }

    flushLists();
    blocks.push(
      <p key={`p-${keyCounter++}`} className={`${compact ? 'text-sm' : 'text-[15px]'} leading-relaxed text-slate-700 my-2.5 max-w-[72ch]`}>
        {renderInline(line)}
      </p>
    );
  }

  flushLists();

  return <div className="min-w-0">{blocks}</div>;
}

interface SourcesListProps {
  sources: SourceLink[];
}

export function SourcesList({ sources }: SourcesListProps) {
  if (!sources || sources.length === 0) return null;

  return (
    <div className="mt-6 pt-5 border-t border-slate-200">
      <h4 className="text-xs font-semibold text-slate-600 mb-3">
        Doğrulanmış Web Kaynakları
      </h4>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {sources.map((src, idx) => (
          <a
            key={`${src.url}-${idx}`}
            href={src.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/60 hover:bg-slate-100 hover:border-slate-300 transition-colors text-xs text-slate-700 min-w-0"
          >
            <span className="truncate font-medium">{src.title}</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0 text-slate-400" />
          </a>
        ))}
      </div>
    </div>
  );
}
