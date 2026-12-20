const fs = require('node:fs');
const path = require('node:path');

// Load api/.env when it exists. Real environment variables win.
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

function required(name) {
    const value = process.env[name];
    if (!value) {
        throw new Error(`Missing required environment variable ${name}. See api/.env.example.`);
    }
    return value;
}

function load() {
    const firebaseProjectId = required('FIREBASE_PROJECT_ID');
    if (!/^[a-z0-9-]{4,40}$/.test(firebaseProjectId)) {
        throw new Error('FIREBASE_PROJECT_ID should look like my-project-123.');
    }
    return {
        port: Number(process.env.PORT) || 3001,
        mongoUrl: required('MONGO_URL'),
        firebaseProjectId,
        joinAttemptLimit: Number(process.env.JOIN_ATTEMPT_LIMIT) || 20,
        corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:9002,http://127.0.0.1:9002')
            .split(',')
            .map((origin) => origin.trim())
            .filter(Boolean),
    };
}

module.exports = { load };
