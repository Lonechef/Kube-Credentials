import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import { body, validationResult } from 'express-validator';
import Database from 'better-sqlite3';
import os from 'os';
import path from 'path';

const WORKER_ID = process.env.HOSTNAME || os.hostname();

interface VerificationRequest {
  id: string;
  holderName?: string;
  credentialType?: string;
}

export const setupRoutes = (app: Express, db: Database.Database) => {
  app.get('/health', (req: Request, res: Response) => {
    res.json({ 
      status: 'healthy', 
      service: 'verification-service',
      workerId: WORKER_ID 
    });
  });

  app.post(
    '/api/verify',
    [
      body('id').isString().notEmpty().withMessage('Credential ID is required')
    ],
    (req: Request, res: Response) => {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ 
          success: false,
          verified: false,
          errors: errors.array() 
        });
      }

      const { id, holderName, credentialType }: VerificationRequest = req.body;

      try {
        const credential = db.prepare(`
          SELECT id, holder_name, credential_type, issued_date, worker_id, created_at as timestamp
          FROM credentials 
          WHERE id = ?
        `).get(id) as any;

        if (!credential) {
          return res.status(404).json({
            success: false,
            verified: false,
            message: `Credential with ID ${id} not found or has not been issued`,
            verifiedBy: WORKER_ID
          });
        }

        let additionalValidation = true;
        if (holderName && credential.holder_name !== holderName) {
          additionalValidation = false;
        }
        if (credentialType && credential.credential_type !== credentialType) {
          additionalValidation = false;
        }

        if (!additionalValidation) {
          return res.status(200).json({
            success: false,
            verified: false,
            message: 'Credential found but details do not match',
            verifiedBy: WORKER_ID
          });
        }

        res.status(200).json({
          success: true,
          verified: true,
          message: `Credential verified successfully by ${WORKER_ID}`,
          credential: {
            id: credential.id,
            holderName: credential.holder_name,
            credentialType: credential.credential_type,
            issuedDate: credential.issued_date,
            issuedBy: credential.worker_id,
            issuedAt: credential.timestamp
          },
          verifiedBy: WORKER_ID
        });

      } catch (error) {
        console.error('Error verifying credential:', error);
        res.status(500).json({
          success: false,
          verified: false,
          message: 'Internal server error while verifying credential'
        });
      }
    }
  );

  app.post('/api/verify/batch', (req: Request, res: Response) => {
    const { ids } = req.body;

    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Array of credential IDs required'
      });
    }

    try {
      const placeholders = ids.map(() => '?').join(',');
      const credentials = db.prepare(`
      SELECT id, holder_name, credential_type, issued_date, worker_id, created_at as timestamp
      FROM credentials 
      WHERE id IN (${placeholders})
    `).all(...ids);

      res.json({
        success: true,
        verifiedBy: WORKER_ID,
        found: credentials.length,
        total: ids.length,
        credentials
      });
    } catch (error) {
      console.error('Error in batch verification:', error);
      res.status(500).json({
        success: false,
        message: 'Error during batch verification'
      });
    }
  });
};

export const createApp = (db: Database.Database) => {
  const app = express();
  app.use(cors());
  app.use(express.json());
  setupRoutes(app, db);
  return app;
};

export { createApp };

if (require.main === module) {
  const dbPath = process.env.DB_PATH || path.join(__dirname, '../../data/credentials.db');
  const db = new Database(dbPath);
  const app = createApp(db);
  const PORT = process.env.PORT || 3002;
  app.listen(PORT, () => {
    console.log(`🔍 Verification Service running on port ${PORT}`);
    console.log(`📋 Worker ID: ${WORKER_ID}`);
  });
}