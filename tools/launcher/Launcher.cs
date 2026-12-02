// Peluncur 1-klik untuk Finance App (lokal).
// Dikompilasi menjadi Finance.exe oleh tools/launcher/build.ps1 (pakai csc.exe bawaan .NET Framework).
//
// Alur:
//   1. Cari folder project (folder tempat .exe ini berada, atau folder bawaan di bawah).
//   2. Kalau dev server belum menyala di localhost:4110 → jalankan `npm run dev` TANPA jendela
//      (keluaran dicatat ke %LOCALAPPDATA%\FinanceApp\dev-server.log).
//   3. Tunggu server siap (maks. 90 detik), lalu buka website di JENDELA APLIKASI SENDIRI:
//      Microsoft Edge (atau Chrome) mode --app — tanpa tab/kolom alamat, dengan profil terpisah
//      (%LOCALAPPDATA%\FinanceApp\app-profile) sehingga tidak bercampur dengan browser biasa.
//   4. Saat jendela aplikasi ditutup → dev server yang dinyalakan peluncur ini ikut dimatikan.
using System;
using System.Diagnostics;
using System.IO;
using System.Management;
using System.Net;
using System.Net.Sockets;
using System.Threading;
using System.Windows.Forms;

static class Launcher
{
    const int Port = 4110;
    const string Url = "http://localhost:4110/finance";
    const string Title = "Finance";
    // Cadangan bila .exe dipindah ke tempat lain (mis. Desktop).
    const string DefaultProject = @"E:\My Project\Coding\Finance-App";

    static readonly string DataDir = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "FinanceApp");
    static readonly string ProfileDir = Path.Combine(DataDir, "app-profile");
    static readonly string LogFile = Path.Combine(DataDir, "dev-server.log");

    [STAThread]
    static int Main()
    {
        Directory.CreateDirectory(DataDir);

        string project = FindProject();
        if (project == null)
        {
            Error("Folder project Finance tidak ditemukan.\n\nLetakkan .exe ini di folder project (yang berisi package.json).");
            return 1;
        }

        // Jendela aplikasi sudah terbuka → cukup buka (Edge akan memfokuskan/menambah jendela) lalu selesai.
        bool appAlreadyOpen = AppWindowRunning();

        Process server = null;
        if (!IsListening())
        {
            try
            {
                var psi = new ProcessStartInfo("cmd.exe", "/c npm run dev > \"" + LogFile + "\" 2>&1")
                {
                    WorkingDirectory = project,
                    UseShellExecute = false,
                    CreateNoWindow = true,
                };
                server = Process.Start(psi);
            }
            catch (Exception e)
            {
                Error("Gagal menjalankan npm run dev:\n" + e.Message);
                return 1;
            }

            var deadline = DateTime.Now.AddSeconds(90);
            while (DateTime.Now < deadline && !IsReady())
            {
                if (server.HasExited) break;
                Thread.Sleep(500);
            }
            if (!IsReady())
            {
                Error("Server tidak menyala.\n\nLihat catatan error di:\n" + LogFile);
                StopServer(server);
                return 1;
            }
        }

        string browser = FindBrowser();
        if (browser == null)
        {
            // Tidak ada Edge/Chrome → pakai browser bawaan sebagai cadangan.
            Process.Start(new ProcessStartInfo(Url) { UseShellExecute = true });
            return 0;
        }

        Process.Start(new ProcessStartInfo(browser,
            "--app=" + Url +
            " --user-data-dir=\"" + ProfileDir + "\"" +
            " --window-size=1440,920 --no-first-run --no-default-browser-check --disable-features=Translate")
        {
            UseShellExecute = false,
        });

        // Hanya peluncur yang menyalakan server yang bertugas mematikannya.
        if (server == null || appAlreadyOpen) return 0;

        // Tunggu sampai semua jendela aplikasi (profil khusus ini) ditutup, lalu matikan server.
        Thread.Sleep(4000);
        while (AppWindowRunning()) Thread.Sleep(2000);
        StopServer(server);
        return 0;
    }

    static void Error(string msg)
    {
        MessageBox.Show(msg, Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
    }

    static string FindProject()
    {
        string here = AppDomain.CurrentDomain.BaseDirectory;
        foreach (var dir in new[] { here, Path.GetFullPath(Path.Combine(here, "..")), Path.GetFullPath(Path.Combine(here, "..", "..")), DefaultProject })
        {
            if (File.Exists(Path.Combine(dir, "package.json")) && File.Exists(Path.Combine(dir, "vite.config.ts"))) return dir;
        }
        return null;
    }

    static string FindBrowser()
    {
        string pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
        string pf86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
        string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        foreach (var p in new[] {
            Path.Combine(pf86, @"Microsoft\Edge\Application\msedge.exe"),
            Path.Combine(pf, @"Microsoft\Edge\Application\msedge.exe"),
            Path.Combine(pf, @"Google\Chrome\Application\chrome.exe"),
            Path.Combine(pf86, @"Google\Chrome\Application\chrome.exe"),
            Path.Combine(local, @"Google\Chrome\Application\chrome.exe"),
        })
        {
            if (File.Exists(p)) return p;
        }
        return null;
    }

    /// Ada proses browser yang memakai profil khusus aplikasi ini?
    static bool AppWindowRunning()
    {
        try
        {
            using (var q = new ManagementObjectSearcher(
                "SELECT CommandLine FROM Win32_Process WHERE Name='msedge.exe' OR Name='chrome.exe'"))
            {
                foreach (ManagementObject p in q.Get())
                {
                    var cmd = p["CommandLine"] as string;
                    if (cmd != null && cmd.IndexOf(ProfileDir, StringComparison.OrdinalIgnoreCase) >= 0) return true;
                }
            }
        }
        catch { }
        return false;
    }

    /// Matikan cmd + npm + node (seluruh pohon proses) yang dinyalakan peluncur.
    static void StopServer(Process server)
    {
        if (server == null) return;
        try
        {
            var kill = Process.Start(new ProcessStartInfo("taskkill", "/T /F /PID " + server.Id)
            {
                UseShellExecute = false,
                CreateNoWindow = true,
            });
            if (kill != null) kill.WaitForExit(10000);
        }
        catch { }
    }

    static bool IsListening()
    {
        try
        {
            using (var c = new TcpClient())
            {
                var r = c.BeginConnect("127.0.0.1", Port, null, null);
                return r.AsyncWaitHandle.WaitOne(300) && c.Connected;
            }
        }
        catch { return false; }
    }

    static bool IsReady()
    {
        try
        {
            var req = (HttpWebRequest)WebRequest.Create(Url);
            req.Method = "HEAD";
            req.Timeout = 1500;
            using (var res = (HttpWebResponse)req.GetResponse()) return (int)res.StatusCode < 500;
        }
        catch (WebException e)
        {
            return e.Response != null; // server menjawab walau dengan kode error → sudah siap
        }
        catch { return false; }
    }
}
