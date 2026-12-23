import { ProjectFile } from '../types';

const J2534_NATIVE_CS = `using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;

namespace HZJ105Diag.J2534
{
    public static class J2534Constants
    {
        // Protocols (SAE J2534-1 v04.04)
        public const uint PROTOCOL_J1850VPW = 1;
        public const uint PROTOCOL_J1850PWM = 2;
        public const uint PROTOCOL_ISO9141 = 3;
        public const uint PROTOCOL_ISO14230 = 4;
        public const uint PROTOCOL_CAN = 5;
        public const uint PROTOCOL_ISO15765 = 6;

        // Connect flags
        public const uint CONNECT_FLAG_ISO9141_NO_CHECKSUM = 0x00000200;
        public const uint CONNECT_FLAG_ISO9141_K_LINE_ONLY = 0x00001000;

        // Filter types
        public const uint PASS_FILTER = 0x00000001;
        public const uint BLOCK_FILTER = 0x00000002;
        public const uint FLOW_CONTROL_FILTER = 0x00000003;

        // IOCTL IDs
        public const uint IOCTL_GET_CONFIG = 0x01;
        public const uint IOCTL_SET_CONFIG = 0x02;
        public const uint IOCTL_READ_VBATT = 0x03;
        public const uint IOCTL_FIVE_BAUD_INIT = 0x04;
        public const uint IOCTL_FAST_INIT = 0x05;
        public const uint IOCTL_CLEAR_TX_BUFFER = 0x07;
        public const uint IOCTL_CLEAR_RX_BUFFER = 0x08;
        public const uint IOCTL_CLEAR_MSG_FILTERS = 0x0A;

        // Config parameters
        public const uint CONFIG_DATA_RATE = 0x01;
        public const uint CONFIG_LOOPBACK = 0x03;
        public const uint CONFIG_P1_MIN = 0x06;
        public const uint CONFIG_P1_MAX = 0x07;
        public const uint CONFIG_P2_MIN = 0x08;
        public const uint CONFIG_P2_MAX = 0x09;
        public const uint CONFIG_P3_MIN = 0x0A;
        public const uint CONFIG_P3_MAX = 0x0B;
        public const uint CONFIG_P4_MIN = 0x0C;
        public const uint CONFIG_P4_MAX = 0x0D;
        public const uint CONFIG_W0 = 0x19;
        public const uint CONFIG_W1 = 0x0E;
        public const uint CONFIG_W2 = 0x0F;
        public const uint CONFIG_W3 = 0x10;
        public const uint CONFIG_W4 = 0x11;
        public const uint CONFIG_W5 = 0x12;
        public const uint CONFIG_TIDLE = 0x13;
        public const uint CONFIG_TINIL = 0x14;
        public const uint CONFIG_TWUP = 0x15;
        public const uint CONFIG_PARITY = 0x16;

        // Status return codes
        public const int STATUS_NOERROR = 0x00;
        public const int ERR_TIMEOUT = 0x09;
        public const int ERR_BUFFER_EMPTY = 0x10;
        public const int ERR_INVALID_MSG = 0x07;
        public const int ERR_DEVICE_NOT_CONNECTED = 0x08;
    }

    [StructLayout(LayoutKind.Sequential, Pack = 1)]
    public struct PassThruMsg
    {
        public uint ProtocolID;
        public uint RxStatus;
        public uint TxFlags;
        public uint Timestamp;
        public uint DataSize;
        public uint ExtraDataIndex;

        [MarshalAs(UnmanagedType.ByValArray, SizeConst = 4128)]
        public byte[] Data;

        public static PassThruMsg Create(uint protocolId, byte[] payload, uint txFlags)
        {
            PassThruMsg msg = new PassThruMsg();
            msg.ProtocolID = protocolId;
            msg.RxStatus = 0;
            msg.TxFlags = txFlags;
            msg.Timestamp = 0;
            msg.ExtraDataIndex = 0;
            msg.Data = new byte[4128];

            if (payload != null)
            {
                int copyLen = payload.Length;
                if (copyLen > 4128) copyLen = 4128;
                Array.Copy(payload, 0, msg.Data, 0, copyLen);
                msg.DataSize = (uint)copyLen;
            }
            return msg;
        }

        public byte[] GetPayloadBytes()
        {
            if (Data == null || DataSize == 0)
            {
                return new byte[0];
            }
            int len = (int)DataSize;
            if (len > Data.Length) len = Data.Length;
            byte[] copy = new byte[len];
            Array.Copy(Data, 0, copy, 0, len);
            return copy;
        }
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct SByteArray
    {
        public uint NumOfBytes;
        public IntPtr BytePtr;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct SConfig
    {
        public uint Parameter;
        public uint Value;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct SConfigList
    {
        public uint NumOfParams;
        public IntPtr ConfigPtr;
    }

    /// <summary>
    /// Dynamic x86 loader for SAE J2534-1 v04.04 PassThru DLLs (e.g., XHorse MVCI32.dll).
    /// Compiled strictly as x86 because Mini VCI native drivers are 32-bit.
    /// </summary>
    public sealed class J2534Session : IDisposable
    {
        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Auto)]
        private static extern IntPtr LoadLibrary(string lpFileName);

        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Ansi)]
        private static extern IntPtr GetProcAddress(IntPtr hModule, string procName);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool FreeLibrary(IntPtr hModule);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int PassThruOpenDelegate(IntPtr pName, ref uint pDeviceID);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int PassThruCloseDelegate(uint deviceID);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int PassThruConnectDelegate(uint deviceID, uint protocolID, uint flags, uint baudRate, ref uint pChannelID);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int PassThruDisconnectDelegate(uint channelID);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int PassThruReadMsgsDelegate(uint channelID, IntPtr pMsg, ref uint pNumMsgs, uint timeoutMs);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int PassThruWriteMsgsDelegate(uint channelID, IntPtr pMsg, ref uint pNumMsgs, uint timeoutMs);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int PassThruStartMsgFilterDelegate(
            uint channelID,
            uint filterType,
            ref PassThruMsg pMaskMsg,
            ref PassThruMsg pPatternMsg,
            IntPtr pFlowControlMsg,
            ref uint pFilterID);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int PassThruStopMsgFilterDelegate(uint channelID, uint filterID);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int PassThruIoctlDelegate(uint channelOrDeviceID, uint ioctlID, IntPtr pInput, IntPtr pOutput);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int PassThruReadVersionDelegate(uint deviceID, StringBuilder pFirmwareVersion, StringBuilder pDllVersion, StringBuilder pApiVersion);

        [UnmanagedFunctionPointer(CallingConvention.StdCall)]
        private delegate int PassThruGetLastErrorDelegate(StringBuilder pErrorDescription);

        private IntPtr _hModule = IntPtr.Zero;
        private uint _deviceId = 0;
        private uint _channelId = 0;
        private uint _activeProtocol = 0;
        private bool _deviceOpen = false;
        private bool _channelOpen = false;

        private PassThruOpenDelegate _open;
        private PassThruCloseDelegate _close;
        private PassThruConnectDelegate _connect;
        private PassThruDisconnectDelegate _disconnect;
        private PassThruReadMsgsDelegate _readMsgs;
        private PassThruWriteMsgsDelegate _writeMsgs;
        private PassThruStartMsgFilterDelegate _startFilter;
        private PassThruStopMsgFilterDelegate _stopFilter;
        private PassThruIoctlDelegate _ioctl;
        private PassThruReadVersionDelegate _readVersion;
        private PassThruGetLastErrorDelegate _getLastError;

        public string DllPath { get; private set; }
        public uint ActiveProtocol { get { return _activeProtocol; } }
        public bool IsDeviceOpen { get { return _deviceOpen; } }
        public bool IsChannelOpen { get { return _channelOpen; } }

        public J2534Session(string dllPath)
        {
            if (string.IsNullOrEmpty(dllPath))
            {
                throw new ArgumentException("J2534 DLL path cannot be empty.");
            }
            if (IntPtr.Size != 4)
            {
                throw new InvalidOperationException(
                    "This process is running as 64-bit. Mini VCI MVCI32.dll requires a 32-bit (x86) build.");
            }
            DllPath = dllPath;
        }

        public void Load()
        {
            if (_hModule != IntPtr.Zero) return;

            _hModule = LoadLibrary(DllPath);
            if (_hModule == IntPtr.Zero)
            {
                int err = Marshal.GetLastWin32Error();
                throw new Win32Exception(err, string.Format(
                    "Failed to load J2534 DLL '{0}' (Win32 error {1}). Verify Mini VCI drivers are installed.",
                    DllPath, err));
            }

            _open = Bind<PassThruOpenDelegate>("PassThruOpen");
            _close = Bind<PassThruCloseDelegate>("PassThruClose");
            _connect = Bind<PassThruConnectDelegate>("PassThruConnect");
            _disconnect = Bind<PassThruDisconnectDelegate>("PassThruDisconnect");
            _readMsgs = Bind<PassThruReadMsgsDelegate>("PassThruReadMsgs");
            _writeMsgs = Bind<PassThruWriteMsgsDelegate>("PassThruWriteMsgs");
            _startFilter = Bind<PassThruStartMsgFilterDelegate>("PassThruStartMsgFilter");
            _stopFilter = Bind<PassThruStopMsgFilterDelegate>("PassThruStopMsgFilter");
            _ioctl = Bind<PassThruIoctlDelegate>("PassThruIoctl");
            _readVersion = Bind<PassThruReadVersionDelegate>("PassThruReadVersion");
            _getLastError = Bind<PassThruGetLastErrorDelegate>("PassThruGetLastError");
        }

        private T Bind<T>(string exportName) where T : class
        {
            IntPtr proc = GetProcAddress(_hModule, exportName);
            if (proc == IntPtr.Zero)
            {
                throw new EntryPointNotFoundException(string.Format(
                    "DLL '{0}' does not export required J2534 function '{1}'.", DllPath, exportName));
            }
            return Marshal.GetDelegateForFunctionPointer(proc, typeof(T)) as T;
        }

        public string GetLastErrorText()
        {
            if (_getLastError == null) return "Driver not loaded.";
            StringBuilder sb = new StringBuilder(256);
            try
            {
                _getLastError(sb);
                return sb.ToString();
            }
            catch
            {
                return "Unable to retrieve PassThru error string.";
            }
        }

        public int OpenDevice()
        {
            Load();
            if (_deviceOpen) return J2534Constants.STATUS_NOERROR;
            uint id = 0;
            int rc = _open(IntPtr.Zero, ref id);
            if (rc == J2534Constants.STATUS_NOERROR)
            {
                _deviceId = id;
                _deviceOpen = true;
            }
            return rc;
        }

        public int ReadVersions(out string firmware, out string dll, out string api)
        {
            firmware = "";
            dll = "";
            api = "";
            if (!_deviceOpen) return J2534Constants.ERR_DEVICE_NOT_CONNECTED;

            StringBuilder fw = new StringBuilder(80);
            StringBuilder dl = new StringBuilder(80);
            StringBuilder ap = new StringBuilder(80);
            int rc = _readVersion(_deviceId, fw, dl, ap);
            if (rc == J2534Constants.STATUS_NOERROR)
            {
                firmware = fw.ToString();
                dll = dl.ToString();
                api = ap.ToString();
            }
            return rc;
        }

        public int ReadBatteryMillivolts(out uint millivolts)
        {
            millivolts = 0;
            if (!_deviceOpen) return J2534Constants.ERR_DEVICE_NOT_CONNECTED;

            IntPtr ptr = Marshal.AllocHGlobal(4);
            try
            {
                Marshal.WriteInt32(ptr, 0);
                int rc = _ioctl(_deviceId, J2534Constants.IOCTL_READ_VBATT, IntPtr.Zero, ptr);
                if (rc == J2534Constants.STATUS_NOERROR)
                {
                    millivolts = (uint)Marshal.ReadInt32(ptr);
                }
                return rc;
            }
            finally
            {
                Marshal.FreeHGlobal(ptr);
            }
        }

        public int ConnectChannel(uint protocolId, uint flags, uint baudRate)
        {
            DisconnectChannel();
            uint ch = 0;
            int rc = _connect(_deviceId, protocolId, flags, baudRate, ref ch);
            if (rc == J2534Constants.STATUS_NOERROR)
            {
                _channelId = ch;
                _activeProtocol = protocolId;
                _channelOpen = true;
            }
            return rc;
        }

        public int StartPassAllFilter()
        {
            if (!_channelOpen) return J2534Constants.ERR_DEVICE_NOT_CONNECTED;

            PassThruMsg mask = PassThruMsg.Create(_activeProtocol, new byte[] { 0x00 }, 0);
            PassThruMsg pattern = PassThruMsg.Create(_activeProtocol, new byte[] { 0x00 }, 0);
            uint filterId = 0;
            return _startFilter(_channelId, J2534Constants.PASS_FILTER, ref mask, ref pattern, IntPtr.Zero, ref filterId);
        }

        public int ClearBuffers()
        {
            if (!_channelOpen) return J2534Constants.ERR_DEVICE_NOT_CONNECTED;
            _ioctl(_channelId, J2534Constants.IOCTL_CLEAR_TX_BUFFER, IntPtr.Zero, IntPtr.Zero);
            return _ioctl(_channelId, J2534Constants.IOCTL_CLEAR_RX_BUFFER, IntPtr.Zero, IntPtr.Zero);
        }

        public int SetConfig(SConfig[] items)
        {
            if (!_channelOpen) return J2534Constants.ERR_DEVICE_NOT_CONNECTED;
            if (items == null || items.Length == 0) return J2534Constants.STATUS_NOERROR;

            int itemSize = Marshal.SizeOf(typeof(SConfig));
            IntPtr arrPtr = Marshal.AllocHGlobal(itemSize * items.Length);
            IntPtr listPtr = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(SConfigList)));
            try
            {
                for (int i = 0; i < items.Length; i++)
                {
                    IntPtr dest = new IntPtr(arrPtr.ToInt64() + (i * itemSize));
                    Marshal.StructureToPtr(items[i], dest, false);
                }
                SConfigList list = new SConfigList();
                list.NumOfParams = (uint)items.Length;
                list.ConfigPtr = arrPtr;
                Marshal.StructureToPtr(list, listPtr, false);

                return _ioctl(_channelId, J2534Constants.IOCTL_SET_CONFIG, listPtr, IntPtr.Zero);
            }
            finally
            {
                Marshal.FreeHGlobal(listPtr);
                Marshal.FreeHGlobal(arrPtr);
            }
        }

        public int FastInit(byte[] startRequest, out byte[] response)
        {
            response = new byte[0];
            if (!_channelOpen) return J2534Constants.ERR_DEVICE_NOT_CONNECTED;

            int msgSize = Marshal.SizeOf(typeof(PassThruMsg));
            IntPtr inPtr = Marshal.AllocHGlobal(msgSize);
            IntPtr outPtr = Marshal.AllocHGlobal(msgSize);
            try
            {
                PassThruMsg txMsg = PassThruMsg.Create(_activeProtocol, startRequest, 0);
                PassThruMsg rxMsg = PassThruMsg.Create(_activeProtocol, null, 0);
                Marshal.StructureToPtr(txMsg, inPtr, false);
                Marshal.StructureToPtr(rxMsg, outPtr, false);

                int rc = _ioctl(_channelId, J2534Constants.IOCTL_FAST_INIT, inPtr, outPtr);
                if (rc == J2534Constants.STATUS_NOERROR)
                {
                    PassThruMsg outMsg = (PassThruMsg)Marshal.PtrToStructure(outPtr, typeof(PassThruMsg));
                    response = outMsg.GetPayloadBytes();
                }
                return rc;
            }
            finally
            {
                Marshal.FreeHGlobal(outPtr);
                Marshal.FreeHGlobal(inPtr);
            }
        }

        public int FiveBaudInit(byte address, out byte[] keyBytes)
        {
            keyBytes = new byte[0];
            if (!_channelOpen) return J2534Constants.ERR_DEVICE_NOT_CONNECTED;

            IntPtr addrBuf = Marshal.AllocHGlobal(1);
            IntPtr kbBuf = Marshal.AllocHGlobal(2);
            IntPtr inArrPtr = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(SByteArray)));
            IntPtr outArrPtr = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(SByteArray)));
            try
            {
                Marshal.WriteByte(addrBuf, address);
                Marshal.WriteByte(kbBuf, 0, 0);
                Marshal.WriteByte(kbBuf, 1, 0);

                SByteArray input = new SByteArray();
                input.NumOfBytes = 1;
                input.BytePtr = addrBuf;

                SByteArray output = new SByteArray();
                output.NumOfBytes = 2;
                output.BytePtr = kbBuf;

                Marshal.StructureToPtr(input, inArrPtr, false);
                Marshal.StructureToPtr(output, outArrPtr, false);

                int rc = _ioctl(_channelId, J2534Constants.IOCTL_FIVE_BAUD_INIT, inArrPtr, outArrPtr);
                if (rc == J2534Constants.STATUS_NOERROR)
                {
                    SByteArray res = (SByteArray)Marshal.PtrToStructure(outArrPtr, typeof(SByteArray));
                    int count = (int)res.NumOfBytes;
                    if (count > 2) count = 2;
                    keyBytes = new byte[count];
                    for (int i = 0; i < count; i++)
                    {
                        keyBytes[i] = Marshal.ReadByte(kbBuf, i);
                    }
                }
                return rc;
            }
            finally
            {
                Marshal.FreeHGlobal(outArrPtr);
                Marshal.FreeHGlobal(inArrPtr);
                Marshal.FreeHGlobal(kbBuf);
                Marshal.FreeHGlobal(addrBuf);
            }
        }

        public int WriteMessage(byte[] frame, uint timeoutMs)
        {
            if (!_channelOpen) return J2534Constants.ERR_DEVICE_NOT_CONNECTED;

            int msgSize = Marshal.SizeOf(typeof(PassThruMsg));
            IntPtr ptr = Marshal.AllocHGlobal(msgSize);
            try
            {
                PassThruMsg msg = PassThruMsg.Create(_activeProtocol, frame, 0);
                Marshal.StructureToPtr(msg, ptr, false);
                uint num = 1;
                return _writeMsgs(_channelId, ptr, ref num, timeoutMs);
            }
            finally
            {
                Marshal.FreeHGlobal(ptr);
            }
        }

        public int ReadMessages(int maxCount, uint timeoutMs, out List<byte[]> frames)
        {
            frames = new List<byte[]>();
            if (!_channelOpen) return J2534Constants.ERR_DEVICE_NOT_CONNECTED;
            if (maxCount < 1) maxCount = 1;

            int msgSize = Marshal.SizeOf(typeof(PassThruMsg));
            IntPtr ptr = Marshal.AllocHGlobal(msgSize * maxCount);
            try
            {
                for (int i = 0; i < maxCount; i++)
                {
                    PassThruMsg empty = PassThruMsg.Create(_activeProtocol, null, 0);
                    IntPtr slot = new IntPtr(ptr.ToInt64() + (i * msgSize));
                    Marshal.StructureToPtr(empty, slot, false);
                }

                uint num = (uint)maxCount;
                int rc = _readMsgs(_channelId, ptr, ref num, timeoutMs);
                for (int i = 0; i < (int)num; i++)
                {
                    IntPtr slot = new IntPtr(ptr.ToInt64() + (i * msgSize));
                    PassThruMsg rx = (PassThruMsg)Marshal.PtrToStructure(slot, typeof(PassThruMsg));
                    if (rx.DataSize > 0)
                    {
                        frames.Add(rx.GetPayloadBytes());
                    }
                }
                return rc;
            }
            finally
            {
                Marshal.FreeHGlobal(ptr);
            }
        }

        public void DisconnectChannel()
        {
            if (_channelOpen && _disconnect != null)
            {
                try { _disconnect(_channelId); } catch { }
                _channelOpen = false;
                _channelId = 0;
            }
        }

        public void CloseDevice()
        {
            DisconnectChannel();
            if (_deviceOpen && _close != null)
            {
                try { _close(_deviceId); } catch { }
                _deviceOpen = false;
                _deviceId = 0;
            }
        }

        public void Dispose()
        {
            CloseDevice();
            if (_hModule != IntPtr.Zero)
            {
                try { FreeLibrary(_hModule); } catch { }
                _hModule = IntPtr.Zero;
            }
        }
    }
}
`;

