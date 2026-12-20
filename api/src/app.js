const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');

const { requireAuth } = require('./middleware/auth');
const { firebaseTokenVerifier } = require('./firebase-token');
const meRoutes = require('./routes/me');
const weddingRoutes = require('./routes/weddings');

// Never let request data be read as a MongoDB query operator such as {"$ne": null}.
mongoose.set('sanitizeFilter', true);
mongoose.set('strictQuery', true);

/**
 * @param {object} config from config.load()
 * @param {object} [options]
 * @param {(token: string) => Promise<object>} [options.verifyToken] for tests: checks a sign-in token
 */
function createApp(config, { verifyToken } = {}) {
    const app = express();
    const auth = requireAuth(verifyToken ?? firebaseTokenVerifier(config.firebaseProjectId));

    app.disable('x-powered-by');
    app.set('trust proxy', 1);
    app.use(helmet());
    app.use(cors({ origin: config.corsOrigins, maxAge: 600 }));
    app.use(express.json({ limit: '100kb' }));

    app.get('/api/health', (req, res) => {
        const up = mongoose.connection.readyState === 1;
        res.status(up ? 200 : 503).json({ status: up ? 'ok' : 'db-down' });
    });
    app.use('/api/me', meRoutes(auth));
    app.use('/api/weddings', weddingRoutes(auth, config));

    app.use('/api', (req, res) => res.status(404).json({ message: 'Not found.' }));

    // Express 5 sends errors from async handlers here.
    // eslint-disable-next-line no-unused-vars
    app.use((err, req, res, next) => {
        if (err instanceof mongoose.Error.ValidationError) {
            return res.status(422).json({ message: Object.values(err.errors).map((e) => e.message).join(' ') });
        }
        if (err instanceof mongoose.Error.CastError) {
            return res.status(422).json({ message: `Invalid value for ${err.path}.` });
        }
        if (err.status === 422) return res.status(422).json({ message: err.message });
        if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
            return res.status(400).json({ message: 'Invalid request body.' });
        }
        console.error(err);
        return res.status(500).json({ message: 'Something went wrong. Please try again.' });
    });

    return app;
}

module.exports = { createApp };
