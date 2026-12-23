# HZJ105 MOBD Diagnostics

A lightweight, pure C# WinForms diagnostic tool for the **1999 Toyota LandCruiser HZJ105** (Windows 7 SP1 – Windows 11, 32-bit x86) connecting through a **22-pin DLC1 to 16-pin OBD2 adapter** and a **Mini VCI J2534** (`MVCI32.dll`) cable.

Built strictly in **C# 5** using only built-in **.NET Framework 4.x** libraries—both the diagnostic app and its self-contained native Windows installer compile with Windows' preinstalled `csc.exe` and **zero third-party tools or NuGet packages**.

---

## Features

- **J2534 PassThru v04.04 Engine** — Dynamic x86 loader for `MVCI32.dll` and any driver registered under `HKLM\SOFTWARE\WOW6432Node\PassThruSupport.04.04`.
- **Battery Voltage Check (`READ_VBATT`)** — Confirms your 22-pin-to-16-pin adapter delivers `+B` (12 V) and ground (`E1`) before probing ECUs.
- **Toyota M-OBD / K-Line Diagnostics (10.4 kbps)** — Supports ISO 14230 Fast Init, ISO 14230 5-Baud Init, and ISO 9141 5-Baud Init with automatic module sweeping across Toyota ECU addresses (`0x10`, `0x11`, `0x18`, `0x28`, `0x40`, `0x58`, `0x60`).
- **Session & Frame Tools** — `TesterPresent (0x3E)` keep-alive, DTC read/clear (`0x13`/`0x14` with OBD-II `0x03`/`0x04` fallback), M-OBD `ReadDataByLocalIdentifier (0x21)` scanner, raw hex frame sender with automatic ISO 14230 checksum, and log export.
- **Offline Blink-Code Decoder** — Built-in lookup for:
  - **Engine / Emission (`TE1–E1`)**
  - **ABS (`TC–E1`)**
  - **SRS Airbag (`TC–AB`)**
  - **A442F ECT 4-Speed Auto (`TT–E1`, O/D switch ON)**
- **Native Self-Contained Windows Installer** — Single-file C# installer (`HZJ105DiagSetup.exe`) that embeds the app as a PE resource, creates Start Menu and Desktop shortcuts, checks for J2534 drivers, registers in **Add/Remove Programs**, and includes a clean `/uninstall` flow.

---

## Requirements

- **OS:** Windows 7 SP1, Windows 8.1, Windows 10, or Windows 11
- **Runtime:** .NET Framework 4.0–4.8 (preinstalled on modern Windows; built-in `csc.exe`)
- **Hardware:**
  - Toyota **22-pin DLC1 → 16-pin OBD2** adapter cable
  - **Mini VCI J2534** cable with its 32-bit vendor driver (`MVCI32.dll` + FTDI USB-serial driver) installed

> **Why x86 (32-bit) is required:** XHorse Mini VCI's `MVCI32.dll` is a 32-bit native library. A 64-bit .NET process cannot load it. Both `Build-All.bat` and `HZJ105Diag.csproj` enforce `/platform:x86`.

---

## Build & Install (Zero Third-Party Software)

1. Download or clone this repository to a local folder (e.g. `C:\HZJ105Diag`).
2. Double-click **`Build-All.bat`**.
   - Invokes `%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe` directly.
   - No Visual Studio, NuGet, WiX, Inno Setup, or NSIS required.
3. Outputs are created in `dist\`:
   - `dist\HZJ105Diag.exe` — Standalone x86 diagnostic application
   - `dist\HZJ105DiagSetup.exe` — Native Windows installer with embedded payload
4. Run `dist\HZJ105DiagSetup.exe` to install to `%ProgramFiles(x86)%\HZJ105 MOBD Diagnostics`.

### Optional Build & Packaging Methods

- **Visual Studio:** Open `HZJ105Diag.sln` and build **Release | x86**.
- **Windows IExpress (built into Windows):** Wrap the setup into a native cabinet executable:
  ```bat
  iexpress /N Installer\HZJ105Diag.sed
  ├── Build-All.bat                 # Zero-dependency csc.exe build script
├── HZJ105Diag.csproj             # Optional Visual Studio project (x86)
├── HZJ105Diag.sln                # Optional Visual Studio solution
├── src/
│   ├── Program.cs                # Entry point & /diag registry check
│   ├── App.config                # .NET 4.0–4.8 runtime config
│   ├── app.manifest              # x86 & Windows 7–11 manifest
│   ├── J2534/
│   │   ├── J2534Native.cs        # SAE J2534-1 v04.04 P/Invoke wrapper
│   │   └── J2534Registry.cs      # PassThruSupport.04.04 enumerator
│   ├── Protocol/
│   │   ├── MobdProtocol.cs       # Toyota M-OBD / KWP2000 & ISO 9141
│   │   └── BlinkCodes.cs         # Engine, ABS, SRS & A442F ECT codes
│   └── UI/
│       └── MainForm.cs           # WinForms desktop interface
└── Installer/
    ├── NativeSetup.cs            # Self-contained C# installer/uninstaller
    ├── setup.manifest            # UAC elevation & OS compatibility
    └── HZJ105Diag.sed            # Optional built-in Windows IExpress file
    
    Disclaimer
Use diagnostic and DTC-clearing functions responsibly. 
Always verify wiring continuity\with a 
multimeter before connecting adapter cables, 
and disconnect the battery for 90+ seconds 
before inspecting any SRS airbag connectors
