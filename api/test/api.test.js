const { randomUUID } = require('node:crypto');
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');

const { createApp } = require('../src/app');
const { googleTokenVerifier } = require('../src/google');
const { GOOGLE_CLIENT_ID, makeGoogle } = require('./helpers');

// Needs a MongoDB to talk to. Start one with: docker run -d -p 27017:27017 mongo:8
const MONGO_URL = process.env.MONGO_TEST_URL || 'mongodb://127.0.0.1:27017/togetherplan-test';

const config = {
    jwtSecret: 'test-secret-that-is-long-enough-for-the-check',
    jwtExpiresIn: '1h',
    googleClientId: GOOGLE_CLIENT_ID,
    corsOrigins: ['http://localhost:9002'],
    authAttemptLimit: 1000,
    joinAttemptLimit: 1000,
};
let app;
let google;
const appWith = (overrides) =>
    createApp({ ...config, ...overrides }, { verifyGoogle: googleTokenVerifier(GOOGLE_CLIENT_ID, { key: google.publicKey }) });

before(async () => {
    google = await makeGoogle();
    app = appWith({});
    await mongoose.connect(MONGO_URL);
});

beforeEach(async () => {
    await mongoose.connection.db.dropDatabase();
    await Promise.all(['User', 'Wedding', 'Task'].map((name) => mongoose.model(name).syncIndexes()));
});

after(async () => {
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
});

// A sign-in made up afresh on every run, so no fixed one is stored in the repository.
const PASSWORD = randomUUID();

// Signs a new person up and returns a helper that sends requests as them, with their uid.
async function as(name) {
    const { body } = await request(app)
        .post('/api/auth/register')
        .send({ displayName: name, email: `${name}@example.com`, password: PASSWORD })
        .expect(201);
    const send = (method, path) => request(app)[method](path).set('Authorization', `Bearer ${body.token}`);
    return {
        uid: body.user.uid,
        token: body.token,
        get: (p) => send('get', p),
        post: (p) => send('post', p),
        patch: (p) => send('patch', p),
        delete: (p) => send('delete', p),
    };
}

const inAMonth = () => new Date(Date.now() + 30 * 86400_000).toISOString();

async function coupleWithPlan() {
    const asha = await as('asha');
    const ravi = await as('ravi');
    const { body: wedding } = await asha.post('/api/weddings').send({ weddingDate: inAMonth() }).expect(201);
    await ravi.post('/api/weddings/join').send({ shareCode: wedding.shareCode }).expect(200);
    return { asha, ravi, wedding };
}

test('health check answers', async () => {
    await request(app).get('/api/health').expect(200, { status: 'ok' });
});

test('every other route needs a sign-in', async () => {
    await request(app).get('/api/me').expect(401);
    await request(app).get('/api/me').set('Authorization', 'Bearer not-a-token').expect(401);
    await request(app).post('/api/weddings').send({ weddingDate: inAMonth() }).expect(401);
});

test('sign up, then sign in with the same email and password', async () => {
    const { body } = await request(app)
        .post('/api/auth/register')
        .send({ displayName: '  Asha  ', email: ' Asha@Example.com ', password: PASSWORD })
        .expect(201);
    assert.ok(body.token);
    assert.deepEqual({ ...body.user, uid: 'x' }, { uid: 'x', email: 'asha@example.com', displayName: 'Asha', photoURL: null, activeWeddingId: null });
    assert.equal(body.user.passwordHash, undefined);

    const login = await request(app).post('/api/auth/login').send({ email: 'ASHA@example.com', password: PASSWORD }).expect(200);
    assert.equal(login.body.user.uid, body.user.uid);
    const me = await request(app).get('/api/me').set('Authorization', `Bearer ${login.body.token}`).expect(200);
    assert.equal(me.body.email, 'asha@example.com');

    const stored = await mongoose.model('User').findById(body.user.uid).select('+passwordHash').lean();
    assert.match(stored.passwordHash, /^\$2[aby]\$12\$/);
    assert.ok(!JSON.stringify(stored).includes(PASSWORD));
});

