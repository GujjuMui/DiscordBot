'use strict';

// ID generator tests — no live MongoDB. The repositories the
// generator reads are stubbed on the shared module objects, so
// generateCardId/generateArtId run exactly as the save commands
// call them.
//
// Regression covered: a fresh counter document against a database
// that already holds high IDs (SFA-000092) used to hand out
// SFA-000003, so every /savecard failed with a duplicate-key
// error. The generator must fast-forward past existing IDs.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const CardRepository = require(path.join(root, 'repositories', 'CardRepository'));
const ArtRepository = require(path.join(root, 'repositories', 'ArtRepository'));
const CounterRepository = require(path.join(root, 'repositories', 'CounterRepository'));
const { generateCardId, generateArtId } = require(path.join(root, 'utils', 'idGenerator'));

function stub(object, methods) {
    const originals = {};
    for (const [name, fn] of Object.entries(methods)) {
        originals[name] = object[name];
        object[name] = fn;
    }
    return () => {
        for (const [name, fn] of Object.entries(originals)) object[name] = fn;
    };
}

test('generateCardId fast-forwards a counter that lags behind existing cards', async () => {
    let seq = 2; // fresh counter, cards already reach SFA-000092
    const restores = [
        stub(CardRepository, {
            findIdsByPrefix: async () => ['SFA-000003', 'SFA-000062', 'SFA-000092']
        }),
        stub(CounterRepository, {
            nextSequence: async () => ++seq,
            advanceToAtLeast: async (name, minimum) => {
                seq = Math.max(seq, minimum);
                return seq;
            }
        })
    ];
    try {
        assert.equal(await generateCardId(), 'SFA-000093');
        assert.equal(await generateCardId(), 'SFA-000094');
    } finally {
        restores.forEach(restore => restore());
    }
});

test('generateArtId uses the counter when it is ahead of existing art', async () => {
    let seq = 120;
    const restores = [
        stub(ArtRepository, {
            findIdsByPrefix: async () => ['ART-000079']
        }),
        stub(CounterRepository, {
            nextSequence: async () => ++seq,
            advanceToAtLeast: async () => {
                throw new Error('must not fast-forward when ahead');
            }
        })
    ];
    try {
        assert.equal(await generateArtId(), 'ART-000121');
    } finally {
        restores.forEach(restore => restore());
    }
});

test('generateCardId falls back to max+1 when the counter errors', async () => {
    const restores = [
        stub(CardRepository, {
            findIdsByPrefix: async () => ['SFA-000041']
        }),
        stub(CounterRepository, {
            nextSequence: async () => { throw new Error('mongo down'); }
        })
    ];
    try {
        assert.equal(await generateCardId(), 'SFA-000042');
    } finally {
        restores.forEach(restore => restore());
    }
});
