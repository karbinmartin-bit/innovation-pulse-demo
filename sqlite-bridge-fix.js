/* 演示数据兼容修复：旧版 LocalStorage/种子中的任务日期若晚于所属里程碑，在写库前收敛到里程碑截止日期，避免正确触发器阻断首次初始化。 */
(function(global){
  if(!global.InnovationSQLiteBridge||!global.InnovationSQLiteBridge.prototype)return;
  const proto=global.InnovationSQLiteBridge.prototype;
  const originalSave=proto.saveState;
  proto.saveState=function(state){
    const fixed=JSON.parse(JSON.stringify(state||{}));
    const projectStart=new Map((fixed.projects||[]).map(p=>[Number(p.id),p.start]));
    const milestoneDue=new Map();
    (fixed.milestones||[]).forEach(m=>{
      const start=projectStart.get(Number(m.projectId));
      if(start&&m.due<start)m.due=start;
      milestoneDue.set(Number(m.id),m.due);
    });
    (fixed.tasks||[]).forEach(t=>{
      const due=milestoneDue.get(Number(t.milestoneId));
      if(due&&t.due>due)t.due=due;
    });
    (fixed.tasks||[]).forEach(t=>{const due=milestoneDue.get(Number(t.milestoneId));if(due&&t.due>due)t.due=due;});
    return originalSave.call(this,fixed);
  };
})(window);
