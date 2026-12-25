/* 创新护航：在浏览器内运行真实 SQLite 3 数据库。数据以数据库文件字节保存在 LocalStorage。 */
(function (global) {
  'use strict';
  const KEY = 'innovation_pulse_sqlite_db_v1';
  const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 username TEXT NOT NULL UNIQUE CHECK(length(username) BETWEEN 3 AND 24),
 password_hash TEXT NOT NULL, password_salt TEXT NOT NULL,
 display_name TEXT NOT NULL CHECK(length(trim(display_name)) > 0),
 role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('admin','member')),
 created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS projects (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 code TEXT NOT NULL UNIQUE CHECK(length(code) BETWEEN 3 AND 20),
 title TEXT NOT NULL CHECK(length(trim(title)) >= 2),
 category TEXT NOT NULL CHECK(category IN ('创新训练','创业实践','学科竞赛','科研课题')),
 leader_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 status TEXT NOT NULL DEFAULT 'planning' CHECK(status IN ('planning','active','paused','completed')),
 start_date TEXT NOT NULL, end_date TEXT NOT NULL,
 budget REAL NOT NULL DEFAULT 0 CHECK(budget >= 0),
 progress INTEGER NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),
 description TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
 updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
 CHECK(date(end_date) >= date(start_date))
);
CREATE TABLE IF NOT EXISTS project_members (
 project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 project_role TEXT NOT NULL DEFAULT '成员',
 joined_at TEXT NOT NULL DEFAULT (date('now','localtime')),
 PRIMARY KEY(project_id, user_id)
);
CREATE TABLE IF NOT EXISTS milestones (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
 title TEXT NOT NULL CHECK(length(trim(title)) >= 2), due_date TEXT NOT NULL,
 weight INTEGER NOT NULL DEFAULT 20 CHECK(weight BETWEEN 1 AND 100),
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','doing','done')),
 completed_at TEXT, sort_no INTEGER NOT NULL DEFAULT 1 CHECK(sort_no >= 1),
 CHECK(status <> 'done' OR completed_at IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS tasks (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 milestone_id INTEGER NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
 title TEXT NOT NULL CHECK(length(trim(title)) >= 2),
 assignee_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
 status TEXT NOT NULL DEFAULT 'todo' CHECK(status IN ('todo','doing','done')),
 priority INTEGER NOT NULL DEFAULT 3 CHECK(priority BETWEEN 1 AND 5),
 planned_hours REAL NOT NULL DEFAULT 8 CHECK(planned_hours > 0),
 actual_hours REAL NOT NULL DEFAULT 0 CHECK(actual_hours >= 0),
 due_date TEXT NOT NULL, completed_at TEXT,
 created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
 CHECK(status <> 'done' OR completed_at IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS risks (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
 title TEXT NOT NULL CHECK(length(trim(title)) >= 2),
 category TEXT NOT NULL DEFAULT '进度风险' CHECK(category IN ('进度风险','技术风险','人员风险','经费风险','外部风险')),
 probability INTEGER NOT NULL DEFAULT 3 CHECK(probability BETWEEN 1 AND 5),
 impact INTEGER NOT NULL DEFAULT 3 CHECK(impact BETWEEN 1 AND 5),
 response TEXT NOT NULL DEFAULT '',
 owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','mitigated','closed')),
 created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
 updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS progress_logs (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
 log_date TEXT NOT NULL, actual_progress INTEGER NOT NULL CHECK(actual_progress BETWEEN 0 AND 100),
 note TEXT NOT NULL DEFAULT '',
 recorded_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
 UNIQUE(project_id, log_date)
);
CREATE INDEX IF NOT EXISTS idx_project_status ON projects(status);
CREATE INDEX IF NOT EXISTS idx_project_leader ON projects(leader_id);
CREATE INDEX IF NOT EXISTS idx_milestone_project ON milestones(project_id);
CREATE INDEX IF NOT EXISTS idx_task_milestone ON tasks(milestone_id);
CREATE INDEX IF NOT EXISTS idx_task_due ON tasks(due_date, status);
CREATE INDEX IF NOT EXISTS idx_risk_project ON risks(project_id, status);
CREATE INDEX IF NOT EXISTS idx_progress_project_date ON progress_logs(project_id, log_date);
CREATE TRIGGER IF NOT EXISTS trg_project_dates_insert BEFORE INSERT ON projects
WHEN date(NEW.end_date) < date(NEW.start_date) BEGIN SELECT RAISE(ABORT,'项目结束日期不能早于开始日期'); END;
CREATE TRIGGER IF NOT EXISTS trg_milestone_due_insert BEFORE INSERT ON milestones
WHEN date(NEW.due_date) < (SELECT date(start_date) FROM projects WHERE id=NEW.project_id)
BEGIN SELECT RAISE(ABORT,'里程碑截止日期不能早于项目开始日期'); END;
CREATE TRIGGER IF NOT EXISTS trg_milestone_due_update BEFORE UPDATE OF due_date,project_id ON milestones
WHEN date(NEW.due_date) < (SELECT date(start_date) FROM projects WHERE id=NEW.project_id)
BEGIN SELECT RAISE(ABORT,'里程碑截止日期不能早于项目开始日期'); END;
CREATE TRIGGER IF NOT EXISTS trg_task_due_insert BEFORE INSERT ON tasks
WHEN date(NEW.due_date) > (SELECT date(due_date) FROM milestones WHERE id=NEW.milestone_id)
BEGIN SELECT RAISE(ABORT,'任务截止日期不能晚于所属里程碑截止日期'); END;
CREATE TRIGGER IF NOT EXISTS trg_task_due_update BEFORE UPDATE OF due_date,milestone_id ON tasks
WHEN date(NEW.due_date) > (SELECT date(due_date) FROM milestones WHERE id=NEW.milestone_id)
BEGIN SELECT RAISE(ABORT,'任务截止日期不能晚于所属里程碑截止日期'); END;
CREATE TRIGGER IF NOT EXISTS trg_task_done_insert BEFORE INSERT ON tasks
WHEN NEW.status='done' AND NEW.completed_at IS NULL BEGIN SELECT RAISE(ABORT,'已完成任务必须填写完成日期'); END;
CREATE TRIGGER IF NOT EXISTS trg_task_done_update BEFORE UPDATE OF status,completed_at ON tasks
WHEN NEW.status='done' AND NEW.completed_at IS NULL BEGIN SELECT RAISE(ABORT,'已完成任务必须填写完成日期'); END;
CREATE TRIGGER IF NOT EXISTS trg_milestone_done_insert BEFORE INSERT ON milestones
WHEN NEW.status='done' AND NEW.completed_at IS NULL BEGIN SELECT RAISE(ABORT,'已完成里程碑必须填写完成日期'); END;
CREATE TRIGGER IF NOT EXISTS trg_milestone_done_update BEFORE UPDATE OF status,completed_at ON milestones
WHEN NEW.status='done' AND NEW.completed_at IS NULL BEGIN SELECT RAISE(ABORT,'已完成里程碑必须填写完成日期'); END;
CREATE TRIGGER IF NOT EXISTS trg_task_assignee_member_insert BEFORE INSERT ON tasks
WHEN NEW.assignee_id IS NOT NULL AND NOT EXISTS (
 SELECT 1 FROM milestones m JOIN project_members pm ON pm.project_id=m.project_id WHERE m.id=NEW.milestone_id AND pm.user_id=NEW.assignee_id)
BEGIN SELECT RAISE(ABORT,'任务负责人必须是该项目的成员'); END;
CREATE TRIGGER IF NOT EXISTS trg_task_assignee_member_update BEFORE UPDATE OF assignee_id,milestone_id ON tasks
WHEN NEW.assignee_id IS NOT NULL AND NOT EXISTS (
 SELECT 1 FROM milestones m JOIN project_members pm ON pm.project_id=m.project_id WHERE m.id=NEW.milestone_id AND pm.user_id=NEW.assignee_id)
BEGIN SELECT RAISE(ABORT,'任务负责人必须是该项目的成员'); END;
CREATE TRIGGER IF NOT EXISTS trg_risk_owner_member_insert BEFORE INSERT ON risks
WHEN NEW.owner_id IS NOT NULL AND NOT EXISTS (
 SELECT 1 FROM project_members WHERE project_id=NEW.project_id AND user_id=NEW.owner_id)
BEGIN SELECT RAISE(ABORT,'风险责任人必须是该项目的成员'); END;
CREATE TRIGGER IF NOT EXISTS trg_risk_owner_member_update BEFORE UPDATE OF owner_id,project_id ON risks
WHEN NEW.owner_id IS NOT NULL AND NOT EXISTS (
 SELECT 1 FROM project_members WHERE project_id=NEW.project_id AND user_id=NEW.owner_id)
BEGIN SELECT RAISE(ABORT,'风险责任人必须是该项目的成员'); END;
CREATE VIEW IF NOT EXISTS v_milestone_metrics AS
SELECT m.id,m.project_id,m.title,m.due_date,m.weight,m.status,m.completed_at,
 COUNT(t.id) AS task_count,
 COALESCE(SUM(CASE WHEN t.status='done' THEN 1 ELSE 0 END),0) AS done_count,
 COALESCE(SUM(CASE WHEN t.status<>'done' AND date(t.due_date)<date('now','localtime') THEN 1 ELSE 0 END),0) AS overdue_count
FROM milestones m LEFT JOIN tasks t ON t.milestone_id=m.id GROUP BY m.id;
CREATE VIEW IF NOT EXISTS v_project_metrics AS
SELECT p.id,p.code,p.title,p.category,p.leader_id,p.status,p.start_date,p.end_date,p.budget,p.progress,p.description,
 COALESCE((SELECT COUNT(*) FROM project_members pm WHERE pm.project_id=p.id),0) AS member_count,
 COALESCE((SELECT COUNT(*) FROM milestones m WHERE m.project_id=p.id),0) AS milestone_count,
 COALESCE((SELECT COUNT(*) FROM milestones m WHERE m.project_id=p.id AND m.status='done'),0) AS milestone_done,
 COALESCE((SELECT COUNT(*) FROM tasks t JOIN milestones m ON m.id=t.milestone_id WHERE m.project_id=p.id),0) AS task_count,
 COALESCE((SELECT COUNT(*) FROM tasks t JOIN milestones m ON m.id=t.milestone_id WHERE m.project_id=p.id AND t.status='done'),0) AS task_done,
 COALESCE((SELECT COUNT(*) FROM tasks t JOIN milestones m ON m.id=t.milestone_id WHERE m.project_id=p.id AND t.status<>'done' AND date(t.due_date)<date('now','localtime')),0) AS overdue_tasks,
 COALESCE((SELECT COUNT(*) FROM risks r WHERE r.project_id=p.id AND r.status='open'),0) AS open_risks,
 COALESCE((SELECT SUM(r.probability*r.impact) FROM risks r WHERE r.project_id=p.id AND r.status='open'),0) AS risk_exposure,
 CASE WHEN COALESCE((SELECT SUM(r.probability*r.impact) FROM risks r WHERE r.project_id=p.id AND r.status='open'),0)>=24
 OR COALESCE((SELECT COUNT(*) FROM tasks t JOIN milestones m ON m.id=t.milestone_id WHERE m.project_id=p.id AND t.status<>'done' AND date(t.due_date)<date('now','localtime')),0)>=4
 OR (p.status<>'completed' AND date(p.end_date)<date('now','localtime')) THEN '高'
 WHEN COALESCE((SELECT SUM(r.probability*r.impact) FROM risks r WHERE r.project_id=p.id AND r.status='open'),0)>=10
 OR COALESCE((SELECT COUNT(*) FROM tasks t JOIN milestones m ON m.id=t.milestone_id WHERE m.project_id=p.id AND t.status<>'done' AND date(t.due_date)<date('now','localtime')),0)>=1 THEN '中'
 ELSE '低' END AS risk_level,
 MAX(0,MIN(100,ROUND(100-(100-p.progress)*0.45
 -COALESCE((SELECT COUNT(*) FROM tasks t JOIN milestones m ON m.id=t.milestone_id WHERE m.project_id=p.id AND t.status<>'done' AND date(t.due_date)<date('now','localtime')),0)*7
 -COALESCE((SELECT SUM(r.probability*r.impact) FROM risks r WHERE r.project_id=p.id AND r.status='open'),0)*1.2))) AS health_score
FROM projects p;
CREATE VIEW IF NOT EXISTS v_category_stats AS
SELECT category,COUNT(*) AS project_count,ROUND(AVG(progress),1) AS avg_progress,
 ROUND(AVG(budget),2) AS avg_budget,SUM(budget) AS total_budget FROM projects GROUP BY category;
`;

  class InnovationSQLiteBridge {
    constructor(SQL) { this.SQL = SQL; this.db = null; this.seedState = null; }
    init(seedState) {
      this.seedState = JSON.parse(JSON.stringify(seedState));
      const stored = localStorage.getItem(KEY);
      let loaded = false;
      if (stored) {
        try { this.db = new this.SQL.Database(this.base64ToBytes(stored)); this.db.run('PRAGMA foreign_keys=ON'); this.rows('SELECT COUNT(*) n FROM projects'); loaded = true; }
        catch (_) { loaded = false; }
      }
      if (!loaded) return this.reset(seedState);
      return this.readState();
    }
    rows(sql, params) {
      const stmt = this.db.prepare(sql); try { if (params) stmt.bind(params); const out=[]; while(stmt.step()) out.push(stmt.getAsObject()); return out; } finally { stmt.free(); }
    }
    one(sql, params) { return this.rows(sql, params)[0] || null; }
    run(sql, params) { this.db.run(sql, params || []); }
    reset(seed) {
      this.seedState = JSON.parse(JSON.stringify(seed));
      this.db = new this.SQL.Database(); this.db.run(SCHEMA); this.saveState(this.seedState); return this.readState();
    }
    namesFromState(state) {
      const names = new Set(['系统管理员']);
      (state.projects || []).forEach(p => names.add(p.leader || '林知夏'));
      (state.tasks || []).forEach(t => { if (t.assignee) names.add(t.assignee); });
      (state.risks || []).forEach(r => { if (r.owner) names.add(r.owner); });
      return [...names];
    }
    ensureUsers(state) {
      const map = new Map(this.rows('SELECT id,display_name FROM users').map(r => [r.display_name, r.id]));
      const names = this.namesFromState(state);
      names.forEach((name, idx) => {
        if (!map.has(name)) {
          const username = name === '系统管理员' ? 'admin' : 'u' + (map.size + idx + 1) + '_' + String(name.length);
          this.run('INSERT INTO users(username,password_hash,password_salt,display_name,role) VALUES(?,?,?,?,?)', [username, 'demo_hash_' + idx, 'demo_salt_' + idx, name, name === '系统管理员' ? 'admin' : 'member']);
          map.set(name, this.one('SELECT last_insert_rowid() id').id);
        }
      });
      return map;
    }
    today() { return new Date().toISOString().slice(0, 10); }
    saveState(state) {
      this.db.run('PRAGMA foreign_keys=ON'); this.db.run('BEGIN IMMEDIATE');
      try {
        this.run('DELETE FROM tasks'); this.run('DELETE FROM risks'); this.run('DELETE FROM progress_logs'); this.run('DELETE FROM milestones'); this.run('DELETE FROM project_members'); this.run('DELETE FROM projects');
        const users = this.ensureUsers(state);
        for (const p of state.projects || []) {
          this.run('INSERT INTO projects(id,code,title,category,leader_id,status,start_date,end_date,budget,progress,description) VALUES(?,?,?,?,?,?,?,?,?,?,?)', [p.id, String(p.code || '').toUpperCase(), p.title, p.category, users.get(p.leader || '林知夏') || 1, p.status, p.start, p.end, Number(p.budget || 0), Number(p.progress || 0), p.description || '']);
        }
        const milestoneProject = new Map((state.milestones || []).map(m => [Number(m.id), Number(m.projectId)]));
        for (const p of state.projects || []) {
          const memberNames = new Set([p.leader || '林知夏']);
          (state.tasks || []).filter(t => milestoneProject.get(Number(t.milestoneId)) === Number(p.id)).forEach(t => { if (t.assignee) memberNames.add(t.assignee); });
          (state.risks || []).filter(r => Number(r.projectId) === Number(p.id)).forEach(r => { if (r.owner) memberNames.add(r.owner); });
          for (const name of memberNames) this.run('INSERT OR IGNORE INTO project_members(project_id,user_id,project_role) VALUES(?,?,?)', [p.id, users.get(name), name === (p.leader || '林知夏') ? '负责人' : '成员']);
        }
        for (const m of state.milestones || []) this.run('INSERT INTO milestones(id,project_id,title,due_date,weight,status,completed_at,sort_no) VALUES(?,?,?,?,?,?,?,?)', [m.id, m.projectId, m.title, m.due, Number(m.weight || 20), m.status, m.status === 'done' ? m.due : null, Number(m.id)]);
        for (const t of state.tasks || []) this.run('INSERT INTO tasks(id,milestone_id,title,assignee_id,status,priority,planned_hours,actual_hours,due_date,completed_at) VALUES(?,?,?,?,?,?,?,?,?,?)', [t.id, t.milestoneId, t.title, users.get(t.assignee) || null, t.status, Number(t.priority || 3), Number(t.hours || 8), Number(t.actualHours || 0), t.due, t.status === 'done' ? t.due : null]);
        for (const r of state.risks || []) this.run('INSERT INTO risks(id,project_id,title,category,probability,impact,response,owner_id,status) VALUES(?,?,?,?,?,?,?,?,?)', [r.id, r.projectId, r.title, r.category, Number(r.probability), Number(r.impact), r.response || '', users.get(r.owner) || null, r.status]);
        const adminId = users.get('系统管理员') || 1, today = this.today();
        for (const p of state.projects || []) this.run('INSERT INTO progress_logs(project_id,log_date,actual_progress,note,recorded_by) VALUES(?,?,?,?,?) ON CONFLICT(project_id,log_date) DO UPDATE SET actual_progress=excluded.actual_progress,note=excluded.note,recorded_by=excluded.recorded_by', [p.id, today, Number(p.progress || 0), '界面进度同步', adminId]);
        const fk = this.rows('PRAGMA foreign_key_check'); if (fk.length) throw new Error('外键检查未通过');
        this.run('COMMIT'); this.persist(); return this.readState();
      } catch (e) { try { this.run('ROLLBACK'); } catch (_) {} throw e; }
    }
    readState() {
      const projects = this.rows('SELECT p.*,u.display_name leader FROM projects p JOIN users u ON u.id=p.leader_id ORDER BY p.id').map(p => ({id:p.id,code:p.code,title:p.title,category:p.category,leader:p.leader,status:p.status,start:p.start_date,end:p.end_date,budget:p.budget,progress:p.progress,description:p.description}));
      const milestones = this.rows('SELECT * FROM milestones ORDER BY id').map(m => ({id:m.id,projectId:m.project_id,title:m.title,due:m.due_date,weight:m.weight,status:m.status}));
      const tasks = this.rows('SELECT t.*,u.display_name assignee FROM tasks t LEFT JOIN users u ON u.id=t.assignee_id ORDER BY t.id').map(t => ({id:t.id,milestoneId:t.milestone_id,title:t.title,assignee:t.assignee || '未指定',status:t.status,priority:t.priority,hours:t.planned_hours,actualHours:t.actual_hours,due:t.due_date}));
      const risks = this.rows('SELECT r.*,u.display_name owner FROM risks r LEFT JOIN users u ON u.id=r.owner_id ORDER BY r.id').map(r => ({id:r.id,projectId:r.project_id,title:r.title,category:r.category,probability:r.probability,impact:r.impact,response:r.response,owner:r.owner || '未指定',status:r.status}));
      const logs = this.rows('SELECT l.*,u.display_name recorder FROM progress_logs l JOIN users u ON u.id=l.recorded_by ORDER BY l.log_date DESC').map(l => ({id:l.id,projectId:l.project_id,date:l.log_date,progress:l.actual_progress,note:l.note,recorder:l.recorder}));
      return {projects,milestones,tasks,risks,logs};
    }
    persist() { localStorage.setItem(KEY, this.bytesToBase64(this.db.export())); }
    bytesToBase64(bytes) { let s=''; for(let i=0;i<bytes.length;i+=0x8000) s+=String.fromCharCode(...bytes.subarray(i,i+0x8000)); return btoa(s); }
    base64ToBytes(text) { const s=atob(text), out=new Uint8Array(s.length); for(let i=0;i<s.length;i++) out[i]=s.charCodeAt(i); return out; }
    stats() {
      const tableNames = ['users','projects','project_members','milestones','tasks','risks','progress_logs'];
      const tables = tableNames.map(name => ({name, count:this.one('SELECT COUNT(*) n FROM ' + name).n}));
      const triggers = this.one("SELECT COUNT(*) n FROM sqlite_master WHERE type='trigger'").n;
      const views = this.one("SELECT COUNT(*) n FROM sqlite_master WHERE type='view'").n;
      const indexes = this.one("SELECT COUNT(*) n FROM sqlite_master WHERE type='index' AND name LIKE 'idx_%'").n;
      const fk = this.one('PRAGMA foreign_keys').foreign_keys;
      return {tables,triggers,views,indexes,fk,version:this.one('SELECT sqlite_version() version').version};
    }
    runTests() {
      const copy = new this.SQL.Database(this.db.export()); copy.run('PRAGMA foreign_keys=ON');
      const results=[];
      const q=(sql,p)=>{const s=copy.prepare(sql);try{if(p)s.bind(p);const a=[];while(s.step())a.push(s.getAsObject());return a}finally{s.free()}};
      const add=(name,ok,detail)=>results.push({name,ok,detail});
      const expectError=(name,sql,p)=>{try{q(sql,p);add(name,false,'语句未被拒绝')}catch(e){add(name,true,String(e).replace(/^Error: /,''))}};
      try {
        const pid=q('SELECT id FROM projects ORDER BY id LIMIT 1')[0].id, mid=q('SELECT id FROM milestones ORDER BY id LIMIT 1')[0].id, leader=q('SELECT leader_id FROM projects ORDER BY id LIMIT 1')[0].leader_id, admin=q("SELECT id FROM users WHERE role='admin' LIMIT 1")[0].id, due=q('SELECT due_date FROM milestones WHERE id=?',[mid])[0].due_date;
        add('数据库连接与外键开关',q('PRAGMA foreign_keys')[0].foreign_keys===1,'PRAGMA foreign_keys = ON');
        add('7 张业务表已建立',['users','projects','project_members','milestones','tasks','risks','progress_logs'].every(t=>q("SELECT COUNT(*) n FROM sqlite_master WHERE type='table' AND name=?",[t])[0].n===1),'users / projects / project_members / milestones / tasks / risks / progress_logs');
        add('13 个业务触发器',q("SELECT COUNT(*) n FROM sqlite_master WHERE type='trigger'")[0].n===13,'CREATE TRIGGER × 13');
        add('3 个聚合视图',q("SELECT COUNT(*) n FROM sqlite_master WHERE type='view'")[0].n===3,'v_milestone_metrics / v_project_metrics / v_category_stats');
        expectError('实体完整性：重复主键被拒绝','INSERT INTO users(id,username,password_hash,password_salt,display_name) VALUES(1,\'pk_test\',\'x\',\'y\',\'重复主键\')');
        expectError('实体完整性：项目编号唯一被拒绝',"INSERT INTO projects(code,title,category,leader_id,start_date,end_date) SELECT code,'重复编号','创新训练',leader_id,start_date,end_date FROM projects LIMIT 1");
        expectError('参照完整性：不存在的外键负责人被拒绝',"INSERT INTO projects(code,title,category,leader_id,start_date,end_date) VALUES('BAD-FK','外键测试','创新训练',999999,'2026-01-01','2026-02-01')");
        expectError('域完整性：进度 101 被 CHECK 拒绝','UPDATE projects SET progress=101 WHERE id='+pid);
        expectError('域完整性：结束日期早于开始日期被拒绝',"INSERT INTO projects(code,title,category,leader_id,start_date,end_date) VALUES('BAD-DATE','日期测试','创新训练',"+leader+",'2026-05-01','2026-04-01')");
        expectError('跨表触发器：任务晚于里程碑被拒绝',"INSERT INTO tasks(milestone_id,title,due_date) VALUES("+mid+",'超期任务',date('"+due+"','+1 day'))");
        expectError('完成日期触发器：done 任务无日期被拒绝',"INSERT INTO tasks(milestone_id,title,status,due_date,completed_at) VALUES("+mid+",'无完成日期','done','"+due+"',NULL)");
        expectError('成员资格触发器：非成员任务负责人被拒绝',"INSERT INTO tasks(milestone_id,title,assignee_id,due_date) VALUES("+mid+",'外部人员',"+admin+",'"+due+"')");
        expectError('成员资格触发器：非成员风险责任人被拒绝',"INSERT INTO risks(project_id,title,owner_id) VALUES("+pid+",'外部责任人',"+admin+")");
        q("INSERT INTO projects(id,code,title,category,leader_id,start_date,end_date) VALUES(9001,'TMP-CASCADE','级联测试','创新训练',"+leader+",'2026-01-01','2026-12-31')"); q("INSERT INTO milestones(id,project_id,title,due_date) VALUES(9001,9001,'测试里程碑','2026-06-01')"); q("INSERT INTO tasks(id,milestone_id,title,due_date) VALUES(9001,9001,'测试任务','2026-05-01')"); q('DELETE FROM projects WHERE id=9001'); add('级联删除：删除项目同步清理里程碑与任务',q('SELECT COUNT(*) n FROM tasks WHERE id=9001')[0].n===0,'子表记录数 = 0');
        const pv=q('SELECT risk_exposure,risk_level,health_score FROM v_project_metrics WHERE id=?',[pid])[0]; add('视图加工：风险暴露、风险等级与健康分可计算',pv.risk_exposure>=0&&['高','中','低'].includes(pv.risk_level)&&pv.health_score>=0&&pv.health_score<=100,'暴露值='+pv.risk_exposure+'，等级='+pv.risk_level+'，健康分='+pv.health_score);
        q('INSERT INTO progress_logs(project_id,log_date,actual_progress,note,recorded_by) VALUES(?,?,?,?,?)',[pid,'2099-01-01',55,'首次登记',admin]); q('INSERT INTO progress_logs(project_id,log_date,actual_progress,note,recorded_by) VALUES(?,?,?,?,?) ON CONFLICT(project_id,log_date) DO UPDATE SET actual_progress=excluded.actual_progress,note=excluded.note',[pid,'2099-01-01',77,'覆盖更新']); add('进展日志：同日 UPSERT 只保留一条',q("SELECT COUNT(*) n FROM progress_logs WHERE project_id=? AND log_date='2099-01-01'",[pid])[0].n===1&&q("SELECT actual_progress FROM progress_logs WHERE project_id=? AND log_date='2099-01-01'",[pid])[0].actual_progress===77,'55 → 77，记录数保持 1');
        add('外键一致性审计',q('PRAGMA foreign_key_check').length===0,'PRAGMA foreign_key_check 返回 0 行');
      } catch(e) { add('测试运行器',false,String(e)); }
      copy.close(); return results;
    }
  }
  global.InnovationSQLiteBridge = InnovationSQLiteBridge; global.INNOVATION_SCHEMA = SCHEMA;
})(window);
