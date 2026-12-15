using System;
using System.Linq;
using System.Collections.Generic;
using System.Reflection;
using Lila.OniMcp;
using Newtonsoft.Json.Linq;

/// <summary>在独立进程中验证提供者接口和事件窗口边界。</summary>
internal static class Contracts
{
    /// <summary>用于测试的第三方 MOD 标识。</summary>
    private const string PROVIDER = "Example.Mod";

    /// <summary>将失败位置传回测试运行器。</summary>
    private static void Check(bool ok, string detail)
    {
        if (!ok) throw new InvalidOperationException(detail);
    }

    /// <summary>测试直接引用构建出的 DLL，仅读取内部快照时使用反射，无需启动 Unity。</summary>
    private static void VerifyProvider()
    {
        var method = typeof(OniDataProviders).GetMethod("Read", BindingFlags.Static | BindingFlags.NonPublic);
        var read = (Func<string, JObject>)method.CreateDelegate(typeof(Func<string, JObject>));
        int count = 3;
        OniDataProviders.Register(PROVIDER, () => new JObject { ["count"] = count }.ToString());
        try
        {
            Check((int)read(PROVIDER)["count"] == 3, "Initial snapshot");
            count++;
            Check((int)read(PROVIDER)["count"] == 4, "Fresh snapshot");
        }
        finally { Check(OniDataProviders.Unregister(PROVIDER), "Remove provider"); }
        try { read(PROVIDER); }
        catch (ArgumentException) { return; }
        throw new InvalidOperationException("Removed provider still accessible");
    }

    /// <summary>全局消毒开关只接受独立 enabled 参数并确认写入回读。</summary>
    private static void VerifyDisinfection()
    {
        bool enabled = true;
        var snapshot = DisinfectionSettings.Read(JObject.Parse("{group:'disinfection'}"), enabled);
        Check((bool)snapshot["enabled"], "Read native global auto-disinfection setting");

        var disabled = DisinfectionSettings.Set(JObject.Parse("{enabled:false}"), () => enabled, value => enabled = value);
        Check(!(bool)disabled["enabled"] && (bool)disabled["changed"] && !enabled, "Disable and read back global auto-disinfection");
        var unchanged = DisinfectionSettings.Set(JObject.Parse("{enabled:false}"), () => enabled, value => enabled = value);
        Check(!(bool)unchanged["enabled"] && !(bool)unchanged["changed"], "Repeated global setting is idempotent");
        var enabledResult = DisinfectionSettings.Set(JObject.Parse("{enabled:true}"), () => enabled, value => enabled = value);
        Check((bool)enabledResult["enabled"] && (bool)enabledResult["changed"] && enabled, "Enable and read back global auto-disinfection");

        void Reject(Action action, string label)
        {
            try { action(); }
            catch (ArgumentException) { return; }
            throw new InvalidOperationException(label);
        }
        Reject(() => DisinfectionSettings.Read(JObject.Parse("{group:'disinfection',limit:5}"), enabled), "Global disinfection query accepted pagination");
        Reject(() => DisinfectionSettings.Read(JObject.Parse("{group:'disinfection',world:0,x:1,y:2}"), enabled), "Global disinfection query accepted coordinates");
        Reject(() => DisinfectionSettings.Set(JObject.Parse("{enabled:'false'}"), () => enabled, value => enabled = value), "Global disinfection action accepted a non-boolean");
        Reject(() => DisinfectionSettings.Set(JObject.Parse("{enabled:true,world:0,x:1,y:2}"), () => enabled, value => enabled = value), "Global disinfection action accepted coordinates");

        try { DisinfectionSettings.Set(JObject.Parse("{enabled:false}"), () => enabled, _ => { }); }
        catch (InvalidOperationException) { return; }
        throw new InvalidOperationException("Global disinfection write did not verify its readback");
    }

    /// <summary>只替换游戏状态读写，验证默认设置的严格字段、幂等性与回读。</summary>
    private static void VerifyDuplicantDefaults()
    {
        int priority = 3, writes = 0;
        bool forbidden = false;
        string permission = "Both";
        JObject Priority(string json) => DuplicantDefaultContract.SetPriority(JObject.Parse(json),
            new HashSet<string> { "Dig" }, _ => priority, (_, value) => { priority = value; writes++; });
        JObject Diet(string json) => DuplicantDefaultContract.SetDiet(JObject.Parse(json),
            new HashSet<string> { "MushBar" }, _ => forbidden, (_, value) => { forbidden = value; writes++; });
        JObject Door(string json) => DuplicantDefaultContract.SetDoorPermission(JObject.Parse(json),
            new HashSet<string> { "Minion" }, _ => permission, (_, value) => { permission = value; writes++; });
        void Reject(Action action)
        {
            int before = writes;
            try { action(); }
            catch (ArgumentException) { Check(before == writes, "Rejected default edit wrote to game"); return; }
            throw new InvalidOperationException("Invalid default edit was not rejected");
        }

        Check((int)Priority("{choreGroup:'Dig',priority:0}")["priority"] == 0, "Disable group");
        Check(!(bool)Priority("{choreGroup:'Dig',priority:0}")["changed"] && writes == 1, "Priority repeated write");
        Check((int)Priority("{choreGroup:'Dig',priority:5}")["priority"] == 5, "Highest priority");
        Reject(() => Priority("{choreGroup:'Unknown',priority:3}"));
        Reject(() => Priority("{choreGroup:'Dig',priority:6}"));
        Reject(() => Priority("{choreGroup:'Dig',priority:3,id:7}"));

        Check(!(bool)Diet("{tag:'MushBar',permitted:false}")["permitted"] && forbidden, "Diet inverted");
        Check(!(bool)Diet("{tag:'MushBar',permitted:false}")["changed"], "Diet repeated write");
        Check((bool)Diet("{tag:'MushBar',permitted:true}")["permitted"] && !forbidden, "Restore diet");
        Reject(() => Diet("{tag:'Unknown',permitted:true}"));
        Reject(() => Diet("{tag:'MushBar',permitted:'false'}"));

        const string location = "{world:0,x:2,y:3,tag:'Minion',permission:'";
        foreach (string value in new[] { "GoLeft", "GoRight", "Neither", "Both" })
            Check((string)Door(location + value + "'}")["permission"] == value, "Door permission mismatch");
        Check(!(bool)Door(location + "Both'}")["changed"], "Door repeated write");
        Reject(() => Door(location + "Any'}"));
        Reject(() => Door("{world:0,x:2,y:3,tag:'Unknown',permission:'Both'}"));
        try { DuplicantDefaultContract.SetPriority(JObject.Parse("{choreGroup:'Dig',priority:1}"),
            new HashSet<string> { "Dig" }, _ => 3, (_, value) => { }); }
        catch (InvalidOperationException) { return; }
        throw new InvalidOperationException("Default priority write was not verified");
    }

