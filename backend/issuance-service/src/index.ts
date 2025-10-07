import express, { Request, Response } from 'express';
import cors from 'cors';
import { body, validationResult } from 'express-validator';
import Database from 'better-sqlite3';
import * as os from 'os';
import path from 'path';

const WORKER_ID = process.env.HOSTNAME || os.hostname();

const dbPath = process.env.DB_PATH || path.join(__dirname, '../../data/credentials.db');
const db: Database.Database = new Database(dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS credentials (
    id TEXT PRIMARY KEY,
    holder_name TEXT NOT NULL,
    credential_type TEXT NOT NULL,
    issued_date TEXT NOT NULL,
    worker_id TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

const app = express();

app.use(cors());
app.use(express.json());

interface Credential {
  id: string;
  holderName: string;
  credentialType: string;
  issuedDate: string;
}

interface IssuanceResponse {
  success: boolean;
  message: string;
  credential?: Credential & { workerId: string };
  alreadyIssued?: boolean;
}

app.get('/health', (req: Request, res: Response) => {
  res.json({ 
    status: 'healthy', 
    service: 'issuance-service',
    workerId: WORKER_ID 
  });
});

app.post(
  '/api/issue',
  [
    body('id').isString().notEmpty().withMessage('Credential ID is required'),
    body('holderName').isString().notEmpty().withMessage('Holder name is required'),
    body('credentialType').isString().notEmpty().withMessage('Credential type is required'),
    body('issuedDate').isISO8601().withMessage('Valid issued date is required')
  ],
  (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ 
        success: false,
        errors: errors.array() 
      });
    }

    const { id, holderName, credentialType, issuedDate } = req.body;

    try {
      const existingCredential = db.prepare(
        'SELECT * FROM credentials WHERE id = ?'
      ).get(id);

      if (existingCredential) {
        return res.status(200).json({
          success: false,
          message: `Credential with ID ${id} has already been issued`,
          alreadyIssued: true,
          credential: existingCredential
        } as IssuanceResponse);
      }

      const stmt = db.prepare(`
        INSERT INTO credentials (id, holder_name, credential_type, issued_date, worker_id)
        VALUES (?, ?, ?, ?, ?)
      `);

      stmt.run(id, holderName, credentialType, issuedDate, WORKER_ID);

      const credential: Credential & { workerId: string } = {
        id,
        holderName,
        credentialType,
        issuedDate,
        workerId: WORKER_ID
      };

      res.status(201).json({
        success: true,
        message: `Credential issued by ${WORKER_ID}`,
        credential
      } as IssuanceResponse);

    } catch (error) {
      console.error('Error issuing credential:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error while issuing credential'
      });
    }
  }
);

app.get('/api/credentials', (req: Request, res: Response) => {
  try {
    const credentials = db.prepare('SELECT * FROM credentials').all();
    res.json({
      success: true,
      count: credentials.length,
      credentials
    });
  } catch (error) {
    console.error('Error fetching credentials:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching credentials'
    });
  }
});

export { app, db };

if (require.main === module) {
  const PORT = process.env.PORT || 3001;
  app.listen(PORT, () => {
    console.log(`🚀 Issuance Service running on port ${PORT}`);
    console.log(`📋 Worker ID: ${WORKER_ID}`);
  });
}