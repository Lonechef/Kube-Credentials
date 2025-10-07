"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = exports.setupRoutes = void 0;
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const express_validator_1 = require("express-validator");
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
const os_1 = __importDefault(require("os"));
const path_1 = __importDefault(require("path"));
const WORKER_ID = process.env.HOSTNAME || os_1.default.hostname();
const setupRoutes = (app, db) => {
    app.get('/health', (req, res) => {
        res.json({
            status: 'healthy',
            service: 'verification-service',
            workerId: WORKER_ID
        });
    });
    app.post('/api/verify', [
        (0, express_validator_1.body)('id').isString().notEmpty().withMessage('Credential ID is required')
    ], (req, res) => {
        const errors = (0, express_validator_1.validationResult)(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                verified: false,
                errors: errors.array()
            });
        }
        const { id, holderName, credentialType } = req.body;
        try {
            const credential = db.prepare(`
          SELECT id, holder_name, credential_type, issued_date, worker_id, timestamp
          FROM credentials 
          WHERE id = ?
        `).get(id);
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
        }
        catch (error) {
            console.error('Error verifying credential:', error);
            res.status(500).json({
                success: false,
                verified: false,
                message: 'Internal server error while verifying credential'
            });
        }
    });
    app.post('/api/verify/batch', (req, res) => {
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
      SELECT id, holder_name, credential_type, issued_date, worker_id, timestamp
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
        }
        catch (error) {
            console.error('Error in batch verification:', error);
            res.status(500).json({
                success: false,
                message: 'Error during batch verification'
            });
        }
    });
};
exports.setupRoutes = setupRoutes;
const createApp = (db) => {
    const app = (0, express_1.default)();
    app.use((0, cors_1.default)());
    app.use(express_1.default.json());
    (0, exports.setupRoutes)(app, db);
    return app;
};
exports.createApp = createApp;
if (require.main === module) {
    const dbPath = process.env.DB_PATH || path_1.default.join(__dirname, '../../data/credentials.db');
    const db = new better_sqlite3_1.default(dbPath, { readonly: true });
    const app = (0, exports.createApp)(db);
    const PORT = process.env.PORT || 3002;
    app.listen(PORT, () => {
        console.log(`🔍 Verification Service running on port ${PORT}`);
        console.log(`📋 Worker ID: ${WORKER_ID}`);
    });
}
