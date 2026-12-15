using System;
using System.Threading;
using Newtonsoft.Json.Linq;
using Lila.OniMcp;

/// <summary>离线测试进程，只替换游戏主线程的数据来源。</summary>
internal static class Fixture
{
    /// <summary>从标准输入接收模拟采样指令，EOF 时释放端口。</summary>
    private static void Main(string[] args)
    {
        if (args.Length == 1 && (args[0] == "--replay" || args[0] == "--replay-stress"))
        {
            try { ReplayContracts.Verify(args[0] == "--replay-stress"); }
            catch (Exception error)
            {
                Console.Error.WriteLine(error.GetType().FullName + " " + error.Message + " " + error.StackTrace);
                Environment.ExitCode=1;
            }
            return;
        }
        if (args.Length == 1 && args[0] == "--contracts")
        {
            try { Contracts.Verify(); }
            catch (Exception error)
            {
                Console.Error.WriteLine(error.GetType().FullName + " " + error.Message + " " + error.StackTrace);
                Environment.ExitCode = 1;
            }
            return;
        }
        using (var server = new McpServer("http://127.0.0.1:18742/mcp/", "fixture"))
        {
            var game = new TestGame();
            var thread = new Thread(() =>
            {
                while (true)
                {
                    server.bridge.Pump(game, true);
                    Thread.Sleep(20);
                }
            }) { IsBackground = true };
            thread.Start();
            server.load.focused = false;
            Console.WriteLine("ready");
            string line;
            while ((line = Console.ReadLine()) != null)
            {
                if (line == "menu") server.load.Tick("menu");
                else server.load.Reset(line == "clear" ? "starting" : "playing");
                server.latest = line == "clear" || line == "menu" ? null : new Status(12, 3, 256, 384, line == "pause", false);
                Console.WriteLine("ok");
            }
        }
    }
}

/// <summary>用可控的暂停和时钟代替游戏 API，实际运行桥接、回调与事件代码。</summary>
internal sealed class TestGame : IMcpGame
{
    /// <summary>模拟运行状态。</summary>
    private bool paused = true;
    /// <summary>模拟的时间推进。</summary>
    private readonly System.Diagnostics.Stopwatch elapsed = new System.Diagnostics.Stopwatch();

    /// <summary>离线工具目录。</summary>
    public JObject Catalog() => JObject.Parse("{groups:['status'],actions:{pause:'',resume:''}}");

    /// <summary>模拟游戏时钟。</summary>
    public JObject Read(JObject query)
    {
        if ((string)query["group"] != "status") throw new ArgumentException("Unknown group");
        return JObject.FromObject(new { paused, timeSeconds = elapsed.Elapsed.TotalSeconds });
    }

    /// <summary>模拟两个可逆操作。</summary>
    public JObject Execute(string action, JObject args)
    {
        if (action == "pause") { elapsed.Stop(); paused = true; }
        else if (action == "resume") { elapsed.Start(); paused = false; }
        else throw new ArgumentException("Unknown action");
        return Read(JObject.Parse("{group:'status'}"));
    }
}
