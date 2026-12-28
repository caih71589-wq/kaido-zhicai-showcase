import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { evalPasswordStrength, validatePhoneByDial } from '@kaido/shared';
import { AuthLayout } from '@/layouts/AuthLayout';
import { PhoneDialInput } from '@/components/auth/PhoneDialInput';
import { PasswordMeter } from '@/components/PasswordMeter';
import { apiFetch, ApiError, encryptPasswordPayload } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';

export default function ForgotPage() {
  const navigate = useNavigate();
  const { showToast } = useAuth();
  const [dialCode, setDialCode] = useState('+86');
  const [phone, setPhone] = useState('');
  const [smsCode, setSmsCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');

  const phoneCheck = validatePhoneByDial(dialCode, phone, true);
  const pwdEval = evalPasswordStrength(newPassword, { phone });

  const sendSms = async () => {
    if (!phoneCheck.ok) return setError('请输入有效号码');
    const res = await apiFetch<{ devCode?: string }>('/auth/sms', {
      method: 'POST',
      body: JSON.stringify({ dialCode, phone, scene: 'forgot' }),
      skipAuthRefresh: true,
    });
    if (res.devCode) setSmsCode(res.devCode);
    showToast('验证码已发送');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!phoneCheck.ok) return setError('请输入有效号码');
    if (!pwdEval.passed) return setError('请设置 8 位及以上强密码');
    try {
      const enc = await encryptPasswordPayload(newPassword);
      await apiFetch('/auth/forgot', {
        method: 'POST',
        body: JSON.stringify({
          dialCode,
          phone,
          smsCode,
          encryptedNewPassword: enc.encryptedPassword,
          newPassword: enc.password,
          keyId: enc.keyId,
          nonce: enc.nonce,
          timestamp: enc.timestamp,
        }),
        skipAuthRefresh: true,
      });
      showToast('密码已重置，请使用新密码登录');
      navigate('/login');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '重置失败');
    }
  };

  return (
    <AuthLayout lockedWs={null}>
      <div className="auth-head-eyebrow">03 — RESET PASSWORD</div>
      <h1 className="auth-title">找回登录密码</h1>
      <p className="auth-sub">
        重置后其余登录设备将自动下线 ·{' '}
        <button type="button" className="auth-link" onClick={() => navigate('/login')}>
          返回登录
        </button>
      </p>

      <form className="auth-form" onSubmit={handleSubmit}>
        <div className={`auth-field ${!phone ? '' : phoneCheck.ok ? 'valid' : 'invalid'}`}>
          <div className="auth-field-head"><label>手机号码</label></div>
          <PhoneDialInput dialCode={dialCode} onDialChange={setDialCode} phone={phone} onPhoneChange={setPhone} />
        </div>

        <div className="auth-field">
          <div className="auth-field-head"><label>短信验证码</label></div>
          <div className="auth-input-box">
            <input className="mono" maxLength={6} placeholder="6 位验证码" value={smsCode} onChange={(e) => setSmsCode(e.target.value.replace(/\D/g, ''))} />
            <button type="button" className="btn ghost sm" onClick={sendSms}>获取验证码</button>
          </div>
        </div>

        <div className={`auth-field ${!newPassword ? '' : pwdEval.passed ? 'valid' : 'invalid'}`}>
          <div className="auth-field-head"><label>设置新密码</label></div>
          <div className="auth-input-box">
            <input type="password" placeholder="8 位及以上强密码" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          </div>
          <PasswordMeter password={newPassword} phone={phone} />
        </div>

        <div className="auth-msg-slot">{error}</div>
        <button type="submit" className="btn primary auth-submit">确认重置密码</button>
      </form>
    </AuthLayout>
  );
}
