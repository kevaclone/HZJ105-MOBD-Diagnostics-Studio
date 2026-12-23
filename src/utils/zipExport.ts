import JSZip from 'jszip';
import { InstallerConfig, ProjectFile } from '../types';

export async function downloadProjectZip(files: ProjectFile[], config: InstallerConfig): Promise<void> {
  const zip = new JSZip();
  const rootName = config.productFolder.replace(/[^a-zA-Z0-9_-]+/g, '-') || 'HZJ105-MOBD-Diagnostics';
  const root = zip.folder(rootName);
  if (!root) return;

  for (const f of files) {
    // Normalize line endings to CRLF for Windows Notepad / csc.exe / batch friendliness
    const normalized = f.content.replace(/\r?\n/g, '\r\n');
    root.file(f.path, normalized);
  }

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  triggerBlobDownload(blob, `${rootName}-CSharp-Source.zip`);
}

export function downloadSingleFile(file: ProjectFile): void {
  const normalized = file.content.replace(/\r?\n/g, '\r\n');
  const blob = new Blob([normalized], { type: 'text/plain;charset=utf-8' });
  triggerBlobDownload(blob, file.name);
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