const J2534_REGISTRY_CS = `using System;
using System.Collections.Generic;
using Microsoft.Win32;

namespace HZJ105Diag.J2534
{
    public class J2534DeviceInfo
    {
        public string Name { get; set; }
        public string Vendor { get; set; }
        public string FunctionLibrary { get; set; }
        public bool SupportsIso9141 { get; set; }
        public bool SupportsIso14230 { get; set; }

        public override string ToString()
        {
            string flags = "";
            if (SupportsIso9141 && SupportsIso14230) flags = " [ISO9141/14230]";
            else if (SupportsIso14230) flags = " [ISO14230]";
            else if (SupportsIso9141) flags = " [ISO9141]";
            return string.Format("{0} ({1}){2}", Name, Vendor, flags);
        }
    }

    public static class J2534Registry
    {
        // On 64-bit Windows, an x86 process automatically reads HKLM\\SOFTWARE\\WOW6432Node\\PassThruSupport.04.04.
        private const string PassThruKeyPath = @"SOFTWARE\\PassThruSupport.04.04";

        public static List<J2534DeviceInfo> DiscoverDevices()
        {
            List<J2534DeviceInfo> devices = new List<J2534DeviceInfo>();

            try
            {
                using (RegistryKey root = Registry.LocalMachine.OpenSubKey(PassThruKeyPath, false))
                {
                    if (root == null) return devices;

                    string[] subKeyNames = root.GetSubKeyNames();
                    for (int i = 0; i < subKeyNames.Length; i++)
                    {
                        using (RegistryKey sub = root.OpenSubKey(subKeyNames[i], false))
                        {
                            if (sub == null) continue;

                            string dll = Convert.ToString(sub.GetValue("FunctionLibrary", ""));
                            if (string.IsNullOrEmpty(dll)) continue;

                            J2534DeviceInfo info = new J2534DeviceInfo();
                            info.Name = Convert.ToString(sub.GetValue("Name", subKeyNames[i]));
                            info.Vendor = Convert.ToString(sub.GetValue("Vendor", "Unknown Vendor"));
                            info.FunctionLibrary = dll;
                            info.SupportsIso9141 = ReadDwordFlag(sub, "ISO9141");
                            info.SupportsIso14230 = ReadDwordFlag(sub, "ISO14230");
                            devices.Add(info);
                        }
                    }
                }
            }
            catch
            {
                // Registry access denied or absent; return whatever was enumerated.
            }

            return devices;
        }

        private static bool ReadDwordFlag(RegistryKey key, string valueName)
        {
            object val = key.GetValue(valueName, 0);
            try
            {
                return Convert.ToInt32(val) != 0;
            }
            catch
            {
                return false;
            }
        }
    }
}
`;

