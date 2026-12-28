import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { evalPasswordStrength, validatePhoneByDial, validateRealName } from '@kaido/shared';
import { AuthLayout } from '@/layouts/AuthLayout';
import { PhoneDialInput } from '@/components/auth/PhoneDialInput';
import { PasswordMeter } from '@/components/PasswordMeter';
import { apiFetch, ApiError, encryptPasswordPayload } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';

export default function RegisterPage() {
  const navigate = useNavigate();
  const { setSessionData, showToast } = useAuth();

  const [dialCode, setDialCode] = useState('+86');
  const [phone, setPhone] = useState('');
  const [illegalPhone, setIllegalPhone] = useState(false);
  const [smsCode, setSmsCode] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [agreed, setAgreed] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = window.setTimeout(() => setCountdown((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [countdown]);

  const phoneCheck = validatePhoneByDial(dialCode, phone, false);
  const nameCheck = validateRealName(name);
  const pwdEval = evalPasswordStrength(password, { phone });
  const confirmOk = confirmPwd.length > 0 && confirmPwd === password;

  const sendSms = async () => {
    if (!phoneCheck.ok) {
      setError('请输入有效号码');
      return;
    }
    try {
      const res = await apiFetch<{ devCode?: string }>('/auth/sms', {
        method: 'POST',
        body: JSON.stringify({ dialCode, phone, scene: 'register' }),
        skipAuthRefresh: true,
      });
      setCountdown(60);
      if (res.devCode) {
        setSmsCode(res.devCode);
        showToast(`验证码已发送（演示回填：${res.devCode}）`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '发送失败');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!phoneCheck.ok) return setError('请输入有效号码');
    if (smsCode.length !== 6) return setError('请输入 6 位短信验证码');
    if (!nameCheck.ok) return setError('仅中文或英文姓名');
    if (!pwdEval.passed) return setError('请设置满足安全要求的 8 位及以上密码');
    if (!confirmOk) return setError('两次输入的密码不一致');
    if (!agreed) return setError('请阅读并同意《用户服务协议》与《隐私政策》');

    setSubmitting(true);
    try {
      const enc = await encryptPasswordPayload(password);
      const res = await apiFetch<{
        accessToken: string;
        csrfToken: string;
        user: any;
        workspaces: any[];
        activeWorkspace: any;
      }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ dialCode, phone, smsCode, name: name.trim(), ...enc }),
        skipAuthRefresh: true,
      });
      setSessionData(res);
      showToast('注册成功，请完善身份或申请开通企业');
      navigate('/me', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '注册失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout lockedWs={null}>
      <div className="auth-head-eyebrow">02 — REGISTER</div>
      <h1 className="auth-title">注册个人账户</h1>
      <p className="auth-sub">
        已有账户？{' '}
        <button type="button" className="auth-link" onClick={() => navigate('/login')}>
          返回登录
        </button>
      </p>

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <div className={`auth-field ${!phone ? '' : phoneCheck.ok ? 'valid' : 'invalid'}`}>
          <div className="auth-field-head">
            <label>手机号码</label>
          </div>
          <PhoneDialInput
            dialCode={dialCode}
            onDialChange={setDialCode}
            phone={phone}
            onPhoneChange={(v) => {
              setPhone(v);
              setIllegalPhone(false);
            }}
            onIllegalChar={() => setIllegalPhone(true)}
          />
          <div className="auth-msg-slot">
            {illegalPhone ? '仅支持输入数字' : !phoneCheck.ok && phone ? '请输入有效号码' : ''}
          </div>
        </div>

        <div className="grid-2">
          <div className={`auth-field ${smsCode.length === 6 ? 'valid' : ''}`}>
            <div className="auth-field-head">
              <label htmlFor="reg-sms">短信验证码</label>
            </div>
            <div className="auth-input-box">
              <input
                id="reg-sms"
                className="mono"
                maxLength={6}
                placeholder="6 位验证码"
                value={smsCode}
                onChange={(e) => setSmsCode(e.target.value.replace(/\D/g, ''))}
              />
              <button type="button" className="btn ghost sm" disabled={countdown > 0} onClick={sendSms}>
                {countdown > 0 ? `${countdown}s` : '获取'}
              </button>
            </div>
          </div>

          <div className={`auth-field ${!name ? '' : nameCheck.ok ? 'valid' : 'invalid'}`}>
            <div className="auth-field-head">
              <label htmlFor="reg-name">真实姓名</label>
            </div>
            <div className="auth-input-box">
              <input
                id="reg-name"
                placeholder="仅中文或英文姓名"
                value={name}
                onChange={(e) => setName(e.target.value.replace(/[^\u4e00-\u9fa5·A-Za-z ]/g, ''))}
              />
            </div>
          </div>
        </div>

        <div className={`auth-field ${!password ? '' : pwdEval.passed ? 'valid' : 'invalid'}`}>
          <div className="auth-field-head">
            <label htmlFor="reg-pwd">设置密码</label>
            {password && !pwdEval.passed && <span className="auth-field-tag">{pwdEval.label}</span>}
          </div>
          <div className="auth-input-box">
            <input
              id="reg-pwd"
              type="password"
              placeholder="8 位及以上，含大小写字母/数字/符号三类"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <PasswordMeter password={password} phone={phone} />
        </div>

        <div className={`auth-field ${!confirmPwd ? '' : confirmOk ? 'valid' : 'invalid'}`}>
          <div className="auth-field-head">
            <label htmlFor="reg-pwd2">确认密码</label>
          </div>
          <div className="auth-input-box">
            <input
              id="reg-pwd2"
              type="password"
              placeholder="请再次输入密码"
              value={confirmPwd}
              onChange={(e) => setConfirmPwd(e.target.value)}
            />
          </div>
          <div className="auth-msg-slot">{error || (confirmPwd && !confirmOk ? '两次输入的密码不一致' : '')}</div>
        </div>

        <label className="auth-check">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span>已阅读并同意《用户服务协议》与《隐私政策》</span>
        </label>

        <button type="submit" className="btn primary auth-submit" disabled={submitting}>
          {submitting ? '正在创建账户...' : '完成注册'}
        </button>
      </form>
    </AuthLayout>
  );
}
