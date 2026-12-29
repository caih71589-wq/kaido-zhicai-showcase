import { describe, expect, it } from 'vitest';
import {
  isValidUSCC,
  evalPasswordStrength,
  validatePhoneByDial,
  validateRealName,
  resolveDialCode,
  hasPerm,
  PERMS,
  canTransitionBidStage,
} from './index.js';

describe('@kaido/shared', () => {
  it('validates GB 32100-2015 USCC check digits accurately', () => {
    expect(isValidUSCC('91320100MA1N8K9253')).toBe(true);
    expect(isValidUSCC('91320100MA1N8K9250')).toBe(false);
    expect(isValidUSCC('INVALID')).toBe(false);
  });

  it('evaluates password complexity and weak patterns', () => {
    expect(evalPasswordStrength('1234567').passed).toBe(false);
    expect(evalPasswordStrength('12345678').passed).toBe(false);
    expect(evalPasswordStrength('Kaido@2026').passed).toBe(true);
    expect(evalPasswordStrength('Kaido@2026!#').score).toBe(4);
  });

  it('validates dial codes and phone numbers', () => {
    expect(resolveDialCode('+', '+86')).toBe('+86');
    expect(resolveDialCode('+852', '+86')).toBe('+852');
    expect(resolveDialCode('+8', '+86')).toBe('+86');
    expect(validatePhoneByDial('+86', '13800000001').ok).toBe(true);
    expect(validatePhoneByDial('+86', '11111111', true).ok).toBe(true);
    expect(validatePhoneByDial('+86', '12345').ok).toBe(false);
    expect(validateRealName('林致远').ok).toBe(true);
    expect(validateRealName('Lin123').ok).toBe(false);
  });

  it('enforces RBAC role-permission isolation', () => {
    expect(hasPerm(['B_ADMIN'], PERMS.BID_APPROVE)).toBe(true);
    expect(hasPerm(['B_ADMIN'], PERMS.COLLUSION_ANALYZE)).toBe(false);
    expect(hasPerm(['A_PM'], PERMS.COLLUSION_ANALYZE)).toBe(true);
    expect(hasPerm(['A_PM'], PERMS.REVIEW_SCORE)).toBe(false);
    expect(hasPerm(['E_LEADER'], PERMS.REVIEW_SUMMARIZE)).toBe(true);
    expect(hasPerm(['E_EXPERT'], PERMS.REVIEW_SUMMARIZE)).toBe(false);
    expect(hasPerm(['AUD_ADMIN'], PERMS.OPS_AUDIT_GLOBAL)).toBe(true);
    expect(hasPerm(['AUD_ADMIN'], PERMS.OPS_ORG_APPROVE)).toBe(false);
  });

  it('enforces valid bid stage transitions without skipping steps', () => {
    expect(canTransitionBidStage('evaluating', 'writing')).toBe(true);
    expect(canTransitionBidStage('writing', 'compliance')).toBe(true);
    expect(canTransitionBidStage('compliance', 'opening')).toBe(true);
    expect(canTransitionBidStage('opening', 'archived')).toBe(true);
    expect(canTransitionBidStage('evaluating', 'archived')).toBe(false);
    expect(canTransitionBidStage('evaluating', 'opening')).toBe(false);
    expect(canTransitionBidStage('archived', 'writing')).toBe(false);
  });
});
