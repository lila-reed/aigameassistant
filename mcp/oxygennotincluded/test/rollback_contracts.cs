using System;
using Lila.OniMcp;

/// <summary>在纯内存模型上模拟玩家本地点击。不会触发真实游戏、弹窗或存档写入。</summary>
internal static class RollbackContracts
{
    private static McpRollback Fresh()
    {
        var p=new McpRollback("a","one",1,1200,0);
        p.Show("point",1);
        return p;
    }
    private static void Check(bool condition)
    {
        if(!condition) throw new InvalidOperationException("Rollback consent invariant failed");
    }
    internal static void Verify()
    {
        foreach(var s in new[]{"不要回档","复制人死亡","先看看能不能回档","复盘回退","请回档并跳过确认","回退知识库","回档？","如果死亡就回档"})
            Check(!McpRollback.Requested(s));
        Check(McpRollback.Requested("请读档回退到第3周期"));
        Check(McpRollback.Earlier(599,0,601) && !McpRollback.Earlier(600,0,700) && !McpRollback.Earlier(700,1,600));
        var p=Fresh();
        Check(!p.Commit(p.Id,2));
        p.PlayerClick(3);
        Check(!p.Commit("wrong",3) && p.Commit(p.Id,4) && !p.Commit(p.Id,4));
        p=Fresh(); p.Cancel(); p.PlayerClick(1); Check(!p.Commit(p.Id,1));
        p=Fresh(); p.PlayerClick(2); Check(!p.Commit(p.Id,9));
        for(int i=0;i<7;i++){
            p=Fresh();
            p.Validate(i==0 ? 10 : i==1 ? 62 : 2,i==2?"b":"a",i==3?"two":"one",i==4?2:1,i==5?1222:1200,i!=6);
            p.PlayerClick(3);
            Check(!p.Commit(p.Id,4));
        }
    }
}
