import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isValidUSCC, type OrgType, type WorkspaceType } from '@kaido/shared';
import { AuthLayout } from '@/layouts/AuthLayout';
import { apiFetch, ApiError } from '@/api/client';
import { homePathForWorkspace, useAuth } from '@/auth/AuthContext';

export default function OrgApplyPage() {
  const navigate = useNavigate();
  const { user, refreshMe, switchWorkspace, showToast } = useAuth();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [orgType, setOrgType] = useState<OrgType>('BIDDER');
  const [name, setName] = useState('');
  const [uscc, setUscc] = useState('');
  const [legalRep, setLegalRep] = useState('');
  const [address, setAddress] = useState('');
  const [authLetter, setAuthLetter] = useState('管理员授权委托书（已盖公章）.pdf');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const lockedWs: WorkspaceType = orgType === 'BIDDER' ? 'bidder' : 'agency';
  const sideTheme = orgType === 'BIDDER' ? 'bidder' : orgType === 'AGENCY' ? 'agency' : 'tenderer';
  const usccValid = isValidUSCC(uscc);

  const handleUploadOcr = async () => {
    setError('');
    if (!user) {
      // 未登录时直接本地预填 OCR 识别结果，提交步骤引导先登录
      setName(orgType === 'BIDDER' ? '江苏云盾智能科技有限公司' : '华东智衡招标代理有限公司');
      setUscc('91320100MA2K7P810G');
      setLegalRep('林致远');
      setAddress('江苏省南京市建邺区江东中路 319 号 18 层');
      showToast('营业执照已上传并完成识别回填');
      return;
    }
    try {
      const res = await apiFetch<{
        fields: { name: string; uscc: string; legalRep: string; address: string };
      }>('/orgs/ocr-license', {
        method: 'POST',
        body: JSON.stringify({ fileName: orgType === 'BIDDER' ? '营业执照.png' : '代理营业执照.png' }),
      });
      setName(res.fields.name);
      setUscc(res.fields.uscc);
      setLegalRep(res.fields.legalRep);
      setAddress(res.fields.address);
      showToast('营业执照识别成功，请核对信息');
    } catch (err) {
      setError(err instanceof Error ? err.message : '识别失败');
    }
  };

  const handleSubmit = async () => {
    setError('');
    if (!user) {
      showToast('请先登录个人账户后再提交企业开通申请');
      navigate('/login?redirect=/org/apply');
      return;
    }
    if (!usccValid) return setError('统一社会信用代码校验位不正确');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ org: { id: string; code: string; name: string; status: string } }>(
        '/orgs/apply',
        {
          method: 'POST',
          body: JSON.stringify({
            type: orgType,
            name,
            uscc,
            legalRep,
            address,
            authLetterFileName: authLetter,
          }),
        }
      );
      await refreshMe();
      if (res.org.status === 'ACTIVE') {
        await switchWorkspace(lockedWs, res.org.id);
        showToast(`企业「${res.org.name}」已开通，企业代码 ${res.org.code}`);
        navigate(homePathForWorkspace(lockedWs), { replace: true });
      } else {
        showToast('已提交平台审核');
        navigate('/me');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '提交失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout lockedWs={lockedWs} sideTheme={sideTheme}>
      <div className="auth-head-eyebrow">0{step} — 04 · ENTERPRISE ONBOARDING</div>
      <h1 className="auth-title">申请开通企业账户</h1>
      <p className="auth-sub">
        <button type="button" className="auth-link" onClick={() => navigate('/login')}>
          返回登录
        </button>
      </p>

      <div className="auth-form">
        {step === 1 && (
          <>
            <div className="type-card-list">
              {(
                [
                  { type: 'BIDDER', title: '投标企业 / 供应商' },
                  { type: 'AGENCY', title: '招标代理机构' },
                  { type: 'TENDERER', title: '招标人 / 采购单位' },
                ] as const
              ).map((item) => (
                <button
                  key={item.type}
                  type="button"
                  className={`type-card ${orgType === item.type ? 'selected' : ''}`}
                  onClick={() => setOrgType(item.type)}
                >
                  <div className="type-card-title">{item.title}</div>
                </button>
              ))}
            </div>
            <button type="button" className="btn primary auth-submit" onClick={() => setStep(2)}>
              下一步 · 上传营业执照
            </button>
          </>
        )}

        {step === 2 && (
          <>
            <div className="panel row-actions" style={{ justifyContent: 'space-between' }}>
              <div>
                <strong>上传营业执照</strong>
              </div>
              <button type="button" className="btn sm" onClick={handleUploadOcr}>
                上传
              </button>
            </div>

            <div className={`auth-field ${name.length >= 2 ? 'valid' : ''}`}>
              <div className="auth-field-head"><label>企业名称</label></div>
              <div className="auth-input-box">
                <input value={name} placeholder="请输入企业全称" onChange={(e) => setName(e.target.value)} />
              </div>
            </div>

            <div className={`auth-field ${!uscc ? '' : usccValid ? 'valid' : 'invalid'}`}>
              <div className="auth-field-head"><label>统一社会信用代码</label></div>
              <div className="auth-input-box">
                <input
                  className="mono"
                  maxLength={18}
                  placeholder="18 位统一社会信用代码"
                  value={uscc}
                  onChange={(e) => setUscc(e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ''))}
                />
              </div>
              <div className="auth-msg-slot">{uscc && !usccValid ? '统一社会信用代码校验位不正确' : ''}</div>
            </div>

            <div className="grid-2">
              <div className={`auth-field ${legalRep.length >= 2 ? 'valid' : ''}`}>
                <div className="auth-field-head"><label>法定代表人</label></div>
                <div className="auth-input-box">
                  <input value={legalRep} placeholder="法定代表人姓名" onChange={(e) => setLegalRep(e.target.value)} />
                </div>
              </div>
              <div className={`auth-field ${address.length >= 4 ? 'valid' : ''}`}>
                <div className="auth-field-head"><label>注册住所</label></div>
                <div className="auth-input-box">
                  <input value={address} placeholder="企业注册地址" onChange={(e) => setAddress(e.target.value)} />
                </div>
              </div>
            </div>

            <div className="auth-secondary-row">
              <button type="button" className="btn" onClick={() => setStep(1)}>上一步</button>
              <button
                type="button"
                className="btn primary"
                disabled={!name || !usccValid || !legalRep || !address}
                onClick={() => setStep(3)}
              >
                下一步
              </button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div className="panel stack-sm">
              <strong>管理员授权书</strong>
              <p>请下载《企业管理员授权委托书》模板，加盖企业公章后上传。申请人开通后将成为企业首位管理员。</p>
              <div className="row-actions">
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => showToast('已下载《KaiDo 企业管理员授权书模板.pdf》')}
                >
                  下载模板
                </button>
                <label className="btn sm">
                  上传盖章件
                  <input
                    type="file"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) setAuthLetter(f.name);
                    }}
                  />
                </label>
                <span className="mono">{authLetter}</span>
              </div>
            </div>
            <div className="auth-secondary-row">
              <button type="button" className="btn" onClick={() => setStep(2)}>上一步</button>
              <button type="button" className="btn primary" onClick={() => setStep(4)}>下一步 · 核对提交</button>
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <div className="panel stack-sm">
              <div><span className="eyebrow">主体类型</span> · {orgType === 'BIDDER' ? '投标企业 / 供应商' : orgType === 'AGENCY' ? '招标代理机构' : '招标人'}</div>
              <div><span className="eyebrow">企业全称</span> · {name}</div>
              <div><span className="eyebrow">信用代码</span> · <span className="mono">{uscc}</span></div>
              <div><span className="eyebrow">法定代表人</span> · {legalRep}</div>
              <div><span className="eyebrow">授权文件</span> · {authLetter}</div>
            </div>
            <div className="auth-msg-slot">{error}</div>
            <div className="auth-secondary-row">
              <button type="button" className="btn" onClick={() => setStep(3)}>上一步</button>
              <button type="button" className="btn primary" disabled={submitting} onClick={handleSubmit}>
                {submitting ? '提交中...' : '确认提交审核'}
              </button>
            </div>
          </>
        )}
      </div>
    </AuthLayout>
  );
}
