export const ERROR_CODES = {
  VALIDATION_FAILED: { http: 400, defaultMessage: '输入参数校验失败' },
  AUTH_REQUIRED: { http: 401, defaultMessage: '请先登录系统' },
  AUTH_INVALID_CREDENTIALS: { http: 401, defaultMessage: '账号或密码错误' },
  AUTH_TOKEN_EXPIRED: { http: 401, defaultMessage: '访问令牌已过期' },
  AUTH_PERM_CHANGED: { http: 401, defaultMessage: '您的权限已变更，请重新登录' },
  AUTH_2FA_REQUIRED: { http: 401, defaultMessage: '请完成二次验证' },
  REPLAY_DETECTED: { http: 401, defaultMessage: '安全凭证已失效或重复提交，请重试' },
  FORBIDDEN: { http: 403, defaultMessage: '无权查阅' },
  WS_MISMATCH: { http: 403, defaultMessage: '当前空间无此功能，请切换空间' },
  REVIEW_WINDOW_CLOSED: { http: 403, defaultMessage: '评审时间窗未开放或已结束' },
  PLEDGE_REQUIRED: { http: 403, defaultMessage: '请先签署回避声明与保密承诺' },
  NOT_FOUND: { http: 404, defaultMessage: '目标资源不存在' },
  CONFLICT_PHONE_EXISTS: { http: 409, defaultMessage: '该手机号已注册，请直接登录' },
  CONFLICT_EXPERT_INTEREST: { http: 409, defaultMessage: '该专家与投标人存在关联，应当回避' },
  CONFLICT_USCC_EXISTS: { http: 409, defaultMessage: '该统一社会信用代码已开通企业账户' },
  INVALID_STAGE_TRANSITION: { http: 409, defaultMessage: '不允许跳过前置流程变更阶段' },
  ACCOUNT_LOCKED: { http: 423, defaultMessage: '账户已临时锁定，请 15 分钟后再试' },
  TIMELOCK_NOT_REACHED: { http: 423, defaultMessage: '未到开标时间，封标内容不可解密' },
  RATE_LIMITED: { http: 429, defaultMessage: '操作过于频繁，请稍后再试' },
  AI_UPSTREAM_ERROR: { http: 502, defaultMessage: 'AI 服务暂时不可用，已切换离线示例结果' },
} as const;

export type ErrorCode = keyof typeof ERROR_CODES;

export interface ApiErrorBody {
  code: ErrorCode;
  message: string;
  requestId: string;
  details?: Record<string, unknown>;
}
