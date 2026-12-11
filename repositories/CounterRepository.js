// Counter repository — the atomic sequence source for utils/idGenerator.js.
// nextSequence advances one named sequence with a single findOneAndUpdate
// $inc (upsert), so two concurrent /savecard calls can never receive the
// same number. Returns the new sequence value.
const Counter = require("../database/Counter");

module.exports = {
    async nextSequence(name) {
        if (!name) throw new Error("Counter name is required.");
        const doc = await Counter.findOneAndUpdate(
            { _id: name },
            { $inc: { seq: 1 } },
            { upsert: true, returnDocument: "after" }
        );
        return doc.seq;
    },

    // Raise a sequence to at least `minimum` and return the
    // resulting value. Used to fast-forward a counter that fell
    // behind existing data (e.g. a fresh counter document against
    // a database that already holds SFA-000092 — without this,
    // every save generates an ID that already exists and fails).
    async advanceToAtLeast(name, minimum) {
        if (!name) throw new Error("Counter name is required.");
        const raised = await Counter.findOneAndUpdate(
            { _id: name, seq: { $lt: minimum } },
            { $set: { seq: minimum } },
            { returnDocument: "after" }
        );
        if (raised) return raised.seq;
        const existing = await Counter.findById(name);
        if (existing) return existing.seq;
        const created = await Counter.findOneAndUpdate(
            { _id: name },
            { $setOnInsert: { seq: minimum } },
            { upsert: true, returnDocument: "after" }
        );
        return created.seq;
    }
};
