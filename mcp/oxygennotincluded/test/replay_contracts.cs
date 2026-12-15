using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using Lila.OniMcp;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

/// <summary>隔离目录与模拟时钟。不访问玩家设置或游戏档案。</summary>
internal static class ReplayContracts
{
    private static void Check(bool condition, string reason)
    {
        if (!condition) throw new InvalidOperationException(reason);
    }

    private static void Reject(System.Action call)
    {
        try { call(); }
        catch (ArgumentException) { return; }
        catch (InvalidOperationException) { return; }
        throw new InvalidOperationException("Expected rejection");
    }

    private static string Id() => Guid.NewGuid().ToString("N");

    /// <summary>验证默认开关、订阅限额、停表、变化与重新读档隔离。</summary>
    private static void Scenarios(string root)
    {
        string session = Id(), save = Id();
        var state = new McpReplay();
        int samples = 0;
        bool pipe = false;
        state.World = 0;
        state.Element = i => i == 1 ? "Water" : "Oxygen";
        state.Changed = () => { };
        state.Read = (world, x, y, layer) =>
        {
            samples++;
            if (x > 40) return null;
            return new McpReplay.Content
            {
                present = layer == null || pipe,
                material = true,
                element = layer == null ? 2 : 1,
                massKg = pipe ? 5 : 0,
                temperatureK = 295,
                diseaseCount = 0,
                diseaseIdx = 0
            };
        };
        state.Load(root);
        state.Open(null, session, 100);
        Check(state.Crew && state.Device && state.Agent && state.Count == 0 && state.log.Cycles == 2, "defaults");
        var spec = JObject.Parse("{op:'add',id:'pump1',group:'pipes',layer:'liquid',world:0,x:11,y:7,width:2,seconds:60,interval:0.2}");
        Check((bool)state.Record(spec)["created"] && !(bool)state.Record(spec)["created"], "idempotent");
        foreach (var change in new[]{"{id:'ui-cells'}","{seconds:10}","{id:'more',height:16,width:16}","{id:'x',interval:0.05}",
            "{id:'eyes',x:40}","{id:'y',layer:'water'}","{id:'b',world:1}","{id:'slash/test'}","{id:'t',seconds:1201}"})
        {
            var bad = (JObject)spec.DeepClone(); bad.Merge(JObject.Parse(change));
            Reject(() => state.Record(bad));
        }
        int baseline = samples;
        state.Tick(100); state.Tick(100); state.Tick(100.1);
        Check(samples == baseline && state.Count == 1, "no paused polling / no partial registration");
        state.Tick(100.2);
        pipe = true;
        state.Tick(100.4); state.Tick(100.6);
        var query = JObject.Parse("{group:'pipes',subscription:'pump1'}");
        var rows = (JArray)state.Query(query)["rows"];
        Check(rows.Count == 4 && (bool)rows[0]["present"] && !(bool)rows[3]["present"] && (double)rows[0]["massKg"] == 5, "pipe changes");
        state.Tick(160);
        Check(state.Count == 0, "expire at deadline");
        var read = state.Read;
        int frame = 0;
        state.Read = (world,x,y,layer) => new McpReplay.Content {
            present=true, connections=3, material=layer=="solid" && frame>0, element=1,
            massKg=frame*2, temperatureK=280, diseaseCount=frame,
            signal=frame*9, travelers=frame==0 ? Array.Empty<int>() : new []{45,86}
        };
        foreach (var layer in new[]{"tube","solid","logic"})
            state.Record(JObject.FromObject(new {op="add",id=layer,group="pipes",layer,world=0,x=12,y=8}));
        frame++;
        state.Tick(161); state.Tick(162);
        foreach (var layer in new[]{"tube","solid","logic"})
        {
            var changes = (JArray)state.Query(JObject.FromObject(new {group="pipes", subscription=layer}))["rows"];
            Check(changes.Count==2 && (string)changes[0]["layer"]==layer && (int)changes[0]["connections"]==3, "new trace and change suppression "+layer);
            if(layer=="tube") Check((int)changes[0]["duplicantIds"][1]==86 && changes[0]["element"]==null,"tube passengers");
            if(layer=="solid") Check(changes[1]["element"]==null && (double)changes[0]["massKg"]==2 && (int)changes[0]["diseaseCount"]==1,"solid packets");
            if(layer=="logic") Check((int)changes[0]["signal"]==9 && changes[0]["element"]==null,"ribbon value");
        }
        state.Read=read;
        state.Record(spec);
        state.Configure("agent");
        Check(state.Count == 0, "player revocation");
        Reject(() => state.Record(spec));
        state.Configure("crew");
        for (int i = 0; i < 8; i++) state.Configure("more");
        Check(state.log.Cycles == 6, "upper limit");
        state.log.Flush(true);
        state.log.Bind(save);
        state.Close();
        var branch = Id();
        state = new McpReplay();
        state.Load(root);
        state.Open(save, branch, 72);
        Check(!state.Agent && !state.Crew && state.Device && state.log.Cycles == 6, "persist local settings");
        Check(!state.Query(query)["rows"].HasValues && state.Count == 0, "rollback isolated by session");
        query["session"] = session;
        Check(state.Query(query)["rows"].Count() == 6 && !(bool)state.Query(query)["active"], "same save older timeline");
        state.Close();
        state.Open(Id(), Id(), 72);
        Reject(() => state.Query(query));
        Reject(() => state.Query(JObject.Parse("{group:'cells',limit:41}")));
        Reject(() => state.Query(JObject.Parse("{group:'device',since:50,until:5}")));
        Reject(() => state.Query(JObject.Parse("{group:'device',path:'../'}")));
        var log = state.log;
        log.Cycles = 2;
        log.Append(72, "device", JObject.Parse("{event:'work_completed',chore:'Build',choreId:82,dupeId:2,deviceId:42,x:98,y:111}"));
        // 在同一页放入足以耗尽全文解析预算的无关行，坐标与任务号应能跳过它们。
        for (int i = 0; i < 250; i++) log.Append(72, "device", JObject.Parse("{event:'work_started',choreId:31,x:97,y:110}"));
        log.Flush(true);
        var target = state.Query(JObject.Parse("{group:'device',chore:'Build',choreId:82,x:98,y:111}"));
        Check((int)target["rows"][0]["deviceId"] == 42 && (int)target["unreadable"] == 0, "sparse coordinate and chore lookup");
        Check(state.Query(JObject.Parse("{group:'device',event:'work_completed'}"))["rows"].Count() == 1, "event index");
        var file = Directory.GetFiles(Path.Combine(root, "replay-v1"), log.Save + ".*.rpl").Single();
        File.WriteAllBytes(file, new byte[4]);
        Check((int)state.Query(JObject.Parse("{group:'device'}"))["unreadable"] == 1, "truncated file reported");
        for (int i = 0; i < 1600; i++)
        {
            log.Tick(i + 72);
            log.Append(i + 72, "crew", new JObject { ["event"] = "test", ["dupeId"] = 123, ["deviceId"] = 321 });
        }
        log.Flush(true);
        var args = JObject.Parse("{group:'crew',dupeId:123,deviceId:321,limit:40}");
        int expected = 1671, total = 0;
        while (true)
        {
            var response = state.Query(args);
            foreach (var row in response["rows"])
            {
                Check((int)row["time"] == expected--, "newest first, no gaps across pages");
                total++;
            }
            if (response["nextBefore"].Type == JTokenType.Null) break;
            args["before"] = response["nextBefore"];
        }
        Check(total == 1201 && expected == 470, "exact two-cycle cutoff");
        log.Append(1671, "crew", new JObject { ["event"] = new string('x', 2200) });
        Check((int)log.Status()["dropped"] == 1, "oversized row counted");
        state.Configure("less");
        state.Configure("more");
        Check((int)log.Status()["from"] == 1071, "no resurrection");
        state.Close();
        var inaccessible = Path.Combine(root, "unavailable");
        File.WriteAllText(inaccessible, "blocked");
        log.Open(inaccessible, Id(), Id(), 1);
        log.Append(1, "crew", new JObject { ["event"] = "selected" });
        log.Flush(true);
        Check(log.Warning != null && (int)log.Status()["dropped"] == 1, "report failed disk");
        log.Close();
    }

