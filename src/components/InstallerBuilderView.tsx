import React from 'react';
import { Download, RotateCcw } from 'lucide-react';
import { InstallerConfig, ProjectFile } from '../types';
import { DEFAULT_INSTALLER_CONFIG } from '../data/hardwareData';
import { SyntaxCodeBlock } from './SyntaxCodeBlock';

interface InstallerBuilderViewProps {
  config: InstallerConfig;
  onChange: (next: InstallerConfig) => void;
  installerFiles: ProjectFile[];
  onDownloadZip: () => void;
}

export const InstallerBuilderView: React.FC<InstallerBuilderViewProps> = ({
  config,
  onChange,
  installerFiles,
  onDownloadZip,
}) => {
  const [previewPath, setPreviewPath] = React.useState('Installer/NativeSetup.cs');
  const activePreview =
    installerFiles.find((f) => f.path === previewPath) || installerFiles[0];

  const update = <K extends keyof InstallerConfig>(key: K, value: InstallerConfig[K]) => {
    onChange({ ...config, [key]: value });
  };

  return (
    <div className="space-y-6">
      {/* Pipeline Overview */}
      <div className="bg-surface border border-border-hairline rounded-lg p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-5 border-b border-border-hairline">
          <div>
            <h2 className="text-lg font-semibold text-ink">Native Zero-Third-Party Windows Installer</h2>
            <p className="text-sm text-ink-secondary mt-1 max-w-2xl">
              Compiles directly into a single self-contained Windows executable using the built-in .NET Framework 4 compiler (<span className="font-mono text-xs">csc.exe</span>) — no WiX, Inno Setup, NSIS, or third-party DLLs required.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onChange(DEFAULT_INSTALLER_CONFIG)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-ink-secondary bg-surface border border-border-strong rounded-md hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Defaults
            </button>
            <button
              type="button"
              onClick={onDownloadZip}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-accent rounded-md hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Export Configured .ZIP
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 pt-5">
          <div>
            <div className="text-xs font-semibold text-accent">01. App Compile</div>
            <div className="text-sm font-medium text-ink mt-1 font-mono">{config.exeName}</div>
            <p className="text-xs text-ink-muted mt-1">Compiled strictly as x86 via built-in <span className="font-mono">csc.exe</span> so 32-bit <span className="font-mono">MVCI32.dll</span> loads cleanly.</p>
          </div>
          <div className="md:border-l md:border-border-hairline md:pl-6">
            <div className="text-xs font-semibold text-accent">02. Resource Embed</div>
            <div className="text-sm font-medium text-ink mt-1 font-mono">/resource:PAYLOAD_EXE</div>
            <p className="text-xs text-ink-muted mt-1">Both EXE and <span className="font-mono">.config</span> are embedded right inside the C# installer PE binary.</p>
          </div>
          <div className="md:border-l md:border-border-hairline md:pl-6">
            <div className="text-xs font-semibold text-accent">03. Native Install</div>
            <div className="text-sm font-medium text-ink mt-1 font-mono">{config.setupExeName}</div>
            <p className="text-xs text-ink-muted mt-1">Extracts to Program Files (x86), creates WScript.Shell shortcuts, checks J2534 registry.</p>
          </div>
          <div className="md:border-l md:border-border-hairline md:pl-6">
            <div className="text-xs font-semibold text-accent">04. Clean Uninstall</div>
            <div className="text-sm font-medium text-ink mt-1 font-mono">Uninstall.exe /uninstall</div>
            <p className="text-xs text-ink-muted mt-1">Registered in Windows Apps & Features / Control Panel Programs & Features.</p>
          </div>
        </div>
      </div>

      {/* Configurator + Live Generated Source */}
      <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-6 items-start">
        <form
          onSubmit={(e) => e.preventDefault()}
          className="bg-surface border border-border-hairline rounded-lg p-5 space-y-4"
        >
          <h3 className="text-sm font-semibold text-ink pb-2 border-b border-border-hairline">
            Package Metadata
          </h3>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-ink-secondary">Application Display Name</span>
            <input
              type="text"
              value={config.appName}
              onChange={(e) => update('appName', e.target.value)}
              className="w-full px-3 py-2 text-sm bg-surface-subtle border border-border-hairline rounded-md focus:bg-surface focus:border-accent focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-ink-secondary">Program Files (x86) Folder Name</span>
            <input
              type="text"
              value={config.productFolder}
              onChange={(e) => update('productFolder', e.target.value)}
              className="w-full px-3 py-2 text-sm bg-surface-subtle border border-border-hairline rounded-md focus:bg-surface focus:border-accent focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-ink-secondary">Version</span>
              <input
                type="text"
                value={config.version}
                onChange={(e) => update('version', e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-surface-subtle border border-border-hairline rounded-md focus:bg-surface focus:border-accent focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-ink-secondary">Publisher</span>
              <input
                type="text"
                value={config.publisher}
                onChange={(e) => update('publisher', e.target.value)}
                className="w-full px-3 py-2 text-sm bg-surface-subtle border border-border-hairline rounded-md focus:bg-surface focus:border-accent focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-ink-secondary">App Binary Name</span>
              <input
                type="text"
                value={config.exeName}
                onChange={(e) => update('exeName', e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-surface-subtle border border-border-hairline rounded-md focus:bg-surface focus:border-accent focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-ink-secondary">Setup Binary Name</span>
              <input
                type="text"
                value={config.setupExeName}
                onChange={(e) => update('setupExeName', e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-surface-subtle border border-border-hairline rounded-md focus:bg-surface focus:border-accent focus:outline-none"
              />
            </label>
          </div>

          <div className="pt-3 border-t border-border-hairline space-y-2.5">
            <h3 className="text-sm font-semibold text-ink">Installer Behavior</h3>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.createStartMenuShortcut}
                onChange={(e) => update('createStartMenuShortcut', e.target.checked)}
                className="mt-0.5 accent-[#1d4e6b]"
              />
              <span className="text-xs text-ink-secondary">Create Start Menu shortcut by default</span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.createDesktopShortcut}
                onChange={(e) => update('createDesktopShortcut', e.target.checked)}
                className="mt-0.5 accent-[#1d4e6b]"
              />
              <span className="text-xs text-ink-secondary">Create Desktop shortcut by default</span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.checkJ2534Driver}
                onChange={(e) => update('checkJ2534Driver', e.target.checked)}
                className="mt-0.5 accent-[#1d4e6b]"
              />
              <span className="text-xs text-ink-secondary">Scan <span className="font-mono">PassThruSupport.04.04</span> for Mini VCI during install</span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.registerAddRemovePrograms}
                onChange={(e) => update('registerAddRemovePrograms', e.target.checked)}
                className="mt-0.5 accent-[#1d4e6b]"
              />
              <span className="text-xs text-ink-secondary">Register in Windows Add/Remove Programs</span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.requireAdmin}
                onChange={(e) => update('requireAdmin', e.target.checked)}
                className="mt-0.5 accent-[#1d4e6b]"
              />
              <span className="text-xs text-ink-secondary">Require UAC elevation (<span className="font-mono">requireAdministrator</span>)</span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.supportSilentFlag}
                onChange={(e) => update('supportSilentFlag', e.target.checked)}
                className="mt-0.5 accent-[#1d4e6b]"
              />
              <span className="text-xs text-ink-secondary">Support unattended <span className="font-mono">/silent</span> install flag</span>
            </label>
          </div>
        </form>

        {/* Generated Installer File Preview */}
        <section className="bg-surface border border-border-hairline rounded-lg overflow-hidden min-w-0">
          <div className="px-4 py-3 border-b border-border-hairline flex items-center gap-1 overflow-x-auto bg-surface-subtle/50">
            {installerFiles
              .filter((f) => f.group === 'Native Installer' || f.name === 'Build-All.bat')
              .map((file) => (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setPreviewPath(file.path)}
                  className={`px-3 py-1.5 text-xs rounded-md font-mono whitespace-nowrap shrink-0 transition-colors ${
                    activePreview.path === file.path
                      ? 'bg-surface text-accent font-semibold border border-border-hairline'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {file.name}
                </button>
              ))}
          </div>

          <div className="px-5 py-3 border-b border-border-hairline text-xs text-ink-secondary">
            {activePreview.summary}
          </div>

          <SyntaxCodeBlock code={activePreview.content} language={activePreview.language} />
        </section>
      </div>
    </div>
  );
};