const MOBD_PROTOCOL_CS = `using System;
using System.Collections.Generic;
using System.Text;
using HZJ105Diag.J2534;

namespace HZJ105Diag.Protocol
{
    public class ToyotaModuleTarget
    {
        public string Name { get; private set; }
        public byte Address { get; private set; }
        public string Hzj105Note { get; private set; }

        public ToyotaModuleTarget(string name, byte address, string note)
        {
            Name = name;
            Address = address;
            Hzj105Note = note;
        }

        public override string ToString()
        {
            return string.Format("0x{0:X2} - {1}", Address, Name);
        }
    }

    public class ProtocolLogEventArgs : EventArgs
    {
        public string Direction { get; private set; }
        public string Message { get; private set; }

        public ProtocolLogEventArgs(string direction, string message)
        {
            Direction = direction;
            Message = message;
        }
    }

    public enum InitMode
    {
        AutoSweep,
        Iso14230FastInit,
        Iso14230FiveBaud,
        Iso9141FiveBaud
    }

    /// <summary>
    /// Toyota M-OBD / KWP2000 (ISO 14230) and ISO 9141 protocol handler over J2534 K-Line (OBD2 Pin 7 / DLC1 OP2).
    /// </summary>
    public class MobdProtocol
    {
        public const byte TESTER_ADDRESS = 0xF1;
        public const uint KLINE_BAUD = 10400;

        public static readonly ToyotaModuleTarget[] DefaultModules = new ToyotaModuleTarget[]
        {
            new ToyotaModuleTarget("Engine ECU (EFI / Diesel Timer)", 0x10, "Mechanical 1HZ pump usually has no K-line reply; ABS/SRS may reply."),
            new ToyotaModuleTarget("Engine Alt Address", 0x11, "Secondary physical Toyota ECU address."),
            new ToyotaModuleTarget("ABS Brake Control", 0x28, "Check GXL/RV trims with ABS fitted."),
            new ToyotaModuleTarget("Airbag / SRS", 0x58, "Dual-airbag models when SIL/OP2 is wired."),
            new ToyotaModuleTarget("Body / A-C Amplifier", 0x40, "Trim and market dependent."),
            new ToyotaModuleTarget("Immobilizer / Meter", 0x60, "Market dependent transponder unit."),
            new ToyotaModuleTarget("ECT Transmission", 0x18, "Auto ECT only (not manual R151F).")
        };

        private readonly J2534Session _session;
        private byte _targetAddress = 0x10;

        public byte TargetAddress { get { return _targetAddress; } }
        public event EventHandler<ProtocolLogEventArgs> Log;

        public MobdProtocol(J2534Session session)
        {
            if (session == null) throw new ArgumentNullException("session");
            _session = session;
        }

        private void Emit(string direction, string text)
        {
            EventHandler<ProtocolLogEventArgs> handler = Log;
            if (handler != null)
            {
                handler(this, new ProtocolLogEventArgs(direction, text));
            }
        }

        public static byte ComputeChecksum(byte[] data, int offset, int length)
        {
            int sum = 0;
            for (int i = 0; i < length; i++)
            {
                sum = (sum + data[offset + i]) & 0xFF;
            }
            return (byte)sum;
        }

        public static string ToHex(byte[] bytes)
        {
            if (bytes == null || bytes.Length == 0) return "";
            StringBuilder sb = new StringBuilder(bytes.Length * 3);
            for (int i = 0; i < bytes.Length; i++)
            {
                if (i > 0) sb.Append(' ');
                sb.Append(bytes[i].ToString("X2"));
            }
            return sb.ToString();
        }

        /// <summary>
        /// Builds an ISO 14230 physical header frame: [0x80 | len] [target] [tester] [payload...] [checksum].
        /// </summary>
        public byte[] BuildKwpFrame(byte targetAddr, byte[] payload)
        {
            int len = payload.Length;
            byte[] frame = new byte[len + 4];
            frame[0] = (byte)(0x80 | (len & 0x3F));
            frame[1] = targetAddr;
            frame[2] = TESTER_ADDRESS;
            Array.Copy(payload, 0, frame, 3, len);
            frame[frame.Length - 1] = ComputeChecksum(frame, 0, frame.Length - 1);
            return frame;
        }

        public bool TryConnect(byte targetAddress, InitMode mode)
        {
            _targetAddress = targetAddress;

            if (mode == InitMode.Iso14230FastInit || mode == InitMode.AutoSweep)
            {
                if (TryFastInit(targetAddress)) return true;
                if (mode == InitMode.Iso14230FastInit) return false;
            }

            if (mode == InitMode.Iso14230FiveBaud || mode == InitMode.AutoSweep)
            {
                if (TryFiveBaud(J2534Constants.PROTOCOL_ISO14230, targetAddress)) return true;
                if (mode == InitMode.Iso14230FiveBaud) return false;
            }

            if (mode == InitMode.Iso9141FiveBaud || mode == InitMode.AutoSweep)
            {
                if (TryFiveBaud(J2534Constants.PROTOCOL_ISO9141, targetAddress)) return true;
                if (mode == InitMode.AutoSweep && targetAddress != 0x33)
                {
                    if (TryFiveBaud(J2534Constants.PROTOCOL_ISO9141, 0x33)) return true;
                }
            }

            return false;
        }

        private bool TryFastInit(byte targetAddress)
        {
            Emit("INFO", string.Format("Trying ISO 14230 Fast Init to ECU 0x{0:X2} at {1} baud...", targetAddress, KLINE_BAUD));
            int rc = _session.ConnectChannel(
                J2534Constants.PROTOCOL_ISO14230,
                J2534Constants.CONNECT_FLAG_ISO9141_K_LINE_ONLY,
                KLINE_BAUD);

            if (rc != J2534Constants.STATUS_NOERROR)
            {
                Emit("WARN", string.Format("PassThruConnect(ISO14230) returned 0x{0:X2}: {1}", rc, _session.GetLastErrorText()));
                return false;
            }

            ConfigureToyotaTimings();
            _session.StartPassAllFilter();
            _session.ClearBuffers();

            byte[] startReq = BuildKwpFrame(targetAddress, new byte[] { 0x81 });
            Emit("TX", string.Format("FAST_INIT {0}  (StartCommunication)", ToHex(startReq)));

            byte[] resp;
            rc = _session.FastInit(startReq, out resp);
            if (rc == J2534Constants.STATUS_NOERROR && resp.Length > 0)
            {
                Emit("RX", string.Format("{0}  (Fast Init ACK)", ToHex(resp)));
                return true;
            }

            Emit("WARN", string.Format("No reply to Fast Init (rc=0x{0:X2}). {1}", rc, _session.GetLastErrorText()));
            _session.DisconnectChannel();
            return false;
        }

        private bool TryFiveBaud(uint protocolId, byte targetAddress)
        {
            string label = (protocolId == J2534Constants.PROTOCOL_ISO14230) ? "ISO 14230" : "ISO 9141";
            Emit("INFO", string.Format("Trying {0} 5-Baud Init to address 0x{1:X2} (takes ~3s)...", label, targetAddress));

            int rc = _session.ConnectChannel(protocolId, 0, KLINE_BAUD);
            if (rc != J2534Constants.STATUS_NOERROR)
            {
                Emit("WARN", string.Format("PassThruConnect({0}) returned 0x{1:X2}: {2}", label, rc, _session.GetLastErrorText()));
                return false;
            }

            ConfigureToyotaTimings();
            _session.StartPassAllFilter();
            _session.ClearBuffers();

            byte[] keyBytes;
            rc = _session.FiveBaudInit(targetAddress, out keyBytes);
            if (rc == J2534Constants.STATUS_NOERROR && keyBytes.Length > 0)
            {
                Emit("RX", string.Format("5-BAUD KeyBytes: {0}", ToHex(keyBytes)));
                return true;
            }

            Emit("WARN", string.Format("No 5-baud reply for 0x{0:X2} (rc=0x{1:X2}). {2}", targetAddress, rc, _session.GetLastErrorText()));
            _session.DisconnectChannel();
            return false;
        }

        private void ConfigureToyotaTimings()
        {
            SConfig[] cfg = new SConfig[]
            {
                new SConfig { Parameter = J2534Constants.CONFIG_P1_MAX, Value = 20 },
                new SConfig { Parameter = J2534Constants.CONFIG_P2_MAX, Value = 50 },
                new SConfig { Parameter = J2534Constants.CONFIG_P3_MIN, Value = 55 },
                new SConfig { Parameter = J2534Constants.CONFIG_P4_MIN, Value = 5 },
                new SConfig { Parameter = J2534Constants.CONFIG_W1, Value = 300 },
                new SConfig { Parameter = J2534Constants.CONFIG_W4, Value = 50 }
            };
            _session.SetConfig(cfg);
        }

        public List<byte[]> SendAndRead(byte[] payload, string label, uint timeoutMs)
        {
            byte[] frame = BuildKwpFrame(_targetAddress, payload);
            return SendRawFrame(frame, label, timeoutMs);
        }

        public List<byte[]> SendRawFrame(byte[] frame, string label, uint timeoutMs)
        {
            List<byte[]> replies = new List<byte[]>();
            if (!_session.IsChannelOpen)
            {
                Emit("ERR", "Not connected to a J2534 channel.");
                return replies;
            }

            Emit("TX", string.Format("{0}  {1}", ToHex(frame), string.IsNullOrEmpty(label) ? "" : "(" + label + ")"));
            int rc = _session.WriteMessage(frame, 500);
            if (rc != J2534Constants.STATUS_NOERROR)
            {
                Emit("ERR", string.Format("WriteMsgs failed (0x{0:X2}): {1}", rc, _session.GetLastErrorText()));
                return replies;
            }

            rc = _session.ReadMessages(8, timeoutMs, out replies);
            if (replies.Count > 0)
            {
                for (int i = 0; i < replies.Count; i++)
                {
                    Emit("RX", ToHex(replies[i]));
                }
            }
            else if (rc != J2534Constants.ERR_TIMEOUT && rc != J2534Constants.ERR_BUFFER_EMPTY)
            {
                Emit("WARN", string.Format("ReadMsgs returned 0x{0:X2}: {1}", rc, _session.GetLastErrorText()));
            }
            else
            {
                Emit("WARN", "No response from ECU (timeout).");
            }
            return replies;
        }

        public void SendTesterPresent()
        {
            if (!_session.IsChannelOpen) return;
            SendAndRead(new byte[] { 0x3E }, "TesterPresent", 400);
        }

        public List<string> ReadDtcs()
        {
            List<string> dtcs = new List<string>();
            // Toyota M-OBD / KWP2000 ReadDiagnosticTroubleCodes (Service 0x13)
            List<byte[]> replies = SendAndRead(new byte[] { 0x13 }, "KWP ReadDTC 0x13", 1200);
            if (replies.Count == 0)
            {
                // Fallback: Standard OBD-II Mode 03
                replies = SendAndRead(new byte[] { 0x03 }, "OBD-II Mode 03", 1200);
            }

            for (int r = 0; r < replies.Count; r++)
            {
                ParseDtcPayload(replies[r], dtcs);
            }
            return dtcs;
        }

        private void ParseDtcPayload(byte[] frame, List<string> target)
        {
            if (frame == null || frame.Length < 6) return;

            // Typical positive reply: [hdr] [F1] [ecu] [0x53 or 0x43] [count/data...] [csum]
            int sidIndex = 3;
            byte sid = frame[sidIndex];
            if (sid != 0x53 && sid != 0x43 && sid != 0x58) return;

            int dataStart = (sid == 0x53 || sid == 0x58) ? 5 : 4;
            int dataEnd = frame.Length - 1; // exclude trailing checksum
            for (int i = dataStart; i + 1 < dataEnd; i += 2)
            {
                byte hi = frame[i];
                byte lo = frame[i + 1];
                if (hi == 0x00 && lo == 0x00) continue;

                string code = DecodeIsoDtc(hi, lo);
                if (!target.Contains(code))
                {
                    target.Add(code);
                }
            }
        }

        private static string DecodeIsoDtc(byte hi, byte lo)
        {
            char prefix = 'P';
            int cat = (hi >> 6) & 0x03;
            if (cat == 1) prefix = 'C';
            else if (cat == 2) prefix = 'B';
            else if (cat == 3) prefix = 'U';

            int d1 = (hi >> 4) & 0x03;
            int d2 = hi & 0x0F;
            return string.Format("{0}{1}{2:X1}{3:X2}", prefix, d1, d2, lo);
        }

        public bool ClearDtcs()
        {
            List<byte[]> replies = SendAndRead(new byte[] { 0x14, 0xFF, 0x00 }, "KWP ClearDTC 0x14", 1500);
            if (replies.Count == 0)
            {
                replies = SendAndRead(new byte[] { 0x04 }, "OBD-II Mode 04", 1500);
            }
            return replies.Count > 0;
        }

        public List<byte[]> ReadLocalIdentifier(byte localId)
        {
            return SendAndRead(
                new byte[] { 0x21, localId },
                string.Format("ReadDataByLocalID 0x{0:X2}", localId),
                800);
        }
    }
}
`;

