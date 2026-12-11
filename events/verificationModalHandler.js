const {
    EmbedBuilder,
    MessageFlags
} = require("discord.js");

const { PermissionsBitField } = require("discord.js");
const logger = require("../utils/logger");
const assertGrantable = require("../utils/assertGrantable");
const { VERIFY_MIN_ACCOUNT_AGE_MS, VERIFY_MIN_JOIN_AGE_MS } = require("../config/constants");
const VerificationRepository = require("../repositories/VerificationRepository");
const { resolveRole } = require("../services/guildSetup");
const { postVerificationWelcome } = require("../services/welcomeMessage");

module.exports = async (interaction) => {

    if (!interaction.isModalSubmit()) return false;

    if (interaction.customId !== "verification_modal") return false;

    try {

        await interaction.deferReply({
            flags: MessageFlags.Ephemeral
        });

        // Same rules as the Verify button: the configured
        // verified role first, then the guild's Member role
        // (looked up, never created on a modal submit), the same
        // age gates, and the same dangerous-permission refusal.
        // A legacy panel still sitting in a channel must not be a
        // way around verification.
        let memberRole = null;
        const config = await VerificationRepository
            .getVerificationConfig(interaction.guild.id)
            .catch(() => null);
        if (config?.verifiedRoleId) {
            memberRole = interaction.guild.roles.cache.get(config.verifiedRoleId)
                || await interaction.guild.roles.fetch(config.verifiedRoleId).catch(() => null);
        }
        if (!memberRole) {
            const resolved = await resolveRole(
                interaction.guild, "member", { create: false }
            ).catch(() => null);
            memberRole = resolved?.role || null;
        }

        if (!memberRole) {

            await interaction.editReply({
                content: "❌ No verified role is set up yet. Please ask an admin to run `/verification config` and choose a verified role."
            });

            return true;

        }

        if (interaction.member.roles.cache.has(memberRole.id)) {

            await interaction.editReply({
                content: "✅" + " You are already verified."
            });

            return true;

        }

        const accountAge = Date.now() - interaction.user.createdTimestamp;
        if (accountAge < VERIFY_MIN_ACCOUNT_AGE_MS) {
            await interaction.editReply({
                content: "❌ Your Discord account must be at least **30 days old** before you can verify."
            });
            return true;
        }

        const joinedAge = interaction.member.joinedTimestamp
            ? Date.now() - interaction.member.joinedTimestamp
            : 0;
        if (joinedAge < VERIFY_MIN_JOIN_AGE_MS) {
            await interaction.editReply({
                content: "⏱️ Please wait until you've been in the server for **5 minutes** before verifying."
            });
            return true;
        }

        // Pre-checks BEFORE roles.add: the bot must be able to manage
        // this role (ManageRoles + hierarchy), otherwise the add would
        // throw a 50013 after the user had already been told nothing.
        const botMember = interaction.guild.members.me;
        if (!botMember?.permissions?.has(PermissionsBitField.Flags.ManageRoles)) {
            await interaction.editReply({
                content: "❌ I need the **Manage Roles** permission to verify you."
            });
            return true;
        }
        if (memberRole.position >= botMember.roles.highest.position) {
            await interaction.editReply({
                content: "❌ I cannot assign the member role because it is equal to or higher than my highest role."
            });
            return true;
        }

        const grantError = assertGrantable(interaction.guild, memberRole);
        if (grantError) {
            console.error(`[verificationModalHandler] Refusing to grant verified role ${memberRole.id} in guild ${interaction.guild.id}: ${grantError}`);
            await interaction.editReply({
                content: "❌ The verified role is misconfigured (it carries dangerous permissions). Please ask an admin to fix `/verification config`."
            });
            return true;
        }

        const name = interaction.fields.getTextInputValue("name");
        const source = interaction.fields.getTextInputValue("source");
        const interest = interaction.fields.getTextInputValue("interest");

        // Give role
        await interaction.member.roles.add(memberRole);

        // Welcome message — posted when verification completes
        // (shared with the direct-grant button flow). A failure
        // to post it never undoes the verification.
        let welcomeFailed = false;
        try {
            const posted = await postVerificationWelcome(
                interaction.guild, interaction.member
            );
            if (!posted) welcomeFailed = true;
        } catch (err) {
            // The role was already added — the user IS verified.
            // Log it and tell them so, instead of reporting a
            // generic verification failure.
            welcomeFailed = true;
            console.error("[verificationModalHandler] Failed to send welcome message:", err.message);
        }

        // Reply to user
        const replyEmbed = new EmbedBuilder()

            .setColor("#2B2D31")

            .setThumbnail(
                interaction.guild.iconURL({
                    dynamic: true
                })
            )

            .setDescription(
                `${"🐝"} Welcome to **${interaction.guild.name}**, ${interaction.user}, enjoy your stay! ${"❤️"}`
            );

        await interaction.editReply({
            ...(welcomeFailed
                ? { content: "✅ You are verified, but the welcome message failed to send." }
                : {}),
            embeds: [replyEmbed]

        });

        // Logging
        const accountAgeDays = Math.floor(

            (Date.now() - interaction.user.createdTimestamp) /

            (1000 * 60 * 60 * 24)

        );

        const accountCreated =
            `<t:${Math.floor(interaction.user.createdTimestamp / 1000)}:F>`;

        await logger({

            guild: interaction.guild,

            user: interaction.user,

            type: "VERIFY",

            fields: [

                {
                    name: `${"👤"} User`,
                    value: `${interaction.user}`,
                    inline: true
                },

                {
                    name: `${"🪪"} User ID`,
                    value: interaction.user.id,
                    inline: true
                },

                {
                    name: `${"📅"} Discord Account Created`,
                    value: accountCreated,
                    inline: true
                },

                {
                    name: `${"⏱️"} Discord Account Age`,
                    value: `${accountAgeDays} days`,
                    inline: true
                },

                {
                    name: "Joined Server",
                    value: `<t:${Math.floor(interaction.member.joinedTimestamp / 1000)}:F>`,
                    inline: false
                },

                {
                    name: "Preferred Name",
                    value: name,
                    inline: true
                },

                {
                    name: "Found Server",
                    value: source,
                    inline: true
                },

                {
                    name: "Interested In",
                    value: interest,
                    inline: false
                }

            ]

        });

        return true;

    } catch (err) {

        console.error("========== VERIFICATION ERROR ==========");
        console.error(err);
        console.error("========================================");

        try {

            if (interaction.deferred) {

                await interaction.editReply({

                    content:
                        "❌" +
                        " Something went wrong during verification."

                });

            } else if (!interaction.replied) {

                await interaction.reply({

                    content:
                        "❌" +
                        " Something went wrong during verification.",

                    flags: MessageFlags.Ephemeral

                });

            }

        } catch {}

        return true;

    }

};

module.exports.customIdPrefixes = ["verification_modal"];
