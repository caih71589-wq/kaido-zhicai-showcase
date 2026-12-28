import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { evalPasswordStrength } from '@kaido/shared';
import { WorkspaceShell } from '@/layouts/WorkspaceShell';
import { PasswordMeter } from '@/components/PasswordMeter';
import { Seal } from '@/components/ui';
import { apiFetch, ApiError, encryptPasswordPayload } from '@/api/client';
import { homePathForWorkspace, useAuth } from '@/auth/AuthContext';

export default function MePage() {
  const { user, workspaces, activeWorkspace, refreshMe, switchWorkspace, logout, showToast } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name ?? '');
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [sessions, setSessions] = useState<Array<{ id: string; deviceName: string; ip: string; city: string; lastActiveAt: string; current: boolean }>>([]);
  const [workUnit, setWorkUnit] = useState(user?.expertProfile?.workUnit ?? '');
  const [certNo, setCertNo] = useState(user?.expertProfile?.certNo ?? '');
  const [specialties, setSpecialties] = useState(user?.expertProfile?.specialties.join('、') ?? '智慧城市、信息化工程');
  const [deleteConfirm, setDeleteConfirm] = useState('');

  const loadSessions = async () => {
    const res = await apiFetch<{ sessions: typeof sessions }>('/me/sessions');
    setSessions(res.sessions);
  };

  useEffect(() => {
    loadSessions().catch(() => undefined);
  }, []);

  const saveProfile = async () => {
    try {
      await apiFetch('/me/profile', { method: 'PATCH', body: JSON.stringify({ name }) });
      await refreshMe();
      showToast('个人资料已更新');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : '更新失败');
    }
  };

  const changePwd = async () => {
    const check = evalPasswordStrength(newPassword);
    if (!check.passed) return showToast('请设置满足安全标准的 8 位及以上新密码');
    try {
      const enc = await encryptPasswordPayload(newPassword);
      await apiFetch('/me/password', {
        method: 'PATCH',
        body: JSON.stringify({
          oldPassword,
          encryptedNewPassword: enc.encryptedPassword,
          newPassword: enc.password,
          keyId: enc.keyId,
          nonce: enc.nonce,
          timestamp: enc.timestamp,
        }),
      });
      setOldPassword('');
      setNewPassword('');
      showToast('密码已更新，其余设备已强制下线');
      loadSessions();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : '修改密码失败');
    }
  };

  const setup2fa = async () => {
    const res = await apiFetch<{ secret: string }>('/me/2fa/setup', { method: 'POST', body: '{}' });
    setTotpSecret(res.secret);
  };

  const enable2fa = async () => {
    try {
      const res = await apiFetch<{ recoveryCodes: string[] }>('/me/2fa/enable', {
        method: 'POST',
        body: JSON.stringify({ secret: totpSecret, code: totpCode }),
      });
      setRecoveryCodes(res.recoveryCodes);
      setTotpSecret('');
      setTotpCode('');
      await refreshMe();
      showToast('已启用 TOTP 二次验证，请妥善保存一次性恢复码');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : '绑定失败');
    }
  };

  const disable2fa = async () => {
    await apiFetch('/me/2fa/disable', { method: 'POST', body: '{}' });
    await refreshMe();
    showToast('已关闭二次验证');
  };

  const submitExpert = async () => {
    try {
      await apiFetch('/me/expert-apply', {
        method: 'POST',
        body: JSON.stringify({
          workUnit,
          certNo,
          specialties: specialties.split(/[、,，\s]+/).filter(Boolean),
        }),
      });
      await refreshMe();
      showToast('专家身份认证已提交并激活评审工作台');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : '提交失败');
    }
  };

  const requestDelete = async () => {
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/me/delete', {
        method: 'POST',
        body: JSON.stringify({ confirmText: deleteConfirm }),
      });
      showToast(res.message);
      if (res.ok) {
        await logout();
        navigate('/login');
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : '无法注销');
    }
  };

  return (
    <WorkspaceShell ws={activeWorkspace?.ws ?? 'bidder'} mode="me">
      <div className="head">
        <div>
          <span className="eyebrow">PERSONAL SECURITY CENTER</span>
          <h1>个人中心与<em>安全设置</em></h1>
          <p>管理个人实名信息、密码安全、TOTP 二次验证、登录设备会话及企业/专家身份申请。</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn" onClick={() => navigate('/org/apply')}>
            申请开通企业账户
          </button>
          {activeWorkspace && (
            <button type="button" className="btn primary" onClick={() => navigate(homePathForWorkspace(activeWorkspace.ws))}>
              返回工作台
            </button>
          )}
        </div>
      </div>

      <div className="grid-2" style={{ marginTop: 28 }}>
        <section className="panel stack-md">
          <div className="eyebrow">01 · BASIC PROFILE & WORKSPACES</div>
          <h3>个人档案与关联空间</h3>
          <div className="field">
            <label>姓名</label>
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="row-actions">
            <span className="eyebrow">绑定手机号</span>
            <span className="mono">{user?.dialCode} {user?.phoneMasked}</span>
            <button type="button" className="btn sm" onClick={saveProfile}>保存姓名</button>
          </div>
          <div className="stack-sm">
            <span className="eyebrow">已关联隔离工作台（{workspaces.length}）</span>
            {workspaces.length === 0 ? (
              <div className="empty-state">
                <p>当前尚未加入企业或完成专家认证，可申请开通企业或申请专家认证。</p>
              </div>
            ) : (
              workspaces.map((w) => (
                <div key={`${w.ws}-${w.orgId}`} className="row-actions" style={{ justifyContent: 'space-between', borderBottom: '1px solid var(--line)', paddingBottom: 8 }}>
                  <span><strong>{w.orgName}</strong> · {w.roleLabel}</span>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={async () => {
                      await switchWorkspace(w.ws, w.orgId);
                      navigate(homePathForWorkspace(w.ws));
                    }}
                  >
                    进入
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="panel stack-md">
          <div className="eyebrow">02 · PASSWORD & TOTP 2FA</div>
          <h3>修改密码与双因素认证</h3>
          <div className="field">
            <label>原密码</label>
            <input type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} />
          </div>
          <div className="field">
            <label>新密码（不可与近 5 次重复）</label>
            <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            <PasswordMeter password={newPassword} />
          </div>
          <button type="button" className="btn primary sm" onClick={changePwd}>
            确认修改密码
          </button>

          <hr style={{ border: 0, borderTop: '1px solid var(--line)' }} />
          <div className="row-actions" style={{ justifyContent: 'space-between' }}>
            <div>
              <strong>TOTP 二次验证（RFC 6238）</strong>
              <div>{user?.totpEnabled ? <Seal variant="ok">已启用</Seal> : <Seal variant="quiet">未开启</Seal>}</div>
            </div>
            {user?.totpEnabled ? (
              <button type="button" className="btn danger sm" onClick={disable2fa}>关闭 2FA</button>
            ) : (
              <button type="button" className="btn sm" onClick={setup2fa}>生成密钥绑定</button>
            )}
          </div>
          {totpSecret && (
            <div className="stack-sm">
              <div className="mono">密钥：{totpSecret}</div>
              <div className="row-actions">
                <input className="mono" placeholder="输入 6 位动态码" value={totpCode} onChange={(e) => setTotpCode(e.target.value)} />
                <button type="button" className="btn primary sm" onClick={enable2fa}>确认启用</button>
              </div>
            </div>
          )}
          {recoveryCodes.length > 0 && (
            <div className="panel stack-sm">
              <span className="eyebrow">一次性恢复码（仅展示一次，请妥善保存）</span>
              <div className="mono">{recoveryCodes.join('  ')}</div>
            </div>
          )}
        </section>

        <section className="panel stack-md">
          <div className="eyebrow">03 · ACTIVE SESSIONS</div>
          <h3>登录设备管理</h3>
          <table className="tbl">
            <thead>
              <tr>
                <th>设备</th>
                <th>脱敏 IP / 城市</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td>{s.deviceName} {s.current && <Seal variant="ok">当前</Seal>}</td>
                  <td className="mono">{s.ip} · {s.city}</td>
                  <td>
                    {!s.current && (
                      <button
                        type="button"
                        className="btn danger sm"
                        onClick={async () => {
                          await apiFetch(`/me/sessions/${s.id}`, { method: 'DELETE' });
                          loadSessions();
                          showToast('该设备已强制下线');
                        }}
                      >
                        下线
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="panel stack-md">
          <div className="eyebrow">04 · EXPERT CERTIFICATION & ACCOUNT DELETION</div>
          <h3>专家认证申请与账户注销</h3>
          <div className="field">
            <label>所在单位（用于利益关联自动回避校验）</label>
            <input value={workUnit} onChange={(e) => setWorkUnit(e.target.value)} placeholder="如：东南交通规划研究院" />
          </div>
          <div className="grid-2">
            <div className="field">
              <label>专家证编号</label>
              <input className="mono" value={certNo} onChange={(e) => setCertNo(e.target.value)} placeholder="EXP-2026-XXXX" />
            </div>
            <div className="field">
              <label>评审专业</label>
              <input value={specialties} onChange={(e) => setSpecialties(e.target.value)} />
            </div>
          </div>
          <button type="button" className="btn sm" onClick={submitExpert}>
            提交专家认证
          </button>

          <hr style={{ border: 0, borderTop: '1px solid var(--line)' }} />
          <div className="stack-sm">
            <span className="eyebrow">账户注销（15 天冷静期 · 企业业务数据归企业所有）</span>
            <div className="row-actions">
              <input placeholder="输入“确认注销”四字" value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)} />
              <button type="button" className="btn danger sm" onClick={requestDelete}>申请注销账户</button>
            </div>
          </div>
        </section>
      </div>
    </WorkspaceShell>
  );
}
