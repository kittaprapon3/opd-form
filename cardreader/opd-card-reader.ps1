# OPD card reader agent - reads Thai national ID card (smart card) and serves it
# to the OPD request page at http://127.0.0.1:8765 . Windows only, no install needed.
# Only answers pages from the allowed origins below. Nothing is stored or sent elsewhere.
$ErrorActionPreference = 'Stop'
$src = @'
using System;
using System.Collections.Generic;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;

namespace OpdCard {
  public static class Agent {
    [StructLayout(LayoutKind.Sequential)]
    struct IoReq { public uint dwProtocol; public uint cbPciLength; }

    [DllImport("winscard.dll")] static extern int SCardEstablishContext(uint scope, IntPtr r1, IntPtr r2, out IntPtr ctx);
    [DllImport("winscard.dll")] static extern int SCardReleaseContext(IntPtr ctx);
    [DllImport("winscard.dll", CharSet = CharSet.Unicode, EntryPoint = "SCardListReadersW")]
    static extern int SCardListReaders(IntPtr ctx, string groups, char[] readers, ref int len);
    [DllImport("winscard.dll", CharSet = CharSet.Unicode, EntryPoint = "SCardConnectW")]
    static extern int SCardConnect(IntPtr ctx, string reader, uint share, uint proto, out IntPtr card, out uint active);
    [DllImport("winscard.dll")] static extern int SCardDisconnect(IntPtr card, uint disp);
    [DllImport("winscard.dll")] static extern int SCardGetAttrib(IntPtr card, uint attr, byte[] buf, ref int len);
    [DllImport("winscard.dll")] static extern int SCardTransmit(IntPtr card, ref IoReq send, byte[] sbuf, int slen, IntPtr recvPci, byte[] rbuf, ref int rlen);

    static readonly string[] Allowed = { "https://kittaprapon3.github.io", "http://localhost", "http://127.0.0.1" };

    static List<string> Readers(IntPtr ctx) {
      var list = new List<string>(); int len = 0;
      if (SCardListReaders(ctx, null, null, ref len) != 0 || len <= 0) return list;
      var buf = new char[len];
      if (SCardListReaders(ctx, null, buf, ref len) != 0) return list;
      foreach (var s in new string(buf, 0, len).Split('\0')) if (s.Length > 0) list.Add(s);
      return list;
    }

    static byte[] Tx(IntPtr card, uint proto, byte[] apdu) {
      var req = new IoReq { dwProtocol = proto, cbPciLength = 8 };
      var r = new byte[300]; int rl = r.Length;
      int rc = SCardTransmit(card, ref req, apdu, apdu.Length, IntPtr.Zero, r, ref rl);
      if (rc != 0) throw new Exception("transmit " + rc.ToString("X8"));
      var o = new byte[rl]; Array.Copy(r, o, rl); return o;
    }

    // send command, follow 61xx with GET RESPONSE, return data without status word (null if error)
    static byte[] Cmd(IntPtr card, uint proto, byte p2resp, params byte[] apdu) {
      var r = Tx(card, proto, apdu);
      if (r.Length == 2 && r[0] == 0x61) r = Tx(card, proto, new byte[] { 0x00, 0xC0, 0x00, p2resp, r[1] });
      if (r.Length < 2 || r[r.Length - 2] != 0x90) return null;
      var o = new byte[r.Length - 2]; Array.Copy(r, o, o.Length); return o;
    }

    static string Field(IntPtr card, uint proto, byte p2resp, int offset, int len) {
      var d = Cmd(card, proto, p2resp, 0x80, 0xB0, (byte)(offset >> 8), (byte)(offset & 0xFF), 0x02, 0x00, (byte)len);
      if (d == null) return "";
      return Encoding.GetEncoding(874).GetString(d).Replace("\0", "").Trim();
    }

    // returns JSON
    static string Read(bool full) {
      IntPtr ctx;
      if (SCardEstablishContext(2, IntPtr.Zero, IntPtr.Zero, out ctx) != 0) return "{\"ok\":false,\"error\":\"noservice\"}";
      try {
        var readers = Readers(ctx);
        if (readers.Count == 0) return "{\"ok\":false,\"error\":\"noreader\"}";
        foreach (var rd in readers) {
          IntPtr card; uint proto;
          if (SCardConnect(ctx, rd, 2, 3, out card, out proto) != 0) continue;
          try {
            var atr = new byte[64]; int al = atr.Length; byte p2 = 0;
            if (SCardGetAttrib(card, 0x00090303, atr, ref al) == 0 && al > 1 && atr[0] == 0x3B && atr[1] == 0x67) p2 = 1;
            var sel = Cmd(card, proto, p2, 0x00, 0xA4, 0x04, 0x00, 0x08, 0xA0, 0x00, 0x00, 0x00, 0x54, 0x48, 0x00, 0x01);
            if (sel == null) continue;   // not a Thai ID card
            if (!full) return "{\"ok\":true,\"card\":true,\"reader\":" + J(rd) + "}";
            var sb = new StringBuilder("{\"ok\":true,\"card\":true");
            sb.Append(",\"cid\":").Append(J(Field(card, proto, p2, 0x0004, 0x0D)));
            sb.Append(",\"th\":").Append(J(Field(card, proto, p2, 0x0011, 0x64)));
            sb.Append(",\"en\":").Append(J(Field(card, proto, p2, 0x0075, 0x64)));
            sb.Append(",\"dob\":").Append(J(Field(card, proto, p2, 0x00D9, 0x08)));
            sb.Append(",\"gender\":").Append(J(Field(card, proto, p2, 0x00E1, 0x01)));
            sb.Append(",\"expire\":").Append(J(Field(card, proto, p2, 0x016F, 0x08)));
            sb.Append(",\"address\":").Append(J(Field(card, proto, p2, 0x1579, 0x64)));
            sb.Append("}");
            return sb.ToString();
          } catch (Exception e) {
            return "{\"ok\":false,\"error\":\"read\",\"detail\":" + J(e.Message) + "}";
          } finally { SCardDisconnect(card, 0); }
        }
        return "{\"ok\":true,\"card\":false}";
      } finally { SCardReleaseContext(ctx); }
    }