const BLINK_CODES_CS = `using System.Collections.Generic;

namespace HZJ105Diag.Protocol
{
    public class BlinkCodeInfo
    {
        public string System { get; private set; }
        public string Code { get; private set; }
        public string Description { get; private set; }
        public string CheckNotes { get; private set; }

        public BlinkCodeInfo(string system, string code, string description, string checkNotes)
        {
            System = system;
            Code = code;
            Description = description;
            CheckNotes = checkNotes;
        }
    }

    public static class BlinkCodeDatabase
    {
        public static List<BlinkCodeInfo> GetAll()
        {
            List<BlinkCodeInfo> list = new List<BlinkCodeInfo>();

            // Engine / Glow / Emission timer (TE1 to E1)
            list.Add(new BlinkCodeInfo("Engine (TE1-E1)", "Normal", "Steady rapid flash (no faults)", "0.26s ON / 0.26s OFF continuously."));
            list.Add(new BlinkCodeInfo("Engine (TE1-E1)", "12", "RPM / Pump speed pickup signal", "Check pump speed sensor wiring and connector."));
            list.Add(new BlinkCodeInfo("Engine (TE1-E1)", "14", "Glow / Timing control circuit", "Check glow timer relay, bus bar, and water temp sender."));
            list.Add(new BlinkCodeInfo("Engine (TE1-E1)", "22", "Water temperature sensor circuit", "Check sensor resistance and harness plug."));
            list.Add(new BlinkCodeInfo("Engine (TE1-E1)", "31", "EGR / Vacuum sensor circuit", "Market-specific EGR-equipped trims only."));

            // ABS (TC to E1)
            list.Add(new BlinkCodeInfo("ABS (TC-E1)", "Normal", "Steady rapid flash (no faults)", "0.25s ON / 0.25s OFF continuously."));
            list.Add(new BlinkCodeInfo("ABS (TC-E1)", "11", "ABS solenoid relay circuit open", "Check ABS fuse, relay, and engine-bay corrosion."));
            list.Add(new BlinkCodeInfo("ABS (TC-E1)", "31", "Front Right wheel speed sensor", "Check air gap, grease/mud on tone ring, and loom."));
            list.Add(new BlinkCodeInfo("ABS (TC-E1)", "32", "Front Left wheel speed sensor", "Measure ~0.8-1.3 kOhm coil resistance; inspect swivel hub."));
            list.Add(new BlinkCodeInfo("ABS (TC-E1)", "33", "Rear Right wheel speed sensor", "Inspect axle housing harness above rear diff."));
            list.Add(new BlinkCodeInfo("ABS (TC-E1)", "34", "Rear Left wheel speed sensor", "Inspect trailing arm routing and connector."));
            list.Add(new BlinkCodeInfo("ABS (TC-E1)", "41", "Battery voltage out of range", "Verify charging voltage (13.8-14.4V) and earth straps."));

            // SRS Airbag (TC to AB)
            list.Add(new BlinkCodeInfo("SRS (TC-AB)", "14", "Driver squib circuit open", "Disconnect battery & wait 90s before inspecting clock spring."));
            list.Add(new BlinkCodeInfo("SRS (TC-AB)", "31", "Center airbag sensor assembly", "Check sensor mounting bolts and ground under center console."));

            // A442F Electronic Controlled Transmission (TT to E1, O/D switch ON)
            list.Add(new BlinkCodeInfo("A442F ECT (TT-E1)", "Normal", "Steady ~2 Hz O/D OFF flash", "No stored transmission codes. Keep O/D switch ON."));
            list.Add(new BlinkCodeInfo("A442F ECT (TT-E1)", "31", "TPS signal malfunction", "Check TPS adjustment, 5V feed, and 1HD-T pump harness."));
            list.Add(new BlinkCodeInfo("A442F ECT (TT-E1)", "41", "Throttle switch / circuit", "Check idle switch continuity and TPS connector."));
            list.Add(new BlinkCodeInfo("A442F ECT (TT-E1)", "42", "No. 1 Vehicle Speed Sensor", "Check transfer case / cluster VSS wiring."));
            list.Add(new BlinkCodeInfo("A442F ECT (TT-E1)", "46", "No. 2 Output Speed Sensor", "Inspect transmission output sensor and plug."));
            list.Add(new BlinkCodeInfo("A442F ECT (TT-E1)", "61", "No. 1 Shift Solenoid circuit", "Test solenoid resistance and external pan loom."));
            list.Add(new BlinkCodeInfo("A442F ECT (TT-E1)", "62", "No. 2 Shift Solenoid circuit", "Test solenoid resistance and connector pins."));
            list.Add(new BlinkCodeInfo("A442F ECT (TT-E1)", "63", "Lock-up solenoid circuit", "Check lock-up coil/wiring. Clear via 10A DOME fuse."));
            list.Add(new BlinkCodeInfo("A442F ECT (TT-E1)", "64", "O/D lock-up control solenoid", "Inspect lock-up control wiring and TCM connector."));

            return list;
        }
    }
}
`;

