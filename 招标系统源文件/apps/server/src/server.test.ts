import crypto from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import { decryptField, encryptField, generateDek, unwrapDek, wrapDek } from './crypto/envelope.js';
import { decryptTimeLock, encryptTimeLock, TimelockError } from './crypto/timelock.js';
import { maskSensitiveText, unmaskSensitiveText } from './modules/ai/masking.js';
import { serializeProject } from './lib/serialize.js';
import { store } from './db/store.js';

describe('@kaido/server security & tri-party integration', () => {
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    store.resetSeed();
    app = await buildApp();
  });

  it('performs AES-256-GCM & SM4-GCM envelope roundtrips', () => {
    const dek = generateDek();
    const wrapped = wrapDek(dek);
    const unwrapped = unwrapDek(wrapped);
    expect(unwrapped.equals(dek)).toBe(true);

    const aes = encryptField('4688.00万元', dek, 'aes-256-gcm');
    expect(aes.startsWith('v1:aes-256-gcm:')).toBe(true);
    expect(decryptField(aes, dek)).toBe('4688.00万元');

    const sm4 = encryptField('国密敏感标底', dek, 'sm4-gcm');
    expect(sm4.startsWith('v1:sm4-gcm:')).toBe(true);
    expect(decryptField(sm4, dek)).toBe('国密敏感标底');
  });

  it('enforces HKDF time-lock 423 before opening and decrypts after', () => {
    const future = new Date(Date.now() + 3600_000);
    const ct = encryptTimeLock('4688万', 'prj_001', future);
    expect(() => decryptTimeLock(ct, 'prj_001', future, new Date())).toThrow(TimelockError);
    const after = new Date(future.getTime() + 1000);
    expect(decryptTimeLock(ct, 'prj_001', future, after)).toBe('4688万');
  });

  it('masks 6 sensitive categories and losslessly unmasks', () => {
    const text =
      '华信智联科技有限公司（91320100MA1N8K9253）联系人 13800000001 报价 4688万元，身份证 320106199001011234';
    const res = maskSensitiveText(text, { orgNames: ['华信智联科技有限公司'] });
    expect(res.maskedCount).toBeGreaterThanOrEqual(4);
    expect(res.maskedText).not.toContain('13800000001');
    expect(res.maskedText).not.toContain('4688万元');
    expect(unmaskSensitiveText(res.maskedText, res.mapping)).toBe(text);
  });

  it('detects SM3 audit chain tampering accurately', () => {
    expect(store.verifyAuditChain('org_hxzl').ok).toBe(true);
    const logs = store.listAudits({ orgId: 'org_hxzl', limit: 1 });
    const targetId = logs[0].id;
    store.getDatabase().prepare('UPDATE audit_logs SET detail_json = ? WHERE id = ?').run('{"tampered":true}', targetId);
    const broken = store.verifyAuditChain('org_hxzl');
    expect(broken.ok).toBe(false);
    expect(broken.brokenId).toBe(targetId);
    store.resetSeed();
    expect(store.verifyAuditChain('org_hxzl').ok).toBe(true);
  });

  it('enforces RSA-OAEP encrypted login, anti-replay, tri-party isolation, conflict 409 and anti-anchoring', async () => {
    // 1. Fetch public key + nonce and RSA-OAEP encrypt test bidder password
    const keyRes = await app.inject({ method: 'GET', url: '/api/v1/auth/crypto-key' });
    expect(keyRes.statusCode).toBe(200);
    const keyData = keyRes.json();
    const encPwd = crypto
      .publicEncrypt(
        {
          key: keyData.publicKeyPem,
          padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
          oaepHash: 'sha256',
        },
        Buffer.from(JSON.stringify({ password: '123456abc', nonce: keyData.nonce }))
      )
      .toString('base64');

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: {
        type: 'password',
        dialCode: '+86',
        phone: '11111111',
        encryptedPassword: encPwd,
        keyId: keyData.keyId,
        nonce: keyData.nonce,
        timestamp: keyData.serverTime,
      },
    });
    expect(loginRes.statusCode).toBe(200);
    const bidderToken = loginRes.json().accessToken;
    expect(loginRes.json().activeWorkspace.ws).toBe('bidder');

    // Replay same nonce must fail with 401 REPLAY_DETECTED
    const replayRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: {
        type: 'password',
        dialCode: '+86',
        phone: '11111111',
        encryptedPassword: encPwd,
        keyId: keyData.keyId,
        nonce: keyData.nonce,
        timestamp: keyData.serverTime,
      },
    });
    expect(replayRes.statusCode).toBe(401);
    expect(replayRes.json().code).toBe('REPLAY_DETECTED');

    // Bidder accessing Agency collusion endpoint must get 403 WS_MISMATCH
    const crossRes = await app.inject({
      method: 'GET',
      url: '/api/v1/a/collusion/prj_001',
      headers: { authorization: `Bearer ${bidderToken}` },
    });
    expect(crossRes.statusCode).toBe(403);

    // Invalid bid stage jump must be rejected with 409 INVALID_STAGE_TRANSITION
    const invalidStageRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/b/projects/bid_001/stage',
      headers: { authorization: `Bearer ${bidderToken}` },
      payload: { stage: 'archived' },
    });
    expect(invalidStageRes.statusCode).toBe(409);
    expect(invalidStageRes.json().code).toBe('INVALID_STAGE_TRANSITION');

    // Bidder time-lock decrypt before openingAt must get 423 TIMELOCK_NOT_REACHED
    const tlRes = await app.inject({
      method: 'POST',
      url: '/api/v1/b/bids/bid_001/decrypt-preview',
      headers: { authorization: `Bearer ${bidderToken}` },
    });
    expect(tlRes.statusCode).toBe(423);
    expect(tlRes.json().code).toBe('TIMELOCK_NOT_REACHED');

    // Agency assigning conflicted expert (member of bidder org) must get 409
    const agencyLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { type: 'password', dialCode: '+86', phone: '22222222', password: '123456abc' },
    });
    const agencyToken = agencyLogin.json().accessToken;
    const conflictRes = await app.inject({
      method: 'POST',
      url: '/api/v1/a/experts/prj_001/assign',
      headers: { authorization: `Bearer ${agencyToken}` },
      payload: { expertUserId: 'u_expert_conflict' },
    });
    expect(conflictRes.statusCode).toBe(409);
    expect(conflictRes.json().code).toBe('CONFLICT_EXPERT_INTEREST');

    // Expert anti-anchoring: pledge required -> sign -> aiRef hidden before score -> revealed after score
    const expLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { type: 'password', dialCode: '+86', phone: '33333333', password: '123456abc' },
    });
    const expToken = expLogin.json().accessToken;

    const noPledge = await app.inject({
      method: 'GET',
      url: '/api/v1/e/tasks/rev_test_001?mode=review',
      headers: { authorization: `Bearer ${expToken}` },
    });
    expect(noPledge.statusCode).toBe(403);
    expect(noPledge.json().code).toBe('PLEDGE_REQUIRED');

    await app.inject({
      method: 'POST',
      url: '/api/v1/e/tasks/rev_test_001/pledge',
      headers: { authorization: `Bearer ${expToken}` },
      payload: {
        confirmedBidders: ['B1', 'B2', 'B3'],
        confidentialityAccepted: true,
        signatureDataUrl: 'data:image/png;base64,' + 'A'.repeat(60),
      },
    });

    const beforeScore = await app.inject({
      method: 'GET',
      url: '/api/v1/e/tasks/rev_test_001?mode=review',
      headers: { authorization: `Bearer ${expToken}` },
    });
    expect(beforeScore.statusCode).toBe(200);
    expect(beforeScore.json().criteria[0].revealedAiRef).toEqual({});
    // Blind review payload must not leak bidder realName after pledge is signed
    for (const bidder of beforeScore.json().bidders) {
      expect(bidder.realName).toBeUndefined();
      expect(bidder.label).toContain('暗标');
    }

    const scoreRes = await app.inject({
      method: 'PUT',
      url: '/api/v1/e/tasks/rev_test_001/scores',
      headers: { authorization: `Bearer ${expToken}` },
      payload: { bidderKey: 'B1', criterionId: 'crit_arch', score: 16 },
    });
    expect(scoreRes.statusCode).toBe(200);
    expect(scoreRes.json().aiRef.score).toBe(16.5);

    // Serializer strips expert names & collusion from bidder
    const serialized = serializeProject(
      {
        id: 'p1',
        code: 'C1',
        title: 'T1',
        tendererName: 'Tenderer',
        budgetWan: 100,
        ceilingWan: 95,
        openingAt: new Date(Date.now() + 999999).toISOString(),
        stage: 'PUBLISHED',
        bidders: [{ id: 'b1', name: 'Other', orgId: 'other', quoteWan: 90, metadata: { ip: '1.1.1.1' } }],
        experts: [{ userId: 'e1', name: 'Secret Expert', workUnit: 'Unit', isLeader: true }],
        collusionFindings: [{ id: 'cf' }],
      },
      { userId: 'u1', sessionId: 's1', ws: 'bidder', orgId: 'org_hxzl', roles: ['B_ADMIN'], permVersion: 1, isQaActor: false }
    );
    expect(serialized.experts).toBeUndefined();
    expect(serialized.collusionFindings).toBeUndefined();
    expect(serialized.ceilingWan).toBeUndefined();
  });
});
