const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    MessageFlags,
    ChannelType,
    EmbedBuilder
} = require("discord.js");

const { COLORS } = require("../../config/constants");
const {
    CHANNEL_NAMES,
    ROLE_DEFS,
    ROLE_GROUPS,
    MANAGE_CHANNELS_MESSAGE,
    MANAGE_ROLES_MESSAGE,
    rememberPickedChannel,
    applyVisibility,
    resolveChannel,
    resolveRole,
    resolveGroupedRole
} = require("../../services/guildSetup");

// Channels /setup manages, each with the option the admin uses to
// designate an existing channel. Gallery/clan channels are created
// (under their group category) only when missing entirely — a
// fresh-server bootstrap. Logs and server-map are picked-only:
// never created, never moved; with none picked or found, /setup
// reports them as not set instead of making one. The verification
// channels belong to /verification setup + config, and tryout /
// how-to-join to /clan — /setup never touches them, and it never
// moves or deletes any existing channel or category.
const SETUP_CHANNELS = [
    { key: "cards", option: "cards_channel" },
    { key: "arts", option: "arts_channel" },
    { key: "links", option: "links_channel" },
    { key: "tournaments", option: "tournaments_channel" },
    { key: "logs", option: "logs_channel", pickedOnly: true },
    { key: "serverMap", option: "servermap_channel", pickedOnly: true }
];

const logger = require("../../utils/logger");

module.exports = {

    data: new SlashCommandBuilder()

        .setName("setup")

        .setDescription("Setup HORNET channels")

        .setDefaultMemberPermissions(
            PermissionFlagsBits.Administrator
        )

        .addChannelOption(option =>
            option
                .setName("cards_channel")
                .setDescription("Existing channel for SFA cards (created only if none exists)")
                .addChannelTypes(ChannelType.GuildText)
        )

        .addChannelOption(option =>
            option
                .setName("arts_channel")
                .setDescription("Existing channel for SFA arts (created only if none exists)")
                .addChannelTypes(ChannelType.GuildText)
        )

        .addChannelOption(option =>
            option
                .setName("links_channel")
                .setDescription("Existing channel for content links (created only if none exists)")
                .addChannelTypes(ChannelType.GuildText)
        )

        .addChannelOption(option =>
            option
                .setName("tournaments_channel")
                .setDescription("Existing tournaments channel (created only if none exists)")
                .addChannelTypes(ChannelType.GuildText)
        )

        .addChannelOption(option =>
            option
                .setName("logs_channel")
                .setDescription("Existing channel for HORNET logs (never created automatically)")
                .addChannelTypes(ChannelType.GuildText)
        )

        .addChannelOption(option =>
            option
                .setName("servermap_channel")
                .setDescription("Existing channel for the server map (never created automatically)")
                .addChannelTypes(ChannelType.GuildText)
        ),

    async execute(interaction) {

        await interaction.deferReply({
           flags: MessageFlags.Ephemeral
        });

        const guild = interaction.guild;

        // Pre-check: creating channels/categories needs ManageChannels.
        // Fail with a clear message instead of a Discord 50013 halfway
        // through creating the channel set.
        const botMember = guild.members.me;
        if (!botMember?.permissions?.has(PermissionFlagsBits.ManageChannels)) {
            return interaction.editReply({
                content: MANAGE_CHANNELS_MESSAGE
            });
        }

        const created = [];
        const existing = [];
        const failed = [];
        const notSet = [];

        // -----------------------------
        // Channels
        // -----------------------------
        // A channel picked with an option wins and is remembered.
        // Otherwise the shared resolver adopts a stored ID or a
        // canonical-name channel exactly where it sits — nothing
        // is ever moved. Only missing gallery/clan channels are
        // created (with their category); picked-only channels
        // (logs, server-map) are reported as not set instead.

        for (const { key, option, pickedOnly } of SETUP_CHANNELS) {
            const name = CHANNEL_NAMES[key];
            const picked = interaction.options.getChannel(option);
            try {
                if (picked) {
                    await rememberPickedChannel(guild, key, picked);
                    existing.push(`${picked} (${name})`);
                    continue;
                }
                const resolved = await resolveChannel(guild, key);
                if (!resolved) {
                    notSet.push(
                        `#${name} — pick one with the \`${option}\` option`
                    );
                } else if (resolved.created) {
                    created.push(`#${name}`);
                } else {
                    existing.push(`#${name}`);
                }
            } catch (err) {
                failed.push(`#${name} — ${err.message}`);
            }
        }

        // -----------------------------
        // Roles
        // -----------------------------
        // Same treatment as the channels: a stored ID or a role with
        // the canonical name is reused, otherwise it is created.
        // Nothing here is configured by hand any more.

        const canManageRoles =
            botMember?.permissions?.has(PermissionFlagsBits.ManageRoles);

        if (!canManageRoles) {
            failed.push(`roles — ${MANAGE_ROLES_MESSAGE}`);
        } else {
            const roleJobs = Object.keys(ROLE_DEFS).map(key => ({
                label: ROLE_DEFS[key].name,
                run: () => resolveRole(guild, key)
            }));
            for (const group of Object.keys(ROLE_GROUPS)) {
                for (const sub of Object.keys(ROLE_GROUPS[group])) {
                    roleJobs.push({
                        label: ROLE_GROUPS[group][sub].name,
                        run: () => resolveGroupedRole(guild, group, sub)
                    });
                }
            }
            for (const { label, run } of roleJobs) {
                try {
                    const { created: wasCreated } = await run();
                    if (wasCreated) created.push(`@${label}`);
                    else existing.push(`@${label}`);
                } catch (err) {
                    failed.push(`@${label} — ${err.message}`);
                }
            }
        }

        // -----------------------------
        // Visibility
        // -----------------------------
        // The bot-made gallery/clan categories (when they exist)
        // hide from @everyone; the Member role opens them, and
        // the bot's own role is always allowed. No other category
        // is touched.
        try {
            await applyVisibility(guild);
        } catch (err) {
            failed.push(`visibility — ${err.message}`);
        }

        // -----------------------------
        // Result
        // -----------------------------

        const embed = new EmbedBuilder()

            .setColor(COLORS.PRIMARY)

            .setTitle("✅" + " HORNET Setup Complete")

            .addFields(

                {

                    name: "🆕 Created",

                    value: created.length

                        ? created.join("\n")

                        : "Nothing"

                },

                {

                    name: "✔️ Already Existed",

                    value: existing.length

                        ? existing.join("\n")

                        : "None"

                }

            );

        if (notSet.length) {
            embed.addFields({
                name: "📌 Not Set (pick a channel)",
                value: notSet.join("\n")
            });
        }

        if (failed.length) {
            embed.addFields({
                name: "⚠️ Not Created",
                value: failed.join("\n")
            });
        }

        embed

            .setFooter({

                text: "HORNET Setup"

            })

            .setTimestamp();

    await logger({

    guild: interaction.guild,

    client: interaction.client,

    type: "SETUP",

    user: interaction.user

});

        await interaction.editReply({

            embeds: [embed]

        });

    }

};
