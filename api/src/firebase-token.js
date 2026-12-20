// Checks Firebase sign-in tokens (ID tokens). The browser signs in with Firebase Authentication
// and sends its ID token with every request; this checks Google's signature and that the token
// was made for our Firebase project, as Firebase's docs describe for third-party JWT libraries:
// https://firebase.google.com/docs/auth/admin/verify-id-tokens#verify_id_tokens_using_a_third-party_jwt_library
const { createRemoteJWKSet, jwtVerify } = require('jose');

const GOOGLE_KEYS_URL =
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

/**
 * @param {string} projectId the Firebase project ID
 * @param {object} [options]
 * @param {import('jose').JWTVerifyGetKey | import('jose').KeyLike} [options.key] for tests: the key to check against
 * @returns {(token: string) => Promise<{uid: string, email: string|null, name: string|null, picture: string|null}>}
 */
function firebaseTokenVerifier(projectId, { key } = {}) {
    const keys = key ?? createRemoteJWKSet(new URL(GOOGLE_KEYS_URL), { cooldownDuration: 60_000 });
    return async (token) => {
        const { payload } = await jwtVerify(token, keys, {
            algorithms: ['RS256'],
            issuer: `https://securetoken.google.com/${projectId}`,
            audience: projectId,
            clockTolerance: 5,
        });
        if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) {
            throw new Error('The token has no user.');
        }
        if (typeof payload.auth_time !== 'number' || payload.auth_time * 1000 > Date.now() + 5000) {
            throw new Error('The token has a sign-in time in the future.');
        }
        return {
            uid: payload.sub,
            email: typeof payload.email === 'string' ? payload.email : null,
            name: typeof payload.name === 'string' ? payload.name : null,
            picture: typeof payload.picture === 'string' ? payload.picture : null,
        };
    };
}

module.exports = { firebaseTokenVerifier };