const MAIN_FORM_CS = `using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using HZJ105Diag.J2534;
using HZJ105Diag.Protocol;

namespace HZJ105Diag.UI
{
    public class MainForm : Form
    {
        private ComboBox _cboDevice;
        private Button _btnRefresh;
        private Button _btnVbatt;
        private Label _lblVbatt;

        private ComboBox _cboModule;
        private ComboBox _cboInitMode;
        private Button _btnConnect;
        private Button _btnDisconnect;
        private Button _btnSweep;
        private CheckBox _chkKeepAlive;
        private Label _lblStatus;

        private TextBox _txtLog;
        private ListView _lvDtcs;
        private Button _btnReadDtc;
        private Button _btnClearDtc;

        private TextBox _txtLocalId;
        private Button _btnReadLocalId;
        private Button _btnScanLocalIds;
        private ListView _lvLocalIds;

        private TextBox _txtRawHex;
        private Button _btnSendRaw;
        private Button _btnSaveLog;
        private Button _btnClearLog;

        private ListView _lvBlink;
        private TextBox _txtBlinkFilter;

        private J2534Session _session;
        private MobdProtocol _protocol;
        private System.Windows.Forms.Timer _keepAliveTimer;
        private volatile bool _busy = false;

        public MainForm()
        {
            Text = "HZJ105 MOBD Diagnostics (1999 Toyota LandCruiser 22-Pin / Mini VCI J2534)";
            StartPosition = FormStartPosition.CenterScreen;
            Size = new Size(980, 680);
            MinimumSize = new Size(840, 560);
            Font = new Font("Segoe UI", 9F, FontStyle.Regular);
            BackColor = Color.FromArgb(245, 246, 248);

            BuildLayout();
            LoadDevices();
            PopulateModules();
            PopulateBlinkCodes("");

            _keepAliveTimer = new System.Windows.Forms.Timer();
            _keepAliveTimer.Interval = 2200;
            _keepAliveTimer.Tick += OnKeepAliveTick;

            FormClosing += OnFormClosing;
        }

        private void BuildLayout()
        {
            Panel topPanel = new Panel();
            topPanel.Dock = DockStyle.Top;
            topPanel.Height = 104;
            topPanel.Padding = new Padding(12, 10, 12, 8);
            topPanel.BackColor = Color.White;

            Label lblDev = new Label();
            lblDev.Text = "J2534 Adapter:";
            lblDev.Location = new Point(12, 15);
            lblDev.Size = new Size(95, 22);
            topPanel.Controls.Add(lblDev);

            _cboDevice = new ComboBox();
            _cboDevice.DropDownStyle = ComboBoxStyle.DropDownList;
            _cboDevice.Location = new Point(110, 12);
            _cboDevice.Size = new Size(370, 24);
            topPanel.Controls.Add(_cboDevice);

            _btnRefresh = new Button();
            _btnRefresh.Text = "Refresh";
            _btnRefresh.Location = new Point(490, 11);
            _btnRefresh.Size = new Size(82, 26);
            _btnRefresh.Click += delegate { LoadDevices(); };
            topPanel.Controls.Add(_btnRefresh);

            _btnVbatt = new Button();
            _btnVbatt.Text = "Read +B Voltage";
            _btnVbatt.Location = new Point(582, 11);
            _btnVbatt.Size = new Size(118, 26);
            _btnVbatt.Click += OnReadVbattClick;
            topPanel.Controls.Add(_btnVbatt);

            _lblVbatt = new Label();
            _lblVbatt.Text = "+B: --.- V";
            _lblVbatt.Font = new Font("Consolas", 9.5F, FontStyle.Bold);
            _lblVbatt.Location = new Point(712, 15);
            _lblVbatt.Size = new Size(110, 22);
            _lblVbatt.ForeColor = Color.FromArgb(29, 78, 107);
            topPanel.Controls.Add(_lblVbatt);

            Label lblMod = new Label();
            lblMod.Text = "Target ECU:";
            lblMod.Location = new Point(12, 50);
            lblMod.Size = new Size(95, 22);
            topPanel.Controls.Add(lblMod);

            _cboModule = new ComboBox();
            _cboModule.DropDownStyle = ComboBoxStyle.DropDownList;
            _cboModule.Location = new Point(110, 47);
            _cboModule.Size = new Size(255, 24);
            topPanel.Controls.Add(_cboModule);

            _cboInitMode = new ComboBox();
            _cboInitMode.DropDownStyle = ComboBoxStyle.DropDownList;
            _cboInitMode.Location = new Point(375, 47);
            _cboInitMode.Size = new Size(165, 24);
            _cboInitMode.Items.Add("Auto (Fast + 5-Baud)");
            _cboInitMode.Items.Add("ISO 14230 Fast Init");
            _cboInitMode.Items.Add("ISO 14230 5-Baud Init");
            _cboInitMode.Items.Add("ISO 9141 5-Baud Init");
            _cboInitMode.SelectedIndex = 0;
            topPanel.Controls.Add(_cboInitMode);

            _btnConnect = new Button();
            _btnConnect.Text = "Connect";
            _btnConnect.Location = new Point(550, 46);
            _btnConnect.Size = new Size(84, 26);
            _btnConnect.Click += OnConnectClick;
            topPanel.Controls.Add(_btnConnect);

            _btnDisconnect = new Button();
            _btnDisconnect.Text = "Disconnect";
            _btnDisconnect.Location = new Point(642, 46);
            _btnDisconnect.Size = new Size(88, 26);
            _btnDisconnect.Enabled = false;
            _btnDisconnect.Click += OnDisconnectClick;
            topPanel.Controls.Add(_btnDisconnect);

            _btnSweep = new Button();
            _btnSweep.Text = "Sweep Modules";
            _btnSweep.Location = new Point(738, 46);
            _btnSweep.Size = new Size(112, 26);
            _btnSweep.Click += OnSweepClick;
            topPanel.Controls.Add(_btnSweep);

            _chkKeepAlive = new CheckBox();
            _chkKeepAlive.Text = "TesterPresent (0x3E)";
            _chkKeepAlive.Checked = true;
            _chkKeepAlive.Location = new Point(110, 77);
            _chkKeepAlive.Size = new Size(165, 22);
            topPanel.Controls.Add(_chkKeepAlive);

            _lblStatus = new Label();
            _lblStatus.Text = "Status: Disconnected";
            _lblStatus.Location = new Point(290, 78);
            _lblStatus.Size = new Size(550, 20);
            _lblStatus.ForeColor = Color.FromArgb(71, 82, 94);
            topPanel.Controls.Add(_lblStatus);

            TabControl tabs = new TabControl();
            tabs.Dock = DockStyle.Fill;
            tabs.Padding = new Point(10, 5);

            tabs.TabPages.Add(BuildConsoleTab());
            tabs.TabPages.Add(BuildDtcTab());
            tabs.TabPages.Add(BuildLocalIdTab());
            tabs.TabPages.Add(BuildBlinkTab());
            tabs.TabPages.Add(BuildPinoutTab());

            Controls.Add(tabs);
            Controls.Add(topPanel);
        }

        private TabPage BuildConsoleTab()
        {
            TabPage page = new TabPage("K-Line Console");
            page.Padding = new Padding(8);

            _txtLog = new TextBox();
            _txtLog.Dock = DockStyle.Fill;
            _txtLog.Multiline = true;
            _txtLog.ReadOnly = true;
            _txtLog.ScrollBars = ScrollBars.Both;
            _txtLog.WordWrap = false;
            _txtLog.Font = new Font("Consolas", 9.25F);
            _txtLog.BackColor = Color.FromArgb(20, 24, 31);
            _txtLog.ForeColor = Color.FromArgb(226, 232, 240);

            Panel bar = new Panel();
            bar.Dock = DockStyle.Bottom;
            bar.Height = 40;

            Label lblRaw = new Label();
            lblRaw.Text = "Raw Frame (hex):";
            lblRaw.Location = new Point(4, 12);
            lblRaw.Size = new Size(105, 20);
            bar.Controls.Add(lblRaw);

            _txtRawHex = new TextBox();
            _txtRawHex.Location = new Point(112, 9);
            _txtRawHex.Size = new Size(340, 24);
            _txtRawHex.Font = new Font("Consolas", 9.5F);
            _txtRawHex.Text = "81 10 F1 3E";
            bar.Controls.Add(_txtRawHex);

            _btnSendRaw = new Button();
            _btnSendRaw.Text = "Send (+Checksum)";
            _btnSendRaw.Location = new Point(460, 8);
            _btnSendRaw.Size = new Size(125, 26);
            _btnSendRaw.Click += OnSendRawClick;
            bar.Controls.Add(_btnSendRaw);

            _btnSaveLog = new Button();
            _btnSaveLog.Text = "Save Log";
            _btnSaveLog.Location = new Point(600, 8);
            _btnSaveLog.Size = new Size(88, 26);
            _btnSaveLog.Click += OnSaveLogClick;
            bar.Controls.Add(_btnSaveLog);

            _btnClearLog = new Button();
            _btnClearLog.Text = "Clear";
            _btnClearLog.Location = new Point(696, 8);
            _btnClearLog.Size = new Size(72, 26);
            _btnClearLog.Click += delegate { _txtLog.Clear(); };
            bar.Controls.Add(_btnClearLog);

            page.Controls.Add(_txtLog);
            page.Controls.Add(bar);
            return page;
        }

        private TabPage BuildDtcTab()
        {
            TabPage page = new TabPage("Trouble Codes (DTC)");
            page.Padding = new Padding(8);

            Panel bar = new Panel();
            bar.Dock = DockStyle.Top;
            bar.Height = 40;

            _btnReadDtc = new Button();
            _btnReadDtc.Text = "Read DTCs (0x13 / 0x03)";
            _btnReadDtc.Location = new Point(4, 6);
            _btnReadDtc.Size = new Size(168, 26);
            _btnReadDtc.Click += OnReadDtcClick;
            bar.Controls.Add(_btnReadDtc);

            _btnClearDtc = new Button();
            _btnClearDtc.Text = "Clear DTCs (0x14 / 0x04)";
            _btnClearDtc.Location = new Point(180, 6);
            _btnClearDtc.Size = new Size(168, 26);
            _btnClearDtc.Click += OnClearDtcClick;
            bar.Controls.Add(_btnClearDtc);

            _lvDtcs = new ListView();
            _lvDtcs.Dock = DockStyle.Fill;
            _lvDtcs.View = View.Details;
            _lvDtcs.FullRowSelect = true;
            _lvDtcs.GridLines = true;
            _lvDtcs.Columns.Add("Code", 120);
            _lvDtcs.Columns.Add("Module", 220);
            _lvDtcs.Columns.Add("Notes", 480);

            page.Controls.Add(_lvDtcs);
            page.Controls.Add(bar);
            return page;
        }

        private TabPage BuildLocalIdTab()
        {
            TabPage page = new TabPage("M-OBD Data Blocks (0x21)");
            page.Padding = new Padding(8);

            Panel bar = new Panel();
            bar.Dock = DockStyle.Top;
            bar.Height = 40;

            Label lblId = new Label();
            lblId.Text = "Local ID (hex):";
            lblId.Location = new Point(4, 11);
            lblId.Size = new Size(95, 20);
            bar.Controls.Add(lblId);

            _txtLocalId = new TextBox();
            _txtLocalId.Location = new Point(102, 8);
            _txtLocalId.Size = new Size(65, 24);
            _txtLocalId.Font = new Font("Consolas", 9.5F);
            _txtLocalId.Text = "01";
            bar.Controls.Add(_txtLocalId);

            _btnReadLocalId = new Button();
            _btnReadLocalId.Text = "Read Block";
            _btnReadLocalId.Location = new Point(176, 7);
            _btnReadLocalId.Size = new Size(98, 26);
            _btnReadLocalId.Click += OnReadLocalIdClick;
            bar.Controls.Add(_btnReadLocalId);

            _btnScanLocalIds = new Button();
            _btnScanLocalIds.Text = "Scan 0x01 - 0x20";
            _btnScanLocalIds.Location = new Point(284, 7);
            _btnScanLocalIds.Size = new Size(130, 26);
            _btnScanLocalIds.Click += OnScanLocalIdsClick;
            bar.Controls.Add(_btnScanLocalIds);

            _lvLocalIds = new ListView();
            _lvLocalIds.Dock = DockStyle.Fill;
            _lvLocalIds.View = View.Details;
            _lvLocalIds.FullRowSelect = true;
            _lvLocalIds.GridLines = true;
            _lvLocalIds.Font = new Font("Consolas", 9F);
            _lvLocalIds.Columns.Add("Local ID", 100);
            _lvLocalIds.Columns.Add("Reply Frame (Hex)", 680);

            page.Controls.Add(_lvLocalIds);
            page.Controls.Add(bar);
            return page;
        }

        private TabPage BuildBlinkTab()
        {
            TabPage page = new TabPage("Blink Codes (1HZ DLC1)");
            page.Padding = new Padding(8);

            Panel bar = new Panel();
            bar.Dock = DockStyle.Top;
            bar.Height = 40;

            Label lblFilter = new Label();
            lblFilter.Text = "Filter code / system:";
            lblFilter.Location = new Point(4, 11);
            lblFilter.Size = new Size(128, 20);
            bar.Controls.Add(lblFilter);

            _txtBlinkFilter = new TextBox();
            _txtBlinkFilter.Location = new Point(134, 8);
            _txtBlinkFilter.Size = new Size(220, 24);
            _txtBlinkFilter.TextChanged += delegate { PopulateBlinkCodes(_txtBlinkFilter.Text); };
            bar.Controls.Add(_txtBlinkFilter);

            Label lblTip = new Label();
            lblTip.Text = "Bridge TE1-E1 (engine), TC-E1 (ABS), or TT-E1 (A442F ECT, O/D ON) with IGN ON.";
            lblTip.Location = new Point(372, 11);
            lblTip.Size = new Size(540, 20);
            lblTip.ForeColor = Color.FromArgb(71, 82, 94);
            bar.Controls.Add(lblTip);

            _lvBlink = new ListView();
            _lvBlink.Dock = DockStyle.Fill;
            _lvBlink.View = View.Details;
            _lvBlink.FullRowSelect = true;
            _lvBlink.GridLines = true;
            _lvBlink.Columns.Add("System", 145);
            _lvBlink.Columns.Add("Code", 75);
            _lvBlink.Columns.Add("Description", 260);
            _lvBlink.Columns.Add("Inspection Notes", 400);

            page.Controls.Add(_lvBlink);
            page.Controls.Add(bar);
            return page;
        }

        private TabPage BuildPinoutTab()
        {
            TabPage page = new TabPage("22-Pin DLC1 Pinout");
            page.Padding = new Padding(12);

            TextBox info = new TextBox();
            info.Dock = DockStyle.Fill;
            info.Multiline = true;
            info.ReadOnly = true;
            info.ScrollBars = ScrollBars.Vertical;
            info.Font = new Font("Consolas", 9.5F);
            info.BackColor = Color.White;
            info.Text =
                "1999 TOYOTA LANDCRUISER HZJ105 - 22-PIN DLC1 TO OBD2 16-PIN ADAPTER GUIDE\\r\\n" +
                "=======================================================================\\r\\n\\r\\n" +
                "Essential wires for Mini VCI J2534 M-OBD K-Line communication:\\r\\n" +
                "  DLC1 +B   --->  OBD2 Pin 16   (+12V Switched Battery Power)\\r\\n" +
                "  DLC1 E1   --->  OBD2 Pin 4/5  (Chassis & Signal Ground)\\r\\n" +
                "  DLC1 OP2  --->  OBD2 Pin 7    (K-Line / SIL Serial Data)\\r\\n" +
                "  DLC1 OP3  --->  OBD2 Pin 15   (Optional L-Line)\\r\\n\\r\\n" +
                "IMPORTANT 1HZ DIESEL REALITY CHECK:\\r\\n" +
                "  - A 1999 HZJ105 with the naturally aspirated 1HZ uses a mechanical\\r\\n" +
                "    rotary injection pump. Many base trucks have NO serial K-line ECU\\r\\n" +
                "    connected to OP2 for engine diagnostics.\\r\\n" +
                "  - Use 'Read +B Voltage' first to verify your 22-pin adapter powers\\r\\n" +
                "    the Mini VCI correctly (expect 12.2V - 12.8V with IGN ON).\\r\\n" +
                "  - If 'Sweep Modules' gets no reply on all addresses, visually inspect\\r\\n" +
                "    the OP2 slot in the engine-bay DLC1 plug for a brass terminal.\\r\\n" +
                "  - ABS/SRS/emission faults without serial K-line are read via blink\\r\\n" +
                "    codes (TC-E1 or TE1-E1). See the Blink Codes tab.\\r\\n";

            page.Controls.Add(info);
            return page;
        }

        private void LoadDevices()
        {
            _cboDevice.Items.Clear();
            List<J2534DeviceInfo> list = J2534Registry.DiscoverDevices();
            for (int i = 0; i < list.Count; i++)
            {
                _cboDevice.Items.Add(list[i]);
            }

            if (_cboDevice.Items.Count > 0)
            {
                _cboDevice.SelectedIndex = 0;
                AppendLog("INFO", string.Format("Found {0} J2534 PassThru driver(s) in registry.", list.Count));
            }
            else
            {
                AppendLog("WARN", "No J2534 PassThru drivers found under HKLM\\\\SOFTWARE\\\\WOW6432Node\\\\PassThruSupport.04.04.");
                AppendLog("INFO", "Install the XHorse Mini VCI (MVCI32.dll) driver for your cable, then click Refresh.");
            }
        }

        private void PopulateModules()
        {
            _cboModule.Items.Clear();
            for (int i = 0; i < MobdProtocol.DefaultModules.Length; i++)
            {
                _cboModule.Items.Add(MobdProtocol.DefaultModules[i]);
            }
            _cboModule.SelectedIndex = 0;
        }

        private void PopulateBlinkCodes(string filter)
        {
            string q = (filter ?? "").Trim().ToLowerInvariant();
            _lvBlink.Items.Clear();
            List<BlinkCodeInfo> all = BlinkCodeDatabase.GetAll();
            for (int i = 0; i < all.Count; i++)
            {
                BlinkCodeInfo b = all[i];
                if (q.Length > 0)
                {
                    string hay = (b.System + " " + b.Code + " " + b.Description + " " + b.CheckNotes).ToLowerInvariant();
                    if (!hay.Contains(q)) continue;
                }
                ListViewItem item = new ListViewItem(b.System);
                item.SubItems.Add(b.Code);
                item.SubItems.Add(b.Description);
                item.SubItems.Add(b.CheckNotes);
                _lvBlink.Items.Add(item);
            }
        }

        private J2534DeviceInfo GetSelectedDevice()
        {
            return _cboDevice.SelectedItem as J2534DeviceInfo;
        }

        private bool EnsureDeviceOpen()
        {
            J2534DeviceInfo dev = GetSelectedDevice();
            if (dev == null)
            {
                MessageBox.Show(this, "Select a J2534 adapter driver first.", Text, MessageBoxButtons.OK, MessageBoxIcon.Information);
                return false;
            }

            if (_session != null && _session.DllPath != dev.FunctionLibrary)
            {
                CloseSession();
            }

            if (_session == null)
            {
                _session = new J2534Session(dev.FunctionLibrary);
                _protocol = new MobdProtocol(_session);
                _protocol.Log += delegate(object s, ProtocolLogEventArgs e) { AppendLog(e.Direction, e.Message); };
            }

            if (!_session.IsDeviceOpen)
            {
                try
                {
                    int rc = _session.OpenDevice();
                    if (rc != J2534Constants.STATUS_NOERROR)
                    {
                        AppendLog("ERR", string.Format("PassThruOpen failed (0x{0:X2}): {1}", rc, _session.GetLastErrorText()));
                        return false;
                    }
                    string fw, dll, api;
                    if (_session.ReadVersions(out fw, out dll, out api) == J2534Constants.STATUS_NOERROR)
                    {
                        AppendLog("INFO", string.Format("Opened {0} | FW: {1} | DLL: {2} | API: {3}", dev.Name, fw, dll, api));
                    }
                }
                catch (Exception ex)
                {
                    AppendLog("ERR", ex.Message);
                    return false;
                }
            }
            return true;
        }

        private void OnReadVbattClick(object sender, EventArgs e)
        {
            if (_busy) return;
            if (!EnsureDeviceOpen()) return;

            uint mv;
            int rc = _session.ReadBatteryMillivolts(out mv);
            if (rc == J2534Constants.STATUS_NOERROR)
            {
                double volts = mv / 1000.0;
                _lblVbatt.Text = string.Format("+B: {0:0.00} V", volts);
                AppendLog("IOCTL", string.Format("READ_VBATT = {0:0.00} V ({1} mV)", volts, mv));
                if (volts < 10.5)
                {
                    AppendLog("WARN", "Low voltage on OBD2 Pin 16. Verify 22-pin +B and E1 adapter continuity and IGN ON.");
                }
            }
            else
            {
                AppendLog("WARN", string.Format("READ_VBATT failed (0x{0:X2}): {1}", rc, _session.GetLastErrorText()));
            }
        }

        private InitMode GetSelectedInitMode()
        {
            switch (_cboInitMode.SelectedIndex)
            {
                case 1: return InitMode.Iso14230FastInit;
                case 2: return InitMode.Iso14230FiveBaud;
                case 3: return InitMode.Iso9141FiveBaud;
                default: return InitMode.AutoSweep;
            }
        }

        private void OnConnectClick(object sender, EventArgs e)
        {
            if (_busy) return;
            if (!EnsureDeviceOpen()) return;

            ToyotaModuleTarget target = _cboModule.SelectedItem as ToyotaModuleTarget;
            if (target == null) return;
            InitMode mode = GetSelectedInitMode();

            SetBusy(true, string.Format("Connecting to {0}...", target.Name));
            ThreadPool.QueueUserWorkItem(delegate
            {
                bool ok = _protocol.TryConnect(target.Address, mode);
                BeginInvoke(new MethodInvoker(delegate
                {
                    SetBusy(false, ok
                        ? string.Format("Connected to 0x{0:X2} ({1})", target.Address, target.Name)
                        : "No ECU reply. Check OP2/K-Line pin & IGN ON.");
                    _btnDisconnect.Enabled = ok;
                    _btnConnect.Enabled = !ok;
                    if (ok && _chkKeepAlive.Checked) _keepAliveTimer.Start();
                }));
            });
        }

        private void OnDisconnectClick(object sender, EventArgs e)
        {
            _keepAliveTimer.Stop();
            if (_session != null) _session.DisconnectChannel();
            _btnDisconnect.Enabled = false;
            _btnConnect.Enabled = true;
            _lblStatus.Text = "Status: Disconnected";
            AppendLog("INFO", "Disconnected K-Line channel.");
        }

        private void OnSweepClick(object sender, EventArgs e)
        {
            if (_busy) return;
            if (!EnsureDeviceOpen()) return;
            _keepAliveTimer.Stop();

            SetBusy(true, "Sweeping Toyota M-OBD module addresses...");
            ThreadPool.QueueUserWorkItem(delegate
            {
                int found = 0;
                for (int i = 0; i < MobdProtocol.DefaultModules.Length; i++)
                {
                    ToyotaModuleTarget m = MobdProtocol.DefaultModules[i];
                    AppendLog("INFO", string.Format("Probing 0x{0:X2} ({1})...", m.Address, m.Name));
                    if (_protocol.TryConnect(m.Address, InitMode.Iso14230FastInit))
                    {
                        found++;
                        AppendLog("INFO", string.Format("FOUND responding ECU at 0x{0:X2}: {1}", m.Address, m.Name));
                        _session.DisconnectChannel();
                    }
                }
                BeginInvoke(new MethodInvoker(delegate
                {
                    SetBusy(false, found > 0
                        ? string.Format("Sweep complete: {0} ECU(s) responded.", found)
                        : "Sweep complete: 0 serial M-OBD replies (verify OP2 pin & blink codes).");
                }));
            });
        }

        private void OnKeepAliveTick(object sender, EventArgs e)
        {
            if (_busy || _session == null || !_session.IsChannelOpen || !_chkKeepAlive.Checked) return;
            _busy = true;
            ThreadPool.QueueUserWorkItem(delegate
            {
                try { _protocol.SendTesterPresent(); }
                finally { _busy = false; }
            });
        }

        private void OnReadDtcClick(object sender, EventArgs e)
        {
            if (_busy || _protocol == null || !_session.IsChannelOpen)
            {
                AppendLog("WARN", "Connect to an ECU first before reading DTCs.");
                return;
            }
            SetBusy(true, "Reading trouble codes...");
            ThreadPool.QueueUserWorkItem(delegate
            {
                List<string> dtcs = _protocol.ReadDtcs();
                BeginInvoke(new MethodInvoker(delegate
                {
                    _lvDtcs.Items.Clear();
                    if (dtcs.Count == 0)
                    {
                        ListViewItem none = new ListViewItem("None");
                        none.SubItems.Add(string.Format("0x{0:X2}", _protocol.TargetAddress));
                        none.SubItems.Add("No active DTCs decoded from ECU response.");
                        _lvDtcs.Items.Add(none);
                    }
                    else
                    {
                        for (int i = 0; i < dtcs.Count; i++)
                        {
                            ListViewItem item = new ListViewItem(dtcs[i]);
                            item.SubItems.Add(string.Format("0x{0:X2}", _protocol.TargetAddress));
                            item.SubItems.Add("Look up in Toyota HZJ105 factory service manual.");
                            _lvDtcs.Items.Add(item);
                        }
                    }
                    SetBusy(false, string.Format("DTC read complete ({0} code(s)).", dtcs.Count));
                }));
            });
        }

        private void OnClearDtcClick(object sender, EventArgs e)
        {
            if (_busy || _protocol == null || !_session.IsChannelOpen) return;
            DialogResult confirm = MessageBox.Show(
                this,
                "Send ClearDiagnosticInformation (0x14 / Mode 04) to the connected ECU?",
                "Confirm Clear DTCs",
                MessageBoxButtons.YesNo,
                MessageBoxIcon.Warning);
            if (confirm != DialogResult.Yes) return;

            SetBusy(true, "Clearing trouble codes...");
            ThreadPool.QueueUserWorkItem(delegate
            {
                bool ok = _protocol.ClearDtcs();
                BeginInvoke(new MethodInvoker(delegate
                {
                    SetBusy(false, ok ? "Clear DTC request acknowledged." : "No reply to Clear DTC.");
                }));
            });
        }

        private void OnReadLocalIdClick(object sender, EventArgs e)
        {
            if (_busy || _protocol == null || !_session.IsChannelOpen) return;
            byte id;
            if (!byte.TryParse(_txtLocalId.Text.Trim(), System.Globalization.NumberStyles.HexNumber, null, out id))
            {
                MessageBox.Show(this, "Enter a valid hex byte (00 to FF).", Text);
                return;
            }
            SetBusy(true, string.Format("Reading Local ID 0x{0:X2}...", id));
            ThreadPool.QueueUserWorkItem(delegate
            {
                List<byte[]> replies = _protocol.ReadLocalIdentifier(id);
                BeginInvoke(new MethodInvoker(delegate
                {
                    for (int i = 0; i < replies.Count; i++)
                    {
                        ListViewItem item = new ListViewItem(string.Format("0x{0:X2}", id));
                        item.SubItems.Add(MobdProtocol.ToHex(replies[i]));
                        _lvLocalIds.Items.Add(item);
                    }
                    SetBusy(false, string.Format("Read 0x{0:X2} complete ({1} frame(s)).", id, replies.Count));
                }));
            });
        }

        private void OnScanLocalIdsClick(object sender, EventArgs e)
        {
            if (_busy || _protocol == null || !_session.IsChannelOpen) return;
            _lvLocalIds.Items.Clear();
            SetBusy(true, "Scanning M-OBD Local IDs 0x01..0x20...");
            ThreadPool.QueueUserWorkItem(delegate
            {
                int found = 0;
                for (int id = 1; id <= 0x20; id++)
                {
                    List<byte[]> replies = _protocol.ReadLocalIdentifier((byte)id);
                    if (replies.Count > 0)
                    {
                        found++;
                        byte cur = (byte)id;
                        List<byte[]> copy = new List<byte[]>(replies);
                        BeginInvoke(new MethodInvoker(delegate
                        {
                            ListViewItem item = new ListViewItem(string.Format("0x{0:X2}", cur));
                            item.SubItems.Add(MobdProtocol.ToHex(copy[0]));
                            _lvLocalIds.Items.Add(item);
                        }));
                    }
                }
                BeginInvoke(new MethodInvoker(delegate
                {
                    SetBusy(false, string.Format("Scan complete: {0} supported block(s).", found));
                }));
            });
        }

        private void OnSendRawClick(object sender, EventArgs e)
        {
            if (_busy || _protocol == null || !_session.IsChannelOpen)
            {
                AppendLog("WARN", "Connect to a J2534 channel before sending raw frames.");
                return;
            }
            string[] parts = _txtRawHex.Text.Trim().Split(new char[] { ' ', '-', ',' }, StringSplitOptions.RemoveEmptyEntries);
            List<byte> raw = new List<byte>();
            for (int i = 0; i < parts.Length; i++)
            {
                byte b;
                if (!byte.TryParse(parts[i], System.Globalization.NumberStyles.HexNumber, null, out b))
                {
                    MessageBox.Show(this, string.Format("Invalid hex byte: {0}", parts[i]), Text);
                    return;
                }
                raw.Add(b);
            }
            if (raw.Count == 0) return;
            byte csum = MobdProtocol.ComputeChecksum(raw.ToArray(), 0, raw.Count);
            raw.Add(csum);
            byte[] full = raw.ToArray();

            ThreadPool.QueueUserWorkItem(delegate
            {
                _protocol.SendRawFrame(full, "Manual +Checksum", 1000);
            });
        }

        private void OnSaveLogClick(object sender, EventArgs e)
        {
            SaveFileDialog dlg = new SaveFileDialog();
            dlg.Filter = "Text Log (*.txt)|*.txt|All Files (*.*)|*.*";
            dlg.FileName = string.Format("hzj105_mobd_{0:yyyyMMdd_HHmmss}.txt", DateTime.Now);
            if (dlg.ShowDialog(this) == DialogResult.OK)
            {
                File.WriteAllText(dlg.FileName, _txtLog.Text, Encoding.UTF8);
                AppendLog("INFO", "Saved log to " + dlg.FileName);
            }
        }

        private void SetBusy(bool busy, string status)
        {
            _busy = busy;
            _lblStatus.Text = "Status: " + status;
            _btnSweep.Enabled = !busy;
            _btnVbatt.Enabled = !busy;
        }

        private void AppendLog(string direction, string message)
        {
            if (IsDisposed) return;
            if (InvokeRequired)
            {
                try { BeginInvoke(new MethodInvoker(delegate { AppendLog(direction, message); })); }
                catch { }
                return;
            }
            string line = string.Format("[{0:HH:mm:ss.fff}] {1,-5}  {2}\\r\\n", DateTime.Now, direction, message);
            _txtLog.AppendText(line);
        }

        private void CloseSession()
        {
            if (_keepAliveTimer != null) _keepAliveTimer.Stop();
            if (_session != null)
            {
                _session.Dispose();
                _session = null;
                _protocol = null;
            }
        }

        private void OnFormClosing(object sender, FormClosingEventArgs e)
        {
            CloseSession();
        }
    }
}
`;

