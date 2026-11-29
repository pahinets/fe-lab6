const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { loadUsers, normalizeUsers } = require('../api.js');

// All fixtures are fictional; .invalid addresses never identify real people.
function user(postcode = '00123') {
  return {
    picture: { large: 'https://images.example.invalid/avatar.jpg' },
    location: { city: 'Test City', country: 'Test Country', postcode },
    email: 'learner@example.invalid',
    name: { first: 'Fictional', last: 'Fixture' },
  };
}

function payload() {
  return { results: [user(), user(12345), user('AB 12'), user(0), user('00000')] };
}

function response(body = payload()) {
  return { ok: true, status: 200, json: () => Promise.resolve(body) };
}

test('loadUsers requests exactly five users and only variant 3 source fields', async () => {
  const calls = [];
  const cards = await loadUsers((...args) => {
    calls.push(args);
    return Promise.resolve(response());
  });
  assert.deepEqual(calls, [
    ['https://randomuser.me/api/?results=5&inc=picture,location,email'],
  ]);
  assert.equal(cards.length, 5);
  assert.deepEqual(cards[0], {
    picture: 'https://images.example.invalid/avatar.jpg',
    city: 'Test City',
    country: 'Test Country',
    postcode: '00123',
    email: 'learner@example.invalid',
  });
});

test('normalizeUsers preserves string postcodes and converts numeric postcodes', () => {
  const original = payload();
  const snapshot = structuredClone(original);
  const cards = normalizeUsers(original);
  assert.deepEqual(cards.map((card) => card.postcode), ['00123', '12345', 'AB 12', '0', '00000']);
  assert.deepEqual(original, snapshot);
  for (const card of cards) {
    assert.deepEqual(Object.keys(card).sort(), ['city', 'country', 'email', 'picture', 'postcode']);
    assert.ok(Object.values(card).every((value) => typeof value === 'string'));
  }
});

test('normalizeUsers substitutes missing, blank and invalid individual fields', () => {
  const cards = normalizeUsers({ results: [
    {},
    { picture: null, location: null, email: '   ' },
    { picture: { large: 42 }, location: { city: {}, country: false, postcode: {} }, email: [] },
    { location: { city: '  ', country: null, postcode: NaN } },
  ] });
  assert.deepEqual(cards, Array.from({ length: 4 }, () => ({
    picture: '', city: 'Не вказано', country: 'Не вказано',
    postcode: 'Не вказано', email: 'Не вказано',
  })));
});

test('normalizeUsers permits absolute HTTP(S) picture URLs only', () => {
  const urls = [
    'javascript:alert(1)', 'data:image/svg+xml,<svg/>', 'file:///tmp/avatar.png',
    '//images.example.invalid/avatar.jpg', '/avatar.jpg', 'not a URL',
    'https://images.example.invalid/avatar.jpg', 'http://images.example.invalid/avatar.jpg',
  ];
  const cards = normalizeUsers({
    results: urls.map((large) => ({ ...user(), picture: { large } })),
  });
  assert.deepEqual(cards.map((card) => card.picture), [
    '', '', '', '', '', '',
    'https://images.example.invalid/avatar.jpg', 'http://images.example.invalid/avatar.jpg',
  ]);
});

test('loadUsers rejects HTTP errors without parsing the body', async () => {
  let parsed = false;
  await assert.rejects(() => loadUsers(() => Promise.resolve({
    ok: false, status: 503,
    json() { parsed = true; return Promise.resolve(payload()); },
  })), /HTTP.*503/);
  assert.equal(parsed, false);
});

test('loadUsers propagates a rejected fetch', async () => {
  const error = new Error('Network unavailable');
  await assert.rejects(() => loadUsers(() => Promise.reject(error)), (actual) => actual === error);
});

test('loadUsers propagates malformed JSON errors', async () => {
  const error = new SyntaxError('Invalid JSON');
  await assert.rejects(() => loadUsers(() => Promise.resolve({
    ok: true, json: () => Promise.reject(error),
  })), (actual) => actual === error);
});

test('API error cannot be accepted even if results is also present', async () => {
  const body = { ...payload(), error: 'Service unavailable' };
  assert.throws(() => normalizeUsers(body), /API/);
  await assert.rejects(() => loadUsers(() => Promise.resolve(response(body))), /API/);
});

test('normalizeUsers rejects missing, empty or invalid results', () => {
  for (const body of [null, undefined, [], {}, { results: null }, { results: {} },
    { results: 'invalid' }, { results: [] }]) {
    assert.throws(() => normalizeUsers(body), /results/i);
  }
});

test('normalizeUsers rejects non-object result items rather than returning blank cards', () => {
  for (const item of [null, undefined, [], 42, 'invalid', true]) {
    assert.throws(() => normalizeUsers({ results: [user(), item] }), /Invalid user item/);
  }
});

test('loadUsers rejects counts other than five', async () => {
  for (const count of [0, 1, 4, 6]) {
    await assert.rejects(() => loadUsers(() => Promise.resolve(response({
      results: Array.from({ length: count }, () => user()),
    }))), /five|5|results/i);
  }
});

test('loadUsers rejects invalid payloads and malformed items', async () => {
  for (const body of [{}, { results: 'invalid' }, { results: [user(), user(), null, user(), user()] }]) {
    await assert.rejects(() => loadUsers(() => Promise.resolve(response(body))), /results|user|item/i);
  }
});

test('browser LabApi exposes the same contract and uses the default fetch', async () => {
  const calls = [];
  const context = vm.createContext({
    URL,
    fetch: (url) => { calls.push(url); return Promise.resolve(response()); },
  });
  vm.runInContext(fs.readFileSync(require.resolve('../api.js'), 'utf8'), context);
  assert.equal(typeof context.LabApi?.normalizeUsers, 'function');
  const cards = await context.LabApi.loadUsers();
  assert.equal(cards.length, 5);
  assert.equal(cards[0].postcode, '00123');
  assert.deepEqual(calls, ['https://randomuser.me/api/?results=5&inc=picture,location,email']);
});
