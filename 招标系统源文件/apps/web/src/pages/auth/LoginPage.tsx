import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { validatePhoneByDial, type WorkspaceOption, type WorkspaceType } from '@kaido/shared';
import { AuthLayout } from '@/layouts/AuthLayout';
import { PhoneDialInput } from '@/components/auth/PhoneDialInput';
import { apiFetch, ApiError, encryptPasswordPayload } from '@/api/client';
import { homePathForWorkspace, useAuth } from '@/auth/AuthContext';

export default function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { setSessionData, showToast } = useAuth();

  const [tab, setTab] = useState<'password' | 'sms' | 'employee'>('password');
  const [dialCode, setDialCode] = useState('+86');
  const [phone, setPhone] = useState('');
  const [illegalPhoneNotice, setIllegalPhoneNotice] = useState(false);
  const [password, setPassword] = useState('');
  const [smsCode, setSmsCode] = useState('');
  const [smsCountdown, setSmsCountdown] = useState(0);
  const [orgCode, setOrgCode] = useState('');
  const [employeeNo, setEmployeeNo] = useState('');
  const [trustDevice, setTrustDevice] = useState(true);
  const [lockedWs, setLockedWs] = useState<WorkspaceType | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // 根据企业代码或已知短号动态联动中央 120° 三角 3D 翻面与左栏底色
  useEffect(() => {
    const timer = window.setTimeout(async () => {
      try {
        if (tab === 'employee' && orgCode.trim().length >= 6) {
          const res = await apiFetch<{ ws: WorkspaceType | null }>(
            `/auth/resolve-tenant?orgCode=${encodeURIComponent(orgCode.trim())}`,
            { skipAuthRefresh: true }
          );
          setLockedWs(res.ws);
        } else if (tab !== 'employee' && phone.trim().length >= 8) {
          const res = await apiFetch<{ ws: WorkspaceType | null }>(
            `/auth/resolve-tenant?phone=${encodeURIComponent(phone.trim())}`,
            { skipAuthRefresh: true }
          );
          setLockedWs(res.ws);
        } else {
          setLockedWs(null);
        }
      } catch {
        setLockedWs(null);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [tab, orgCode, phone]);

  useEffect(() => {
    if (smsCountdown <= 0) return;
    const t = window.setTimeout(() => setSmsCountdown((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [smsCountdown]);

  const phoneCheck = validatePhoneByDial(dialCode, phone, true);
  const phoneFieldClass = !phone ? '' : phoneCheck.ok ? 'valid' : 'invalid';
  const pwdFieldClass = !password ? '' : password.length >= 8 ? 'valid' : 'invalid';

  const sendSms = async () => {
    if (!phoneCheck.ok) {
      setFormError('请输入有效号码');
      return;
    }
    try {
      const res = await apiFetch<{ devCode?: string }>('/auth/sms', {
        method: 'POST',
        body: JSON.stringify({ dialCode, phone, scene: 'login' }),
        skipAuthRefresh: true,
      });
      setSmsCountdown(60);
      if (res.devCode) {
        setSmsCode(res.devCode);
        showToast(`短信验证码已发送（演示环境自动回填：${res.devCode}）`);
      } else {
        showToast('短信验证码已发送，请查收');
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : '发送失败');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (tab !== 'employee' && !phoneCheck.ok) {
      setFormError('请输入有效号码');
      return;
    }
    if (tab !== 'sms' && password.length < 8) {
      setFormError('请输入 8 位及以上字符');
      return;
    }
    if (tab === 'employee' && (!orgCode.trim() || !employeeNo.trim())) {
      setFormError('请填写企业代码与工号');
      return;
    }

    setSubmitting(true);
    try {
      const enc = tab === 'sms' ? {} : await encryptPasswordPayload(password);
      const res = await apiFetch<{
        need2fa?: boolean;
        ticket?: string;
        accessToken?: string;
        csrfToken?: string;
        user: any;
        workspaces: WorkspaceOption[];
        activeWorkspace: WorkspaceOption | null;
        roles?: any[];
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          type: tab,
          dialCode,
          phone: phone.trim(),
          smsCode: smsCode.trim(),
          orgCode: orgCode.trim().toUpperCase(),
          employeeNo: employeeNo.trim(),
          trustDevice,
          deviceFp: `fp_${navigator.userAgent.length}`,
          ...enc,
        }),
        skipAuthRefresh: true,
      });

      if (res.need2fa && res.ticket) {
        navigate(`/login/2fa?ticket=${encodeURIComponent(res.ticket)}`);
        return;
      }

      setSessionData({
        accessToken: res.accessToken,
        csrfToken: res.csrfToken,
        user: res.user,
        workspaces: res.workspaces,
        activeWorkspace: res.activeWorkspace,
        roles: res.roles,
      });

      const redirect = params.get('redirect');
      if (res.activeWorkspace) {
        navigate(redirect && redirect.startsWith('/') ? redirect : homePathForWorkspace(res.activeWorkspace.ws), {
          replace: true,
        });
      } else if (res.workspaces.length >= 2) {
        navigate('/select-workspace', { replace: true });
      } else if (res.user.adminRoles?.length > 0) {
        navigate('/admin', { replace: true });
      } else {
        navigate('/me', { replace: true });
      }
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : '登录失败，请检查账号或密码');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout lockedWs={lockedWs}>
      <div className="auth-head-eyebrow">01 — SIGN IN</div>
      <h1 className="auth-title">登录工作台</h1>
      <p className="auth-sub">
        没有账号？{' '}
        <button type="button" className="auth-link" onClick={() => navigate('/register')}>
          注册个人账户
        </button>
      </p>

      <div className="auth-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'password'} onClick={() => { setTab('password'); setFormError(''); }}>
          密码登录
        </button>
        <button type="button" role="tab" aria-selected={tab === 'sms'} onClick={() => { setTab('sms'); setFormError(''); }}>
          验证码登录
        </button>
        <button type="button" role="tab" aria-selected={tab === 'employee'} onClick={() => { setTab('employee'); setFormError(''); }}>
          企业员工登录
        </button>
      </div>

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {tab === 'employee' ? (
          <>
            <div className={`auth-field ${orgCode.length === 6 ? 'valid' : ''}`}>
              <div className="auth-field-head">
                <label htmlFor="login-org">企业代码</label>
              </div>
              <div className="auth-input-box">
                <input
                  id="login-org"
                  className="mono"
                  maxLength={6}
                  placeholder="6 位企业代码，如 HXZL01"
                  value={orgCode}
                  onChange={(e) => setOrgCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                />
              </div>
              <div className="auth-msg-slot" />
            </div>

            <div className={`auth-field ${employeeNo.length >= 2 ? 'valid' : ''}`}>
              <div className="auth-field-head">
                <label htmlFor="login-emp">员工工号</label>
              </div>
              <div className="auth-input-box">
                <input
                  id="login-emp"
                  className="mono"
                  placeholder="请输入员工工号"
                  value={employeeNo}
                  onChange={(e) => setEmployeeNo(e.target.value.replace(/[^A-Za-z0-9_-]/g, ''))}
                />
              </div>
              <div className="auth-msg-slot" />
            </div>
          </>
        ) : (
          <div className={`auth-field ${phoneFieldClass}`}>
            <div className="auth-field-head">
              <label>手机号码</label>
            </div>
            <PhoneDialInput
              dialCode={dialCode}
              onDialChange={setDialCode}
              phone={phone}
              onPhoneChange={(v) => {
                setPhone(v);
                setIllegalPhoneNotice(false);
              }}
              onIllegalChar={() => setIllegalPhoneNotice(true)}
            />
            <div className="auth-msg-slot">
              {illegalPhoneNotice ? '仅支持输入数字' : !phoneCheck.ok && phone ? '请输入有效号码' : ''}
            </div>
          </div>
        )}

        {tab === 'sms' ? (
          <div className={`auth-field ${smsCode.length === 6 ? 'valid' : ''}`}>
            <div className="auth-field-head">
              <label htmlFor="login-sms">短信验证码</label>
            </div>
            <div className="auth-input-box">
              <input
                id="login-sms"
                className="mono"
                maxLength={6}
                placeholder="6 位数字验证码"
                value={smsCode}
                onChange={(e) => setSmsCode(e.target.value.replace(/\D/g, ''))}
              />
              <button
                type="button"
                className="btn ghost sm"
                disabled={smsCountdown > 0}
                onClick={sendSms}
              >
                {smsCountdown > 0 ? `${smsCountdown}s 后重发` : '获取验证码'}
              </button>
            </div>
            <div className="auth-msg-slot" />
          </div>
        ) : (
          <div className={`auth-field ${pwdFieldClass}`}>
            <div className="auth-field-head">
              <label htmlFor="login-pwd">登录密码</label>
              {password.length > 0 && password.length < 8 && (
                <span className="auth-field-tag">请输入 8 位及以上字符</span>
              )}
            </div>
            <div className="auth-input-box">
              <input
                id="login-pwd"
                type="password"
                placeholder="请输入登录密码"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <div className="auth-msg-slot">{formError}</div>
          </div>
        )}

        {tab === 'sms' && <div className="auth-msg-slot">{formError}</div>}

        <div className="auth-row-between">
          <label className="auth-check">
            <input type="checkbox" checked={trustDevice} onChange={(e) => setTrustDevice(e.target.checked)} />
            <span>30 天内信任此设备</span>
          </label>
          <button type="button" className="auth-link" onClick={() => navigate('/forgot')}>
            忘记密码
          </button>
        </div>

        <button type="submit" className="btn primary auth-submit" disabled={submitting}>
          {submitting ? '正在验证...' : '登　录'}
        </button>

        <div className="auth-divider">OR</div>

        <div className="auth-secondary-row">
          <button type="button" className="btn" onClick={() => navigate('/org/apply')}>
            申请开通企业账户
          </button>
          <button type="button" className="btn" onClick={() => navigate('/me?tab=expert')}>
            专家认证申请
          </button>
        </div>
      </form>
    </AuthLayout>
  );
}
