import { useEffect, useState } from 'react';
import type { OrgSecurityPolicy, RoleCode } from '@kaido/shared';
import { WorkspaceShell } from '@/layouts/WorkspaceShell';
import { Dot, Drawer, Seal } from '@/components/ui';
import { apiFetch, ApiError } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import shieldSealUrl from '@/assets/objects/obj-shield-seal.svg';

export function OrgProfilePage() {
  const { activeWorkspace } = useAuth();
  const [org, setOrg] = useState<any>(null);

  useEffect(() => {
    apiFetch<{ org: any }>('/org/profile').then((r) => setOrg(r.org));
  }, []);

  return (
    <WorkspaceShell ws={activeWorkspace?.ws ?? 'bidder'} mode="org">
      <div className="head">
        <div>
          <span className="eyebrow">ENTERPRISE PROFILE</span>
          <h1>企业信息与<em>信封密钥</em></h1>
          <p>每个开通企业分配独立 6 位企业代码与专属 256-bit DEK 加密密钥。</p>
        </div>
      </div>

      {org && (
        <div className="panel stack-md" style={{ marginTop: 28 }}>
          <div className="grid-2">
            <div><span className="eyebrow">企业全称</span><h3>{org.name}</h3></div>
            <div><span className="eyebrow">企业代码（员工登录凭证）</span><h3 className="mono">{org.code}</h3></div>
            <div><span className="eyebrow">统一社会信用代码（只读）</span><div className="mono">{org.uscc}</div></div>
            <div><span className="eyebrow">法定代表人</span><div>{org.legalRep}</div></div>
            <div><span className="eyebrow">注册地址</span><div>{org.address}</div></div>
            <div><span className="eyebrow">DEK 密钥版本</span><div className="mono">KEK v{org.keyVersion} · 状态 {org.status}</div></div>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}

export function OrgMembersPage() {
  const { activeWorkspace, showToast } = useAuth();
  const [members, setMembers] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [handoverMember, setHandoverMember] = useState<any>(null);
  const [handoverTargetId, setHandoverTargetId] = useState('');
  const [confirmDisable, setConfirmDisable] = useState<{ member: any; input: string } | null>(null);
  const [createdPwd, setCreatedPwd] = useState('');

  const [form, setForm] = useState({
    employeeNo: '',
    name: '',
    phone: '',
    department: '解决方案部',
    role: (activeWorkspace?.ws === 'agency' ? 'A_ASSIST' : 'B_WRITER') as RoleCode,
  });
  const [csvText, setCsvText] = useState('HXZL-021,陈思远,13800001021,技术部,B_WRITER\nHXZL-022,林若溪,13800001022,商务部,B_REVIEWER');

  const roleOptions: Array<{ code: RoleCode; label: string }> =
    activeWorkspace?.ws === 'agency'
      ? [
          { code: 'A_ADMIN', label: '机构管理员' },
          { code: 'A_PM', label: '项目经理' },
          { code: 'A_ASSIST', label: '项目助理' },
          { code: 'A_ARCHIVIST', label: '档案员' },
        ]
      : [
          { code: 'B_ADMIN', label: '企业管理员' },
          { code: 'B_MANAGER', label: '投标经理' },
          { code: 'B_WRITER', label: '标书编写员' },
          { code: 'B_REVIEWER', label: '内审签章人' },
          { code: 'B_VIEWER', label: '只读成员' },
        ];

  const load = async (search = q) => {
    const res = await apiFetch<{ members: any[] }>(`/org/members?q=${encodeURIComponent(search)}`);
    setMembers(res.members);
  };

  useEffect(() => {
    load();
  }, []);

  const createMember = async () => {
    try {
      const res = await apiFetch<{ initialPassword: string }>('/org/members', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setCreatedPwd(res.initialPassword);
      setForm({ ...form, employeeNo: '', name: '', phone: '' });
      load();
      showToast('员工已创建，初始密码仅展示一次');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : '创建失败');
    }
  };

  const runImport = async () => {
    const rows = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const [employeeNo, name, phone, department, role] = l.split(',').map((s) => s.trim());
        return { employeeNo, name, phone, department, role };
      });
    const res = await apiFetch<{ created: number; errors: Array<{ row: number; reason: string }> }>(
      '/org/members/import',
      { method: 'POST', body: JSON.stringify({ rows }) }
    );
    showToast(`批量导入完成：成功 ${res.created} 人，失败 ${res.errors.length} 条`);
    setImportOpen(false);
    load();
  };

  return (
    <WorkspaceShell ws={activeWorkspace?.ws ?? 'bidder'} mode="org">
      <div className="head">
        <div>
          <span className="eyebrow">ENTERPRISE RBAC · MEMBERS</span>
          <h1>员工账户管理</h1>
          <p>修改角色即时递增权限版本号生效；禁用员工立即吊销其全部活动会话。</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn" onClick={() => setImportOpen(true)}>批量导入</button>
          <button type="button" className="btn primary" onClick={() => { setCreatedPwd(''); setCreateOpen(true); }}>新增员工</button>
        </div>
      </div>

      <div className="row-actions" style={{ margin: '20px 0' }}>
        <input
          placeholder="搜索工号 / 姓名 / 部门"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ padding: '10px 12px', border: '1px solid var(--field-line)', background: 'var(--field-bg)', minWidth: 260 }}
        />
        <button type="button" className="btn sm" onClick={() => load(q)}>检索</button>
      </div>

      <table className="tbl">
        <thead>
          <tr>
            <th>工号</th>
            <th>姓名</th>
            <th>脱敏手机</th>
            <th>部门</th>
            <th>角色</th>
            <th>状态</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {members.map((m) => (
            <tr key={m.id}>
              <td className="mono">{m.employeeNo}</td>
              <td><strong>{m.name}</strong> {m.isSelf && <Seal variant="quiet">本人</Seal>}</td>
              <td className="mono">{m.phoneMasked}</td>
              <td>{m.department}</td>
              <td>
                <select
                  value={m.role}
                  disabled={m.isSelf}
                  onChange={async (e) => {
                    await apiFetch(`/org/members/${m.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ role: e.target.value }),
                    });
                    showToast('角色已变更，新权限即时生效');
                    load();
                  }}
                >
                  {roleOptions.map((r) => (
                    <option key={r.code} value={r.code}>{r.label}</option>
                  ))}
                </select>
              </td>
              <td>
                <Dot status={m.status === 'ACTIVE' ? 'ok' : 'danger'}>
                  {m.status === 'ACTIVE' ? '正常' : '已禁用'}
                </Dot>
              </td>
              <td>
                <div className="row-actions">
                  <button
                    type="button"
                    className="btn sm"
                    onClick={async () => {
                      const res = await apiFetch<{ tempPassword: string }>(`/org/members/${m.id}/reset-password`, { method: 'POST', body: '{}' });
                      showToast(`临时密码（首登必改）：${res.tempPassword}`);
                    }}
                  >
                    重置密码
                  </button>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={async () => {
                      await apiFetch(`/org/members/${m.id}/kick`, { method: 'POST', body: '{}' });
                      showToast(`已强制下线 ${m.name}`);
                    }}
                  >
                    下线
                  </button>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => {
                      setHandoverMember(m);
                      setHandoverTargetId(members.find((x) => x.id !== m.id)?.id ?? '');
                    }}
                  >
                    离职交接
                  </button>
                  {!m.isSelf && (
                    <button
                      type="button"
                      className="btn danger sm"
                      onClick={() =>
                        m.status === 'ACTIVE'
                          ? setConfirmDisable({ member: m, input: '' })
                          : apiFetch(`/org/members/${m.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'ACTIVE' }) }).then(() => {
                              showToast(`已恢复 ${m.name}`);
                              load();
                            })
                      }
                    >
                      {m.status === 'ACTIVE' ? '禁用' : '启用'}
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <Drawer open={createOpen} eyebrow="CREATE MEMBER" title="直接创建员工账户" onClose={() => setCreateOpen(false)}>
        <div className="stack-md">
          <div className="field"><label>工号</label><input value={form.employeeNo} onChange={(e) => setForm({ ...form, employeeNo: e.target.value })} placeholder="如 HXZL-015" /></div>
          <div className="field"><label>姓名</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="员工真实姓名" /></div>
          <div className="field"><label>手机号</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\D/g, '') })} placeholder="11 位手机号" /></div>
          <div className="field"><label>部门</label><input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} /></div>
          <div className="field">
            <label>角色</label>
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as RoleCode })}>
              {roleOptions.map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
            </select>
          </div>
          <button type="button" className="btn primary" onClick={createMember}>创建并生成初始密码</button>
          {createdPwd && (
            <div className="panel stack-sm">
              <span className="eyebrow">初始密码（仅显示一次，首登强制改密）</span>
              <div className="mono"><strong>{createdPwd}</strong></div>
            </div>
          )}
        </div>
      </Drawer>

      <Drawer open={importOpen} eyebrow="BATCH IMPORT" title="批量导入员工（CSV）" onClose={() => setImportOpen(false)}>
        <div className="stack-md">
          <p>每行格式：工号,姓名,手机号,部门,角色代码（如 B_WRITER / B_REVIEWER / A_ASSIST）</p>
          <textarea rows={6} value={csvText} onChange={(e) => setCsvText(e.target.value)} style={{ width: '100%', padding: 12, fontFamily: 'var(--f-mono)' }} />
          <button type="button" className="btn primary" onClick={runImport}>校验并批量导入</button>
        </div>
      </Drawer>

      <Drawer open={Boolean(handoverMember)} eyebrow="HANDOVER" title={`离职资产交接 · ${handoverMember?.name ?? ''}`} onClose={() => setHandoverMember(null)}>
        <div className="stack-md">
          <p>将该员工名下负责编写的标书章节与项目资产一键移交至接收人。</p>
          <div className="field">
            <label>选择接收人</label>
            <select value={handoverTargetId} onChange={(e) => setHandoverTargetId(e.target.value)}>
              {members.filter((x) => x.id !== handoverMember?.id).map((x) => (
                <option key={x.id} value={x.id}>{x.employeeNo} · {x.name} ({x.roleLabel})</option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className="btn primary"
            onClick={async () => {
              const res = await apiFetch<{ transferredSections: number }>(`/org/members/${handoverMember.id}/handover`, {
                method: 'POST',
                body: JSON.stringify({ targetMemberId: handoverTargetId }),
              });
              showToast(`资产交接完成，已移交 ${res.transferredSections} 个章节`);
              setHandoverMember(null);
            }}
          >
            执行一键交接
          </button>
        </div>
      </Drawer>

      {confirmDisable && (
        <div className="modal-backdrop">
          <div className="modal-card stack-md">
            <span className="eyebrow">DANGER ACTION · NAME CONFIRM</span>
            <h2>确认禁用员工「{confirmDisable.member.name}」</h2>
            <p>禁用后将立即吊销其所有会话且阻断后续访问。请输入员工姓名以二次确认：</p>
            <input
              placeholder={confirmDisable.member.name}
              value={confirmDisable.input}
              onChange={(e) => setConfirmDisable({ ...confirmDisable, input: e.target.value })}
              style={{ padding: 10, border: '1px solid var(--line-strong)' }}
            />
            <div className="row-actions">
              <button
                type="button"
                className="btn danger"
                disabled={confirmDisable.input !== confirmDisable.member.name}
                onClick={async () => {
                  await apiFetch(`/org/members/${confirmDisable.member.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ status: 'DISABLED', reason: '管理员后台禁用' }),
                  });
                  setConfirmDisable(null);
                  showToast('已禁用并踢出全部会话');
                  load();
                }}
              >
                确认禁用
              </button>
              <button type="button" className="btn" onClick={() => setConfirmDisable(null)}>取消</button>
            </div>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}

export function OrgSecurityPage() {
  const { activeWorkspace, showToast } = useAuth();
  const [policy, setPolicy] = useState<OrgSecurityPolicy | null>(null);
  const [meta, setMeta] = useState<{ aiTokenUsedToday: number; cipher: string; keyVersion: number } | null>(null);

  useEffect(() => {
    apiFetch<{ policy: OrgSecurityPolicy; aiTokenUsedToday: number; cipher: string; keyVersion: number }>('/org/security-policy').then(
      (res) => {
        setPolicy(res.policy);
        setMeta({ aiTokenUsedToday: res.aiTokenUsedToday, cipher: res.cipher, keyVersion: res.keyVersion });
      }
    );
  }, []);

  const save = async () => {
    if (!policy) return;
    await apiFetch('/org/security-policy', { method: 'PUT', body: JSON.stringify(policy) });
    showToast('企业安全策略已落库并实时生效');
  };

  const quotaPct = policy && meta ? Math.min(100, Math.round((meta.aiTokenUsedToday / policy.aiTokenQuotaDaily) * 100)) : 0;

  return (
    <WorkspaceShell ws={activeWorkspace?.ws ?? 'bidder'} mode="org">
      <div className="head">
        <div>
          <span className="eyebrow">ENTERPRISE SECURITY POLICY</span>
          <h1>企业级<em>安全策略</em></h1>
          <p>对标等保 2.0 三级与金融级数据分级要求，管控 AI 出域脱敏、水印、会话与配额。</p>
        </div>
        <button type="button" className="btn primary" onClick={save}>保存策略</button>
      </div>

      {policy && meta && (
        <div className="grid-2" style={{ marginTop: 28 }}>
          <div className="panel stack-md">
            <div className="field">
              <label>AI 出域脱敏策略（千问 DashScope）</label>
              <select value={policy.aiOutboundPolicy} onChange={(e) => setPolicy({ ...policy, aiOutboundPolicy: e.target.value as any })}>
                <option value="mask_cloud">六类敏感实体自动脱敏后调用云端千问（推荐）</option>
                <option value="local_only">禁止敏感文档出域（仅私有化模型/离线模式）</option>
                <option value="raw_cloud">不脱敏直接调用（不推荐）</option>
              </select>
            </div>
            <div className="field">
              <label>强制二次验证（TOTP 2FA）</label>
              <select value={policy.require2fa} onChange={(e) => setPolicy({ ...policy, require2fa: e.target.value as any })}>
                <option value="off">关闭</option>
                <option value="admins">仅企业管理员强制开启</option>
                <option value="all">全员强制开启</option>
              </select>
            </div>
            <div className="field">
              <label>会话空闲超时</label>
              <select value={policy.idleTimeoutMin} onChange={(e) => setPolicy({ ...policy, idleTimeoutMin: Number(e.target.value) as any })}>
                <option value={15}>15 分钟</option>
                <option value={30}>30 分钟（默认）</option>
                <option value={60}>60 分钟</option>
              </select>
            </div>
            <label className="auth-check">
              <input type="checkbox" checked={policy.watermarkEnabled} onChange={(e) => setPolicy({ ...policy, watermarkEnabled: e.target.checked })} />
              <span>全工作台开启防泄密屏幕水印（带 MutationObserver 防删）</span>
            </label>
            <label className="auth-check">
              <input type="checkbox" checked={policy.singleSession} onChange={(e) => setPolicy({ ...policy, singleSession: e.target.checked })} />
              <span>单设备登录限制（新设备登录自动踢出旧会话）</span>
            </label>
          </div>

          <div className="panel stack-md" style={{ alignItems: 'center', textAlign: 'center' }}>
            <img src={shieldSealUrl} alt="密盾" width={160} />
            <div className="stack-sm" style={{ width: '100%', textAlign: 'left' }}>
              <span className="eyebrow">信封加密与每日 AI Token 配额</span>
              <div className="mono">加密套件：{meta.cipher.toUpperCase()} · KEK 版本 v{meta.keyVersion}</div>
              <div className="mono">
                今日已用 {meta.aiTokenUsedToday.toLocaleString()} / {policy.aiTokenQuotaDaily.toLocaleString()} Tokens ({quotaPct}%)
              </div>
              <span className="bar gold"><i style={{ width: `${quotaPct}%` }} /></span>
            </div>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}

export function OrgAuditPage() {
  const { activeWorkspace, showToast } = useAuth();
  const [logs, setLogs] = useState<any[]>([]);
  const [verify, setVerify] = useState<{ ok: boolean; count: number; brokenId?: string; latestHash?: string } | null>(null);
  const [stamped, setStamped] = useState(false);

  const load = async () => {
    const res = await apiFetch<{ logs: any[]; verify: any }>('/org/audit');
    setLogs(res.logs);
    setVerify(res.verify);
  };

  useEffect(() => {
    load();
  }, []);

  const runVerify = async () => {
    const res = await apiFetch<any>('/org/audit/verify', { method: 'POST', body: '{}' });
    setVerify(res);
    setStamped(res.ok);
    showToast(res.ok ? `SM3 哈希链完整性校验通过（共 ${res.count} 条）` : `检测到断点：${res.brokenId}`);
  };

  return (
    <WorkspaceShell ws={activeWorkspace?.ws ?? 'bidder'} mode="org">
      <div className="focus-banner">
        <div>
          <span className="eyebrow">SM3 TAMPER-EVIDENT AUDIT CHAIN</span>
          <h2 style={{ marginTop: 6 }}>
            审计链 {verify?.count ?? 0} 条 · 状态：{verify?.ok ? '完整未篡改' : `异常断点 ${verify?.brokenId}`}
          </h2>
          <div className="mono" style={{ opacity: 0.72, marginTop: 4 }}>
            最新链尾摘要：{verify?.latestHash?.slice(0, 32) ?? '-'}...
          </div>
        </div>
        <div className="row-actions">
          {stamped && <Seal variant="default">链完整</Seal>}
          <button type="button" className="btn primary" onClick={runVerify}>校验完整性</button>
        </div>
      </div>

      <table className="tbl" style={{ marginTop: 24 }}>
        <thead>
          <tr>
            <th>时间</th>
            <th>操作人</th>
            <th>动作</th>
            <th>目标</th>
            <th>SM3 链摘要</th>
          </tr>
        </thead>
        <tbody>
          {logs.map((l) => (
            <tr key={l.id}>
              <td className="mono">{l.createdAt.slice(0, 19).replace('T', ' ')}</td>
              <td>{l.actorName}</td>
              <td className="mono">{l.action}</td>
              <td className="mono">{l.targetId ?? '-'}</td>
              <td className="mono" title={`prev=${l.prevHash}\nhash=${l.hash}`}>
                {l.hash.slice(0, 12)}…
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </WorkspaceShell>
  );
}
