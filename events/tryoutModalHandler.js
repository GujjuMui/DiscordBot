const { MessageFlags } = require("discord.js");

const logger = require("../utils/logger");
const assertGrantable = require("../utils/assertGrantable");
const { resolveRole } = require("../services/guildSetup");

const createTryoutPost = require("../utils/createTryoutPost");

// One application per member per cooldown window, so a failed
// applicant cannot spam tester pings by reapplying instantly.
// In-memory is enough: a restart clearing it is harmless.
const APPLY_COOLDOWN_MS = 10 * 60 * 1000;
const lastApplicationAt = new Map();

module.exports = async interaction => {

    if (!interaction.isModalSubmit()) return false;

    if (!interaction.customId.startsWith("tryout_apply_"))
        return false;

    const region = interaction.customId.split("_")[2];

    await interaction.deferReply({
    flags: MessageFlags.Ephemeral
});

    // The region comes from the modal's customId, which is
    // client-supplied — only the two real regions are valid.
    if (region !== "AS" && region !== "EU") {
        await interaction.editReply({
            content: "❌ Invalid tryout region.",
        });
        return true;
    }

    const cooldownKey = `${interaction.guild.id}:${interaction.user.id}`;
    const lastAt = lastApplicationAt.get(cooldownKey) || 0;
    if (Date.now() - lastAt < APPLY_COOLDOWN_MS) {
        await interaction.editReply({
            content: "⏱️ You applied recently. Please wait a few minutes before applying again.",
        });
        return true;
    }

    // Pending / tester / clan roles are looked up, never created
    // here: an application must not spawn roles (Wick anti-nuke
    // reads bursts of creations as an attack).
    const resolveId = async key => {
        const resolved = await resolveRole(
            interaction.guild, key, { create: false }
        ).catch(() => null);
        return resolved?.role || null;
    };
    const pendingRole = await resolveId(
        region === "AS" ? "pendingTryoutAS" : "pendingTryoutEU"
    );
    const testerRole = await resolveId(
        region === "AS" ? "tryoutTesterAS" : "tryoutTesterEU"
    );
    const otherPendingRole = await resolveId(
        region === "AS" ? "pendingTryoutEU" : "pendingTryoutAS"
    );
    const clanRoleAS = await resolveId("clanMemberAS");
    const clanRoleEU = await resolveId("clanMemberEU");
    const testerRoleId = testerRole?.id;

    if (!pendingRole || !testerRoleId) {

        await interaction.editReply({

            content: "❌" + " Tryouts are not set up yet. Please ask an admin to run `/setup`.",

        });

        return true;

    }

    // Recheck at submit time (the Join button checked earlier,
    // but state may have changed, and the modal can be submitted
    // without ever passing the button checks).
    const memberRoles = interaction.member.roles.cache;
    if (
        memberRoles.has(pendingRole.id) ||
        (otherPendingRole && memberRoles.has(otherPendingRole.id))
    ) {
        await interaction.editReply({
            content: "❌" + " You are already enrolled in the tryout process.",
        });
        return true;
    }
    if (
        (clanRoleAS && memberRoles.has(clanRoleAS.id)) ||
        (clanRoleEU && memberRoles.has(clanRoleEU.id))
    ) {
        await interaction.editReply({
            content: "❌" + " You are already a member of the clan.",
        });
        return true;
    }

    const grantError = assertGrantable(interaction.guild, pendingRole);
    if (grantError) {
        await interaction.editReply({
            content: "❌ Tryouts are misconfigured. Please ask an admin to check the pending tryout role.",
        });
        return true;
    }

    const ign = interaction.fields.getTextInputValue("ign");

const gameId = interaction.fields.getTextInputValue("gameid");

// Validate Game ID
if (!/^\d+$/.test(gameId)) {

    await interaction.editReply({

        content: "❌" + " In-Game ID must contain only numbers.",
    });

    return true;

}

await interaction.member.roles.add(pendingRole);

    lastApplicationAt.set(cooldownKey, Date.now());

    const posted = await createTryoutPost(

        interaction.guild,

        interaction.member,

        region,

        testerRoleId,

        ign,

        gameId

    );

    await logger({

        guild: interaction.guild,

        type: "CLAN_JOIN",

        user: interaction.user,

        fields: [

            {
                name: "Region",
                value: region,
                inline: true
            },

            {
                name: "In-Game Name",
                value: ign,
                inline: true
            },

            {
                name: `${"🪪"} In-Game ID`,
                value: gameId,
                inline: true
            },

            {
                name: `${"🎭"} Role Given`,
                value: pendingRole.name,
                inline: true
            }

        ]

    });

    await interaction.editReply({

        content: posted
            ? "✅" + " Your tryout application has been submitted successfully!"
            : "⚠️ Your application was received, but no tryout channel is set up yet, so it could not be posted. Please tell an admin to run `/clan tryout-channel`.",

    });

    return true;

};

module.exports.customIdPrefixes = ["tryout_apply_"];
