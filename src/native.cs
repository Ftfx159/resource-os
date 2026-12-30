// Small doors to Windows functions that PowerShell cannot reach by itself. Compiled on the PC by Windows' own compiler (C# 5).
using System; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class Ros {
  [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
  [DllImport("kernel32.dll")] public static extern bool IsProcessorFeaturePresent(uint f);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetLogicalProcessorInformationEx(int what, IntPtr buf, ref int len);
  [DllImport("psapi.dll", SetLastError = true)] static extern bool EmptyWorkingSet(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr w, out int pid);
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern uint GetFileAttributesW(string p);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern uint GetDriveTypeW(string root);
  static bool Missing(string p) { uint a = GetFileAttributesW("\\\\?\\" + p); int e = Marshal.GetLastWin32Error(); return a == 0xFFFFFFFF && (e == 2 || e == 3); }
  // True only for a full, plain path on a built-in drive that is there, when Windows says "not found". No access, in use or on a stick is not gone.
  public static bool Gone(string p) {
    if (p == null || p.Length < 4 || p.Length > 1000 || p[1] != ':' || p[2] != '\\' || p.IndexOfAny(new char[] { '"', '<', '>', '|', '?', '*', '%', '/' }) >= 0 || p.IndexOf(':', 2) >= 0 || p.Contains("\\..") || p.Contains("\\\\") || p.IndexOf("\\WindowsApps\\", StringComparison.OrdinalIgnoreCase) >= 0) return false;
    string root = p.Substring(0, 3); if (GetDriveTypeW(root) != 3 || GetFileAttributesW(root) == 0xFFFFFFFF || !Missing(p)) return false;
    string win = Environment.GetEnvironmentVariable("SystemRoot") + "\\"; foreach (string s in new string[] { "System32", "Sysnative" }) if (p.StartsWith(win + s + "\\", StringComparison.OrdinalIgnoreCase)) { string rest = p.Substring(win.Length + s.Length); if (!Missing(win + "SysWOW64" + rest) || !Missing(win + "System32" + rest)) return false; }
    return true;
  }
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr CreateFileW(string p, uint access, uint share, IntPtr sec, uint how, uint flags, IntPtr t);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool DeviceIoControl(IntPtr h, uint code, int[] into, int inLen, byte[] back, int outLen, out int got, IntPtr o);
  // Asks the drive itself whether it has to move a head: 1 = hard drive, 0 = no moving parts, -1 = it does not say. Needs no special rights.
  public static int Seeks(string letter) {
    IntPtr h = CreateFileW("\\\\.\\" + letter + ":", 0, 3, IntPtr.Zero, 3, 0, IntPtr.Zero); if (h == new IntPtr(-1)) return -1;
    try { byte[] b = new byte[12]; int n; return DeviceIoControl(h, 0x2D1400, new int[] { 7, 0, 0 }, 12, b, 12, out n, IntPtr.Zero) && n >= 9 ? b[8] : -1; } finally { CloseHandle(h); }
  }
  [DllImport("srclient.dll")] static extern int SRRemoveRestorePoint(int n);
  public static int DropPoint(int n) { return SRRemoveRestorePoint(n); }
  public static int Front() { int p; GetWindowThreadProcessId(GetForegroundWindow(), out p); return p; }
  [DllImport("ntdll.dll")] static extern int NtSuspendProcess(IntPtr h);
  [DllImport("ntdll.dll")] static extern int NtResumeProcess(IntPtr h);
  [DllImport("ntdll.dll")] static extern int NtSetSystemInformation(int what, IntPtr data, int len);
  [DllImport("advapi32.dll", SetLastError = true)] static extern bool OpenProcessToken(IntPtr p, uint access, out IntPtr t);
  [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool LookupPrivilegeValue(string sys, string name, out long luid);
  [DllImport("advapi32.dll", SetLastError = true)] static extern bool AdjustTokenPrivileges(IntPtr t, bool off, ref Priv p, int len, IntPtr old, IntPtr oldLen);
  [StructLayout(LayoutKind.Sequential, Pack = 4)] struct Priv { public int Count; public long Luid; public int Attr; }

  // Asks a program to hand back memory it is not using right now. It keeps running and nothing is lost.
  public static bool Trim(int pid) { IntPtr h = OpenProcess(0x0500, false, pid); if (h == IntPtr.Zero) return false; try { return EmptyWorkingSet(h); } finally { CloseHandle(h); } }
  // Holds a program still, or lets it go on
  public static bool Hold(int pid, bool on) { IntPtr h = OpenProcess(0x0800, false, pid); if (h == IntPtr.Zero) return false; try { return (on ? NtSuspendProcess(h) : NtResumeProcess(h)) >= 0; } finally { CloseHandle(h); } }

  static bool Allow(string name) {
    IntPtr t; if (!OpenProcessToken(GetCurrentProcess(), 0x28, out t)) return false;
    try { Priv p = new Priv(); p.Count = 1; p.Attr = 2; if (!LookupPrivilegeValue(null, name, out p.Luid)) return false; return AdjustTokenPrivileges(t, false, ref p, 0, IntPtr.Zero, IntPtr.Zero) && Marshal.GetLastWin32Error() == 0; } finally { CloseHandle(t); }
  }
  // The next two need an administrator. 4 = drop the standby cache, copies of files Windows can read again from the drive.
  public static int ClearStandby() { if (!Allow("SeProfileSingleProcessPrivilege")) return -1; IntPtr b = Marshal.AllocHGlobal(4); try { Marshal.WriteInt32(b, 4); return NtSetSystemInformation(80, b, 4); } finally { Marshal.FreeHGlobal(b); } }
  // Lets Windows keep one copy of memory pages that are exactly the same
  public static int Combine() { if (!Allow("SeProfileSingleProcessPrivilege")) return -1; int n = IntPtr.Size * 3; IntPtr b = Marshal.AllocHGlobal(n); try { for (int i = 0; i < n; i++) Marshal.WriteByte(b, i, 0); return NtSetSystemInformation(130, b, n); } finally { Marshal.FreeHGlobal(b); } }

  // One text per part: "core|threads|class", "cache|level|type|bytes|ways|line", "package"
  public static string[] Cpu() {
    int len = 0; GetLogicalProcessorInformationEx(0xffff, IntPtr.Zero, ref len); IntPtr b = Marshal.AllocHGlobal(len); List<string> r = new List<string>();
    try {
      if (!GetLogicalProcessorInformationEx(0xffff, b, ref len)) return new string[0];
      for (int at = 0; at < len; ) {
        IntPtr p = new IntPtr(b.ToInt64() + at); int kind = Marshal.ReadInt32(p), size = Marshal.ReadInt32(p, 4); if (size <= 0) break;
        if (kind == 0) { int groups = Marshal.ReadInt16(p, 30), threads = 0; for (int g = 0; g < groups; g++) { ulong m = (ulong)Marshal.ReadInt64(p, 32 + g * 16); while (m != 0) { threads += (int)(m & 1); m >>= 1; } } r.Add("core|" + threads + "|" + Marshal.ReadByte(p, 9)); }
        else if (kind == 2) r.Add("cache|" + Marshal.ReadByte(p, 8) + "|" + Marshal.ReadInt32(p, 16) + "|" + (uint)Marshal.ReadInt32(p, 12) + "|" + Marshal.ReadByte(p, 9) + "|" + Marshal.ReadInt16(p, 10));
        else if (kind == 3) r.Add("package");
        at += size;
      }
    } finally { Marshal.FreeHGlobal(b); }
    return r.ToArray();
  }

  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr CreateFile(string name, uint access, uint share, IntPtr sec, uint how, uint flags, IntPtr template);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool DeviceIoControl(IntPtr h, uint code, byte[] a, int al, byte[] b, int bl, out int got, IntPtr o);
  static byte[] Ask(IntPtr h, int property, int size) { byte[] a = new byte[12], b = new byte[size]; a[0] = (byte)property; int got; return DeviceIoControl(h, 0x2D1400, a, 12, b, size, out got, IntPtr.Zero) && got > 0 ? b : null; }
  static string Num(byte[] b, int at) { return BitConverter.ToUInt64(b, at).ToString(); }
  // What a drive says about itself. Opened with no rights at all, so nothing on it can be read or changed.
  // "bus|spins|celsius|wear %|hours|power cycles|units written|media errors|warning"; empty = the drive does not say
  public static string Disk(int n) {
    IntPtr h = CreateFile("\\\\.\\PhysicalDrive" + n, 0, 3, IntPtr.Zero, 3, 0, IntPtr.Zero); if (h == new IntPtr(-1)) return "";
    try {
      string[] r = new string[] { "", "", "", "", "", "", "", "", "" };
      byte[] b = Ask(h, 0, 1024); if (b != null) r[0] = BitConverter.ToInt32(b, 28).ToString();
      b = Ask(h, 7, 12); if (b != null) r[1] = b[8] == 0 ? "0" : "1";
      b = Ask(h, 54, 256); if (b != null && BitConverter.ToInt16(b, 12) > 0) { short t = BitConverter.ToInt16(b, 26); if (t > 0 && t < 120) r[2] = t.ToString(); }
      if (r[0] == "17") {
        byte[] a = new byte[560], o = new byte[560]; int got; int[] v = new int[] { 50, 0, 3, 2, 2, 0, 40, 512 }; for (int i = 0; i < v.Length; i++) BitConverter.GetBytes(v[i]).CopyTo(a, i * 4);
        if (DeviceIoControl(h, 0x2D1400, a, a.Length, o, o.Length, out got, IntPtr.Zero) && got >= 560) {
          int d = 48, k = BitConverter.ToUInt16(o, d + 1) - 273; if (k > 0 && k < 120) r[2] = k.ToString();
          if (k > -273) { r[3] = o[d + 5].ToString(); r[4] = Num(o, d + 128); r[5] = Num(o, d + 112); r[6] = Num(o, d + 48); r[7] = Num(o, d + 160); r[8] = o[d].ToString(); }
        }
      }
      return string.Join("|", r);
    } finally { CloseHandle(h); }
  }

  [DllImport("wlanapi.dll")] static extern int WlanOpenHandle(int ver, IntPtr r, out int got, out IntPtr h);
  [DllImport("wlanapi.dll")] static extern int WlanCloseHandle(IntPtr h, IntPtr r);
  [DllImport("wlanapi.dll")] static extern int WlanEnumInterfaces(IntPtr h, IntPtr r, out IntPtr list);
  [DllImport("wlanapi.dll")] static extern int WlanQueryInterface(IntPtr h, ref Guid id, int what, IntPtr r, out int size, out IntPtr data, IntPtr type);
  [DllImport("wlanapi.dll")] static extern void WlanFreeMemory(IntPtr p);
  // "adapter|state|name|signal|receive kbps|send kbps|kind|security|channel|dBm|error". State 1 = connected.
  public static string[] Wifi() {
    List<string> r = new List<string>(); int v; IntPtr h, list;
    try { if (WlanOpenHandle(2, IntPtr.Zero, out v, out h) != 0) return new string[0]; } catch (DllNotFoundException) { return new string[0]; }
    try {
      if (WlanEnumInterfaces(h, IntPtr.Zero, out list) != 0) return new string[0];
      try {
        int n = Marshal.ReadInt32(list);
        for (int i = 0; i < n; i++) {
          IntPtr p = new IntPtr(list.ToInt64() + 8 + i * 532); byte[] g = new byte[16]; Marshal.Copy(p, g, 0, 16); Guid id = new Guid(g);
          string adapter = Marshal.PtrToStringUni(new IntPtr(p.ToInt64() + 16)); int state = Marshal.ReadInt32(p, 528), size, err = 0, q = 0, rx = 0, tx = 0, phy = 0, auth = 0, ch = 0, dbm = 0; string ssid = ""; IntPtr d;
          if (state == 1) {
            err = WlanQueryInterface(h, ref id, 7, IntPtr.Zero, out size, out d, IntPtr.Zero);
            if (err == 0) { int l = Math.Min(32, Math.Max(0, Marshal.ReadInt32(d, 520))); byte[] s = new byte[l]; Marshal.Copy(new IntPtr(d.ToInt64() + 524), s, 0, l); ssid = System.Text.Encoding.UTF8.GetString(s).Replace("|", "/"); phy = Marshal.ReadInt32(d, 568); q = Marshal.ReadInt32(d, 576); rx = Marshal.ReadInt32(d, 580); tx = Marshal.ReadInt32(d, 584); auth = Marshal.ReadInt32(d, 596); WlanFreeMemory(d); }
            if (WlanQueryInterface(h, ref id, 8, IntPtr.Zero, out size, out d, IntPtr.Zero) == 0) { ch = Marshal.ReadInt32(d); WlanFreeMemory(d); }
            if (WlanQueryInterface(h, ref id, 0x10000102, IntPtr.Zero, out size, out d, IntPtr.Zero) == 0) { dbm = Marshal.ReadInt32(d); WlanFreeMemory(d); }
          }
          r.Add(string.Join("|", new string[] { adapter.Replace("|", "/"), state.ToString(), ssid, q.ToString(), rx.ToString(), tx.ToString(), phy.ToString(), auth.ToString(), ch.ToString(), dbm.ToString(), err.ToString() }));
        }
      } finally { WlanFreeMemory(list); }
    } finally { WlanCloseHandle(h, IntPtr.Zero); }
    return r.ToArray();
  }
}

// Adds up every folder inside one folder. Windows gives the sizes together with the names, so no file is opened. Links to other places are not followed.
public static class Weigh {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode, Pack = 4)] struct Found { public uint Attr; public long A, B, C; public uint High, Low, Tag, R; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string Name; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 14)] public string Alt; }
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr FindFirstFileExW(string p, int level, out Found f, int op, IntPtr z, int flags);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool FindNextFileW(IntPtr h, out Found f);
  [DllImport("kernel32.dll")] static extern bool FindClose(IntPtr h);
  class Top { public string Name; public long Bytes, Files; public int Shut, Open; }
  static readonly System.Collections.Concurrent.ConcurrentStack<KeyValuePair<string, Top>> work = new System.Collections.Concurrent.ConcurrentStack<KeyValuePair<string, Top>>(); static int left; static readonly object door = new object();
  static void Say(Top t, bool done) { lock (door) Console.Out.WriteLine(t.Name + "\t" + System.Threading.Interlocked.Read(ref t.Bytes) + "\t" + System.Threading.Interlocked.Read(ref t.Files) + "\t" + t.Shut + "\t" + (done ? "1" : "0")); }
  static void Add(string dir, Top t) { System.Threading.Interlocked.Increment(ref t.Open); System.Threading.Interlocked.Increment(ref left); work.Push(new KeyValuePair<string, Top>(dir, t)); }
  static void Look(string dir, Top t, List<Top> tops) {
    Found f; IntPtr h = FindFirstFileExW(dir + "\\*", 1, out f, 0, IntPtr.Zero, 2); if (h == new IntPtr(-1)) { if (t != null && Marshal.GetLastWin32Error() != 2) System.Threading.Interlocked.Increment(ref t.Shut); return; }
    long bytes = 0, files = 0;
    try { do {
      if (f.Name == "." || f.Name == "..") continue; if ((f.Attr & 0x400) != 0 && (f.Tag & 0x20000000) != 0) continue; // a link to another place
      if ((f.Attr & 0x10) != 0) { if (t == null) { Top n = new Top { Name = f.Name }; tops.Add(n); Add(dir + "\\" + f.Name, n); } else Add(dir + "\\" + f.Name, t); }
      else { files++; if ((f.Attr & 0x401000) == 0) bytes += ((long)f.High << 32) + f.Low; } // a file that is only in the cloud takes no space here
    } while (FindNextFileW(h, out f)); } finally { FindClose(h); }
    if (t != null) { System.Threading.Interlocked.Add(ref t.Bytes, bytes); System.Threading.Interlocked.Add(ref t.Files, files); }
  }
  public static void Go(string root) {
    List<Top> tops = new List<Top>(); Look("\\\\?\\" + root.TrimEnd('\\'), null, tops); List<System.Threading.Thread> crew = new List<System.Threading.Thread>();
    for (int i = 0; i < Math.Max(4, Math.Min(8, Environment.ProcessorCount)); i++) { System.Threading.Thread w = new System.Threading.Thread(delegate () {
      KeyValuePair<string, Top> j; while (System.Threading.Volatile.Read(ref left) > 0) { if (!work.TryPop(out j)) { System.Threading.Thread.Sleep(1); continue; } try { Look(j.Key, j.Value, null); } catch (Exception) { System.Threading.Interlocked.Increment(ref j.Value.Shut); } if (System.Threading.Interlocked.Decrement(ref j.Value.Open) == 0) Say(j.Value, true); System.Threading.Interlocked.Decrement(ref left); }
    }); w.IsBackground = true; w.Start(); crew.Add(w); }
    while (System.Threading.Volatile.Read(ref left) > 0) { System.Threading.Thread.Sleep(300); foreach (Top t in tops) if (System.Threading.Volatile.Read(ref t.Open) > 0 && t.Files > 0) Say(t, false); }
    foreach (System.Threading.Thread w in crew) w.Join(); lock (door) { foreach (Top t in tops) Say(t, true); Console.Out.WriteLine("\tend"); Console.Out.Flush(); }
  }
}
