import React from 'react';
import { Download } from 'lucide-react';
import { InstallerConfig } from '../types';

interface BuildGuideViewProps {
  config: InstallerConfig;
  onDownloadZip: () => void;
}

export const BuildGuideView: React.FC<BuildGuideViewProps> = ({ config, onDownloadZip }) => {
  const exeName = config.exeName.endsWith('.exe') ? config.exeName : `${config.exeName}.exe`;
  const setupExeName = config.setupExeName.endsWith('.exe') ? config.setupExeName : `${config.setupExeName}.exe`;

  return (
    <div className="space-y-6 max-w-5xl">
      <section className="bg-surface border border-border-hairline rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-border-hairline">
          <div>
            <h2 className="text-lg font-semibold text-ink">Building & Installing Without Third-Party Software</h2>
            <p className="text-sm text-ink-secondary mt-1">
              Every <span className="font-mono text-xs text-ink">.cs</span> file in this project uses strict C# 5 and standard .NET Framework 4.x assemblies so a stock Windows 7 SP1, 8.1, 10, or 11 machine compiles both the app and installer out of the box.
            </p>
          </div>
          <button
            type="button"
            onClick={onDownloadZip}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-accent rounded-md hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download Source .ZIP
          </button>
        </div>

        <ol className="divide-y divide-border-hairline mt-2">
          <li className="py-5 grid grid-cols-1 md:grid-cols-[200px_minmax(0,1fr)] gap-3">
            <div className="text-sm font-semibold text-ink">1. Extract the Project</div>
            <div className="text-sm text-ink-secondary leading-relaxed">
              Unzip the downloaded archive to a local folder such as <span className="font-mono text-xs text-ink">C:\HZJ105Diag</span>. All source files already use Windows CRLF line endings.
            </div>
          </li>
          <li className="py-5 grid grid-cols-1 md:grid-cols-[200px_minmax(0,1fr)] gap-3">
            <div className="text-sm font-semibold text-ink">2. Run Build-All.bat</div>
            <div className="space-y-2">
              <p className="text-sm text-ink-secondary leading-relaxed">
                Double-click <span className="font-mono text-xs text-ink">Build-All.bat</span>. It calls Windows’ built-in compiler directly — no Visual Studio, NuGet, WiX, Inno Setup, or NSIS required:
              </p>
              <pre className="bg-[#fafbfc] border border-border-hairline rounded-md p-3 font-mono text-xs text-ink overflow-x-auto">
{`%WINDIR%\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe /target:winexe /platform:x86 ...`}
              </pre>
              <p className="text-xs text-ink-muted">
                Produces <span className="font-mono">dist\{exeName}</span> and self-contained <span className="font-mono">dist\{setupExeName}</span>.
              </p>
            </div>
          </li>
          <li className="py-5 grid grid-cols-1 md:grid-cols-[200px_minmax(0,1fr)] gap-3">
            <div className="text-sm font-semibold text-ink">3. Run the Native Installer</div>
            <div className="text-sm text-ink-secondary leading-relaxed space-y-2">
              <p>
                Run <span className="font-mono text-xs text-ink">dist\{setupExeName}</span> to install into <span className="font-mono text-xs text-ink">%ProgramFiles(x86)%\{config.productFolder}</span>, create Start Menu and Desktop shortcuts, register in Windows Add/Remove Programs, and copy <span className="font-mono text-xs text-ink">Uninstall.exe</span>.
              </p>
              <p className="text-xs text-ink-muted">
                Optional unattended install: <span className="font-mono">{setupExeName} /silent</span> · Optional native cabinet wrapper: <span className="font-mono">iexpress /N Installer\HZJ105Diag.sed</span>
              </p>
            </div>
          </li>
          <li className="py-5 grid grid-cols-1 md:grid-cols-[200px_minmax(0,1fr)] gap-3">
            <div className="text-sm font-semibold text-ink">4. Verify Mini VCI J2534 Driver</div>
            <div className="text-sm text-ink-secondary leading-relaxed space-y-2">
              <p>
                The C# app uses the official SAE J2534-1 v04.04 interface. Your Mini VCI USB cable still needs its vendor hardware driver (<span className="font-mono text-xs text-ink">MVCI32.dll</span> + FTDI USB-serial driver) registered under:
              </p>
              <pre className="bg-[#fafbfc] border border-border-hairline rounded-md p-3 font-mono text-xs text-ink overflow-x-auto">
{`HKLM\\SOFTWARE\\WOW6432Node\\PassThruSupport.04.04`}
              </pre>
              <p className="text-xs text-ink-muted">
                Tip: Run <span className="font-mono">{exeName} /diag</span> to export <span className="font-mono">j2534_check.txt</span> confirming 32-bit process bitness and detected PassThru DLL paths.
              </p>
            </div>
          </li>
        </ol>
      </section>

      <section className="bg-surface border border-border-hairline rounded-lg p-6">
        <h3 className="text-base font-semibold text-ink mb-3">Why C# + Native Setup.exe Instead of .MSI?</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm text-ink-secondary leading-relaxed">
          <div>
            <div className="font-semibold text-ink text-xs mb-1">Pure C# Self-Contained Setup.exe</div>
            <p>
              Built with zero external tooling using only Windows’ preinstalled <span className="font-mono text-xs">csc.exe</span>. Still integrates natively with Windows Add/Remove Programs, UAC elevation, Start Menu/Desktop shortcuts, and silent CLI deployment.
            </p>
          </div>
          <div className="md:border-l md:border-border-hairline md:pl-6">
            <div className="font-semibold text-ink text-xs mb-1">Optional Visual Studio / IExpress</div>
            <p>
              Also includes <span className="font-mono text-xs">HZJ105Diag.sln</span> + <span className="font-mono text-xs">.csproj</span> for developers using Visual Studio, plus <span className="font-mono text-xs">HZJ105Diag.sed</span> for Windows’ built-in <span className="font-mono text-xs">iexpress.exe</span> packager. No WiX/Inno/NSIS download needed.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