    /// <summary>主线程复核、一次批准、断线、换档和风险消抖。</summary>
    private static void VerifyAttention()
    {
        var game=new TestGame();
        var bridge=new McpBridge();
        bridge.identity.Attach(System.Text.Encoding.UTF8.GetBytes("{}"),"testing");
        var events=bridge.attention;
        var folder=System.IO.Directory.CreateDirectory(System.IO.Path.Combine(System.IO.Path.GetTempPath(),Guid.NewGuid().ToString("N")));
        try
        {
            // 旧配置继续尊重已有偏好，新增键使用目录默认值，退役键无效。
            System.IO.File.WriteAllText(System.IO.Path.Combine(folder.FullName,"assistant-events.json"),
                "{enabled:{low_oxygen:true,low_food:false}}");
            events.Load(folder.FullName);
            JObject Platform(string mode, bool ai=true, bool developer=true, string ack=null, bool? busy=null, JArray messages=null, bool developerParticipation=true)
            {
                var args = JObject.FromObject(new { session=bridge.identity.Session, saveId=bridge.identity.SaveId, mode, ai, developer });
                args["developerParticipation"] = developerParticipation;
                if (ack != null) args["ack"] = ack;
                if (busy.HasValue) args["busy"] = busy.Value;
                if (messages != null) args["messages"] = messages;
                return events.ApplyPlatform(args);
            }
            Check(!events.Enabled("low_food") && !events.Enabled("low_oxygen") &&
                !McpAttention.Catalog.Any(r=>r.type=="low_oxygen"),"Retired oxygen signal or old preference");
            Check(McpAttention.ModeAvailable("standby") && McpAttention.ModeAvailable("assist") &&
                !McpAttention.ModeAvailable("takeover") && McpAttention.ModeAvailable("training"),"Training is selectable while takeover remains disabled");
            foreach(var type in new[]{"building_buried","building_flooded","bionic_power_critical","toilets_insufficient","duplicant_sick"})
                Check(events.Enabled(type),"New default enabled "+type);
            foreach(var type in new[]{"meteor_shower","beds_insufficient","rocket_in_orbit"})
                Check(!events.Enabled(type) && McpAttention.Catalog.Any(r=>r.type==type),"New default disabled "+type);
            events.Configure("low_food");
            JObject Command(string op) => events.Command(JObject.FromObject(new {op,host="local",session=bridge.identity.Session,saveId=bridge.identity.SaveId}),game);
            void Sample()
            {
                events.BeginSample();
                events.Observe("suffocating","dupe:1","窒息",new JObject());
                events.Observe("skill_point","dupe:1","技能点",new JObject());
                events.EndSample(game,true);
            }
            void Denied(JObject value)
            {
                try { events.Guard(value); }
                catch (InvalidOperationException) { return; }
                throw new InvalidOperationException("Expired approval accepted");
            }
            Check((string)Command("state")["mode"]=="standby","Initial standby");
            game.Execute("resume",new JObject());
            events.Configure("emergency");
            events.Configure("assist");
            Check(events.Mode=="standby" && events.Error!=null,"Offline local mode change rejected");
            Platform("assist");
            int stableRevision = (int)Command("state")["revision"];
            Platform("assist");
            Check((int)Command("state")["revision"] == stableRevision,"Repeated platform mode does not bump revision");
            long cursor=(long)bridge.events.Read(0)["last"];
            Platform("assist", busy:true);
            events.Configure("standby");
            Check(events.Mode=="assist" && events.ModeRequestId==null && events.Error.Contains("仍在进行") &&
                (long)bridge.events.Read(cursor)["last"]==cursor,"Platform busy blocks local mode request");
            Platform("assist", busy:false);
            bridge.activity.Progress(JObject.Parse("{id:'busy-task',phase:'start',text:'处理中'}"));
            events.Configure("standby");
            Check(events.Mode=="assist" && events.ModeRequestId==null,"Active task HUD blocks local mode request");
            bridge.activity.Progress(JObject.Parse("{id:'busy-task',phase:'end'}"));
            long beforeRetiredMode=(long)bridge.events.Read(0)["last"];
            events.Configure("takeover");
            Check(events.Mode == "assist" && events.ModeRequestId == null && events.Error.Contains("建设中") &&
                (long)bridge.events.Read(beforeRetiredMode)["last"]==beforeRetiredMode,"Local takeover request is disabled");
            events.Configure("training");
            string trainingRequest=events.ModeRequestId;
            Check(events.Mode=="assist" && trainingRequest!=null,"Local training selection waits for platform confirmation");
            var trainingConfirmation=Platform("training", ack:trainingRequest);
            Check((string)trainingConfirmation["mode"]=="training" && events.Mode=="training" && events.ModeRequestId==null,
                "Platform can confirm the training mode");
            string oldRequest=Guid.NewGuid().ToString("N");
            typeof(McpAttention).GetField("modeRequestId",BindingFlags.Instance|BindingFlags.NonPublic).SetValue(events,oldRequest);
            typeof(McpAttention).GetField("requestedMode",BindingFlags.Instance|BindingFlags.NonPublic).SetValue(events,"takeover");
            var retired=Platform("takeover", ack:oldRequest);
            Check((string)retired["mode"]=="standby" && events.Mode=="standby" && events.ModeRequestId==null &&
                events.RequestedMode==null,"Legacy takeover sync and acknowledgment cannot enable mode");
            Platform("assist");
            Platform("assist");
            Sample();
            var state=Command("pulse");
            var id=(string)state["active"][0]["id"];
            Check((bool)state["emergencyPaused"] && events.Count==1,"Emergency and opt-in");
            game.Execute("resume",new JObject());
            events.Released();
            Sample();
            Check(!(bool)Command("state")["paused"] && (string)Command("state")["active"][0]["id"]==id,"Single emergency edge");
            var guard=JObject.FromObject(new {session=bridge.identity.Session,saveId=bridge.identity.SaveId,
                host="local",playerEpoch=0,revision=(int)state["revision"],incidents=new[]{id},offer="a"});
            var proposal=(JObject)guard.DeepClone();
            proposal.Remove("playerEpoch");
            proposal.Remove("offer");
            proposal["id"]="a";
            proposal["op"]="offer";
            proposal["text"]="测试";
            var orders = new JArray(new JObject { ["action"]="pause" });
            proposal["actions"]=orders.DeepClone();
            events.Command(proposal,game);
            Denied(guard);
            events.Decide(true);
            Denied(guard);
            bool denied=false;
            try { events.Guard(guard,new JArray(new JObject { ["action"]="resume" })); }
            catch (InvalidOperationException) { denied=true; }
            Check(denied && events.Offer!=null,"Changed actions cannot use approval");
            events.Guard(guard,orders);
            Check(events.Offer==null,"Approval consumed");
            denied=false;
            try { events.Guard(guard,orders); }
            catch (InvalidOperationException) { denied=true; }
            Check(denied,"Approval cannot be replayed");
            events.PlayerControl();
            Denied(guard);
            Check(events.Offer==null,"No stale approval");
            Platform("assist");
            guard["revision"]=Command("state")["revision"];
            guard["playerEpoch"]=1;
            Denied(guard);
            var offlineTraining=Platform("training", true, false);
            Check((string)offlineTraining["mode"]=="training" && !events.TrainingReady,
                "Training remains selectable when a required participant is offline");
            guard["revision"]=Command("state")["revision"];
            bool trainingDenied=false;
            try { events.Guard(guard); } catch(InvalidOperationException) { trainingDenied=true; }
            Check(trainingDenied,"Offline training blocks host operations");
            var incomingFeedback=new JArray(new JObject { ["id"]="44444444444444444444444444444444", ["source"]="host", ["utc"]="2026-12-14T00:00:02Z", ["text"]="旧训练反馈", ["channel"]="dispatch", ["sender"]="developer", ["taskId"]="11111111-1111-1111-1111-111111111111", ["kind"]="feedback" });
            var trainingSync=Platform("training", true, false, developerParticipation:false, messages:incomingFeedback);
            Check((string)trainingSync["mode"]=="training" && events.Mode=="training" && !events.DeveloperParticipation &&
                events.TrainingReady &&
                bridge.chat.Entries.Any(row=>(string)row["id"]=="44444444444444444444444444444444"),
                "Training mode synchronization and feedback backfill remain available");
            string pendingTrainingRequest=Guid.NewGuid().ToString("N");
            typeof(McpAttention).GetField("modeRequestId",BindingFlags.Instance|BindingFlags.NonPublic).SetValue(events,pendingTrainingRequest);
            typeof(McpAttention).GetField("requestedMode",BindingFlags.Instance|BindingFlags.NonPublic).SetValue(events,"training");
            var confirmedTraining=Platform("training", ack:pendingTrainingRequest, developerParticipation:false);
            Check((string)confirmedTraining["mode"]=="training" && events.ModeRequestId==null && events.RequestedMode==null,
                "Training request and acknowledgment remain supported");
            bridge.chat.Add("game","private developer message","player-dev","player");
            var snapshot=(JObject)typeof(McpBridge).GetMethod("Dispatch",BindingFlags.Instance|BindingFlags.NonPublic)
                .Invoke(bridge,new object[]{game,"oni_messages",new JObject()});
            Check((bool)snapshot["developerParticipation"]==false && (string)snapshot["mode"]=="training",
                "Message snapshot exposes training participation policy");
            var feedback=typeof(McpBridge).GetMethod("Dispatch",BindingFlags.Instance|BindingFlags.NonPublic);
            Check(!snapshot["messages"].Any(row=>(string)row["channel"]=="player-dev"),"Developer history is hidden when solo training excludes developers");
            guard["revision"]=Command("state")["revision"];
            trainingDenied=false;
            try { events.Guard(guard); } catch(InvalidOperationException) { trainingDenied=true; }
            Check(trainingDenied,"Training mode blocks automatic host duty");
            var manual=(JObject)guard.DeepClone(); manual.Remove("host"); manual["training"]=true;
            events.Guard(manual);
            manual["revision"]=(int)manual["revision"]-1;
            trainingDenied=false;
            try { events.Guard(manual); } catch(InvalidOperationException) { trainingDenied=true; }
            Check(trainingDenied,"Training manual guard checks revision");
            trainingDenied=false;
            try { feedback.Invoke(bridge,new object[]{game,"oni_send_message",JObject.Parse("{channel:'group',sender:'assistant',text:'not permitted'}")}); }
            catch(TargetInvocationException ex) { trainingDenied=ex.InnerException is InvalidOperationException; }
            Check(trainingDenied,"Solo training blocks group communication");
            var tempFeedback=new SaveIdentity(folder.FullName);
            Check(tempFeedback.SetTrainingFeedback(true) && tempFeedback.TrainingFeedback,"Training feedback setting remains available");
            typeof(SaveIdentity).GetField("trainingFeedback",BindingFlags.Instance|BindingFlags.NonPublic).SetValue(bridge.identity,true);
            var feedbackDelivery=feedback.Invoke(bridge,new object[]{game,"oni_training",JObject.FromObject(new {session=bridge.identity.Session,text="训练课后反馈"})}) as JObject;
            Check((bool)feedbackDelivery["delivered"],"Training feedback delivery remains available");
            var sent=(JObject)feedback.Invoke(bridge,new object[]{game,"oni_send_message",JObject.Parse("{channel:'dispatch',sender:'player',kind:'feedback',taskId:'11111111-1111-1111-1111-111111111111',text:'请停止当前操作'}")});
            Check((string)sent["messages"].Last["kind"]=="feedback" && (string)sent["messages"].Last["taskId"]=="11111111-1111-1111-1111-111111111111",
                "Player feedback dispatch remains available in training");
            var privateMessage=(JObject)feedback.Invoke(bridge,new object[]{game,"oni_send_message",JObject.Parse("{channel:'player-ai',sender:'player',text:'请中止任务'}")});
            Check((string)privateMessage["messages"].Last["text"]=="请中止任务","Player plain text private message remains available");
            Platform("standby", messages:new JArray(
                new JObject { ["id"]="22222222222222222222222222222222", ["source"]="game", ["utc"]="2026-12-14T00:00:00Z", ["text"]="旧聊天" },
                new JObject { ["id"]="33333333333333333333333333333333", ["source"]="game", ["utc"]="2026-12-14T00:00:01Z", ["text"]="收到玩家意见", ["channel"]="dispatch", ["sender"]="player", ["taskId"]="11111111-1111-1111-1111-111111111111", ["kind"]="feedback" }));
            Check(bridge.chat.Entries.Any(row=>(string)row["id"]=="22222222222222222222222222222222" && (string)row["kind"]=="chat") &&
                bridge.chat.Entries.Any(row=>(string)row["id"]=="33333333333333333333333333333333" && (string)row["kind"]=="feedback"),
                "Platform backfills legacy chat and player feedback in standby");
            Platform("training");
            Platform("takeover");
            Check(events.Mode=="standby","Repeated legacy synchronization stays in standby");
            guard["revision"]=Command("state")["revision"];
            events.BeginSample();
            events.EndSample(game,false);
            Check(events.Count==1,"Sampling fault preserves risk");
            events.EndSample(game,true);
            Denied(guard);
            guard.Remove("incidents");
            Denied(guard);
            Command("stop");
            Denied(guard);
            var restored=new McpAttention(bridge);
            restored.Load(folder.FullName);
            restored.BeginSample();
            Check(restored.Emergency && restored.Mode=="standby" && !restored.Online,"Platform mode is not persisted");
            bridge.identity.ClearSave();
            restored.BeginSample();
            Check(restored.Mode=="standby","No inherited authority");
            Denied(guard);
        }
        finally { folder.Delete(true); }
    }

