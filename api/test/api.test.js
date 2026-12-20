const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const request = require('supertest');

const { createApp } = require('../src/app');
const { firebaseTokenVerifier } = require('../src/firebase-token');
const { PROJECT_ID, makeSigner } = require('./helpers');

// Needs a MongoDB to talk to. Start one with: docker run -d -p 27017:27017 mongo:8
const MONGO_URL = process.env.MONGO_TEST_URL || 'mongodb://127.0.0.1:27017/togetherplan-test';

const config = { firebaseProjectId: PROJECT_ID, corsOrigins: ['http://localhost:9002'], joinAttemptLimit: 1000 };
let app;
let sign;

before(async () => {
    const signer = await makeSigner();
    sign = signer.sign;
    app = createApp(config, { verifyToken: firebaseTokenVerifier(PROJECT_ID, { key: signer.publicKey }) });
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

// Signs a person in and returns a helper that sends requests as them.
async function as(uid, options) {
    const token = await sign(uid, options);
    const send = (method, path) => request(app)[method](path).set('Authorization', `Bearer ${token}`);
    await send('get', '/api/me').expect(200);
    return {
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

test('tokens for another Firebase project or that have expired are refused', async () => {
    const other = await sign('mallory', { projectId: 'someone-elses-project' });
    await request(app).get('/api/me').set('Authorization', `Bearer ${other}`).expect(401);
    const old = await sign('mallory', { expiresIn: Math.floor(Date.now() / 1000) - 60 });
    await request(app).get('/api/me').set('Authorization', `Bearer ${old}`).expect(401);
});

test('first sign-in makes a profile from the token, and it can be renamed', async () => {
    const token = await sign('asha', { name: 'Asha', email: 'asha@example.com' });
    const { body } = await request(app).get('/api/me').set('Authorization', `Bearer ${token}`).expect(200);
    assert.deepEqual(body, { uid: 'asha', email: 'asha@example.com', displayName: 'Asha', photoURL: null, activeWeddingId: null });
    const renamed = await request(app)
        .patch('/api/me')
        .set('Authorization', `Bearer ${token}`)
        .send({ displayName: '  Asha K  ', activeWeddingId: 'ignored' })
        .expect(200);
    assert.equal(renamed.body.displayName, 'Asha K');
    assert.equal(renamed.body.activeWeddingId, null);
});

test('making a plan sets it as the active one, with a share code', async () => {
    const asha = await as('asha');
    const { body: wedding } = await asha.post('/api/weddings').send({ weddingDate: inAMonth() }).expect(201);
    assert.match(wedding.shareCode, /^[A-Z2-9]{6}$/);
    assert.deepEqual(wedding.partnerIds, ['asha']);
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
    assert.deepEqual(joined.partnerIds, ['asha', 'ravi']);
    const { body: partners } = await ravi.get(`/api/weddings/${wedding.id}/partners`).expect(200);
    assert.deepEqual(partners.map((p) => p.uid).sort(), ['asha', 'ravi']);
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
    const signer = await makeSigner();
    const strict = createApp({ ...config, joinAttemptLimit: 3 }, { verifyToken: firebaseTokenVerifier(PROJECT_ID, { key: signer.publicKey }) });
    const token = await signer.sign('meera');
    const guess = () => request(strict).post('/api/weddings/join').set('Authorization', `Bearer ${token}`).send({ shareCode: 'ZZZZZZ' });
    for (let i = 0; i < 3; i++) await guess().expect(404);
    await guess().expect(429);
});

test('people outside a plan cannot see or change it', async () => {
    const { wedding } = await coupleWithPlan();
    const meera = await as('meera');
    const { body: task } = await (await as('asha')).post(`/api/weddings/${wedding.id}/tasks`).send({ title: 'Book hall', deadline: inAMonth() }).expect(201);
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
    const later = await asha.post(base).send({ title: 'Send invites', deadline: inAMonth(), assignedTo: ['ravi'] }).expect(201);
    const sooner = await ravi
        .post(base)
        .send({ title: 'Book caterer', description: 'Veg menu', deadline: new Date(Date.now() + 86400_000).toISOString(), assignedTo: ['asha', 'ravi'] })
        .expect(201);
    assert.equal(sooner.body.status, 'pending');
    assert.equal(sooner.body.createdBy, 'ravi');

    const { body: list } = await asha.get(base).expect(200);
    assert.deepEqual(list.map((t) => t.title), ['Book caterer', 'Send invites']);

    const { body: done } = await ravi.patch(`${base}/${later.body.id}`).send({ status: 'completed' }).expect(200);
    assert.equal(done.status, 'completed');
    await ravi.patch(`${base}/${later.body.id}`).send({ status: 'overdue' }).expect(422);
    await ravi.patch(`${base}/${later.body.id}`).send({ title: '' }).expect(422);
    await ravi.patch(`${base}/${later.body.id}`).send({ createdBy: 'meera', weddingId: 'x' }).expect(200);

    await asha.delete(`${base}/${sooner.body.id}`).expect(204);
    const { body: after } = await ravi.get(base).expect(200);
    assert.deepEqual(after.map((t) => [t.title, t.createdBy]), [['Send invites', 'asha']]);
});

test('tasks can only be assigned to the people in the plan', async () => {
    const { asha, wedding } = await coupleWithPlan();
    await asha.post(`/api/weddings/${wedding.id}/tasks`).send({ title: 'x', deadline: inAMonth(), assignedTo: ['meera'] }).expect(422);
    await asha.post(`/api/weddings/${wedding.id}/tasks`).send({ title: 'x', deadline: inAMonth(), assignedTo: 'asha' }).expect(422);
});

test('either partner can change the wedding date', async () => {
    const { ravi, wedding } = await coupleWithPlan();
    const date = new Date(Date.now() + 90 * 86400_000).toISOString();
    const { body } = await ravi.patch(`/api/weddings/${wedding.id}`).send({ weddingDate: date, ownerId: 'ravi', shareCode: 'AAAAAA' }).expect(200);
    assert.equal(body.weddingDate, date);
    assert.equal(body.ownerId, 'asha');
    assert.equal(body.shareCode, wedding.shareCode);
});

test('a partner can leave; the owner cannot leave but can delete', async () => {
    const { asha, ravi, wedding } = await coupleWithPlan();
    const base = `/api/weddings/${wedding.id}`;
    await asha.post(`${base}/tasks`).send({ title: 'Rings', deadline: inAMonth(), assignedTo: ['ravi'] }).expect(201);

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
