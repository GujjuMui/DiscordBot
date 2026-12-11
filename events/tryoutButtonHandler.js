const {
    MessageFlags,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require("discord.js");

const logger = require("../utils/logger");
const assertGrantable = require("../utils/assertGrantable");
const { resolveRole } = require("../services/guildSetup");

module.exports = async interaction => {

    if (!interaction.isButton()) return false;

    if (
        !interaction.customId.startsWith("tryout_pass_") &&
        !interaction.customId.startsWith("tryout_fail_") &&
        !interaction.customId.startsWith("tryout_remove_")
    ) {
        return false;
    }

    const [, action, userId] = interaction.customId.split("_");

    // A tester must never decide their own tryout. (Removing
    // yourself — withdrawing the application — stays allowed.)
    if (action !== "remove" && interaction.user.id === userId) {
        await interaction.reply({
            content: "❌ You cannot decide your own tryout. Another tester has to handle it.",
            flags: MessageFlags.Ephemeral
        });
        return true;
    }

    // Tester / pending roles are looked up, never created here:
    // a button click must not spawn roles (Wick anti-nuke reads
    // bursts of creations as an attack). Missing roles mean an
    // admin has not run /setup yet.
    const resolveId = async key => {
        const resolved = await resolveRole(
            interaction.guild, key, { create: false }
        ).catch(() => null);
        return resolved?.role?.id || null;
    };
    const R = {
        tryoutTesterAS: await resolveId("tryoutTesterAS"),
        tryoutTesterEU: await resolveId("tryoutTesterEU"),
        pendingTryoutAS: await resolveId("pendingTryoutAS"),
        pendingTryoutEU: await resolveId("pendingTryoutEU"),
        clanMemberAS: await resolveId("clanMemberAS"),
        clanMemberEU: await resolveId("clanMemberEU")
    };

    // interaction.member is null in DMs / for uncached members.
    const memberRoles = interaction.member?.roles?.cache;
    const isAdmin = Boolean(
        interaction.member?.permissions?.has("Administrator")
    );
    const isTester = Boolean(
        (R.tryoutTesterAS && memberRoles?.has(R.tryoutTesterAS)) ||
        (R.tryoutTesterEU && memberRoles?.has(R.tryoutTesterEU))
    );

    if (!isTester && !isAdmin) {

        await interaction.reply({

            content: "❌" + " Only tryout testers can use these buttons.",

            flags: MessageFlags.Ephemeral

        });

        return true;

    }

const member = await interaction.guild.members.fetch(userId).catch(() => null);

if (!member) {

    await interaction.reply({

        content: "❌" + " That user is no longer in the server.",

        flags: MessageFlags.Ephemeral

    });

    return true;

}

const hasPendingAS = member.roles.cache.has(R.pendingTryoutAS);
const hasPendingEU = member.roles.cache.has(R.pendingTryoutEU);

if (!hasPendingAS && !hasPendingEU) {

    await interaction.reply({

        content: "❌" + " This user is no longer in the tryout process.",

        flags: MessageFlags.Ephemeral

    });

    return true;

}

const pendingRole = hasPendingAS
    ? R.pendingTryoutAS
    : R.pendingTryoutEU;

// Region binding: an AS tester decides AS applicants, an EU
// tester decides EU applicants. Administrators may decide either.
if (!isAdmin) {
    const regionTesterRole = hasPendingAS
        ? R.tryoutTesterAS
        : R.tryoutTesterEU;
    if (!regionTesterRole || !memberRoles?.has(regionTesterRole)) {
        await interaction.reply({
            content: `❌ Only ${hasPendingAS ? "AS" : "EU"} tryout testers can decide this application.`,
            flags: MessageFlags.Ephemeral
        });
        return true;
    }
}

// The remove branch was missing entirely: the customId prefix
// tryout_remove_ was claimed above, but no branch handled it, so
// the handler fell through and did nothing. Remove the pending
// role and confirm ephemerally, like the pass/fail branches.
if (action === "remove") {
    await member.roles.remove(pendingRole);

    await interaction.reply({
        content: `✅ ${member} has been removed from the tryout process.`,
        flags: MessageFlags.Ephemeral
    });

    return true;
}

    // Guard the original message: its embed/components may be gone
    // (message deleted, or a partial message).
    const sourceEmbed = interaction.message?.embeds?.[0];
    const sourceButtons = interaction.message?.components?.[0]?.components ?? [];

    if (!sourceEmbed) {
        await interaction.reply({
            content: "❌ The tryout post could not be found.",
            flags: MessageFlags.Ephemeral
        });
        return true;
    }

    const embed = EmbedBuilder.from(sourceEmbed);

const disabledRow = new ActionRowBuilder().addComponents(
    ...sourceButtons.map(button => ButtonBuilder.from(button).setDisabled(true))
);

if (action === "pass") {

    const clanMemberRoleId =
        pendingRole === R.pendingTryoutAS
            ? R.clanMemberAS
            : R.clanMemberEU;

    // The clan role is granted on a button click, so it must be
    // safe to grant; check before touching the pending role so a
    // misconfiguration leaves the application intact.
    const clanRole = clanMemberRoleId
        ? interaction.guild.roles.cache.get(clanMemberRoleId)
        : null;
    const grantError = assertGrantable(interaction.guild, clanRole);
    if (grantError) {
        await interaction.reply({
            content: `❌ Cannot pass this applicant: ${grantError} Please ask an admin to check the clan role.`,
            flags: MessageFlags.Ephemeral
        });
        return true;
    }

    await member.roles.remove(pendingRole);

    await member.roles.add(clanMemberRoleId);

    embed.spliceFields(4, 1, {
        name: "Status",
        value: "🟢 Passed",
        inline: false
    });

    embed.addFields({
        name: "Handled By",
        value: `${interaction.member}`,
        inline: true
    });

    await interaction.update({

        embeds: [embed],

        components: [disabledRow]

    });

    await logger({

        guild: interaction.guild,

        type: "TRYOUT_PASS",

        user: interaction.user,

        fields: [

            {
                name: "Applicant",
                value: `${member.user.tag}`,
                inline: true
            },

            {
                name: "Region",
                value: pendingRole === R.pendingTryoutAS ? "AS" : "EU",
                inline: true
            }

        ]

    });

    return true;

}

if (action === "fail") {

    await member.roles.remove(pendingRole);

    embed.spliceFields(4, 1, {
        name: "Status",
        value: "🔴 Failed",
        inline: false
    });

    embed.addFields({
        name: "Handled By",
        value: `${interaction.member}`,
        inline: true
    });

    await interaction.update({

        embeds: [embed],

        components: [disabledRow]

    });

    await logger({

    guild: interaction.guild,

    type: "TRYOUT_FAIL",

    user: interaction.user,

    fields: [

        {
            name: "Applicant",
            value: `${member.user.tag}`,
            inline: true
        },

        {
            name: "Region",
            value: pendingRole === R.pendingTryoutAS ? "AS" : "EU",
            inline: true
        }

    ]

});

    return true;

}}

module.exports.customIdPrefixes = ["tryout_pass_", "tryout_fail_", "tryout_remove_"];