    static string J(string s) {
      var sb = new StringBuilder("\"");
      foreach (char c in s ?? "") {
        if (c == '"' || c == '\\') sb.Append('\\').Append(c);
        else if (c < 0x20 || c > 0x7E) sb.Append("\\u").Append(((int)c).ToString("x4"));
        else sb.Append(c);
      }
      return sb.Append('"').ToString();
    }

    static string Header(string req, string name) {
      foreach (var line in req.Split('\n')) {
        int i = line.IndexOf(':');
        if (i > 0 && line.Substring(0, i).Trim().Equals(name, StringComparison.OrdinalIgnoreCase)) return line.Substring(i + 1).Trim();
      }
      return "";
    }

    static bool OriginOk(string o) {
      foreach (var a in Allowed) if (o == a || (a.StartsWith("http://") && o.StartsWith(a + ":"))) return true;
      return false;
    }

    static void Handle(TcpClient c, int port) {
      c.ReceiveTimeout = 3000; c.SendTimeout = 3000;
      var ns = c.GetStream(); var buf = new byte[8192]; int n = 0;
      while (n < buf.Length) {
        int k = ns.Read(buf, n, buf.Length - n); if (k <= 0) break; n += k;
        if (Encoding.ASCII.GetString(buf, 0, n).Contains("\r\n\r\n")) break;
      }
      var req = Encoding.ASCII.GetString(buf, 0, n);
      var first = req.Split('\n')[0].Split(' ');
      string method = first.Length > 1 ? first[0] : "", path = first.Length > 1 ? first[1] : "";
      string origin = Header(req, "Origin"), host = Header(req, "Host");
      int status = 200; string body = "";
      bool hostOk = host == "127.0.0.1:" + port || host == "localhost:" + port;
      if (!hostOk || !OriginOk(origin)) { status = 403; body = "{\"ok\":false,\"error\":\"forbidden\"}"; }
      else if (method == "OPTIONS") { status = 204; }
      else if (method == "GET" && path.StartsWith("/status")) body = Read(false);
      else if (method == "GET" && path.StartsWith("/read")) { body = Read(true); Console.WriteLine(DateTime.Now.ToString("HH:mm:ss") + "  card read"); }
      else { status = 404; body = "{\"ok\":false}"; }
      var h = new StringBuilder();
      h.Append("HTTP/1.1 ").Append(status).Append(status == 200 ? " OK" : status == 204 ? " No Content" : status == 403 ? " Forbidden" : " Not Found").Append("\r\n");
      if (status != 403) {
        h.Append("Access-Control-Allow-Origin: ").Append(origin).Append("\r\n");
        h.Append("Access-Control-Allow-Methods: GET, OPTIONS\r\nAccess-Control-Allow-Headers: *\r\n");
        h.Append("Access-Control-Allow-Private-Network: true\r\nVary: Origin\r\n");
      }
      h.Append("Cache-Control: no-store\r\nContent-Type: application/json\r\nConnection: close\r\n");
      var b = Encoding.ASCII.GetBytes(body);
      h.Append("Content-Length: ").Append(b.Length).Append("\r\n\r\n");
      var hb = Encoding.ASCII.GetBytes(h.ToString());
      ns.Write(hb, 0, hb.Length); ns.Write(b, 0, b.Length); ns.Flush();
    }

    public static void Run(int port) {
      var l = new TcpListener(IPAddress.Loopback, port);
      try { l.Start(); } catch (SocketException) { Console.WriteLine("Already running (port " + port + " in use)."); return; }
      Console.WriteLine("OPD card reader is running on http://127.0.0.1:" + port);
      Console.WriteLine("Keep this window open (you can minimize it). Close it to stop.");
      while (true) {
        TcpClient c = null;
        try { c = l.AcceptTcpClient(); Handle(c, port); }
        catch (Exception e) { Console.WriteLine("error: " + e.Message); }
        finally { if (c != null) c.Close(); }
      }
    }
  }
}
'@
Add-Type -TypeDefinition $src -Language CSharp
[OpdCard.Agent]::Run(8765)
