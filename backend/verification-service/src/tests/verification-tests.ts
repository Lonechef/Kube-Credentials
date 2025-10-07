/// <reference types="jest" />
import request from 'supertest';
import { createApp } from '../index';
import Database from 'better-sqlite3';

const db = new Database(':memory:');
db.exec(`
  CREATE TABLE IF NOT EXISTS credentials (
    id TEXT PRIMARY KEY,
    holder_name TEXT NOT NULL,
    credential_type TEXT NOT NULL,
    issued_date TEXT NOT NULL,
    worker_id TEXT NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

const app = createApp(db);

describe('Verification Service', () => {
  afterAll(() => {
    db.close();
  });

  beforeEach(() => {
    db.exec('DELETE FROM credentials');
    const stmt = db.prepare(`
      INSERT INTO credentials (id, holder_name, credential_type, issued_date, worker_id)
      VALUES (?, ?, ?, ?, ?)
    `);
    stmt.run('CRED-TEST-001', 'John Doe', 'Driver License', '2025-10-07', 'worker-1');
    stmt.run('CRED-TEST-002', 'Jane Smith', 'Passport', '2025-10-08', 'worker-2');
  });

  describe('GET /health', () => {
    it('should return health status', async () => {
      const response = await request(app).get('/health');
      expect(response.status).toBe(200);
      expect(response.body.status).toBe('healthy');
    });
  });

  describe('POST /api/verify', () => {
    it('should verify an existing credential', async () => {
      const response = await request(app)
        .post('/api/verify')
        .send({ id: 'CRED-TEST-001' });
      expect(response.status).toBe(200);
      expect(response.body.verified).toBe(true);
    });

    it('should return not found for non-existent credential', async () => {
      const response = await request(app)
        .post('/api/verify')
        .send({ id: 'CRED-NONEXISTENT' });
      expect(response.status).toBe(404);
    });
  });
});