    /// <summary>验证本会话草稿引用的安全合并与加载快照隔离。</summary>
    private static void VerifyPlanRefs()
    {
        string temp = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "oni-plan-heads-" + Guid.NewGuid().ToString("N"));
        string saveId = Guid.NewGuid().ToString("N");
        string hashA = new string('a', 64);
        string hashB = new string('b', 64);
        try
        {
            var header = new JObject
            {
                ["lilaOniMcpSaveIdV1"] = saveId,
                ["lilaOniMcpSaveNameV1"] = "planning",
                [SaveIdentity.PLAN_REFS_FIELD] = new JObject { ["7"] = hashA, ["0"] = hashB, ["08"] = hashB, ["9"] = new string('A', 64) }
            };
            var identity = new SaveIdentity(temp);
            identity.Loaded(System.Text.Encoding.UTF8.GetBytes(header.ToString()), "planning");
            Check(identity.SaveId == saveId && identity.PlanLinked, "Loaded plan head identity and link flag");
            Check(identity.LoadedPlanRefs.Count == 1 && (string)identity.LoadedPlanRefs["7"] == hashA, "Validate loaded plan references");

            string oldSession = identity.Session;
            string folder = System.IO.Path.Combine(temp, "Lila.OniMcp", "plan-heads", saveId, oldSession);
            System.IO.Directory.CreateDirectory(folder);
            System.IO.File.WriteAllText(System.IO.Path.Combine(folder, "12.ref"), hashB);
            System.IO.File.WriteAllText(System.IO.Path.Combine(folder, "13.ref"), new string('C', 64));
            System.IO.File.WriteAllText(System.IO.Path.Combine(folder, "../bad.ref"), hashB);
            byte[] firstSave = identity.Attach(System.Text.Encoding.UTF8.GetBytes(header.ToString()), "planning");
            var merged = JObject.Parse(System.Text.Encoding.UTF8.GetString(firstSave));
            Check((string)merged[SaveIdentity.PLAN_REFS_FIELD]["7"] == hashA && (string)merged[SaveIdentity.PLAN_REFS_FIELD]["12"] == hashB
                && merged[SaveIdentity.PLAN_REFS_FIELD]["13"] == null, "Merge only valid reference files");
            Check(System.IO.File.Exists(System.IO.Path.Combine(folder, "12." + hashB + ".saved")), "Mark saved reference hash");
            Check(identity.LoadedPlanRefs.Count == 1 && (string)identity.LoadedPlanRefs["7"] == hashA, "Attach does not refresh loaded snapshot");

            identity.NewSession();
            string newFolder = System.IO.Path.Combine(temp, "Lila.OniMcp", "plan-heads", saveId, identity.Session);
            System.IO.Directory.CreateDirectory(newFolder);
            System.IO.File.WriteAllText(System.IO.Path.Combine(newFolder, "14.ref"), hashB);
            byte[] secondSave = identity.Attach(firstSave, "planning");
            var afterSessionChange = JObject.Parse(System.Text.Encoding.UTF8.GetString(secondSave));
            Check(afterSessionChange[SaveIdentity.PLAN_REFS_FIELD]["12"] == null
                && (string)afterSessionChange[SaveIdentity.PLAN_REFS_FIELD]["14"] == hashB, "Ignore old-session refs and merge current session");
            var reloaded = new SaveIdentity(temp);
            reloaded.Loaded(secondSave, "planning");
            Check(reloaded.PlanLinked && (string)reloaded.LoadedPlanRefs["14"] == hashB, "Reload merged plan head");

            var legacy = new SaveIdentity(temp);
            legacy.Loaded(System.Text.Encoding.UTF8.GetBytes("{}"), "legacy");
            Check(!legacy.PlanLinked && legacy.LoadedPlanRefs.Count == 0, "Legacy load has no linked head");
        }
        finally
        {
            try { if (System.IO.Directory.Exists(temp)) System.IO.Directory.Delete(temp, true); }
            catch { }
        }
    }

    /// <summary>新殖民地只由原生选人确认标记，旧档即使缺少 MOD 身份也保持 false。</summary>
    private static void VerifyColonyLifecycle()
    {
        var identity = new SaveIdentity(System.IO.Path.GetTempPath());
        identity.MarkNewColony("manual-new");
        Check(identity.NewColony && Guid.TryParseExact(identity.SaveId, "N", out _), "New colony has early stable identity");
        byte[] generated = identity.Attach(System.Text.Encoding.UTF8.GetBytes("{}"), "manual-new");
        Check(identity.NewColony && !string.IsNullOrEmpty(identity.SaveId), "New colony survives first save header");
        identity.ClearSave();
        identity.Loaded(System.Text.Encoding.UTF8.GetBytes("{}"), "legacy-old");
        Check(!identity.NewColony && identity.SaveId == null, "Legacy save load is not a new colony");

        var draft = new McpDraft();
        var screen = JObject.Parse("{candidates:[{name:'A'},{name:'B'},{name:'C'}]}");
        draft.Update(screen, true);
        draft.Update(screen, true);
        draft.Update(screen, true);
        var query = draft.Request(new JObject());
        string revision = (string)query["revision"];
        Check((bool)query["manual"], "Manual draft query identifies its stage");
        bool acceptDenied = false;
        try { draft.Request(JObject.FromObject(new { op = "accept", revision })); }
        catch (InvalidOperationException) { acceptDenied = true; }
        Check(acceptDenied, "Manual selection cannot be accepted by automation");
        var queued = draft.Request(JObject.FromObject(new { op = "reroll", revision, slots = new[] { 0, 2 } }));
        Check((bool)queued["queued"] && (bool)queued["manual"],
            "Manual selection can queue revision-checked slot reroll");
        Check(draft.Update(JObject.Parse("{candidates:[{name:'D'},{name:'B'},{name:'C'}]}"), true) == null,
            "Candidate change invalidates stale reroll");
    }

    /// <summary>筛选自动重抽按 AND 条件、额度、动画等待和 stop 状态执行。</summary>
    private static void VerifyAutomaticDraft()
    {
        JObject Screen(int firstValue, string firstInterest, bool firstTrait, int secondValue)
        {
            return new JObject { ["candidates"] = new JArray(
                new JObject { ["slot"] = 0, ["attributes"] = new JObject { ["strength"] = firstValue },
                    ["interests"] = new JArray(firstInterest), ["traits"] = firstTrait ? new JArray(new JObject { ["id"] = "FastLearner" }) : new JArray() },
                new JObject { ["slot"] = 1, ["attributes"] = new JObject { ["strength"] = 9 },
                    ["interests"] = new JArray("Cooking"), ["traits"] = new JArray() },
                new JObject { ["slot"] = 2, ["attributes"] = new JObject { ["strength"] = secondValue },
                    ["interests"] = new JArray("Research"), ["traits"] = new JArray(new JObject { ["id"] = "FastLearner", ["disabled"] = new JArray("Operate") }) }) };
        }

        var draft = new McpDraft();
        System.DateTime autoNow = System.DateTime.UtcNow;
        draft.UtcNow = () => autoNow;
        var screen = Screen(3, "Cooking", false, 4);
        draft.Update(screen, true);
        draft.Update(screen, true);
        draft.Update(screen, true);
        string revision = (string)draft.Request(new JObject())["revision"];
        bool emptyRejected = false;
        try { draft.Request(JObject.FromObject(new { op = "until", revision, slot = 0, timeoutSeconds = 1, criteria = new { } })); }
        catch (ArgumentException) { emptyRejected = true; }
        Check(emptyRejected, "Until requires at least one criterion");
        var request = JObject.Parse(@"{op:'until',slot:0,timeoutSeconds:60,criteria:{
            interestCount:1, excludedInterests:['Research'], excludedTraits:['FastLearner','Anxious'],
            any:[{interests:['Mining']},{interests:['Cooking']}], not:{interests:['Building']}}}");
        request["revision"] = revision;
        Check((string)draft.Request(request)["auto"]["reason"] == "criteria_met", "Nested expression matches before any roll");
        request["slot"] = 2;
        Check((bool)draft.Request(request)["auto"]["running"], "Excluded candidate fails");
        draft.Request(JObject.Parse("{op:'stop'}"));
        request["criteria"] = JObject.Parse("{minAttributes:{strength:5}}");
        draft.Request(request);
        Check(((JArray)draft.Update(screen, true)["slots"]).Values<int>().SequenceEqual(new[] { 2 }), "Single target");
        Check(!draft.NeedsSample, "No continuous polling before native receipt");
        Check(draft.Update(screen, true) == null, "Animation prevents duplicate");
        Check(draft.Update(screen, true) == null, "Wait for native reshuffle completion event");
        draft.NotifyNativeReshuffle();
        Check(draft.NeedsSample, "Native receipt schedules next frame without a timer");
        screen = Screen(7, "Cooking", true, 2);
        draft.Update(screen, true);
        draft.Update(screen, true);
        var next = draft.Update(screen, true);
        Check(((JArray)next["slots"]).Values<int>().SequenceEqual(new[] { 2 }), "Native completion triggers only remaining failed slot");
        draft.NotifyNativeReshuffle();
        screen = Screen(7, "Cooking", true, 6);
        draft.Update(screen, true);
        draft.Update(screen, true);
        next = draft.Update(screen, true);
        Check(next == null, "Native completion stops immediately on first match");
        var status = draft.Request(new JObject())["auto"];
        Check((string)status["reason"] == "criteria_met" && (int)status["rolls"] == 2, "Reached target before maximum");

        var timeoutDraft = new McpDraft();
        System.DateTime now = System.DateTime.UtcNow;
        timeoutDraft.UtcNow = () => now;
        screen = Screen(3, "Cooking", false, 4);
        timeoutDraft.Update(screen, true);
        timeoutDraft.Update(screen, true);
        timeoutDraft.Update(screen, true);
        revision = (string)timeoutDraft.Request(new JObject())["revision"];
        timeoutDraft.Request(JObject.FromObject(new { op = "until", revision, slot = 0, timeoutSeconds = 60,
            criteria = new { minAttributes = new { strength = 5 } } }));
        Check((bool)timeoutDraft.Update(screen, true)["automatic"], "Timeout scenario triggers one initial roll");
        now = now.AddSeconds(16);
        timeoutDraft.Update(screen, true);
        var timedOut = timeoutDraft.Request(new JObject())["auto"];
        Check(!(bool)timedOut["running"] && (string)timedOut["reason"] == "roll_timeout", "Missing native completion event reaches a bounded timeout");

        request["revision"] = draft.Request(new JObject())["revision"];
        request["timeoutSeconds"] = 2;
        request["slot"] = 0;
        request["criteria"] = JObject.Parse("{interestCount:0}");
        draft.Request(request);
        draft.Update(screen, true);
        autoNow = autoNow.AddSeconds(3);
        Check((string)draft.Request(new JObject())["auto"]["reason"] == "timeout", "Request deadline stops waiting");
        request["slots"] = new JArray(0,1);
        bool multiRejected = false;
        try { draft.Request(request); } catch (ArgumentException) { multiRejected = true; }
        Check(multiRejected, "Reject multiple slots");
        var stopDraft = new McpDraft();
        stopDraft.Update(screen, true);
        stopDraft.Update(screen, true);
        stopDraft.Update(screen, true);
        revision = (string)stopDraft.Request(new JObject())["revision"];
        stopDraft.Request(JObject.FromObject(new { op = "until", revision, slot = 0, timeoutSeconds = 60,
            criteria = new { minAttributes = new { strength = 5 } } }));
        var stopResult = stopDraft.Request(JObject.Parse("{op:'stop'}"));
        Check(!(bool)stopResult["auto"]["running"] && (string)stopResult["auto"]["reason"] == "stopped",
            "Stop without revision terminates a running automatic job");
        stopDraft.Clear();
        stopDraft.Update(screen, true);
        Check((string)stopDraft.Request(new JObject())["auto"]["reason"] == "inactive", "New draft clears prior progress");
    }

    /// <summary>状态工具在菜单和对局阶段持续报告进程身份及明确阶段。</summary>
    private static void VerifyStatusEnvelope()
    {
        var load = new McpLoad();
        var bridge = new McpBridge();
        JObject Call() => McpProtocol.Handle(
            "{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'oni_get_status',arguments:{}}}",
            new Status(1, 0, 100, 100, true, false), load, true, bridge)["result"]["structuredContent"] as JObject;
        load.Reset("menu");
        var menu = Call();
        Check((string)menu["phase"] == "menu" && !string.IsNullOrEmpty((string)menu["bootId"])
        && (string)menu["modVersion"] == "0.34.0" && menu["newColony"] == null,
            "Menu status carries phase, boot id and version without colony classification");
        load.Reset("draft");
        Check((string)Call()["phase"] == "draft", "Native starting-crew selection has an explicit phase");
        load.Reset("playing");
        var playing = Call();
        Check((string)playing["phase"] == "playing" && (bool)playing["newColony"] == false,
            "Playing status always includes boolean newColony");
        bridge.identity.MarkNewColony("status-new");
        Check((bool)Call()["newColony"], "Playing status reports confirmed new colony");
    }

    /// <summary>多层叠放、多格整件删除、增补、标记、移动导入与无效文本。</summary>
    private static void VerifyBlueprint()
    {
        var sheet=new BlueprintSheet();
        var device=JObject.Parse("{kind:'building',x:40,y:60,layer:'Building',prefab:'Battery',orientation:'Neutral',materials:['Copper'],footprint:[[-1,0],[0,0]]}");
        var wire=JObject.Parse("{kind:'wire',x:40,y:60,layer:'Wire',prefab:'Wire',orientation:'Neutral',materials:['Copper'],footprint:[[0,0]],connections:3}");
        var water=JObject.Parse("{kind:'matter',x:40,y:60,element:'Water',massKg:1,temperatureK:300}");
        sheet.Add(device); sheet.Add(wire); sheet.Add(water); sheet.Add(device);
        int n=sheet.Mark(40,60);
        sheet.Marks[n]["note"]="2026-12-14T00:00:00Z";
        Check(sheet.Mark(40,60)==n && sheet.Items.Count==3,"Stable marker and layers");
        var moved=BlueprintSheet.Parse(sheet.Serialize(),3,4);
        Check((int)moved.Marks[n]["x"]==4 && moved.Serialize()==sheet.Serialize(),"Portable normalized sheet");
        var edited=moved.Copy();
        edited.Erase(3,4,3,4,new System.Collections.Generic.HashSet<string>{"building"});
        Check(edited.Items.Count==2 && moved.Items.Count==3 && edited.Marks.Count==1,"Erase partial footprint");
        edited.Add(device);
        Check(edited.Items.Count==3,"Append to disjoint region");
        foreach(string invalid in new[]{sheet.Serialize()+"{}",sheet.Serialize().Replace("300","-3"),sheet.Serialize().Replace("[-1,0]","[-7,0]")})
        {
            bool rejected=false;
            try { BlueprintSheet.Parse(invalid,0,0); } catch(Exception) { rejected=true; }
            Check(rejected,"Reject malformed blueprint");
        }
    }

    /// <summary>本地蓝图库的旧时间戳文件、中文、重名、坏文件隔离及路径边界。</summary>
    private static void VerifyBlueprintStore()
    {
        string folder=System.IO.Path.Combine(System.IO.Path.GetTempPath(),"oni-blueprints-"+Guid.NewGuid().ToString("N"));
        System.IO.Directory.CreateDirectory(folder);
        try
        {
            var sheet=new BlueprintSheet();
            sheet.Notes["title"]="旧时间戳蓝图：中文";
            sheet.Add(JObject.Parse("{kind:'matter',x:0,y:0,element:'水',massKg:1,temperatureK:300}"));
            string raw=sheet.Serialize();
            var store=new BlueprintStore(folder);
            string first=store.Save(sheet);
            string second=store.Save(sheet);
            Check(first.EndsWith(".json",StringComparison.Ordinal) && first!=second,"Unique timestamp names");
            Check(store.Load(first)==raw,"Validated raw JSON roundtrip");
            // 从独立的库实例读取，再以另一个世界的锚点复原，无存档或会话依赖。
            var reopened=new BlueprintStore(folder);
            var relocated=BlueprintSheet.Parse(reopened.Load(first),42,73);
            Check(reopened.List().Count==2 && relocated.Items.Values.Any(item=>
                (int)item["x"]==42 && (int)item["y"]==73) && relocated.Serialize()==raw,
                "Local library survives reopening and preserves relative data");
            string legacy="20010101-000000-000.json";
            System.IO.File.WriteAllText(System.IO.Path.Combine(folder,legacy),raw,new System.Text.UTF8Encoding(false));
            System.IO.File.WriteAllText(System.IO.Path.Combine(folder,"20010101-000001-000.json"),"{broken",new System.Text.UTF8Encoding(false));
            var entries=store.List();
            var old=entries.Find(entry=>entry.FileName==legacy);
            var broken=entries.Find(entry=>entry.FileName=="20010101-000001-000.json");
            Check(entries.Count==4 && old!=null && old.Valid && old.Title=="旧时间戳蓝图：中文" &&
                old.Width==1 && old.Height==1 && old.Count==1,"Legacy timestamp JSON and Chinese summary");
            Check(broken!=null && !broken.Valid,"Corrupt file does not block listing");
            bool rejected=false;
            try { store.Load("..\\outside.json"); } catch(ArgumentException) { rejected=true; }
            Check(rejected,"Reject blueprint path traversal");
            rejected=false;
            try { store.Load(System.IO.Path.Combine(folder,legacy)); } catch(ArgumentException) { rejected=true; }
            Check(rejected,"Reject absolute blueprint path");
            rejected=false;
            try { store.Load("20010101-000001-000.json"); } catch(Exception) { rejected=true; }
            Check(rejected,"Reject corrupt blueprint on load");
        }
        finally { System.IO.Directory.Delete(folder,true); }
    }

    /// <summary>写满 256 条历史并再写 4 条，验证缺口、翻页、独立读取和过大游标。</summary>
    internal static void Verify()
    {
        VerifyBlueprint();
        VerifyBlueprintStore();
        var draft = new McpDraft();
        var first = JObject.Parse("{seed:1}");
        Check(draft.Update(first) == null, "No automatic approval");
        draft.Update(first);
        draft.Update(first);
        var request = JObject.Parse("{op:'reroll',slots:[0,2]}");
        request["revision"] = draft.Request(new JObject())["revision"];
        Check((bool)draft.Request(request)["queued"], "Queue native reroll");
        try { draft.Request(request); throw new Exception("Duplicate accepted"); }
        catch (InvalidOperationException) { }
        var changed = JObject.Parse("{seed:2}");
        Check(draft.Update(changed) == null, "Stale draft dropped");
        draft.Update(changed);
        draft.Update(changed);
        request["revision"] = draft.Request(new JObject())["revision"];
        draft.Request(request);
        Check(JToken.DeepEquals(draft.Update(JObject.Parse("{seed:2}")), request), "Only current draft delivered");
        Check(!(bool)draft.Request(new JObject())["ready"], "Draft consumed");
        VerifyProvider();
        VerifyDisinfection();
        VerifyDuplicantDefaults();
        string prefix="ONI1[0123456789abcdef0123456789abcdef/0/";
        string code=prefix+"0,0:63,63]";
        Check(MapRange.Find("正文 "+code+"。").Single().Code==code,"Range round trip");
        Check(MapRange.Find(code+code).Count()==2,"Multiple references");
        foreach (var invalid in new[]{"0,0:64,63]","01,0:1,0]","1,1:0,1]","1,1:1,0]","65536,0:65536,1]","0,0:0,0"})
            Check(!MapRange.Find(prefix+invalid).Any(),"Invalid range "+invalid);
        VerifyAttention();
        var chat = new McpChat();
        var original = System.Text.Encoding.UTF8.GetBytes("{\"baseName\":\"旧存档\"}");
        var identity = new SaveIdentity();
        identity.Loaded(original, "旧存档");
        Check(identity.SaveId == null, "Legacy save has no fabricated ID before normal save");
        byte[] identityHeader = identity.Attach(original, "旧存档");
        string firstSaveId = identity.SaveId;
        Check(Guid.TryParseExact(firstSaveId, "N", out _), "Legacy save receives UUID on save");
        var reloadedIdentity = new SaveIdentity();
        reloadedIdentity.Loaded(identityHeader, "旧存档");
        Check(reloadedIdentity.SaveId == firstSaveId, "Save identity survives reload");
        string oldSession = reloadedIdentity.Session;
        reloadedIdentity.Loaded(identityHeader, "另存档");
        Check(reloadedIdentity.SaveId == null && reloadedIdentity.Session != oldSession, "Renamed copy gets no wrong identity and new session");
        VerifyPlanRefs();
        VerifyColonyLifecycle();
        VerifyAutomaticDraft();
        VerifyStatusEnvelope();
        chat.Restore(original);
        Check(chat.Entries.Count == 0 && chat.Attach(original) == original, "Unchanged empty save");
        for (int n = 0; n < 205; n++) chat.Add(n % 2 == 0 ? "game" : "external", "消息 " + n, n % 2 == 0 ? "player-ai" : "group");
        var saved = chat.Attach(original);
        var savedHeader = JObject.Parse(System.Text.Encoding.UTF8.GetString(saved));
        Check((string)savedHeader["baseName"] == "旧存档" && savedHeader["lilaOniMcpMessagesV1"] == null, "Chat stays in memory");
        var restored = new McpChat();
        restored.Restore(saved);
        Check(restored.Entries.Count == 0 && chat.Entries.Count == 200 &&
            chat.Entries.Count(row => (string)row["channel"] == "player-ai") == 100 &&
            chat.Entries.Count(row => (string)row["channel"] == "group") == 100, "Per-channel in-memory chat cap");
        var legacy = JObject.Parse(System.Text.Encoding.UTF8.GetString(original));
        legacy["lilaOniMcpMessagesV1"] = new JArray(JObject.Parse("{id:'0123456789abcdef0123456789abcdef',source:'game',utc:'2026-12-14T00:00:00Z',text:'legacy'}"));
        var migration = new McpChat();
        byte[] legacyHeader = System.Text.Encoding.UTF8.GetBytes(legacy.ToString(Newtonsoft.Json.Formatting.None));
        migration.Restore(legacyHeader);
        var protectedHeader = JObject.Parse(System.Text.Encoding.UTF8.GetString(migration.Attach(original)));
        Check(protectedHeader["lilaOniMcpMessagesV1"] != null && migration.Entries.Count == 1, "Protect legacy chat before migration");
        migration.MarkMigrated();
        Check(JObject.Parse(System.Text.Encoding.UTF8.GetString(migration.Attach(legacyHeader)))["lilaOniMcpMessagesV1"] == null, "Remove legacy chat after migration");
        var routed = new McpChat();
        string messageId="0123456789abcdef0123456789abcdef";
        var firstMessage=routed.Add("host","派发任务","dispatch","assistant",Guid.NewGuid().ToString("D"),"report",messageId);
        var retry=routed.Add("host","派发任务","dispatch","assistant",(string)firstMessage["taskId"],"report",messageId);
        Check((string)retry["id"]==messageId && routed.Entries.Count==1,"Idempotent routed message");
        bool conflict=false;
        try { routed.Add("host","不同内容","dispatch","assistant",(string)firstMessage["taskId"],"report",messageId); }
        catch(InvalidOperationException) { conflict=true; }
        Check(conflict,"Reject conflicting message retry");
        routed.Restore(routed.Attach(original));
        Check(routed.Entries.Count == 0,"Routed messages stay in memory");
        restored.Restore(original);
        Check(!restored.Entries.HasValues, "No cross-colony leakage");
        var activity = new McpActivity();
        Check(activity.Status(false) == "AI助理尚未连接" && activity.Status(true) == "AI助理正在待命", "Idle state");
        activity.Executed("overlay", JObject.Parse("{mode:'oxygen'}"));
        activity.Executed("dig", new JObject(), "Outside grid");
        Check(activity.entries.Count == 2 && activity.entries[1].failed && activity.Status(true).Contains("挖掘失败"), "Last action only");
        activity.Clear();
        Check(activity.entries.Count == 0 && activity.Status(true) == "AI助理正在待命", "Unload clears records");
        var log = new McpEvents();
        for (int i = 1; i <= 260; i++) log.Publish("sample", new JObject { ["n"] = i });
        var page = log.Read(0);
        Check((bool)page["gap"] && (long)page["first"] == 5 && (long)page["last"] == 260, "Eviction");
        Check((long)page["next"] == 36 && ((JArray)page["events"]).Count == 32, "Page size");
        Check(JToken.DeepEquals(page, log.Read(0)), "Independent replay");
        Check(!(bool)log.Read(4)["gap"], "Earliest valid cursor");
        var next = log.Read(36);
        Check(!(bool)next["gap"] && (int)next["events"][0]["data"]["n"] == 37, "Page transition");
        var future = log.Read(500);
        Check((bool)future["gap"] && (long)future["next"] == 260 && !future["events"].HasValues, "Future cursor");
        Check((string)page["session"] != (string)new McpEvents().Read(0)["session"], "Session reset");
    }
}
