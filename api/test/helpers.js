// Test helpers: a stand-in for Firebase's signing key, so tests can make sign-in tokens.
const { generateKeyPair, SignJWT } = require('jose');

const PROJECT_ID = 'together-plan-test';

async function makeSigner() {
    const { publicKey, privateKey } = await generateKeyPair('RS256');
    const sign = (uid, { email = `${uid}@example.com`, name = uid, projectId = PROJECT_ID, expiresIn = '1h', authTime } = {}) =>
        new SignJWT({ email, name, auth_time: authTime ?? Math.floor(Date.now() / 1000) })
            .setProtectedHeader({ alg: 'RS256', kid: 'test' })
            .setIssuer(`https://securetoken.google.com/${projectId}`)
            .setAudience(projectId)
            .setSubject(uid)
            .setIssuedAt()
            .setExpirationTime(expiresIn)
            .sign(privateKey);
    return { publicKey, sign };
}

module.exports = { PROJECT_ID, makeSigner };
