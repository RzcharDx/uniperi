using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net.Http;
using System.Reflection;
using System.Security.Cryptography;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace UniPeriShell;

internal static class Program
{
    private const int Port = 17654;
    private static readonly string Url = $"http://127.0.0.1:{Port}/";
    private static Process? _server;
    private static bool _weStartedServer;

    [STAThread]
    private static void Main()
    {
        using var mutex = new Mutex(true, "UniPeri.SingleInstance", out bool isNew);
        if (!isNew)
        {
            MessageBox.Show("UniPeri 已经在运行了。", "UniPeri",
                MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }

        ApplicationConfiguration.Initialize();
        try
        {
            EnsureServerAsync().GetAwaiter().GetResult();
        }
        catch (Exception ex)
        {
            MessageBox.Show($"UniPeri 启动失败：{ex.Message}", "UniPeri",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }

        var form = new MainForm(Url);
        form.FormClosed += (_, _) => StopServer();
        Application.Run(form);
    }

    private static async Task EnsureServerAsync()
    {
        if (await IsUniPeriServingAsync()) return; // reuse existing instance

        string serverExe = ExtractServer();
        var psi = new ProcessStartInfo
        {
            FileName = serverExe,
            UseShellExecute = false,
            CreateNoWindow = true,
            WindowStyle = ProcessWindowStyle.Hidden,
            WorkingDirectory = Path.GetDirectoryName(serverExe)!,
        };
        psi.Environment["PORT"] = Port.ToString();
        psi.Environment["UNIPERI_NO_BROWSER"] = "1";
        _server = Process.Start(psi);
        _weStartedServer = true;

        for (int i = 0; i < 100; i++)
        {
            if (await IsUniPeriServingAsync()) return;
            if (_server is { HasExited: true })
                throw new InvalidOperationException("本地服务进程已退出，请查看 %APPDATA%\\UniPeri\\uniperi.log");
            await Task.Delay(200);
        }
        throw new TimeoutException("等待本地服务启动超时");
    }

    private static async Task<bool> IsUniPeriServingAsync()
    {
        try
        {
            using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(1) };
            string body = await http.GetStringAsync(Url);
            return body.Contains("UniPeri", StringComparison.OrdinalIgnoreCase);
        }
        catch { return false; }
    }

    private static string ExtractServer()
    {
        string dir = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "UniPeri");
        Directory.CreateDirectory(dir);

        using Stream res = Assembly.GetExecutingAssembly()
            .GetManifestResourceStream("uniperi-server.exe")
            ?? throw new InvalidOperationException("内嵌服务程序缺失");
        string hash;
        using (var sha = SHA256.Create())
            hash = Convert.ToHexString(sha.ComputeHash(res))[..12].ToLowerInvariant();
        string target = Path.Combine(dir, $"uniperi-server-{hash}.exe");

        if (!File.Exists(target) || new FileInfo(target).Length != res.Length)
        {
            string tmp = target + ".tmp";
            res.Position = 0;
            using (var fs = File.Create(tmp)) res.CopyTo(fs);
            File.Move(tmp, target, overwrite: true);
        }
        return target;
    }

    private static void StopServer()
    {
        try
        {
            if (_weStartedServer && _server is { HasExited: false })
            {
                _server.Kill(entireProcessTree: true);
                _server.WaitForExit(3000);
            }
        }
        catch { /* best effort */ }
    }
}

internal sealed class MainForm : Form
{
    private readonly WebView2 _web = new() { Dock = DockStyle.Fill };
    private readonly string _url;

    public MainForm(string url)
    {
        _url = url;
        Text = "UniPeri";
        Width = 1280;
        Height = 860;
        MinimumSize = new Size(900, 600);
        StartPosition = FormStartPosition.CenterScreen;
        try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
        Controls.Add(_web);
        Load += async (_, _) => await InitWebViewAsync();
    }

    private async Task InitWebViewAsync()
    {
        try
        {
            string userData = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
                "UniPeri", "WebView2");
            var env = await CoreWebView2Environment.CreateAsync(null, userData);
            await _web.EnsureCoreWebView2Async(env);
            _web.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
            _web.CoreWebView2.Settings.IsStatusBarEnabled = false;
            _web.Source = new Uri(_url);
        }
        catch (Exception)
        {
            var result = MessageBox.Show(
                "未检测到 Microsoft Edge WebView2 运行时，UniPeri 窗口无法显示。\n\n" +
                "Windows 11 / 近期 Windows 10 通常已自带；也可从微软官网免费安装 WebView2 Runtime。\n\n" +
                "是否先用浏览器打开 UniPeri？",
                "UniPeri", MessageBoxButtons.YesNo, MessageBoxIcon.Warning);
            if (result == DialogResult.Yes)
                Process.Start(new ProcessStartInfo(_url) { UseShellExecute = true });
            Close();
        }
    }
}
