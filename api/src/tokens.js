// The API's own sign-in tokens: a JSON Web Token signed with JWT_SECRET (HS256), carrying the
// person's id. The site keeps it and sends it as "Authorization: Bearer <token>".
const { SignJWT, jwtVerify } = require('jose');

const ISSUER = 'together-plan';

function tokenService(secret, expiresIn = '7d') {
    const key = new TextEncoder().encode(secret);
    return {
        sign: (uid) =>
            new SignJWT({})
                .setProtectedHeader({ alg: 'HS256' })
                .setIssuer(ISSUER)
                .setSubject(uid)
                .setIssuedAt()
                .setExpirationTime(expiresIn)
                .sign(key),
        /** Returns { uid } for a good token, and throws for any other. */
        verify: async (token) => {
            const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'], issuer: ISSUER });
            if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('The token has no user.');
            return { uid: payload.sub };
        },
    };
}

module.exports = { tokenService };
