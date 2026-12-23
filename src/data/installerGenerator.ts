import { InstallerConfig, ProjectFile } from '../types';

function escCs(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function makeKeyName(folder: string): string {
  const cleaned = folder.replace(/[^a-zA-Z0-9]/g, '');
  return cleaned || 'HZJ105Diag';
}

export function generateInstallerAndBuildFiles(cfg: InstallerConfig): ProjectFile[] {
  const uninstallKey = makeKeyName(cfg.productFolder);
  const exeName = cfg.exeName.endsWith('.exe') ? cfg.exeName : `${cfg.exeName}.exe`;
  const setupExeName = cfg.setupExeName.endsWith('.exe') ? cfg.setupExeName : `${cfg.setupExeName}.exe`;
  const versionQuad = /^\d+\.\d+\.\d+$/.test(cfg.version) ? `${cfg.version}.0` : '1.0.0.0';
  const manifestLevel = cfg.requireAdmin ? 'requireAdministrator' : 'asInvoker';

  const nativeSetupCs = `using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Win32;

namespace HZJ105Diag.Installer
{
    static class InstallerConstants
    {
        public const string AppName = "${escCs(cfg.appName)}";
        public const string ProductFolder = "${escCs(cfg.productFolder)}";
        public const string AppVersion = "${escCs(cfg.version)}";
        public const string Publisher = "${escCs(cfg.publisher)}";
        public const string MainExeName = "${escCs(exeName)}";
        public const string ConfigFileName = "${escCs(exeName)}.config";
        public const string UninstallExeName = "Uninstall.exe";
        public const string UninstallRegKey = @"SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${escCs(uninstallKey)}";
        public const string PassThruRegKey = @"SOFTWARE\\PassThruSupport.04.04";
        public const bool DefaultDesktopShortcut = ${cfg.createDesktopShortcut ? 'true' : 'false'};
        public const bool DefaultStartMenuShortcut = ${cfg.createStartMenuShortcut ? 'true' : 'false'};
        public const bool CheckJ2534OnInstall = ${cfg.checkJ2534Driver ? 'true' : 'false'};
        public const bool RegisterAddRemovePrograms = ${cfg.registerAddRemovePrograms ? 'true' : 'false'};
        public const bool SupportSilentFlag = ${cfg.supportSilentFlag ? 'true' : 'false'};
    }

    static class SetupProgram
    {
        [STAThread]
        static int Main(string[] args)
        {
            bool isUninstall = false;
            bool isSilent = false;

            if (args != null)
            {
                for (int i = 0; i < args.Length; i++)
                {
                    string a = args[i].ToLowerInvariant();
                    if (a == "/uninstall" || a == "-uninstall" || a == "/u") isUninstall = true;
                    if (InstallerConstants.SupportSilentFlag && (a == "/silent" || a == "/s" || a == "/quiet")) isSilent = true;
                }
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            if (isUninstall)
            {
                return RunUninstallFlow(isSilent);
            }

            if (isSilent)
            {
                try
                {
                    string dir = GetDefaultInstallDir();
                    InstallEngine.Install(dir, InstallerConstants.DefaultStartMenuShortcut, InstallerConstants.DefaultDesktopShortcut, null);
                    return 0;
                }
                catch
                {
                    return 1;
                }
            }

            Application.Run(new SetupForm());
            return 0;
        }

        public static string GetDefaultInstallDir()
        {
            string baseDir = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
            if (string.IsNullOrEmpty(baseDir))
            {
                baseDir = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            }
            return Path.Combine(baseDir, InstallerConstants.ProductFolder);
        }

        private static int RunUninstallFlow(bool silent)
        {
            if (!silent)
            {
                DialogResult res = MessageBox.Show(
                    string.Format("Remove {0} {1} and its shortcuts from this computer?", InstallerConstants.AppName, InstallerConstants.AppVersion),
                    InstallerConstants.AppName + " Uninstall",
                    MessageBoxButtons.YesNo,
                    MessageBoxIcon.Question);
                if (res != DialogResult.Yes) return 0;
            }

            try
            {
                string installDir = InstallEngine.ReadInstallLocation();
                if (string.IsNullOrEmpty(installDir))
                {
                    installDir = AppDomain.CurrentDomain.BaseDirectory;
                }

                InstallEngine.RemoveShortcuts();
                InstallEngine.RemoveUninstallRegistry();

                // Delete payload files immediately.
                SafeDeleteFile(Path.Combine(installDir, InstallerConstants.MainExeName));
                SafeDeleteFile(Path.Combine(installDir, InstallerConstants.ConfigFileName));

                // Schedule self-deletion of Uninstall.exe and empty folder using built-in cmd.exe.
                string cmdArgs = string.Format(
                    "/C ping 127.0.0.1 -n 3 > NUL & del /F /Q \\"{0}\\" & rmdir \\"{1}\\"",
                    Path.Combine(installDir, InstallerConstants.UninstallExeName),
                    installDir.TrimEnd('\\\\'));

                ProcessStartInfo psi = new ProcessStartInfo("cmd.exe", cmdArgs);
                psi.CreateNoWindow = true;
                psi.WindowStyle = ProcessWindowStyle.Hidden;
                psi.UseShellExecute = false;
                Process.Start(psi);

                if (!silent)
                {
                    MessageBox.Show(InstallerConstants.AppName + " has been uninstalled.", InstallerConstants.AppName, MessageBoxButtons.OK, MessageBoxIcon.Information);
                }
                return 0;
            }
            catch (Exception ex)
            {
                if (!silent)
                {
                    MessageBox.Show("Uninstall error: " + ex.Message, InstallerConstants.AppName, MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
                return 1;
            }
        }

        private static void SafeDeleteFile(string path)
        {
            try
            {
                if (File.Exists(path)) File.Delete(path);
            }
            catch { }
        }
    }

    static class InstallEngine
    {
        public static void Install(string installDir, bool startMenu, bool desktop, Action<string> log)
        {
            Emit(log, "Creating installation folder: " + installDir);
            if (!Directory.Exists(installDir))
            {
                Directory.CreateDirectory(installDir);
            }

            string targetExe = Path.Combine(installDir, InstallerConstants.MainExeName);
            string targetCfg = Path.Combine(installDir, InstallerConstants.ConfigFileName);
            string targetUninstall = Path.Combine(installDir, InstallerConstants.UninstallExeName);

            Emit(log, "Extracting embedded " + InstallerConstants.MainExeName + "...");
            ExtractResource("PAYLOAD_EXE", targetExe);

            Emit(log, "Extracting embedded " + InstallerConstants.ConfigFileName + "...");
            ExtractResource("PAYLOAD_CFG", targetCfg);

            Emit(log, "Installing native uninstaller...");
            string selfPath = Assembly.GetExecutingAssembly().Location;
            if (!string.Equals(Path.GetFullPath(selfPath), Path.GetFullPath(targetUninstall), StringComparison.OrdinalIgnoreCase))
            {
                File.Copy(selfPath, targetUninstall, true);
            }

            if (startMenu)
            {
                Emit(log, "Creating Start Menu shortcut...");
                string programsDir = Environment.GetFolderPath(Environment.SpecialFolder.CommonPrograms);
                string shortcutPath = Path.Combine(programsDir, InstallerConstants.AppName + ".lnk");
                CreateShortcut(shortcutPath, targetExe, installDir, InstallerConstants.AppName);
            }

            if (desktop)
            {
                Emit(log, "Creating Desktop shortcut...");
                string deskDir = Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory);
                string shortcutPath = Path.Combine(deskDir, InstallerConstants.AppName + ".lnk");
                CreateShortcut(shortcutPath, targetExe, installDir, InstallerConstants.AppName);
            }

            if (InstallerConstants.RegisterAddRemovePrograms)
            {
                Emit(log, "Registering in Windows Apps & Features / Add-Remove Programs...");
                WriteUninstallRegistry(installDir, targetExe, targetUninstall);
            }

            if (InstallerConstants.CheckJ2534OnInstall)
            {
                int driverCount = CountJ2534Drivers();
                if (driverCount > 0)
                {
                    Emit(log, string.Format("Detected {0} J2534 PassThru driver(s) ready for use.", driverCount));
                }
                else
                {
                    Emit(log, "NOTE: No J2534 PassThru driver detected yet. Install your Mini VCI (MVCI32.dll) driver before connecting to the vehicle.");
                }
            }

            Emit(log, "Installation completed cleanly.");
        }

        private static void ExtractResource(string resourceName, string outputPath)
        {
            Assembly asm = Assembly.GetExecutingAssembly();
            using (Stream s = asm.GetManifestResourceStream(resourceName))
            {
                if (s == null)
                {
                    throw new InvalidOperationException("Embedded resource missing: " + resourceName + ". Rebuild using Build-All.bat.");
                }
                using (FileStream fs = new FileStream(outputPath, FileMode.Create, FileAccess.Write, FileShare.None))
                {
                    byte[] buffer = new byte[16384];
                    int read;
                    while ((read = s.Read(buffer, 0, buffer.Length)) > 0)
                    {
                        fs.Write(buffer, 0, read);
                    }
                }
            }
        }

        // Uses built-in Windows Script Host COM object via late binding (zero third-party DLLs).
        private static void CreateShortcut(string shortcutPath, string targetPath, string workingDir, string description)
        {
            Type shellType = Type.GetTypeFromProgID("WScript.Shell");
            if (shellType == null) return;
            object shell = Activator.CreateInstance(shellType);
            object shortcut = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { shortcutPath });
            Type scType = shortcut.GetType();
            scType.InvokeMember("TargetPath", BindingFlags.SetProperty, null, shortcut, new object[] { targetPath });
            scType.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, shortcut, new object[] { workingDir });
            scType.InvokeMember("Description", BindingFlags.SetProperty, null, shortcut, new object[] { description });
            scType.InvokeMember("Save", BindingFlags.InvokeMethod, null, shortcut, null);
            Marshal.FinalReleaseComObject(shortcut);
            Marshal.FinalReleaseComObject(shell);
        }

        public static void RemoveShortcuts()
        {
            try
            {
                string sm = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonPrograms), InstallerConstants.AppName + ".lnk");
                if (File.Exists(sm)) File.Delete(sm);
            }
            catch { }
            try
            {
                string dk = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory), InstallerConstants.AppName + ".lnk");
                if (File.Exists(dk)) File.Delete(dk);
            }
            catch { }
        }

        private static void WriteUninstallRegistry(string installDir, string mainExe, string uninstallExe)
        {
            long bytes = 0;
            try
            {
                if (File.Exists(mainExe)) bytes += new FileInfo(mainExe).Length;
                if (File.Exists(uninstallExe)) bytes += new FileInfo(uninstallExe).Length;
            }
            catch { }
            int kb = (int)(bytes / 1024);
            if (kb < 1) kb = 1;

            using (RegistryKey key = Registry.LocalMachine.CreateSubKey(InstallerConstants.UninstallRegKey))
            {
                if (key == null) return;
                key.SetValue("DisplayName", InstallerConstants.AppName);
                key.SetValue("DisplayVersion", InstallerConstants.AppVersion);
                key.SetValue("Publisher", InstallerConstants.Publisher);
                key.SetValue("InstallLocation", installDir);
                key.SetValue("DisplayIcon", mainExe);
                key.SetValue("UninstallString", string.Format("\\"{0}\\" /uninstall", uninstallExe));
                key.SetValue("EstimatedSize", kb, RegistryValueKind.DWord);
                key.SetValue("NoModify", 1, RegistryValueKind.DWord);
                key.SetValue("NoRepair", 1, RegistryValueKind.DWord);
            }
        }

        public static string ReadInstallLocation()
        {
            try
            {
                using (RegistryKey key = Registry.LocalMachine.OpenSubKey(InstallerConstants.UninstallRegKey, false))
                {
                    if (key == null) return "";
                    return Convert.ToString(key.GetValue("InstallLocation", ""));
                }
            }
            catch
            {
                return "";
            }
        }

        public static void RemoveUninstallRegistry()
        {
            try
            {
                Registry.LocalMachine.DeleteSubKeyTree(InstallerConstants.UninstallRegKey, false);
            }
            catch { }
        }

        public static int CountJ2534Drivers()
        {
            try
            {
                using (RegistryKey root = Registry.LocalMachine.OpenSubKey(InstallerConstants.PassThruRegKey, false))
                {
                    if (root == null) return 0;
                    return root.GetSubKeyNames().Length;
                }
            }
            catch
            {
                return 0;
            }
        }

        private static void Emit(Action<string> log, string msg)
        {
            if (log != null) log(msg);
        }
    }

    public class SetupForm : Form
    {
        private TextBox _txtPath;
        private CheckBox _chkStartMenu;
        private CheckBox _chkDesktop;
        private CheckBox _chkLaunch;
        private TextBox _txtLog;
        private Button _btnInstall;
        private Button _btnClose;
        private bool _installed = false;

        public SetupForm()
        {
            Text = string.Format("{0} {1} - Setup", InstallerConstants.AppName, InstallerConstants.AppVersion);
            StartPosition = FormStartPosition.CenterScreen;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            Size = new Size(560, 400);
            Font = new Font("Segoe UI", 9F);
            BackColor = Color.FromArgb(245, 246, 248);

            Panel header = new Panel();
            header.Dock = DockStyle.Top;
            header.Height = 68;
            header.BackColor = Color.White;

            Label title = new Label();
            title.Text = InstallerConstants.AppName;
            title.Font = new Font("Segoe UI", 13F, FontStyle.Bold);
            title.ForeColor = Color.FromArgb(29, 78, 107);
            title.Location = new Point(18, 12);
            title.Size = new Size(500, 26);
            header.Controls.Add(title);

            Label sub = new Label();
            sub.Text = string.Format("Version {0}  ·  {1}  ·  Windows 7 SP1 or later (x86)", InstallerConstants.AppVersion, InstallerConstants.Publisher);
            sub.ForeColor = Color.FromArgb(71, 82, 94);
            sub.Location = new Point(18, 40);
            sub.Size = new Size(510, 20);
            header.Controls.Add(sub);

            Label lblDir = new Label();
            lblDir.Text = "Install destination:";
            lblDir.Location = new Point(18, 86);
            lblDir.Size = new Size(140, 20);

            _txtPath = new TextBox();
            _txtPath.Text = SetupProgram.GetDefaultInstallDir();
            _txtPath.Location = new Point(18, 108);
            _txtPath.Size = new Size(424, 24);

            Button btnBrowse = new Button();
            btnBrowse.Text = "Browse...";
            btnBrowse.Location = new Point(450, 107);
            btnBrowse.Size = new Size(82, 26);
            btnBrowse.Click += delegate
            {
                FolderBrowserDialog fbd = new FolderBrowserDialog();
                fbd.SelectedPath = _txtPath.Text;
                if (fbd.ShowDialog(this) == DialogResult.OK)
                {
                    _txtPath.Text = Path.Combine(fbd.SelectedPath, InstallerConstants.ProductFolder);
                }
            };

            _chkStartMenu = new CheckBox();
            _chkStartMenu.Text = "Create Start Menu shortcut";
            _chkStartMenu.Checked = InstallerConstants.DefaultStartMenuShortcut;
            _chkStartMenu.Location = new Point(18, 144);
            _chkStartMenu.Size = new Size(210, 22);

            _chkDesktop = new CheckBox();
            _chkDesktop.Text = "Create Desktop shortcut";
            _chkDesktop.Checked = InstallerConstants.DefaultDesktopShortcut;
            _chkDesktop.Location = new Point(236, 144);
            _chkDesktop.Size = new Size(210, 22);

            _chkLaunch = new CheckBox();
            _chkLaunch.Text = "Launch application when setup finishes";
            _chkLaunch.Checked = true;
            _chkLaunch.Location = new Point(18, 169);
            _chkLaunch.Size = new Size(300, 22);

            _txtLog = new TextBox();
            _txtLog.Multiline = true;
            _txtLog.ReadOnly = true;
            _txtLog.ScrollBars = ScrollBars.Vertical;
            _txtLog.Font = new Font("Consolas", 8.5F);
            _txtLog.Location = new Point(18, 200);
            _txtLog.Size = new Size(514, 108);
            _txtLog.BackColor = Color.White;

            if (InstallerConstants.CheckJ2534OnInstall)
            {
                int count = InstallEngine.CountJ2534Drivers();
                _txtLog.AppendText(count > 0
                    ? string.Format("Ready. Found {0} J2534 PassThru driver(s) in registry.\\r\\n", count)
                    : "Ready. No J2534 PassThru driver detected yet (install Mini VCI driver separately).\\r\\n");
            }
            else
            {
                _txtLog.AppendText("Ready to install.\\r\\n");
            }

            _btnInstall = new Button();
            _btnInstall.Text = "Install";
            _btnInstall.Location = new Point(352, 322);
            _btnInstall.Size = new Size(86, 28);
            _btnInstall.Click += OnInstallClick;

            _btnClose = new Button();
            _btnClose.Text = "Cancel";
            _btnClose.Location = new Point(446, 322);
            _btnClose.Size = new Size(86, 28);
            _btnClose.Click += OnCloseClick;

            Controls.Add(header);
            Controls.Add(lblDir);
            Controls.Add(_txtPath);
            Controls.Add(btnBrowse);
            Controls.Add(_chkStartMenu);
            Controls.Add(_chkDesktop);
            Controls.Add(_chkLaunch);
            Controls.Add(_txtLog);
            Controls.Add(_btnInstall);
            Controls.Add(_btnClose);
        }

        private void OnInstallClick(object sender, EventArgs e)
        {
            if (_installed)
            {
                FinishAndMaybeLaunch();
                return;
            }

            _btnInstall.Enabled = false;
            try
            {
                InstallEngine.Install(
                    _txtPath.Text.Trim(),
                    _chkStartMenu.Checked,
                    _chkDesktop.Checked,
                    delegate(string msg) { _txtLog.AppendText(msg + "\\r\\n"); });

                _installed = true;
                _btnInstall.Text = "Finish";
                _btnInstall.Enabled = true;
                _btnClose.Enabled = false;
            }
            catch (Exception ex)
            {
                _txtLog.AppendText("ERROR: " + ex.Message + "\\r\\n");
                MessageBox.Show(this, ex.Message, Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
                _btnInstall.Enabled = true;
            }
        }

        private void OnCloseClick(object sender, EventArgs e)
        {
            Close();
        }

        private void FinishAndMaybeLaunch()
        {
            if (_chkLaunch.Checked)
            {
                try
                {
                    string exe = Path.Combine(_txtPath.Text.Trim(), InstallerConstants.MainExeName);
                    if (File.Exists(exe)) Process.Start(exe);
                }
                catch { }
            }
            Close();
        }
    }
}
`;

  const setupManifest = `<?xml version="1.0" encoding="utf-8"?>
<assembly manifestVersion="1.0" xmlns="urn:schemas-microsoft-com:asm.v1">
  <assemblyIdentity version="${versionQuad}" name="${uninstallKey}.Setup" processorArchitecture="x86" />
  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v2">
    <security>
      <requestedPrivileges xmlns="urn:schemas-microsoft-com:asm.v3">
        <requestedExecutionLevel level="${manifestLevel}" uiAccess="false" />
      </requestedPrivileges>
    </security>
  </trustInfo>
  <compatibility xmlns="urn:schemas-microsoft-com:compatibility.v1">
    <application>
      <supportedOS Id="{35138b9a-5d96-4fbd-8e2d-a2440225f93a}" />
      <supportedOS Id="{4a2f28e3-53b9-4441-ba9c-d69d4a4a6e38}" />
      <supportedOS Id="{1f676c76-80e1-4239-95bb-83d0f6d0da78}" />
      <supportedOS Id="{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}" />
    </application>
  </compatibility>
</assembly>
`;

  const iexpressSed = `[Version]
Class=IEXPRESS
SEDVersion=3
[Options]
PackagePurpose=InstallApp
ShowInstallProgramWindow=1
HideExtractAnimation=1
UseLongFileName=1
InsideCompressed=0
CAB_FixedSize=0
CAB_ResvCodeSigning=0
RebootMode=N
InstallPrompt=
DisplayLicense=
FinishMessage=
TargetName=dist\\${uninstallKey}_IExpress_Package.exe
FriendlyName=${cfg.appName} ${cfg.version}
AppLaunched=${setupExeName}
PostInstallCmd=<None>
AdminQuietInstCmd=${setupExeName} /silent
UserQuietInstCmd=
SourceFiles=SourceFiles
[SourceFiles]
SourceFiles0=dist\\
[SourceFiles0]
%FILE0%=
[Strings]
FILE0="${setupExeName}"
`;

  const buildBat = `@echo off
setlocal enabledelayedexpansion
title Build ${cfg.appName} (Zero Third-Party Tools)

echo ================================================================
echo  Building ${cfg.appName} v${cfg.version} (x86 / Windows 7+)
echo  Using ONLY Windows built-in .NET Framework 4 C# compiler (csc.exe)
echo ================================================================

set "CSC=%WINDIR%\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe"
if not exist "%CSC%" (
    echo [ERROR] Built-in .NET 4 C# compiler not found at:
    echo         %CSC%
    echo Install .NET Framework 4.x Developer/Runtime on Windows 7 SP1.
    pause
    exit /b 1
)

if not exist "dist" mkdir "dist"

echo [1/3] Compiling diagnostic app: dist\\${exeName} (x86)...
"%CSC%" /nologo /target:winexe /platform:x86 /optimize+ ^
  /out:"dist\\${exeName}" ^
  /win32manifest:"src\\app.manifest" ^
  /reference:System.dll ^
  /reference:System.Drawing.dll ^
  /reference:System.Windows.Forms.dll ^
  src\\Program.cs ^
  src\\J2534\\J2534Native.cs ^
  src\\J2534\\J2534Registry.cs ^
  src\\Protocol\\MobdProtocol.cs ^
  src\\Protocol\\BlinkCodes.cs ^
  src\\UI\\MainForm.cs

if errorlevel 1 (
    echo [ERROR] Failed to compile ${exeName}.
    pause
    exit /b 1
)

copy /Y "src\\App.config" "dist\\${exeName}.config" > NUL

echo [2/3] Compiling self-contained native C# installer: dist\\${setupExeName}...
"%CSC%" /nologo /target:winexe /platform:x86 /optimize+ ^
  /out:"dist\\${setupExeName}" ^
  /win32manifest:"Installer\\setup.manifest" ^
  /resource:"dist\\${exeName}",PAYLOAD_EXE ^
  /resource:"dist\\${exeName}.config",PAYLOAD_CFG ^
  /reference:System.dll ^
  /reference:System.Drawing.dll ^
  /reference:System.Windows.Forms.dll ^
  Installer\\NativeSetup.cs

if errorlevel 1 (
    echo [ERROR] Failed to compile ${setupExeName}.
    pause
    exit /b 1
)

echo [3/3] Build succeeded!
echo.
echo   App Executable : dist\\${exeName}
echo   Native Setup   : dist\\${setupExeName}
echo.
echo Double-click dist\\${setupExeName} to install cleanly on Windows 7 SP1 - 11.
echo (Optional) Run: iexpress /N Installer\\HZJ105Diag.sed
echo.
pause
`;

  const csproj = `<Project ToolsVersion="15.0" xmlns="http://schemas.microsoft.com/developer/msbuild/2003">
  <Import Project="$(MSBuildExtensionsPath)\\$(MSBuildToolsVersion)\\Microsoft.Common.props" Condition="Exists('$(MSBuildExtensionsPath)\\$(MSBuildToolsVersion)\\Microsoft.Common.props')" />
  <PropertyGroup>
    <Configuration Condition=" '$(Configuration)' == '' ">Release</Configuration>
    <Platform Condition=" '$(Platform)' == '' ">x86</Platform>
    <OutputType>WinExe</OutputType>
    <RootNamespace>HZJ105Diag</RootNamespace>
    <AssemblyName>${exeName.replace(/\.exe$/i, '')}</AssemblyName>
    <TargetFrameworkVersion>v4.7.2</TargetFrameworkVersion>
    <PlatformTarget>x86</PlatformTarget>
    <Prefer32Bit>true</Prefer32Bit>
    <ApplicationManifest>src\\app.manifest</ApplicationManifest>
    <OutputPath>dist\\</OutputPath>
  </PropertyGroup>
  <PropertyGroup Condition=" '$(Configuration)|$(Platform)' == 'Release|x86' ">
    <Optimize>true</Optimize>
    <DefineConstants>TRACE</DefineConstants>
  </PropertyGroup>
  <PropertyGroup Condition=" '$(Configuration)|$(Platform)' == 'Debug|x86' ">
    <DebugSymbols>true</DebugSymbols>
    <Optimize>false</Optimize>
    <DefineConstants>DEBUG;TRACE</DefineConstants>
  </PropertyGroup>
  <ItemGroup>
    <Reference Include="System" />
    <Reference Include="System.Drawing" />
    <Reference Include="System.Windows.Forms" />
  </ItemGroup>
  <ItemGroup>
    <Compile Include="src\\Program.cs" />
    <Compile Include="src\\J2534\\J2534Native.cs" />
    <Compile Include="src\\J2534\\J2534Registry.cs" />
    <Compile Include="src\\Protocol\\MobdProtocol.cs" />
    <Compile Include="src\\Protocol\\BlinkCodes.cs" />
    <Compile Include="src\\UI\\MainForm.cs" />
    <None Include="src\\App.config" />
    <None Include="src\\app.manifest" />
  </ItemGroup>
  <Import Project="$(MSBuildToolsPath)\\Microsoft.CSharp.targets" />
</Project>
`;

  const sln = `Microsoft Visual Studio Solution File, Format Version 12.00
# Visual Studio Version 17
VisualStudioVersion = 17.0.31903.59
MinimumVisualStudioVersion = 10.0.40219.1
Project("{FAE04EC0-301F-11D3-BF4B-00C04F79EFBC}") = "HZJ105Diag", "HZJ105Diag.csproj", "{B9A54F2D-1999-4105-A1HZ-000000105001}"
EndProject
Global
	GlobalSection(SolutionConfigurationPlatforms) = preSolution
		Debug|x86 = Debug|x86
		Release|x86 = Release|x86
	EndGlobalSection
	GlobalSection(ProjectConfigurationPlatforms) = postSolution
		{B9A54F2D-1999-4105-A1HZ-000000105001}.Debug|x86.ActiveCfg = Debug|x86
		{B9A54F2D-1999-4105-A1HZ-000000105001}.Debug|x86.Build.0 = Debug|x86
		{B9A54F2D-1999-4105-A1HZ-000000105001}.Release|x86.ActiveCfg = Release|x86
		{B9A54F2D-1999-4105-A1HZ-000000105001}.Release|x86.Build.0 = Release|x86
	EndGlobalSection
EndGlobal
`;

  const readme = `# ${cfg.appName}

A lightweight, pure C# WinForms diagnostic tool for the **1999 Toyota LandCruiser HZJ105** (Windows 7 SP1 – Windows 11, 32-bit x86) connecting through a **22-pin DLC1 to 16-pin OBD2 adapter** and a **Mini VCI J2534** (\`MVCI32.dll\`) cable.

Built strictly in **C# 5** using only built-in **.NET Framework 4.x** libraries—both the diagnostic app and its self-contained native Windows installer compile with Windows' preinstalled \`csc.exe\` and **zero third-party tools or NuGet packages**.

---

## Features

- **J2534 PassThru v04.04 Engine** — Dynamic x86 loader for \`MVCI32.dll\` and any driver registered under \`HKLM\\SOFTWARE\\WOW6432Node\\PassThruSupport.04.04\`.
- **Battery Voltage Check (\`READ_VBATT\`)** — Confirms your 22-pin-to-16-pin adapter delivers \`+B\` (12 V) and ground (\`E1\`) before probing ECUs.
- **Toyota M-OBD / K-Line Diagnostics (10.4 kbps)** — Supports ISO 14230 Fast Init, ISO 14230 5-Baud Init, and ISO 9141 5-Baud Init with automatic module sweeping across Toyota ECU addresses (\`0x10\`, \`0x11\`, \`0x18\`, \`0x28\`, \`0x40\`, \`0x58\`, \`0x60\`).
- **Session & Frame Tools** — \`TesterPresent (0x3E)\` keep-alive, DTC read/clear (\`0x13\`/\`0x14\` with OBD-II \`0x03\`/\`0x04\` fallback), M-OBD \`ReadDataByLocalIdentifier (0x21)\` scanner, raw hex frame sender with automatic ISO 14230 checksum, and log export.
- **Offline Blink-Code Decoder** — Built-in lookup for:
  - **Engine / Emission (\`TE1–E1\`)**
  - **ABS (\`TC–E1\`)**
  - **SRS Airbag (\`TC–AB\`)**
  - **A442F ECT 4-Speed Auto (\`TT–E1\`, O/D switch ON)**
- **Native Self-Contained Windows Installer** — Single-file C# installer (\`${setupExeName}\`) that embeds the app as a PE resource, creates Start Menu and Desktop shortcuts, checks for J2534 drivers, registers in **Add/Remove Programs**, and includes a clean \`/uninstall\` flow.

---

## Requirements

- **OS:** Windows 7 SP1, Windows 8.1, Windows 10, or Windows 11
- **Runtime:** .NET Framework 4.0–4.8 (preinstalled on modern Windows; built-in \`csc.exe\`)
- **Hardware:**
  - Toyota **22-pin DLC1 → 16-pin OBD2** adapter cable
  - **Mini VCI J2534** cable with its 32-bit vendor driver (\`MVCI32.dll\` + FTDI USB-serial driver) installed

> **Why x86 (32-bit) is required:** XHorse Mini VCI's \`MVCI32.dll\` is a 32-bit native library. A 64-bit .NET process cannot load it. Both \`Build-All.bat\` and \`HZJ105Diag.csproj\` enforce \`/platform:x86\`.

---

## Build & Install (Zero Third-Party Software)

1. Download or clone this repository to a local folder (e.g. \`C:\\HZJ105Diag\`).
2. Double-click **\`Build-All.bat\`**.
   - Invokes \`%WINDIR%\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe\` directly.
   - No Visual Studio, NuGet, WiX, Inno Setup, or NSIS required.
3. Outputs are created in \`dist\\\`:
   - \`dist\\${exeName}\` — Standalone x86 diagnostic application
   - \`dist\\${setupExeName}\` — Native Windows installer with embedded payload
4. Run \`dist\\${setupExeName}\` to install to \`%ProgramFiles(x86)%\\${cfg.productFolder}\`.

### Optional Build & Packaging Methods

- **Visual Studio:** Open \`HZJ105Diag.sln\` and build **Release | x86**.
- **Windows IExpress (built into Windows):** Wrap the setup into a native cabinet executable:
  \`\`\`bat
  iexpress /N Installer\\HZJ105Diag.sed
  \`\`\`

### Command-Line Flags

| Binary | Flag | Purpose |
| :--- | :--- | :--- |
| \`${exeName}\` | \`/diag\` | Exports \`j2534_check.txt\` with process bitness and detected J2534 DLLs |
| \`${setupExeName}\` | \`/silent\` | Unattended install using default options |
| \`Uninstall.exe\` | \`/uninstall\` | Removes files, shortcuts, and Add/Remove Programs registry key |

---

## 22-Pin DLC1 → 16-Pin OBD2 Pinout

| DLC1 Pin | OBD2 Pin | Signal | Notes |
| :--- | :--- | :--- | :--- |
| \`+B\` | Pin 16 | Switched +12 V | Powers Mini VCI; expect 12.2–12.8 V with IGN ON |
| \`E1\` | Pins 4 & 5 | Ground | Chassis and signal ground reference |
| \`OP2\` | Pin 7 | K-Line / \`SIL\` | Primary M-OBD serial line (verify a brass pin exists in DLC1) |
| \`OP3\` | Pin 15 | L-Line (optional) | Used on some ISO 9141/14230 adapter cables |
| \`TE1\` | — | Engine blink trigger | Bridge to \`E1\` with IGN ON |
| \`TC\` | — | ABS / SRS blink trigger | Bridge to \`E1\` with IGN ON |
| \`TT\` | — | A442F ECT blink trigger | Bridge to \`E1\` with O/D switch ON & IGN ON |

---

## 1999 HZJ105 / 1HD-T / A442F Hardware Notes

- **Mechanical Injection Pump (1HZ / 1HD-T):** The 1999 HZJ105 1HZ and swapped 1HD-T use mechanical rotary pumps. Many base trucks have no serial K-line ECU connected to \`OP2\` for engine data—use **Read +B Voltage** first, then **Sweep Modules** to see which modules respond on your trim.
- **Flashing Immobilizer Light After 1HD-T Swap:** Neither this tool nor Toyota Techstream can permanently code out the immobilizer through the DLC1 port. The chassis transponder/body ECU keeps flashing because the original fuel-pump immobilizer module is gone. Standard fixes are unplugging the standalone transponder ECU (if locks/starter-cut aren't routed through it) or removing/depinning the dash security indicator.
- **Glow Plug Controller:** On 1HZ/1HD-T engines the pre-heat timer box is typically a standalone analog controller (not on the K-line bus). Diagnose the \`GLOW\` fusible link, relay output, dedicated coolant temp sender, and timer board capacitors/solder joints with a multimeter.
- **Future A442F 4-Speed Auto Swap:** Hydraulic A442F gearboxes have no TCM. Electronic **ECT A442F** boxes output \`O/D OFF\` blink codes when bridging \`TT–E1\` (O/D switch ON, IGN ON) and clear by pulling the 10A \`DOME\` fuse for 10–30 seconds. All common ECT codes (\`31\`, \`41\`, \`42\`, \`46\`, \`61–64\`) are included in the app's **Blink Codes** tab.

---

## Project Structure

\`\`\`text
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
\`\`\`

---

## Disclaimer

Use diagnostic and DTC-clearing functions responsibly. Always verify wiring continuity with a multimeter before connecting adapter cables, and disconnect the battery for 90+ seconds before inspecting any SRS airbag connectors.
`;

  return [
    {
      path: 'Installer/NativeSetup.cs',
      name: 'NativeSetup.cs',
      group: 'Native Installer',
      language: 'csharp',
      summary: 'Self-contained native C# Windows Installer & Uninstaller. Embeds the diagnostic EXE as a PE resource, creates Start Menu/Desktop shortcuts via WScript.Shell COM, registers Add/Remove Programs, and checks for J2534 drivers.',
      compatNote: `Strict C# 5 · Target: ${setupExeName} · Zero third-party tools`,
      content: nativeSetupCs,
    },
    {
      path: 'Installer/setup.manifest',
      name: 'setup.manifest',
      group: 'Native Installer',
      language: 'xml',
      summary: `UAC execution manifest (${manifestLevel}) and Windows 7–11 compatibility declarations for ${setupExeName}.`,
      compatNote: 'x86 assembly manifest',
      content: setupManifest,
    },
    {
      path: 'Installer/HZJ105Diag.sed',
      name: 'HZJ105Diag.sed',
      group: 'Native Installer',
      language: 'ini',
      summary: 'Optional directive for Windows built-in IExpress (System32\\iexpress.exe) to wrap the setup into a native cabinet executable without NSIS/Inno/WiX.',
      compatNote: 'Built into Windows 7–11',
      content: iexpressSed,
    },
    {
      path: 'Build-All.bat',
      name: 'Build-All.bat',
      group: 'Build & Project',
      language: 'batch',
      summary: 'One-click Windows batch script that compiles both the x86 diagnostic EXE and the self-contained C# installer using Windows’ built-in csc.exe.',
      compatNote: 'No Visual Studio or third-party tools required',
      content: buildBat,
    },
    {
      path: 'HZJ105Diag.csproj',
      name: 'HZJ105Diag.csproj',
      group: 'Build & Project',
      language: 'xml',
      summary: 'Optional MSBuild / Visual Studio project file targeting .NET Framework 4.7.2 on x86.',
      compatNote: 'Compatible with VS 2017–2022',
      content: csproj,
    },
    {
      path: 'HZJ105Diag.sln',
      name: 'HZJ105Diag.sln',
      group: 'Build & Project',
      language: 'ini',
      summary: 'Optional Visual Studio solution file preconfigured for x86 Debug/Release.',
      compatNote: 'Standard VS solution format',
      content: sln,
    },
    {
      path: 'README.md',
      name: 'README.md',
      group: 'Build & Project',
      language: 'markdown',
      summary: 'Complete build, Mini VCI x86 driver verification, and 1999 HZJ105 22-pin DLC1 connection guide.',
      compatNote: 'Bundled at root of downloaded ZIP',
      content: readme,
    },
  ];
}
