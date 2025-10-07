import request from 'supertest';
import { app, db } from '../index';
import Database from 'better-sqlite3';

describe('Issuance Service API', () => {
  let testDb: Database.Database;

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

    (app as any).locals.db = testDb;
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
    expect(res.body).toHaveProperty('service', 'issuance-service');
  });

  it('should issue a new credential', async () => {
    const newCredential = {
      id: 'CRED-TEST-001',
      holderName: 'Test User',
      credentialType: 'Test Credential',
      issuedDate: '2025-01-01',
    };

    const res = await request(app)
      .post('/api/issue')
      .send(newCredential)
      .set('Accept', 'application/json');

    expect(res.statusCode).toEqual(201);
    expect(res.body).toHaveProperty('success', true);
    expect(res.body).toHaveProperty('message');
    expect(res.body.credential).toMatchObject({
      id: newCredential.id,
      holderName: newCredential.holderName,
      credentialType: newCredential.credentialType,
      issuedDate: newCredential.issuedDate,
    });

    const dbRes = testDb.prepare('SELECT * FROM credentials WHERE id = ?').get(newCredential.id);
    expect(dbRes).toBeDefined();
    expect(dbRes).toHaveProperty('id', newCredential.id);
  });

  it('should return already issued for duplicate credential', async () => {
    const newCredential = {
      id: 'CRED-TEST-002',
      holderName: 'Test User 2',
      credentialType: 'Test Credential 2',
      issuedDate: '2025-02-02',
    };

    await request(app).post('/api/issue').send(newCredential);

    const res = await request(app)
      .post('/api/issue')
      .send(newCredential)
      .set('Accept', 'application/json');

    expect(res.statusCode).toEqual(200);
    expect(res.body).toHaveProperty('success', false);
    expect(res.body).toHaveProperty('alreadyIssued', true);
    expect(res.body).toHaveProperty('message', `Credential with ID ${newCredential.id} has already been issued`);
  });

  it('should return validation errors for missing fields', async () => {
    const invalidCredential = {
      id: 'CRED-TEST-003',
      holderName: 'Test User 3',
      issuedDate: '2025-03-03',
    };

    const res = await request(app)
      .post('/api/issue')
      .send(invalidCredential)
      .set('Accept', 'application/json');

    expect(res.statusCode).toEqual(400);
    expect(res.body).toHaveProperty('success', false);
    expect(res.body).toHaveProperty('errors');
    expect(res.body.errors[0]).toHaveProperty('msg', 'Credential type is required');
  });

  it('should return all issued credentials', async () => {
    const credential1 = {
      id: 'CRED-TEST-004',
      holderName: 'User 4',
      credentialType: 'Type 4',
      issuedDate: '2025-04-04',
    };
    const credential2 = {
      id: 'CRED-TEST-005',
      holderName: 'User 5',
      credentialType: 'Type 5',
      issuedDate: '2025-05-05',
    };

    await request(app).post('/api/issue').send(credential1);
    await request(app).post('/api/issue').send(credential2);

    const res = await request(app).get('/api/credentials');

    expect(res.statusCode).toEqual(200);
    expect(res.body).toHaveProperty('success', true);
    expect(res.body).toHaveProperty('count', 2);
    expect(res.body.credentials).toHaveLength(2);
    expect(res.body.credentials[0]).toHaveProperty('id', credential1.id);
    expect(res.body.credentials[1]).toHaveProperty('id', credential2.id);
  });
});