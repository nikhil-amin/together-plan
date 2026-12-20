// Checks the "Authorization: Bearer <token>" header and puts the signed-in person on req.auth ({ uid }).
function requireAuth(tokens) {
    return async (req, res, next) => {
        const header = req.get('authorization') || '';
        const [scheme, token] = header.split(' ');
        if (scheme !== 'Bearer' || !token) {
            return res.status(401).json({ message: 'Please sign in.' });
        }
        try {
            req.auth = await tokens.verify(token);
        } catch {
            return res.status(401).json({ message: 'Your sign-in has expired. Please sign in again.' });
        }
        return next();
    };
}

module.exports = { requireAuth };
