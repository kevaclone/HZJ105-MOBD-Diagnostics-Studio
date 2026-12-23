/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Check, Download } from 'lucide-react';
import { InstallerConfig, WorkspaceTab } from './types';
import { DEFAULT_INSTALLER_CONFIG } from './data/hardwareData';
import { getCoreAppFiles } from './data/csharpAppFiles';
import { generateInstallerAndBuildFiles } from './data/installerGenerator';
import { downloadProjectZip } from './utils/zipExport';
import { SourceStudioView } from './components/SourceStudioView';
import { InstallerBuilderView } from './components/InstallerBuilderView';
import { ProtocolLabView } from './components/ProtocolLabView';
import { PinoutGuideView } from './components/PinoutGuideView';
import { BuildGuideView } from './components/BuildGuideView';

const STORAGE_KEY = 'hzj105_installer_config_v1';

const NAV_ITEMS: { id: WorkspaceTab; label: string }[] = [
  { id: 'source', label: 'Source Files' },
  { id: 'installer', label: 'Installer' },
  { id: 'protocol', label: 'Protocol Lab' },
  { id: 'pinout', label: 'Pinout Guide' },
  { id: 'build', label: 'Build Guide' },
];

function loadSavedConfig(): InstallerConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_INSTALLER_CONFIG;
    const parsed = JSON.parse(raw) as Partial<InstallerConfig>;
    return { ...DEFAULT_INSTALLER_CONFIG, ...parsed };
  } catch {
    return DEFAULT_INSTALLER_CONFIG;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('source');
  const [installerConfig, setInstallerConfig] = useState<InstallerConfig>(loadSavedConfig);
  const [selectedPath, setSelectedPath] = useState<string>('src/J2534/J2534Native.cs');
  const [exportState, setExportState] = useState<'idle' | 'busy' | 'done'>('idle');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(installerConfig));
    } catch {
      // Ignore storage quota errors
    }
  }, [installerConfig]);

  const coreFiles = useMemo(() => getCoreAppFiles(), []);
  const installerFiles = useMemo(
    () => generateInstallerAndBuildFiles(installerConfig),
    [installerConfig]
  );
  const allFiles = useMemo(() => [...coreFiles, ...installerFiles], [coreFiles, installerFiles]);

  const handleDownloadZip = async () => {
    if (exportState === 'busy') return;
    setExportState('busy');
    try {
      await downloadProjectZip(allFiles, installerConfig);
      setExportState('done');
      setTimeout(() => setExportState('idle'), 2000);
    } catch {
      setExportState('idle');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-20 bg-surface border-b border-border-hairline">
        <div className="max-w-[1400px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('source')}
            className="text-lg font-bold tracking-tight text-ink whitespace-nowrap shrink-0 cursor-pointer"
          >
            HZJ105 Diagnostics
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav
            aria-label="Primary workspace navigation"
            className="hidden md:flex items-center gap-6"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'text-accent border-accent'
                      : 'text-ink-secondary border-transparent hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <button
            type="button"
            onClick={handleDownloadZip}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-accent rounded-md hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {exportState === 'done' ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Downloaded
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                {exportState === 'busy' ? 'Packaging...' : 'Download .ZIP'}
              </>
            )}
          </button>
        </div>

        {/* Compact mobile tab strip */}
        <nav
          aria-label="Mobile workspace navigation"
          className="md:hidden flex items-center gap-1 px-4 pb-2 overflow-x-auto border-t border-border-hairline/60"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                  active ? 'bg-accent-subtle text-accent' : 'text-ink-secondary'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-6 py-8">
        <div className="mb-7 max-w-3xl">
          <h1 className="text-[clamp(1.65rem,2.6vw,2.2rem)] font-bold tracking-tight text-ink leading-tight [text-wrap:balance]">
            1999 Toyota HZJ105 M-OBD Diagnostics & Native C# Installer
          </h1>
          <p className="text-sm text-ink-secondary mt-2 leading-relaxed">
            Ready-to-compile C# 5 source code for Windows 7 SP1 through Windows 11 (x86) using a 22-pin DLC1 to OBD2 adapter and Mini VCI J2534 cable — packaged with a self-contained native C# installer requiring zero third-party build tools.
          </p>
        </div>

        {activeTab === 'source' && (
          <SourceStudioView
            files={allFiles}
            selectedPath={selectedPath}
            onSelectPath={setSelectedPath}
            onOpenInstaller={() => setActiveTab('installer')}
          />
        )}

        {activeTab === 'installer' && (
          <InstallerBuilderView
            config={installerConfig}
            onChange={setInstallerConfig}
            installerFiles={installerFiles}
            onDownloadZip={handleDownloadZip}
          />
        )}

        {activeTab === 'protocol' && <ProtocolLabView />}

        {activeTab === 'pinout' && <PinoutGuideView />}

        {activeTab === 'build' && (
          <BuildGuideView config={installerConfig} onDownloadZip={handleDownloadZip} />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-border-hairline bg-surface mt-12">
        <div className="max-w-[1400px] mx-auto px-6 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-ink-muted">
          <span>{installerConfig.appName} · {allFiles.length} source files · Strict C# 5 / .NET Framework 4.0–4.8 (x86)</span>
          <span>1999 Toyota LandCruiser HZJ105 · 22-pin DLC1 · Mini VCI J2534</span>
        </div>
      </footer>
    </div>
  );
}