test('sign-up refuses a taken email, a short password or no name', async () => {
    await as('asha');
    await request(app).post('/api/auth/register').send({ displayName: 'Other', email: 'asha@example.com', password: PASSWORD }).expect(409);
    await request(app).post('/api/auth/register').send({ displayName: 'Ravi', email: 'ravi@example.com', password: 'short' }).expect(422);
    await request(app).post('/api/auth/register').send({ displayName: '', email: 'ravi@example.com', password: PASSWORD }).expect(422);
    await request(app).post('/api/auth/register').send({ displayName: 'Ravi', email: 'not-an-email', password: PASSWORD }).expect(422);
});

test('a wrong password and an unknown email get the same answer', async () => {
    await as('asha');
    const wrong = await request(app).post('/api/auth/login').send({ email: 'asha@example.com', password: 'wrong-password' }).expect(401);
    const unknown = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'wrong-password' }).expect(401);
    assert.equal(wrong.body.message, unknown.body.message);
    await request(app).post('/api/auth/login').send({ email: { $ne: null }, password: PASSWORD }).expect(401);
});

test('tokens signed with another secret, or expired, are refused', async () => {
    const other = createApp({ ...config, jwtSecret: 'another-secret-that-is-long-enough-too!!' });
    const { body } = await request(other)
        .post('/api/auth/register')
        .send({ displayName: 'Mallory', email: 'mallory@example.com', password: PASSWORD })
        .expect(201);
    await request(app).get('/api/me').set('Authorization', `Bearer ${body.token}`).expect(401);

    const shortLived = appWith({ jwtExpiresIn: '1s' });
    const login = await request(shortLived).post('/api/auth/login').send({ email: 'mallory@example.com', password: PASSWORD }).expect(200);
    await new Promise((resolve) => setTimeout(resolve, 2100));
    await request(shortLived).get('/api/me').set('Authorization', `Bearer ${login.body.token}`).expect(401);
});

test('password guessing is limited', async () => {
    const strict = appWith({ authAttemptLimit: 3 });
    for (let i = 0; i < 3; i++) {
        await request(strict).post('/api/auth/login').send({ email: 'asha@example.com', password: 'guess' }).expect(401);
    }
    await request(strict).post('/api/auth/login').send({ email: 'asha@example.com', password: 'guess' }).expect(429);
});

test('Google sign-in makes an account, and signs the same person in again', async () => {
    const credential = await google.sign('g-123', { email: 'Meera@gmail.com', name: 'Meera' });
    const first = await request(app).post('/api/auth/google').send({ credential }).expect(201);
    assert.equal(first.body.user.email, 'meera@gmail.com');
    assert.equal(first.body.user.displayName, 'Meera');
    const again = await request(app).post('/api/auth/google').send({ credential: await google.sign('g-123') }).expect(200);
    assert.equal(again.body.user.uid, first.body.user.uid);
    // No password was set, so the password form points to Google.
    const login = await request(app).post('/api/auth/login').send({ email: 'meera@gmail.com', password: PASSWORD }).expect(401);
    assert.match(login.body.message, /Google/);
});

test('Google sign-in never takes over a password account with the same email', async () => {
    // Anyone can sign up with any email, so the password account may not be this person's.
    const asha = await as('asha');
    const res = await request(app)
        .post('/api/auth/google')
        .send({ credential: await google.sign('g-asha', { email: 'asha@example.com' }) })
        .expect(409);
    assert.match(res.body.message, /password/);
    const stored = await mongoose.model('User').findById(asha.uid).select('+googleId').lean();
    assert.equal(stored.googleId, undefined);
    await request(app).post('/api/auth/login').send({ email: 'asha@example.com', password: PASSWORD }).expect(200);
});

test('Google answers for another app, unverified emails and fakes are refused', async () => {
    await request(app).post('/api/auth/google').send({ credential: await google.sign('g-1', { audience: 'other.apps.googleusercontent.com' }) }).expect(401);
    await request(app).post('/api/auth/google').send({ credential: await google.sign('g-2', { emailVerified: false }) }).expect(401);
    const forger = await makeGoogle();
    await request(app).post('/api/auth/google').send({ credential: await forger.sign('g-3') }).expect(401);
    await request(app).post('/api/auth/google').send({}).expect(401);
    assert.equal(await mongoose.model('User').countDocuments(), 0);
});

