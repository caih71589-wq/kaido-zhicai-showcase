import { useEffect, useState } from 'react';
import type { AdminRole } from '@kaido/shared';
import { WorkspaceShell } from '@/layouts/WorkspaceShell';
import { Seal } from '@/components/ui';
import { apiFetch, ApiError } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';

export default function AdminPage() {
  const { user, hasAdminRole, showToast } = useAuth();
  const [roleTab, setRoleTab] = useState<AdminRole>(user?.adminRoles[0] ?? 'SYS_ADMIN');
  const [sysData, setSysData] = useState<any>(null);
  const [secData, setSecData] = useState<any>(null);
  const [audData, setAudData] = useState<any>(null);
  const [ipInput, setIpInput] = useState('');

  const load = async (tab = roleTab) => {
    try {
      if (tab === 'SYS_ADMIN' && hasAdminRole('SYS_ADMIN')) {
        setSysData(await apiFetch('/admin/sys/overview'));
      } else if (tab === 'SEC_ADMIN' && hasAdminRole('SEC_ADMIN')) {
        setSecData(await apiFetch('/admin/security/risks'));
      } else if (tab === 'AUD_ADMIN' && hasAdminRole('AUD_ADMIN')) {
        setAudData(await apiFetch('/admin/audit/global'));
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : '加载后台数据失败');
    }
  };

  useEffect(() => {
    load(roleTab);
  }, [roleTab]);

  return (
    <WorkspaceShell ws="agency" mode="admin">
      <div className="head">
        <div>
          <span className="eyebrow">THREE-OFFICER SEPARATION · FINANCIAL SECURITY GRADE</span>
          <h1>平台<em>三员分立</em>管理后台</h1>
          <p>严格拆分系统管理员（SYS_ADMIN）、安全保密员（SEC_ADMIN）与安全审计员（AUD_ADMIN）；三员均无权读取任何企业业务明文。</p>
        </div>
      </div>

      <div className="tabs" style={{ marginTop: 16 }}>
        {hasAdminRole('SYS_ADMIN') && (
          <button type="button" aria-selected={roleTab === 'SYS_ADMIN'} onClick={() => setRoleTab('SYS_ADMIN')}>
            系统管理员 · 入驻审核
          </button>
        )}
        {hasAdminRole('SEC_ADMIN') && (
          <button type="button" aria-selected={roleTab === 'SEC_ADMIN'} onClick={() => setRoleTab('SEC_ADMIN')}>
            安全保密员 · 风控与 KMS 轮换
          </button>
        )}
        {hasAdminRole('AUD_ADMIN') && (
          <button type="button" aria-selected={roleTab === 'AUD_ADMIN'} onClick={() => setRoleTab('AUD_ADMIN')}>
            安全审计员 · 全平台 SM3 只读巡检
          </button>
        )}
      </div>

      {roleTab === 'SYS_ADMIN' && sysData && (
        <div className="stack-md" style={{ marginTop: 22 }}>
          <div className="stats">
            <div className="stat"><span className="eyebrow">已开通企业</span><b className="num">{sysData.stats.activeOrgs}</b><span>独立信封 DEK</span></div>
            <div className="stat"><span className="eyebrow">待审核入驻</span><b className="num">{sysData.stats.pendingOrgs}</b><span>需核验营业执照与授权书</span></div>
            <div className="stat"><span className="eyebrow">活跃账户数</span><b className="num">{sysData.stats.activeUsers}</b><span>实名手机号唯一</span></div>
            <div className="stat"><span className="eyebrow">千问调用总次</span><b className="num">{sysData.stats.aiCallsTotal}</b><span>全链路脱敏审计</span></div>
          </div>

          <section className="panel stack-sm">
            <span className="eyebrow">PENDING ENTERPRISE APPLICATIONS</span>
            <h3>待审核企业开通申请</h3>
            {sysData.pendingOrgs.length === 0 ? (
              <div className="empty-state">当前无待审企业申请</div>
            ) : (
              <table className="tbl">
                <thead><tr><th>企业名称</th><th>类型</th><th>信用代码</th><th>法定代表人</th><th>操作</th></tr></thead>
                <tbody>
                  {sysData.pendingOrgs.map((o: any) => (
                    <tr key={o.id}>
                      <td><strong>{o.name}</strong></td>
                      <td className="mono">{o.type}</td>
                      <td className="mono">{o.uscc}</td>
                      <td>{o.legalRep}</td>
                      <td className="row-actions">
                        <button
                          type="button"
                          className="btn primary sm"
                          onClick={async () => {
                            await apiFetch(`/admin/orgs/${o.id}/review`, { method: 'POST', body: JSON.stringify({ approve: true }) });
                            showToast(`已批准「${o.name}」入驻开通`);
                            load('SYS_ADMIN');
                          }}
                        >
                          批准开通
                        </button>
                        <button
                          type="button"
                          className="btn danger sm"
                          onClick={async () => {
                            await apiFetch(`/admin/orgs/${o.id}/review`, { method: 'POST', body: JSON.stringify({ approve: false, reason: '授权书不清晰' }) });
                            showToast(`已驳回「${o.name}」`);
                            load('SYS_ADMIN');
                          }}
                        >
                          驳回
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}

      {roleTab === 'SEC_ADMIN' && secData && (
        <div className="grid-2" style={{ marginTop: 22 }}>
          <section className="panel stack-md">
            <span className="eyebrow">KMS KEY ROTATION</span>
            <h3>平台主密钥 KEK 轮换</h3>
            <div className="mono">当前版本：KEK v{secData.kekVersion} · 算法套件：{secData.cipher.toUpperCase()}</div>
            <button
              type="button"
              className="btn primary sm"
              onClick={async () => {
                const res = await apiFetch<{ kekVersion: number }>('/admin/security/rotate-kek', { method: 'POST', body: '{}' });
                showToast(`主密钥 KEK 已安全轮换至 v${res.kekVersion}`);
                load('SEC_ADMIN');
              }}
            >
              触发 KEK 主密钥轮换
            </button>
          </section>

          <section className="panel stack-md">
            <span className="eyebrow">IP RISK BLOCKLIST</span>
            <h3>来源 IP 风控熔断黑名单</h3>
            <div className="row-actions">
              <input
                placeholder="输入高危 IP，如 198.51.100.7"
                value={ipInput}
                onChange={(e) => setIpInput(e.target.value)}
                style={{ flex: 1, padding: 10, border: '1px solid var(--field-line)', background: 'var(--field-bg)' }}
              />
              <button
                type="button"
                className="btn danger sm"
                onClick={async () => {
                  if (!ipInput.trim()) return;
                  await apiFetch('/admin/security/block-ip', { method: 'POST', body: JSON.stringify({ ip: ipInput.trim(), action: 'block' }) });
                  setIpInput('');
                  showToast('IP 已加入熔断黑名单');
                  load('SEC_ADMIN');
                }}
              >
                加入熔断
              </button>
            </div>
            <div className="stack-sm">
              {secData.blockedIps.map((ip: string) => (
                <div key={ip} className="row-actions" style={{ justifyContent: 'space-between', borderBottom: '1px solid var(--line)', paddingBottom: 6 }}>
                  <span className="mono">{ip}</span>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={async () => {
                      await apiFetch('/admin/security/block-ip', { method: 'POST', body: JSON.stringify({ ip, action: 'unblock' }) });
                      showToast(`已解除 ${ip}`);
                      load('SEC_ADMIN');
                    }}
                  >
                    解除
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {roleTab === 'AUD_ADMIN' && audData && (
        <div className="stack-md" style={{ marginTop: 22 }}>
          <div className="focus-banner">
            <div>
              <span className="eyebrow">GLOBAL READ-ONLY SM3 CHAIN AUDIT</span>
              <h3>全平台 SM3 防篡改审计链：{audData.verify.count} 条 · {audData.verify.ok ? '全链完整' : `断点 ${audData.verify.brokenId}`}</h3>
            </div>
            <button
              type="button"
              className="btn primary"
              onClick={async () => {
                const res = await apiFetch<any>('/admin/audit/verify', { method: 'POST', body: '{}' });
                showToast(res.ok ? `全平台 ${res.count} 条 SM3 链验证完整` : `发现断点 ${res.brokenId}`);
                load('AUD_ADMIN');
              }}
            >
              全链重算校验
            </button>
          </div>
          <table className="tbl">
            <thead><tr><th>时间</th><th>域/企业</th><th>操作人</th><th>动作</th><th>SM3 链摘要</th></tr></thead>
            <tbody>
              {audData.logs.map((l: any) => (
                <tr key={l.id}>
                  <td className="mono">{l.createdAt.slice(0, 19).replace('T', ' ')}</td>
                  <td className="mono">{l.orgId ?? 'PLATFORM'}</td>
                  <td>{l.actorName} {l.isQaActor && <Seal variant="quiet">QA</Seal>}</td>
                  <td className="mono">{l.action}</td>
                  <td className="mono">{l.hash.slice(0, 14)}…</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </WorkspaceShell>
  );
}
