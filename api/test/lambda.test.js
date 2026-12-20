const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const { loadSecrets } = require('../src/secrets');

// Needs a MongoDB, like api.test.js. Start one with: docker run -d -p 27017:27017 mongo:8
const MONGO_URL = process.env.MONGO_TEST_URL || 'mongodb://127.0.0.1:27017/togetherplan-test';

// An API Gateway HTTP API (payload 2.0) event, the shape Lambda receives in production.
function httpEvent(method, path, { headers = {}, body } = {}) {
    return {
        version: '2.0',
        routeKey: '$default',
        rawPath: path,
        rawQueryString: '',
        headers: { host: 'abc123.execute-api.ap-southeast-2.amazonaws.com', 'x-forwarded-for': '203.0.113.7', ...headers },
        requestContext: {
            http: { method, path, protocol: 'HTTP/1.1', sourceIp: '203.0.113.7', userAgent: 'test' },
            requestId: 'test-request',
            stage: '$default',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        isBase64Encoded: false,
    };
}

let handler;

before(() => {
    process.env.MONGO_URL = MONGO_URL;
    process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-the-check';
    process.env.CORS_ORIGINS = 'https://plan.example.com';
    delete process.env.SSM_PARAMETER_PATH;
    ({ handler } = require('../src/lambda'));
});

after(async () => {
    await mongoose.connection.db?.dropDatabase();
    await mongoose.disconnect();
});

test('lambda handler answers the health check', async () => {
    const res = await handler(httpEvent('GET', '/api/health'), {});
    assert.equal(res.statusCode, 200);
    assert.deepEqual(JSON.parse(res.body), { status: 'ok' });
});

test('lambda handler reuses one MongoDB connection across requests', async () => {
    const connection = mongoose.connection;
    await handler(httpEvent('GET', '/api/health'), {});
    await handler(httpEvent('GET', '/api/health'), {});
    assert.equal(mongoose.connection, connection);
    assert.equal(mongoose.connection.readyState, 1);
});

test('lambda handler answers the browser preflight for the site address', async () => {
    const res = await handler(
        httpEvent('OPTIONS', '/api/weddings', {
            headers: {
                origin: 'https://plan.example.com',
                'access-control-request-method': 'POST',
                'access-control-request-headers': 'authorization,content-type',
            },
        }),
        {},
    );
    assert.equal(res.statusCode, 204);
    assert.equal(res.headers['access-control-allow-origin'], 'https://plan.example.com');
});

test('lambda handler asks for a sign-in through API Gateway events', async () => {
    const res = await handler(httpEvent('GET', '/api/me'), {});
    assert.equal(res.statusCode, 401);
    assert.equal(JSON.parse(res.body).message, 'Please sign in.');
});

test('loadSecrets copies parameters into the environment without overwriting', async () => {
    delete process.env.TP_TEST_A;
    process.env.TP_TEST_B = 'kept';
    const pages = [
        { Parameters: [{ Name: '/together-plan/TP_TEST_A', Value: 'from-ssm' }], NextToken: 'next' },
        { Parameters: [{ Name: '/together-plan/TP_TEST_B', Value: 'ignored' }] },
    ];
    const tokens = [];
    const loaded = await loadSecrets({
        path: '/together-plan/',
        fetchPage: async (token) => {
            tokens.push(token);
            return pages.shift();
        },
    });
    assert.deepEqual(tokens, [undefined, 'next']);
    assert.deepEqual(loaded, ['TP_TEST_A']);
    assert.equal(process.env.TP_TEST_A, 'from-ssm');
    assert.equal(process.env.TP_TEST_B, 'kept');
});

test('loadSecrets does nothing without a parameter path', async () => {
    assert.deepEqual(await loadSecrets({ path: '' }), []);
});