const PROGRAM_CS = `using System;
using System.IO;
using System.Text;
using System.Windows.Forms;
using HZJ105Diag.J2534;
using HZJ105Diag.UI;

namespace HZJ105Diag
{
    static class Program
    {
        [STAThread]
        static void Main(string[] args)
        {
            if (args != null && args.Length > 0 && string.Equals(args[0], "/diag", StringComparison.OrdinalIgnoreCase))
            {
                RunRegistryDiagnostic();
                return;
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            Application.ThreadException += delegate(object sender, System.Threading.ThreadExceptionEventArgs e)
            {
                MessageBox.Show(e.Exception.Message, "HZJ105 MOBD Diagnostics - Error", MessageBoxButtons.OK, MessageBoxIcon.Error);
            };

            Application.Run(new MainForm());
        }

        private static void RunRegistryDiagnostic()
        {
            StringBuilder sb = new StringBuilder();
            sb.AppendLine("HZJ105 MOBD Diagnostics - J2534 Driver Check");
            sb.AppendLine("Process Bitness: " + (IntPtr.Size == 4 ? "32-bit (x86 OK)" : "64-bit (WARNING: MVCI32.dll requires x86)"));
            var devices = J2534Registry.DiscoverDevices();
            sb.AppendLine("Detected PassThru drivers: " + devices.Count);
            for (int i = 0; i < devices.Count; i++)
            {
                sb.AppendLine("  - " + devices[i].ToString() + " => " + devices[i].FunctionLibrary);
            }
            string outPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "j2534_check.txt");
            File.WriteAllText(outPath, sb.ToString(), Encoding.UTF8);
        }
    }
}
`;

