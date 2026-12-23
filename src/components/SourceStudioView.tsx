import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, Search } from 'lucide-react';
import { FileGroup, ProjectFile } from '../types';
import { SyntaxCodeBlock } from './SyntaxCodeBlock';
import { downloadSingleFile } from '../utils/zipExport';

interface SourceStudioViewProps {
  files: ProjectFile[];
  selectedPath: string;
  onSelectPath: (path: string) => void;
  onOpenInstaller: () => void;
}

const GROUP_ORDER: FileGroup[] = [
  'App Source',
  'J2534 & M-OBD',
  'Native Installer',
  'Build & Project',
];

export const SourceStudioView: React.FC<SourceStudioViewProps> = ({
  files,
  selectedPath,
  onSelectPath,
  onOpenInstaller,
}) => {
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);

  const filteredFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return files;
    return files.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.path.toLowerCase().includes(q) ||
        f.summary.toLowerCase().includes(q)
    );
  }, [files, query]);

  const activeFile = useMemo(() => {
    return files.find((f) => f.path === selectedPath) || files[0];
  }, [files, selectedPath]);

  const grouped = useMemo(() => {
    return GROUP_ORDER.map((group) => ({
      group,
      items: filteredFiles.filter((f) => f.group === group),
    })).filter((g) => g.items.length > 0);
  }, [filteredFiles]);

  const lineCount = activeFile.content.replace(/\r\n/g, '\n').split('\n').length;
  const byteSize = new Blob([activeFile.content]).size;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored in sandboxed clipboards
    }
  };

  return (
    <div className="space-y-6">
      {/* Compact spec summary strip */}
      <div className="bg-surface border border-border-hairline rounded-lg px-6 py-4 grid grid-cols-2 lg:grid-cols-4 gap-6">
        <div>
          <div className="text-xs text-ink-muted">Target OS</div>
          <div className="text-sm font-semibold text-ink mt-0.5">Windows 7 SP1 – 11</div>
        </div>
        <div className="lg:border-l lg:border-border-hairline lg:pl-6">
          <div className="text-xs text-ink-muted">Runtime & Architecture</div>
          <div className="text-sm font-semibold text-ink mt-0.5 tabular-nums">.NET 4.0–4.8 · x86 (32-bit)</div>
        </div>
        <div className="lg:border-l lg:border-border-hairline lg:pl-6">
          <div className="text-xs text-ink-muted">Cable & Driver API</div>
          <div className="text-sm font-semibold text-ink mt-0.5">Mini VCI J2534 (MVCI32.dll)</div>
        </div>
        <div className="lg:border-l lg:border-border-hairline lg:pl-6">
          <div className="text-xs text-ink-muted">Third-Party Dependencies</div>
          <div className="text-sm font-semibold text-ink mt-0.5 tabular-nums">0 packages · Built-in csc.exe</div>
        </div>
      </div>

      {/* Main split workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)] gap-6 items-start">
        {/* File Tree Sidebar */}
        <aside className="bg-surface border border-border-hairline rounded-lg p-4 space-y-4">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter project files..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-surface-subtle border border-border-hairline rounded-md text-ink placeholder:text-ink-muted focus:bg-surface focus:border-accent focus:outline-none"
            />
          </div>

          <div className="space-y-4">
            {grouped.length === 0 ? (
              <p className="text-xs text-ink-muted px-2 py-4 text-center">No files match "{query}".</p>
            ) : (
              grouped.map(({ group, items }) => (
                <div key={group}>
                  <div className="text-[11px] font-semibold text-ink-muted px-2 mb-1.5">{group}</div>
                  <div className="space-y-0.5">
                    {items.map((file) => {
                      const active = file.path === activeFile.path;
                      return (
                        <button
                          key={file.path}
                          type="button"
                          onClick={() => onSelectPath(file.path)}
                          className={`w-full text-left px-2.5 py-2 rounded-md text-xs transition-colors flex items-center justify-between gap-2 ${
                            active
                              ? 'bg-accent-subtle text-accent font-semibold'
                              : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
                          }`}
                        >
                          <span className="truncate font-mono text-[12px]">{file.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="pt-3 border-t border-border-hairline">
            <button
              type="button"
              onClick={onOpenInstaller}
              className="w-full text-xs font-medium text-accent hover:text-accent-hover text-left px-2 py-1 transition-colors"
            >
              Customize installer settings →
            </button>
          </div>
        </aside>

        {/* Code Viewer Pane */}
        <section className="bg-surface border border-border-hairline rounded-lg overflow-hidden min-w-0">
          <div className="px-5 py-4 border-b border-border-hairline flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <h2 className="text-base font-semibold text-ink font-mono">{activeFile.path}</h2>
                <span className="text-ink-muted text-xs" aria-hidden="true">·</span>
                <span className="text-xs text-ink-muted tabular-nums">{lineCount} lines</span>
                <span className="text-ink-muted text-xs" aria-hidden="true">·</span>
                <span className="text-xs text-ink-muted tabular-nums">{(byteSize / 1024).toFixed(1)} KB</span>
              </div>
              <p className="text-sm text-ink-secondary leading-relaxed max-w-3xl">{activeFile.summary}</p>
              <div className="text-xs text-ink-muted">{activeFile.compatNote}</div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink-secondary bg-surface border border-border-strong rounded-md hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-status-ok" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => downloadSingleFile(activeFile)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink-secondary bg-surface border border-border-strong rounded-md hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Save File
              </button>
            </div>
          </div>

          <SyntaxCodeBlock code={activeFile.content} language={activeFile.language} />
        </section>
      </div>
    </div>
  );
};
