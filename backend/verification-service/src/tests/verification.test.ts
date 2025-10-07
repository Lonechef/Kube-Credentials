import request from 'supertest';
import { createApp } from '../index';
import Database from 'better-sqlite3';
import { Express } from 'express';

describe('Verification Service API', () => {
  let testDb: Database.Database;
  let app: Express;

  beforeAll(() => {
    testDb = new Database(':memory:');
    testDb.exec(`
      CREATE TABLE IF NOT EXISTS credentials (
        id TEXT PRIMARY KEY,
        holder_name TEXT NOT NULL,
        credential_type TEXT NOT NULL,
        issued_date TEXT NOT NULL,
        worker_id TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    app = createApp(testDb);
  });

  afterEach(() => {
    testDb.exec('DELETE FROM credentials');
  });

  afterAll(() => {
    testDb.close();
  });

  it('should return a healthy status', async () => {
    const res = await request(app).get('/health');
    expect(res.statusCode).toEqual(200);
    expect(res.body).toHaveProperty('status', 'healthy');
    expect(res.body).toHaveProperty('service', 'verification-service');
  });

  it('should verify an existing credential', async () => {
    const credential = {
      id: 'CRED-VERIFY-001',
      holder_name: 'Verify User',
      credential_type: 'Verify Type',
      issued_date: '2025-01-01',
      worker_id: 'test-worker',
      created_at: new Date().toISOString(),
    };
    testDb.prepare(
      'INSERT INTO credentials (id, holder_name, credential_type, issued_date, worker_id, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(credential.id, credential.holder_name, credential.credential_type, credential.issued_date, credential.worker_id, credential.created_at);

    const res = await request(app)
      .post('/api/verify')
      .send({ id: credential.id })
      .set('Accept', 'application/json');

    expect(res.statusCode).toEqual(200);
    expect(res.body).toHaveProperty('success', true);
    expect(res.body).toHaveProperty('verified', true);
    expect(res.body.credential).toMatchObject({
      id: credential.id,
      holderName: credential.holder_name,
      credentialType: credential.credential_type,
      issuedDate: credential.issued_date,
    });
  });

  it('should return not found for a non-existent credential', async () => {
    const res = await request(app)
      .post('/api/verify')
      .send({ id: 'NON-EXISTENT-ID' })
      .set('Accept', 'application/json');

    expect(res.statusCode).toEqual(404);
    expect(res.body).toHaveProperty('success', false);
    expect(res.body).toHaveProperty('verified', false);
    expect(res.body).toHaveProperty('message', 'Credential with ID NON-EXISTENT-ID not found or has not been issued');
  });

  it('should return validation errors for missing ID', async () => {
    const res = await request(app)
      .post('/api/verify')
      .send({})
      .set('Accept', 'application/json');

    expect(res.statusCode).toEqual(400);
    expect(res.body).toHaveProperty('success', false);
    expect(res.body).toHaveProperty('errors');
    expect(res.body.errors[0]).toHaveProperty('msg', 'Invalid value');
  });

  it('should verify a batch of existing credentials', async () => {
    const credential1 = {
      id: 'CRED-BATCH-001',
      holder_name: 'Batch User 1',
      credential_type: 'Batch Type 1',
      issued_date: '2025-01-01',
      worker_id: 'test-worker',
      created_at: new Date().toISOString(),
    };
    const credential2 = {
      id: 'CRED-BATCH-002',
      holder_name: 'Batch User 2',
      credential_type: 'Batch Type 2',
      issued_date: '2025-01-02',
      worker_id: 'test-worker',
      created_at: new Date().toISOString(),
    };

    testDb.prepare(
      'INSERT INTO credentials (id, holder_name, credential_type, issued_date, worker_id, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(credential1.id, credential1.holder_name, credential1.credential_type, credential1.issued_date, credential1.worker_id, credential1.created_at);
    testDb.prepare(
      'INSERT INTO credentials (id, holder_name, credential_type, issued_date, worker_id, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(credential2.id, credential2.holder_name, credential2.credential_type, credential2.issued_date, credential2.worker_id, credential2.created_at);

    const res = await request(app)
      .post('/api/verify/batch')
      .send({ ids: [credential1.id, credential2.id, 'NON-EXISTENT-BATCH-ID'] })
      .set('Accept', 'application/json');

    expect(res.statusCode).toEqual(200);
    expect(res.body).toHaveProperty('success', true);
    expect(res.body).toHaveProperty('found', 2);
    expect(res.body).toHaveProperty('total', 3);
    expect(res.body.credentials).toHaveLength(2);
    expect(res.body.credentials[0]).toHaveProperty('id', credential1.id);
    expect(res.body.credentials[1]).toHaveProperty('id', credential2.id);
  });

  it('should return error for empty batch IDs', async () => {
    const res = await request(app)
      .post('/api/verify/batch')
      .send({ ids: [] })
      .set('Accept', 'application/json');

    expect(res.statusCode).toEqual(400);
    expect(res.body).toHaveProperty('success', false);
    expect(res.body).toHaveProperty('message', 'Array of credential IDs required');
  });
});