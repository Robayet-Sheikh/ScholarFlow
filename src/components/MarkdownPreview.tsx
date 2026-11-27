import React from 'react';

interface MarkdownPreviewProps {
  content: string;
  emptyText: string;
}

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 font-mono text-xs text-violet-700 dark:text-violet-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    return part;
  });
}

export const MarkdownPreview: React.FC<MarkdownPreviewProps> = ({ content, emptyText }) => {
  if (!content.trim()) {
    return <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">{emptyText}</p>;
  }

  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let inCode = false;
  let codeLines: string[] = [];

  lines.forEach((line, idx) => {
    if (line.trim().startsWith('```')) {
      if (!inCode) {
        inCode = true;
        codeLines = [];
      } else {
        inCode = false;
        blocks.push(
          <pre
            key={`code-${idx}`}
            className="rounded-xl bg-slate-900 text-slate-100 p-3.5 text-xs font-mono overflow-x-auto my-2"
          >
            {codeLines.join('\n')}
          </pre>
        );
      }
      return;
    }

    if (inCode) {
      codeLines.push(line);
      return;
    }

    if (line.startsWith('### ')) {
      blocks.push(
        <h4 key={idx} className="text-sm font-bold text-slate-900 dark:text-slate-100 pt-2">
          {renderInline(line.slice(4))}
        </h4>
      );
    } else if (line.startsWith('## ')) {
      blocks.push(
        <h3 key={idx} className="text-base font-bold text-slate-900 dark:text-slate-100 pt-2">
          {renderInline(line.slice(3))}
        </h3>
      );
    } else if (line.startsWith('# ')) {
      blocks.push(
        <h2 key={idx} className="text-lg font-extrabold text-indigo-700 dark:text-indigo-300 pt-1">
          {renderInline(line.slice(2))}
        </h2>
      );
    } else if (/^- \[x\] /i.test(line)) {
      blocks.push(
        <div key={idx} className="flex items-start gap-2 text-sm text-emerald-700 dark:text-emerald-300">
          <span className="font-mono font-bold">[✓]</span>
          <span className="line-through">{renderInline(line.slice(6))}</span>
        </div>
      );
    } else if (/^- \[ \] /.test(line)) {
      blocks.push(
        <div key={idx} className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
          <span className="font-mono text-slate-400">[ ]</span>
          <span>{renderInline(line.slice(6))}</span>
        </div>
      );
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      blocks.push(
        <div key={idx} className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300 pl-2">
          <span className="text-emerald-500 font-bold">•</span>
          <span>{renderInline(line.slice(2))}</span>
        </div>
      );
    } else if (!line.trim()) {
      blocks.push(<div key={idx} className="h-2" />);
    } else {
      blocks.push(
        <p key={idx} className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          {renderInline(line)}
        </p>
      );
    }
  });

  return <div className="space-y-1.5 p-4 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 min-h-[280px]">{blocks}</div>;
};
