import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AuthLayout } from '@/layouts/AuthLayout';
import { OtpInput } from '@/components/OtpInput';
import { apiFetch, ApiError } from '@/api/client';
import { homePathForWorkspace, useAuth } from '@/auth/AuthContext';

export default function TwoFactorPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { setSessionData } = useAuth();
  const [code, setCode] = useState('');
  const [trustDevice, setTrustDevice] = useState(true);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch<any>('/auth/2fa/verify', {
        method: 'POST',
        body: JSON.stringify({ ticket: params.get('ticket'), code, trustDevice }),
        skipAuthRefresh: true,
      });
      setSessionData(res);
      navigate(
        res.activeWorkspace
          ? homePathForWorkspace(res.activeWorkspace.ws)
          : res.workspaces?.length >= 2
            ? '/select-workspace'
            : '/me',
        { replace: true }
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '验证失败');
    }
  };

  return (
    <AuthLayout lockedWs={null}>
      <div className="auth-head-eyebrow">04 — TWO-FACTOR AUTH</div>
      <h1 className="auth-title">输入二次验证码</h1>
      <p className="auth-sub">请输入验证器 App 生成的 6 位动态码或一次性恢复码</p>

      <form className="auth-form" onSubmit={handleSubmit}>
        <OtpInput value={code} onChange={setCode} error={Boolean(error)} />
        <label className="auth-check">
          <input type="checkbox" checked={trustDevice} onChange={(e) => setTrustDevice(e.target.checked)} />
          <span>30 天内信任此设备</span>
        </label>
        <div className="auth-msg-slot">{error}</div>
        <button type="submit" className="btn primary auth-submit" disabled={code.length < 6}>
          验证并进入
        </button>
      </form>
    </AuthLayout>
  );
}
