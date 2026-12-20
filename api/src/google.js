// Checks "Sign in with Google" answers. The site shows Google's button (Google Identity Services),
// Google hands it an ID token for the person, and the API checks Google's signature, that the
// token was made for our Google client ID, and that Google has verified the email address:
// https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
const { createRemoteJWKSet, jwtVerify } = require('jose');

const GOOGLE_KEYS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

/**
 * @param {string} clientId the Google OAuth client ID (…apps.googleusercontent.com)
 * @param {object} [options]
 * @param {import('jose').KeyLike} [options.key] for tests: the key to check against
 */
function googleTokenVerifier(clientId, { key } = {}) {
    const keys = key ?? createRemoteJWKSet(new URL(GOOGLE_KEYS_URL), { cooldownDuration: 60_000 });
    return async (credential) => {
        const { payload } = await jwtVerify(credential, keys, {
            algorithms: ['RS256'],
            issuer: ['https://accounts.google.com', 'accounts.google.com'],
            audience: clientId,
            clockTolerance: 5,
        });
        if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('No Google account in the token.');
        if (payload.email_verified !== true || typeof payload.email !== 'string') {
            throw new Error('Google has not verified this email address.');
        }
        return {
            googleId: payload.sub,
            email: payload.email.toLowerCase(),
            name: typeof payload.name === 'string' ? payload.name : null,
            picture: typeof payload.picture === 'string' ? payload.picture : null,
        };
    };
}

module.exports = { googleTokenVerifier };
