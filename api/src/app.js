const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');

const { requireAuth } = require('./middleware/auth');
const { tokenService } = require('./tokens');
const { googleTokenVerifier } = require('./google');
const authRoutes = require('./routes/auth');
const meRoutes = require('./routes/me');
const weddingRoutes = require('./routes/weddings');

// Never let request data be read as a MongoDB query operator such as {"$ne": null}.
mongoose.set('sanitizeFilter', true);
mongoose.set('strictQuery', true);

/**
 * @param {object} config from config.load()
 * @param {object} [options]
 * @param {(credential: string) => Promise<object>} [options.verifyGoogle] for tests: checks a Google sign-in
 */
function createApp(config, { verifyGoogle } = {}) {
    const app = express();
    const tokens = tokenService(config.jwtSecret, config.jwtExpiresIn);
    const auth = requireAuth(tokens);
    const google = verifyGoogle ?? (config.googleClientId ? googleTokenVerifier(config.googleClientId) : null);

    app.disable('x-powered-by');
    app.set('trust proxy', 1);
    app.use(helmet());
    app.use(cors({ origin: config.corsOrigins, maxAge: 600 }));
    app.use(express.json({ limit: '100kb' }));

    app.get('/api/health', (req, res) => {
        const up = mongoose.connection.readyState === 1;
        res.status(up ? 200 : 503).json({ status: up ? 'ok' : 'db-down' });
    });
    app.use('/api/auth', authRoutes(config, tokens, google));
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
        if (err.code === 11000) {
            return res.status(409).json({ message: 'That email address already has an account. Please sign in.' });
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
