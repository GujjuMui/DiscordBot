const CardRepository = require("../repositories/CardRepository");
const ArtRepository = require("../repositories/ArtRepository");
const CounterRepository = require("../repositories/CounterRepository");

// Primary ID source: an atomic Counter document, advanced with a
// single findOneAndUpdate $inc, so two concurrent saves can never
// receive the same number.
//
// Self-healing: the counter is checked against the highest ID
// already in the collection on every generate. If it has fallen
// behind existing data — a fresh counter document against a
// database that already holds SFA-000092, which is exactly what
// happened when the bot moved deployments — it is fast-forwarded
// past the maximum instead of handing out IDs that already exist
// (every save then failed with a duplicate-key error).
async function maxExistingNumber(repository, prefix) {
    const ids = await repository.findIdsByPrefix(prefix);
    let max = 0;
    for (const id of ids) {
        const match = String(id).match(/-(\d+)$/);
        if (match) max = Math.max(max, Number.parseInt(match[1], 10));
    }
    return max;
}

// `repository` is the Card/Art repository for the existing-ID scan.
async function generateNextId(repository, field, prefix, counterName) {
    let max = 0;
    try {
        max = await maxExistingNumber(repository, prefix);
    } catch (err) {
        // The scan is a safety net; the counter still works
        // without it, and the unique index + save retry backstop.
        console.error(`[idGenerator] Existing-ID scan failed for ${counterName}:`, err.message);
    }

    try {
        let nextNumber = await CounterRepository.nextSequence(counterName);
        if (nextNumber <= max) {
            console.warn(
                `[idGenerator] Counter "${counterName}" was at ${nextNumber} ` +
                `but ${prefix} IDs already reach ${max} — fast-forwarding.`
            );
            nextNumber = await CounterRepository.advanceToAtLeast(
                counterName, max + 1
            );
            if (nextNumber <= max) {
                nextNumber = await CounterRepository.nextSequence(counterName);
            }
        }
        return prefix + "-" + String(nextNumber).padStart(6, "0");
    } catch (err) {
        console.error(`[idGenerator] Counter failed for ${counterName}, falling back to scan:`, err.message);
    }

    // Fallback: one past the highest existing ID.
    return prefix + "-" + String(max + 1).padStart(6, "0");
}

async function generateCardId() {
    return generateNextId(CardRepository, "cardId", "SFA", "card");
}

async function generateArtId() {
    return generateNextId(ArtRepository, "artId", "ART", "art");
}

module.exports = {
    generateCardId,
    generateArtId
};
