const {
    SlashCommandBuilder,
    PermissionFlagsBits,
    EmbedBuilder,
    ActionRowBuilder,
    MessageFlags,
    ButtonBuilder,
    ButtonStyle,
    ChannelType
} = require("discord.js");

const settings = require("../../config/settings");
const { getSettings } = require("../../config/configLoader");
const {
    resolveChannel,
    rememberPickedChannel,
    rememberPickedRole,
    SetupPermissionError
} = require("../../services/guildSetup");

// Role options an admin can pick for the tryout flow, mapped to
// the resolver keys. Servers usually already have these roles
// under decorated names ("🛠️  •  Pending Tryouts AS") that the
// canonical names never match — picking them here remembers
// their IDs, exactly like picked channels.
const ROLE_OPTIONS = [
    ["pending_as_role", "pendingTryoutAS", "Existing Pending Tryouts AS role applicants get"],
    ["pending_eu_role", "pendingTryoutEU", "Existing Pending Tryouts EU role applicants get"],
    ["tester_as_role", "tryoutTesterAS", "Existing Tryout Tester AS role pinged on applications"],
    ["tester_eu_role", "tryoutTesterEU", "Existing Tryout Tester EU role pinged on applications"],
    ["clan_as_role", "clanMemberAS", "Existing Clan Member AS role granted on pass"],
    ["clan_eu_role", "clanMemberEU", "Existing Clan Member EU role granted on pass"]
];

module.exports = {

    data: new SlashCommandBuilder()

        .setName("clan")

        .setDescription("Clan join system")

        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)

        .addSubcommand(sub =>
            sub
                .setName("setup")
                .setDescription("Create the clan join panel")
                .addChannelOption(option =>
                    option
                        .setName("channel")
                        .setDescription("Channel to post the clan join panel in (posts here if not given)")
                        .addChannelTypes(ChannelType.GuildText)
                )
                .addChannelOption(option =>
                    option
                        .setName("tryout_channel")
                        .setDescription("Existing channel where tryout applications are posted")
                        .addChannelTypes(ChannelType.GuildText)
                )
        )

        .addSubcommand(sub => {
            sub
                .setName("roles")
                .setDescription("Pick the existing roles the tryout flow uses (nothing is created)");
            for (const [name, , description] of ROLE_OPTIONS) {
                sub.addRoleOption(option =>
                    option.setName(name).setDescription(description)
                );
            }
            return sub;
        })

        .addSubcommand(sub =>
            sub
                .setName("tryout-channel")
                .setDescription("Pick the existing channel where tryout applications are posted")
                .addChannelOption(option =>
                    option
                        .setName("channel")
                        .setDescription("The tryout channel (applications post here, no new channel is made)")
                        .setRequired(true)
                        .addChannelTypes(ChannelType.GuildText)
                )
        ),

    async execute(interaction) {

        // The tryout channel is always an existing channel the
        // admin picks — the bot never creates one. Picking it here
        // just remembers it; applications then post there.
        if (interaction.options.getSubcommand() === "roles") {
            const lines = [];
            for (const [name, key] of ROLE_OPTIONS) {
                const role = interaction.options.getRole(name);
                if (!role) continue;
                await rememberPickedRole(interaction.guild, key, role);
                lines.push(`• ${name}: ${role}`);
            }
            return interaction.reply({
                content: lines.length
                    ? "✅ Tryout roles saved:\n" + lines.join("\n")
                    : "Pick at least one role option — nothing was changed.",
                flags: MessageFlags.Ephemeral
            });
        }

        if (interaction.options.getSubcommand() === "tryout-channel") {
            const picked = interaction.options.getChannel("channel");
            await rememberPickedChannel(interaction.guild, "tryout", picked);
            return interaction.reply({
                content: `✅ Tryout applications will now post in ${picked}.`,
                flags: MessageFlags.Ephemeral
            });
        }

        // Clan branding (embed image) is a Discord CDN URL the user
        // uploaded — it cannot be created. A missing one simply
        // skips the image; the panel still posts.
        const guildSettings = await getSettings(interaction.guild?.id).catch(() => settings);
        const clanImage = guildSettings?.clan?.embedImage || settings.clan.embedImage;

        const embed = new EmbedBuilder()

            .setColor("#ED4245")

            .setDescription(`
# 🏆 FATE CLAN

ℹ️ How to join Fate clan?
To join Fate Clan you need reach some requirements which are mentioned in Clan Rules & Requirements channel.
Accept the clan rules.

💬 Important - Once you complete reading the requirements and clan rules, you need to click the "Join" button below. When you click the Join you gain access to the tryouts chat.

ℹ️ What are clan tryouts?
Basically clan tryouts are the process where we check the player is capable of joining the clan or not, you can play with our tryout tester to complete the tryouts.
`);

        if (clanImage) {
            embed.setImage(clanImage);
        }

       const row = new ActionRowBuilder().addComponents(

    new ButtonBuilder()
        .setCustomId("clan_join_as")
        .setLabel("Join AS")
        .setEmoji("🤝")
        .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
        .setCustomId("clan_join_eu")
        .setLabel("Join EU")
        .setEmoji("🤝")
        .setStyle(ButtonStyle.Secondary)

);

        // The how-to-join channel is OPTIONAL: it is used only when
        // it already exists (stored ID, then canonical name) and is
        // never created. A channel picked with the command option
        // wins; with no channel given, the panel is posted in the
        // channel the command was run in.
        let clanChannel = interaction.options.getChannel("channel");
        if (clanChannel) {
            await rememberPickedChannel(
                interaction.guild, "howToJoin", clanChannel
            );
        } else {
            try {
                const resolved = await resolveChannel(
                    interaction.guild, "howToJoin", { create: false }
                );
                clanChannel = resolved?.channel || interaction.channel;
            } catch (err) {
                if (err instanceof SetupPermissionError) {
                    return interaction.reply({
                        content: err.message,
                        flags: MessageFlags.Ephemeral
                    });
                }
                throw err;
            }
        }

        if (!clanChannel || typeof clanChannel.send !== "function") {
            return interaction.reply({
                content: "❌ No channel to post the clan join panel in.",
                flags: MessageFlags.Ephemeral
            });
        }

        await clanChannel.send({

            embeds: [embed],

            components: [row]

        });

        // Tryout applications post in the channel the admin picks
        // here (remembered for every later application) or in the
        // one already picked / found by name. A tryout channel is
        // never created — with none picked, applications have
        // nowhere to post, so say so instead of making one.
        let tryoutChannel = interaction.options.getChannel("tryout_channel");
        if (tryoutChannel) {
            await rememberPickedChannel(
                interaction.guild, "tryout", tryoutChannel
            );
        } else {
            const resolved = await resolveChannel(
                interaction.guild, "tryout", { create: false }
            ).catch(() => null);
            tryoutChannel = resolved?.channel || null;
        }

        const tryoutLine = tryoutChannel
            ? `\n🏅 Tryout applications will post in ${tryoutChannel}.`
            : "\n⚠️ No tryout channel is set, so applications won't post anywhere. Run `/clan tryout-channel` and pick your existing tryout channel.";

        await interaction.reply({

            content: "✅" + " Clan join panel created." + tryoutLine,

            flags: MessageFlags.Ephemeral

        });

    }

};
