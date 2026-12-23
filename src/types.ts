export type WorkspaceTab = 'source' | 'installer' | 'protocol' | 'pinout' | 'build';

export type FileGroup = 'App Source' | 'J2534 & M-OBD' | 'Native Installer' | 'Build & Project';

export type FileLanguage = 'csharp' | 'xml' | 'batch' | 'ini' | 'markdown';

export interface ProjectFile {
  path: string;
  name: string;
  group: FileGroup;
  language: FileLanguage;
  summary: string;
  compatNote: string;
  content: string;
}

export interface InstallerConfig {
  appName: string;
  productFolder: string;
  version: string;
  publisher: string;
  exeName: string;
  setupExeName: string;
  createStartMenuShortcut: boolean;
  createDesktopShortcut: boolean;
  checkJ2534Driver: boolean;
  requireAdmin: boolean;
  registerAddRemovePrograms: boolean;
  supportSilentFlag: boolean;
}

export interface DlcPinSpec {
  id: string;
  label: string;
  row: 1 | 2 | 3;
  col: number;
  obd2Pin?: number;
  wireRole: 'power' | 'ground' | 'kline' | 'lline' | 'blink' | 'signal' | 'unused';
  functionName: string;
  hzj105Note: string;
  voltageKeyOn: string;
  cheapAdapterStatus: 'Usually Wired' | 'Sometimes Wired' | 'Not Wired' | 'Check Continuity';
}

export interface EcuModule {
  id: string;
  name: string;
  addressHex: string;
  addressByte: number;
  presentOnHzj105: string;
  notes: string;
}

export interface BlinkCodeEntry {
  system: 'Engine (TE1-E1)' | 'ABS (TC-E1)' | 'SRS Airbag (TC-AB)' | 'A442F ECT (TT-E1)';
  code: string;
  flashPattern: string;
  meaning: string;
  hzj105Guidance: string;
}

export interface ProtocolLogEntry {
  id: number;
  timestamp: string;
  direction: 'INFO' | 'IOCTL' | 'TX' | 'RX' | 'WARN' | 'ERR';
  bytes: string;
  description: string;
}