const APP_CONFIG_XML = `<?xml version="1.0" encoding="utf-8"?>
<configuration>
  <startup useLegacyV2RuntimeActivationPolicy="false">
    <!-- Supports Windows 7 SP1 through Windows 11 with built-in .NET 4.x -->
    <supportedRuntime version="v4.0" sku=".NETFramework,Version=v4.0" />
    <supportedRuntime version="v4.0" sku=".NETFramework,Version=v4.5" />
    <supportedRuntime version="v4.0" sku=".NETFramework,Version=v4.7.2" />
    <supportedRuntime version="v4.0" sku=".NETFramework,Version=v4.8" />
  </startup>
</configuration>
`;

const APP_MANIFEST_XML = `<?xml version="1.0" encoding="utf-8"?>
<assembly manifestVersion="1.0" xmlns="urn:schemas-microsoft-com:asm.v1">
  <assemblyIdentity version="1.0.0.0" name="HZJ105Diag.app" processorArchitecture="x86" />
  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v2">
    <security>
      <requestedPrivileges xmlns="urn:schemas-microsoft-com:asm.v3">
        <requestedExecutionLevel level="asInvoker" uiAccess="false" />
      </requestedPrivileges>
    </security>
  </trustInfo>
  <compatibility xmlns="urn:schemas-microsoft-com:compatibility.v1">
    <application>
      <!-- Windows 7 -->
      <supportedOS Id="{35138b9a-5d96-4fbd-8e2d-a2440225f93a}" />
      <!-- Windows 8 -->
      <supportedOS Id="{4a2f28e3-53b9-4441-ba9c-d69d4a4a6e38}" />
      <!-- Windows 8.1 -->
      <supportedOS Id="{1f676c76-80e1-4239-95bb-83d0f6d0da78}" />
      <!-- Windows 10 / Windows 11 -->
      <supportedOS Id="{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}" />
    </application>
  </compatibility>
</assembly>
`;

