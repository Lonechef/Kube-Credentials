"use strict";
/**
 * Credential Issuance Service
 *
 * This microservice handles the issuance of credentials.
 * Features:
 * - Issues new credentials with unique IDs
 * - Prevents duplicate issuance
 * - Returns worker ID for each request
 * - Persists credentials in SQLite database
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.db = exports.server = exports.app = void 0;
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const express_validator_1 = require("express-validator");
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const os_1 = __importDefault(require("os"));
const path_1 = __importDefault(require("path"));
// Initialize Express app
const app = (0, express_1.default)();
exports.app = app;
const PORT = process.env.PORT || 3001;
// Get worker ID (hostname in Kubernetes or hostname in local)
const WORKER_ID = process.env.HOSTNAME || os_1.default.hostname();
// Middleware
app.use((0, cors_1.default)());
app.use(express_1.default.json());
// Initialize SQLite database
const dbPath = process.env.DB_PATH || path_1.default.join(__dirname, '../data/credentials.db');
const db = new better_sqlite3_1.default(dbPath);
exports.db = db;
// Create credentials table if not exists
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
/**
 * Health check endpoint
 */
app.get('/health', (req, res) => {
    res.json({
        status: 'healthy',
        service: 'issuance-service',
        workerId: WORKER_ID
    });
});
/**
 * Issue Credential Endpoint
 * POST /api/issue
 *
 * Request Body:
 * {
 *   "id": "CRED-001",
 *   "holderName": "John Doe",
 *   "credentialType": "Driver License",
 *   "issuedDate": "2025-10-07"
 * }
 */
app.post('/api/issue', [
    (0, express_validator_1.body)('id').isString().notEmpty().withMessage('Credential ID is required'),
    (0, express_validator_1.body)('holderName').isString().notEmpty().withMessage('Holder name is required'),
    (0, express_validator_1.body)('credentialType').isString().notEmpty().withMessage('Credential type is required'),
    (0, express_validator_1.body)('issuedDate').isISO8601().withMessage('Valid issued date is required')
], (req, res) => {
    // Validate request
    const errors = (0, express_validator_1.validationResult)(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            errors: errors.array()
        });
    }
    const { id, holderName, credentialType, issuedDate } = req.body;
    try {
        // Check if credential already exists
        const existingCredential = db.prepare('SELECT * FROM credentials WHERE id = ?').get(id);
        if (existingCredential) {
            return res.status(200).json({
                success: false,
                message: `Credential with ID ${id} has already been issued`,
                alreadyIssued: true,
                credential: existingCredential
            });
        }
        // Insert new credential
        const stmt = db.prepare(`
        INSERT INTO credentials (id, holder_name, credential_type, issued_date, worker_id)
        VALUES (?, ?, ?, ?, ?)
      `);
        stmt.run(id, holderName, credentialType, issuedDate, WORKER_ID);
        // Prepare response
        const credential = {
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
        });
    }
    catch (error) {
        console.error('Error issuing credential:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error while issuing credential'
        });
    }
});
/**
 * Get all issued credentials (for testing/admin purposes)
 */
app.get('/api/credentials', (req, res) => {
    try {
        const credentials = db.prepare('SELECT * FROM credentials').all();
        res.json({
            success: true,
            count: credentials.length,
            credentials
        });
    }
    catch (error) {
        console.error('Error fetching credentials:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching credentials'
        });
    }
});
// Start server
const server = app.listen(PORT, () => {
    console.log(`🚀 Issuance Service running on port ${PORT}`);
    console.log(`📋 Worker ID: ${WORKER_ID}`);
});
exports.server = server;