    /// <summary>单独测量模拟两周期的高负载，包含读写和全局容量淘汰；只在离线进程强制回收。</summary>
    private static void Pressure(string root)
    {
        const int COUNT = 240000;
        var timer = Stopwatch.StartNew();
        var row = new JObject
        {
            ["event"] = "chore_selected",
            ["dupeId"] = 11111,
            ["deviceId"] = 22222,
            ["priority"] = 5800,
            ["personalPriority"] = 4,
            ["choreId"] = 3127,
            ["prefab"] = "ManualGenerator",
            ["chore"] = "GeneratePower",
            ["name"] = "操作员",
            ["world"] = 0,
            ["x"] = 99,
            ["y"] = 112,
            ["details"] = new string('a', 112)
        };
        var log = new McpReplayLog();
        log.Open(root, Id(), Id(), 0);
        long before = GC.GetTotalMemory(true);
        int peak = 0;
        for (int i = 0; i < COUNT; i++)
        {
            double time = i / 200d;
            log.Tick(time);
            log.Append(time, "crew", row);
            if (i % 1000 != 999) continue;
            var storage = log.Status()["storage"];
            peak = Math.Max(peak, (int)storage["retainedBufferBytes"]);
            Check(peak <= (int)storage["maxBufferBytes"] && (int)storage["diskBytes"] <= (int)storage["maxDiskBytes"], "capacity");
            // 每模拟五秒设置一次写盘屏障，让测试容量淘汰与写盘阻塞两个场景彼此独立。
            log.Flush(true);
        }
        log.Flush(true);
        var query = JObject.Parse("{group:'crew',dupeId:11111,limit:10}");
        for (int i = 0; i < 100; i++) Check(log.Query(query)["rows"].Count() == 10, "bounded page search");
        long delta = GC.GetTotalMemory(true) - before;
        var stats = log.Status();
        Check(delta < 8 * 1024 * 1024 && (bool)stats["limited"] && (int)stats["storage"]["pages"] <= 512, "memory / global cap");
        Check((int)stats["dropped"] == 0 && stats["warning"].Type == JTokenType.Null, "unexpected write failure");
        Console.WriteLine(JObject.FromObject(new
        {
            simulatedSeconds = 1200,
            rows = COUNT,
            elapsedMs = timer.ElapsedMilliseconds,
            retainedManagedDelta = delta,
            peakObservedBufferBytes = peak,
            peakWorkingSet = Process.GetCurrentProcess().PeakWorkingSet64,
            stats
        }).ToString(Formatting.None));
        log.Close();
    }

    internal static void Verify(bool pressure)
    {
        RollbackContracts.Verify();
        var root = Directory.CreateDirectory(Path.Combine(Path.GetTempPath(), "oni-replay-test-" + Id())).FullName;
        try { if (pressure) Pressure(root); else Scenarios(root); }
        finally { Directory.Delete(root, true); }
    }
}
