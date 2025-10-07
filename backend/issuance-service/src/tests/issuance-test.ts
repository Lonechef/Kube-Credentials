import request from 'supertest';
import { app, server, db } from '../index';

describe('Issuance Service', () => {
  // Clean up after all tests
  afterAll((done) => {
    db.close();
    server.close(done);
  });

  // Clear database before each test
  beforeEach(() => {
    db.exec('DELETE FROM credentials');
  });

  describe('GET /health', () => {
    it('should return health status', async () => {
      const response = await request(app).get('/health');
      
      expect(response.status).toBe(200);
      expect(response.body.status).toBe('healthy');
      expect(response.body.service).toBe('issuance-service');
      expect(response.body.workerId).toBeDefined();
    });
  });

  describe('POST /api/issue', () => {
    const validCredential = {
      id: 'CRED-TEST-001',
      holderName: 'John Doe',
      credentialType: 'Driver License',
      issuedDate: '2025-10-07'
    };

    it('should issue a new credential successfully', async () => {
      const response = await request(app)
        .post('/api/issue')
        .send(validCredential)
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.credential).toBeDefined();
      expect(response.body.credential.id).toBe(validCredential.id);
      expect(response.body.credential.holderName).toBe(validCredential.holderName);
      expect(response.body.message).toContain('Credential issued by');
    });

    it('should prevent duplicate credential issuance', async () => {
      // Issue first time
      await request(app)
        .post('/api/issue')
        .send(validCredential)
        .set('Content-Type', 'application/json');

      // Try to issue again
      const response = await request(app)
        .post('/api/issue')
        .send(validCredential)
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(false);
      expect(response.body.alreadyIssued).toBe(true);
      expect(response.body.message).toContain('already been issued');
    });

    it('should reject credential without required fields', async () => {
      const invalidCredential = {
        id: 'CRED-TEST-002'
        // Missing holderName, credentialType, issuedDate
      };

      const response = await request(app)
        .post('/api/issue')
        .send(invalidCredential)
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.errors).toBeDefined();
      expect(Array.isArray(response.body.errors)).toBe(true);
    });

    it('should reject credential with invalid date format', async () => {
      const invalidDateCredential = {
        ...validCredential,
        id: 'CRED-TEST-003',
        issuedDate: 'invalid-date'
      };

      const response = await request(app)
        .post('/api/issue')
        .send(invalidDateCredential)
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(400);
      expect(response.body.errors).toBeDefined();
    });

    it('should reject credential with empty ID', async () => {
      const emptyIdCredential = {
        ...validCredential,
        id: ''
      };

      const response = await request(app)
        .post('/api/issue')
        .send(emptyIdCredential)
        .set('Content-Type', 'application/json');

      expect(response.status).toBe(400);
    });
  });

  describe('GET /api/credentials', () => {
    it('should return empty list initially', async () => {
      const response = await request(app).get('/api/credentials');
      
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.count).toBe(0);
      expect(Array.isArray(response.body.credentials)).toBe(true);
    });

    it('should return all issued credentials', async () => {
      // Issue multiple credentials
      const credentials = [
        {
          id: 'CRED-TEST-004',
          holderName: 'Jane Smith',
          credentialType: 'Passport',
          issuedDate: '2025-10-07'
        },
        {
          id: 'CRED-TEST-005',
          holderName: 'Bob Johnson',
          credentialType: 'ID Card',
          issuedDate: '2025-10-08'
        }
      ];

      for (const cred of credentials) {
        await request(app)
          .post('/api/issue')
          .send(cred)
          .set('Content-Type', 'application/json');
      }

      const response = await request(app).get('/api/credentials');
      
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.count).toBe(2);
      expect(response.body.credentials).toHaveLength(2);
    });
  });
});