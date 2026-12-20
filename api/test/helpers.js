// Test helpers: a stand-in for Google's signing key, so tests can make "Sign in with Google" answers.
const { generateKeyPair, SignJWT } = require('jose');

const GOOGLE_CLIENT_ID = 'test-client.apps.googleusercontent.com';

async function makeGoogle() {
    const { publicKey, privateKey } = await generateKeyPair('RS256');
    const sign = (sub, { email = `${sub}@gmail.com`, emailVerified = true, name = sub, audience = GOOGLE_CLIENT_ID } = {}) =>
        new SignJWT({ email, email_verified: emailVerified, name, picture: `https://example.com/${sub}.png` })
            .setProtectedHeader({ alg: 'RS256', kid: 'test' })
            .setIssuer('https://accounts.google.com')
            .setAudience(audience)
            .setSubject(sub)
            .setIssuedAt()
            .setExpirationTime('1h')
            .sign(privateKey);
    return { publicKey, sign };
}

module.exports = { GOOGLE_CLIENT_ID, makeGoogle };