export function getCoreAppFiles(): ProjectFile[] {
  return [
    {
      path: 'src/UI/MainForm.cs',
      name: 'MainForm.cs',
      group: 'App Source',
      language: 'csharp',
      summary: 'Complete pure WinForms desktop UI: J2534 adapter selector, +B voltage test, module sweep, K-line hex console, DTC reader, M-OBD 0x21 scanner, blink-code decoder, and 22-pin DLC1 reference.',
      compatNote: 'Strict C# 5 · .NET 4.0–4.8 · Zero third-party UI packages',
      content: MAIN_FORM_CS,
    },
    {
      path: 'src/Program.cs',
      name: 'Program.cs',
      group: 'App Source',
      language: 'csharp',
      summary: 'STA entry point with WinForms visual styles, unhandled UI exception guard, and /diag flag for exporting a J2534 registry check.',
      compatNote: 'Strict C# 5 · Supports Windows 7 SP1 – Windows 11',
      content: PROGRAM_CS,
    },
    {
      path: 'src/App.config',
      name: 'App.config',
      group: 'App Source',
      language: 'xml',
      summary: 'Declares .NET Framework 4.0 through 4.8 runtime compatibility so Windows 7 SP1 through Windows 11 run without third-party runtimes.',
      compatNote: 'Standard CLR v4 configuration',
      content: APP_CONFIG_XML,
    },
    {
      path: 'src/app.manifest',
      name: 'app.manifest',
      group: 'App Source',
      language: 'xml',
      summary: 'Declares x86 processor architecture and explicit Windows 7, 8, 8.1, 10, and 11 OS compatibility GUIDs.',
      compatNote: 'Standard Win32 assembly manifest',
      content: APP_MANIFEST_XML,
    },
    {
      path: 'src/J2534/J2534Native.cs',
      name: 'J2534Native.cs',
      group: 'J2534 & M-OBD',
      language: 'csharp',
      summary: 'Dynamic P/Invoke wrapper for SAE J2534-1 v04.04 PassThru DLLs including XHorse Mini VCI MVCI32.dll (Fast Init, 5-Baud Init, READ_VBATT, ReadMsgs/WriteMsgs, filters, timings).',
      compatNote: 'Mandatory x86 (32-bit) for MVCI32.dll compatibility',
      content: J2534_NATIVE_CS,
    },
    {
      path: 'src/J2534/J2534Registry.cs',
      name: 'J2534Registry.cs',
      group: 'J2534 & M-OBD',
      language: 'csharp',
      summary: 'Enumerates installed J2534 PassThru drivers from HKLM\\SOFTWARE\\PassThruSupport.04.04 (auto-redirected to WOW6432Node on 64-bit Windows when built x86).',
      compatNote: 'Uses built-in Microsoft.Win32.Registry',
      content: J2534_REGISTRY_CS,
    },
    {
      path: 'src/Protocol/MobdProtocol.cs',
      name: 'MobdProtocol.cs',
      group: 'J2534 & M-OBD',
      language: 'csharp',
      summary: 'Toyota M-OBD / KWP2000 (ISO 14230) and ISO 9141 engine with 8-bit checksum framing, Toyota ECU target list, Fast/5-Baud init, TesterPresent keep-alive, DTC decode, and Local ID 0x21 scanning.',
      compatNote: '10,400 baud K-Line · Pure BCL',
      content: MOBD_PROTOCOL_CS,
    },
    {
      path: 'src/Protocol/BlinkCodes.cs',
      name: 'BlinkCodes.cs',
      group: 'J2534 & M-OBD',
      language: 'csharp',
      summary: 'Built-in 1999 HZJ105 flash/blink-code lookup database for TE1-E1 (engine/glow/emission), TC-E1 (ABS), and TC-AB (SRS) when mechanical 1HZ trucks lack serial K-line.',
      compatNote: 'Offline lookup built into EXE',
      content: BLINK_CODES_CS,
    },
  ];
}
