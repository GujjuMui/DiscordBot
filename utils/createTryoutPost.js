const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require("discord.js");

const { COLORS } = require("../config/constants");
const { resolveChannel } = require("../services/guildSetup");

module.exports = async (
    guild,
    member,
    region,
    testerRoleId,
    ign,
    gameId
) => {

    // The tryouts channel is the existing channel an admin picked
    // with /clan setup (tryout_channel) or /clan tryout-channel —
    // resolved by stored ID, then canonical name, and NEVER
    // created. With none picked there is nowhere to post: warn in
    // the logs and report false so the applicant is told, instead
    // of spawning a duplicate channel next to the real one.
    let channel;
    try {
        const resolved = await resolveChannel(
            guild, "tryout", { create: false }
        );
        channel = resolved?.channel || null;
    } catch {
        channel = null;
    }
    if (!channel) {
        console.warn(
            `[tryout] No tryout channel set for guild ${guild.id} — ` +
            "application not posted. Pick one with /clan tryout-channel."
        );
        return false;
    }

    const embed = new EmbedBuilder()
        .setColor(COLORS.BRAND)
        .setTitle("🏅 FATE Clan Tryouts")
        .setDescription(
`Submit a ranked gameplay video here
or play with one of our tryout testers.

Good luck!`
        )
        .addFields(
            {
                name: "Applicant",
                value: `${member}`,
                inline: true
            },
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
                name: "In-Game ID",
                value: gameId,
                inline: true
            },
            {
                name: "Status",
                value: "🟠 Pending",
                inline: false
            }
        );

    const row = new ActionRowBuilder().addComponents(

        new ButtonBuilder()
            .setCustomId(`tryout_pass_${member.id}`)
            .setLabel("Pass")
            .setEmoji("✅")
            .setStyle(ButtonStyle.Success),

        new ButtonBuilder()
            .setCustomId(`tryout_fail_${member.id}`)
            .setLabel("Fail")
            .setEmoji("❌")
            .setStyle(ButtonStyle.Danger)

    );

    // Ping only the applicant and the tester role. If the tester
    // role ever resolved to @everyone, an unrestricted mention
    // would ping the whole server on every application.
    const pingableTesterRole =
        testerRoleId && testerRoleId !== guild.id ? [testerRoleId] : [];

    await channel.send({

        content: `${member} <@&${testerRoleId}>`,

        embeds: [embed],

        components: [row],

        allowedMentions: {
            users: [member.id],
            roles: pingableTesterRole
        }

    });

    return true;

};