test('without a Google client ID, Google sign-in is off', async () => {
    const noGoogle = createApp({ ...config, googleClientId: '' });
    await request(noGoogle).post('/api/auth/google').send({ credential: 'x' }).expect(404);
});

test('a profile can be renamed, and nothing else changed through it', async () => {
    const asha = await as('asha');
    const renamed = await asha.patch('/api/me').send({ displayName: '  Asha K  ', activeWeddingId: 'ignored', email: 'x@example.com' }).expect(200);
    assert.equal(renamed.body.displayName, 'Asha K');
    assert.equal(renamed.body.activeWeddingId, null);
    assert.equal(renamed.body.email, 'asha@example.com');
});

test('making a plan sets it as the active one, with a share code', async () => {
    const asha = await as('asha');
    const { body: wedding } = await asha.post('/api/weddings').send({ weddingDate: inAMonth() }).expect(201);
    assert.match(wedding.shareCode, /^[A-Z2-9]{6}$/);
    assert.deepEqual(wedding.partnerIds, [asha.uid]);
    const { body: me } = await asha.get('/api/me').expect(200);
    assert.equal(me.activeWeddingId, wedding.id);
});

test('a plan needs a wedding date', async () => {
    const asha = await as('asha');
    await asha.post('/api/weddings').send({}).expect(422);
    await asha.post('/api/weddings').send({ weddingDate: 'not a date' }).expect(422);
});

test('a partner joins by share code, typed in any case', async () => {
    const asha = await as('asha');
    const ravi = await as('ravi');
    const { body: wedding } = await asha.post('/api/weddings').send({ weddingDate: inAMonth() }).expect(201);
    const joinRes = await ravi.post('/api/weddings/join').send({ shareCode: ` ${wedding.shareCode.toLowerCase()} ` });
    assert.equal(joinRes.status, 200, JSON.stringify(joinRes.body));
    const joined = joinRes.body;
    assert.deepEqual(joined.partnerIds, [asha.uid, ravi.uid]);
    const { body: partners } = await ravi.get(`/api/weddings/${wedding.id}/partners`).expect(200);
    assert.deepEqual(partners.map((p) => p.uid).sort(), [asha.uid, ravi.uid].sort());
    // Joining again changes nothing.
    await ravi.post('/api/weddings/join').send({ shareCode: wedding.shareCode }).expect(200);
});

test('a third person cannot join, and wrong codes are refused', async () => {
    const { wedding } = await coupleWithPlan();
    const meera = await as('meera');
    await meera.post('/api/weddings/join').send({ shareCode: wedding.shareCode }).expect(409);
    await meera.post('/api/weddings/join').send({ shareCode: 'ZZZZZZ' }).expect(404);
    await meera.post('/api/weddings/join').send({ shareCode: { $ne: null } }).expect(422);
});

test('guessing share codes is limited', async () => {
    // An app of its own, so the low limit doesn't affect the other tests.
    const meera = await as('meera');
    const strict = appWith({ joinAttemptLimit: 3 });
    const guess = () => request(strict).post('/api/weddings/join').set('Authorization', `Bearer ${meera.token}`).send({ shareCode: 'ZZZZZZ' });
    for (let i = 0; i < 3; i++) await guess().expect(404);
    await guess().expect(429);
});

test('people outside a plan cannot see or change it', async () => {
    const { asha, wedding } = await coupleWithPlan();
    const meera = await as('meera');
    const { body: task } = await asha.post(`/api/weddings/${wedding.id}/tasks`).send({ title: 'Book hall', deadline: inAMonth() }).expect(201);
    await meera.get(`/api/weddings/${wedding.id}`).expect(404);
    await meera.get(`/api/weddings/${wedding.id}/tasks`).expect(404);
    await meera.get(`/api/weddings/${wedding.id}/partners`).expect(404);
    await meera.patch(`/api/weddings/${wedding.id}`).send({ weddingDate: inAMonth() }).expect(404);
    await meera.patch(`/api/weddings/${wedding.id}/tasks/${task.id}`).send({ status: 'completed' }).expect(404);
    await meera.delete(`/api/weddings/${wedding.id}/tasks/${task.id}`).expect(404);
    await meera.delete(`/api/weddings/${wedding.id}`).expect(404);
    await meera.get('/api/weddings/not-an-id').expect(404);
});

test('partners share tasks: add, list in deadline order, tick off, edit and delete', async () => {
    const { asha, ravi, wedding } = await coupleWithPlan();
    const base = `/api/weddings/${wedding.id}/tasks`;
    const later = await asha.post(base).send({ title: 'Send invites', deadline: inAMonth(), assignedTo: [ravi.uid] }).expect(201);
    const sooner = await ravi
        .post(base)
        .send({ title: 'Book caterer', description: 'Veg menu', deadline: new Date(Date.now() + 86400_000).toISOString(), assignedTo: [asha.uid, ravi.uid] })
        .expect(201);
    assert.equal(sooner.body.status, 'pending');
    assert.equal(sooner.body.createdBy, ravi.uid);

    const { body: list } = await asha.get(base).expect(200);
    assert.deepEqual(list.map((t) => t.title), ['Book caterer', 'Send invites']);

    const { body: done } = await ravi.patch(`${base}/${later.body.id}`).send({ status: 'completed' }).expect(200);
    assert.equal(done.status, 'completed');
    await ravi.patch(`${base}/${later.body.id}`).send({ status: 'overdue' }).expect(422);
    await ravi.patch(`${base}/${later.body.id}`).send({ title: '' }).expect(422);
    await ravi.patch(`${base}/${later.body.id}`).send({ createdBy: 'someone-else', weddingId: 'x' }).expect(200);

    await asha.delete(`${base}/${sooner.body.id}`).expect(204);
    const { body: after } = await ravi.get(base).expect(200);
    assert.deepEqual(after.map((t) => [t.title, t.createdBy]), [['Send invites', asha.uid]]);
});

test('tasks can only be assigned to the people in the plan', async () => {
    const { asha, wedding } = await coupleWithPlan();
    await asha.post(`/api/weddings/${wedding.id}/tasks`).send({ title: 'x', deadline: inAMonth(), assignedTo: ['someone-else'] }).expect(422);
    await asha.post(`/api/weddings/${wedding.id}/tasks`).send({ title: 'x', deadline: inAMonth(), assignedTo: asha.uid }).expect(422);
});

test('either partner can change the wedding date', async () => {
    const { asha, ravi, wedding } = await coupleWithPlan();
    const date = new Date(Date.now() + 90 * 86400_000).toISOString();
    const { body } = await ravi.patch(`/api/weddings/${wedding.id}`).send({ weddingDate: date, ownerId: ravi.uid, shareCode: 'AAAAAA' }).expect(200);
    assert.equal(body.weddingDate, date);
    assert.equal(body.ownerId, asha.uid);
    assert.equal(body.shareCode, wedding.shareCode);
});

test('a partner can leave; the owner cannot leave but can delete', async () => {
    const { asha, ravi, wedding } = await coupleWithPlan();
    const base = `/api/weddings/${wedding.id}`;
    await asha.post(`${base}/tasks`).send({ title: 'Rings', deadline: inAMonth(), assignedTo: [ravi.uid] }).expect(201);

    await asha.post(`${base}/leave`).expect(409);
    await ravi.post(`${base}/leave`).expect(204);
    assert.equal((await ravi.get('/api/me')).body.activeWeddingId, null);
    await ravi.get(base).expect(404);
    const { body: tasks } = await asha.get(`${base}/tasks`).expect(200);
    assert.deepEqual(tasks[0].assignedTo, []);

    // With the spot free again, someone else can join.
    await ravi.post('/api/weddings/join').send({ shareCode: wedding.shareCode }).expect(200);
    await ravi.delete(base).expect(403);
    await asha.delete(base).expect(204);
    await asha.get(base).expect(404);
    assert.equal((await asha.get('/api/me')).body.activeWeddingId, null);
    assert.equal((await ravi.get('/api/me')).body.activeWeddingId, null);
    assert.equal(await mongoose.model('Task').countDocuments(), 0);
});

test('bad JSON gets a clear answer', async () => {
    const asha = await as('asha');
    await asha.post('/api/weddings').set('Content-Type', 'application/json').send('{bad').expect(400);
});
