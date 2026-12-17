const {
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    ActionRowBuilder,
    MessageFlags
} = require("discord.js");

const { resolveRole } = require("../services/guildSetup");

module.exports = async interaction => {

    if (!interaction.isButton()) return false;

    if (
        interaction.customId !== "clan_join_as" &&
        interaction.customId !== "clan_join_eu"
    ) {
        return false;
    }

    const isAS = interaction.customId === "clan_join_as";

    // Pending / clan roles are looked up, never created here: a
    // Join click must not spawn roles (Wick anti-nuke reads
    // bursts of creations as an attack). A missing pending role
    // means an admin has not set tryouts up yet. (The member
    // role is not needed to open the application modal — gating
    // on it broke the panel on servers whose member role has a
    // decorated name the resolver cannot match.)
    const resolveId = async key => {
        const resolved = await resolveRole(
            interaction.guild, key, { create: false }
        ).catch(() => null);
        return resolved?.role?.id || null;
    };
    const pendingTryoutRole = await resolveId(
        isAS ? "pendingTryoutAS" : "pendingTryoutEU"
    );
    const pendingTryoutAS = await resolveId("pendingTryoutAS");
    const pendingTryoutEU = await resolveId("pendingTryoutEU");
    const clanMemberAS = await resolveId("clanMemberAS");
    const clanMemberEU = await resolveId("clanMemberEU");

    if (!pendingTryoutRole) {

        await interaction.reply({

            content: "❌" + " Tryouts are not set up yet. Please ask an admin to run `/setup`.",

            flags: MessageFlags.Ephemeral

        });

        return true;

    }

    const hasPendingAS = interaction.member.roles.cache.has(
        pendingTryoutAS
    );

    const hasPendingEU = interaction.member.roles.cache.has(
        pendingTryoutEU
    );

    if (hasPendingAS || hasPendingEU) {

        await interaction.reply({

            content: "❌" + " You are already enrolled in the tryout process.",

            flags: MessageFlags.Ephemeral

        });

        return true;

    }

    const isClanMember =
    interaction.member.roles.cache.has(clanMemberAS) ||
    interaction.member.roles.cache.has(clanMemberEU);

    if (isClanMember) {

    await interaction.reply({

        content: "❌" + " You are already a member of the clan.",

        flags: MessageFlags.Ephemeral

    });

    return true;

}

    const modal = new ModalBuilder()
        .setCustomId(`tryout_apply_${isAS ? "AS" : "EU"}`)
        .setTitle("Clan Tryout");

    const ign = new TextInputBuilder()
        .setCustomId("ign")
        .setLabel("In-Game Name")
        .setStyle(TextInputStyle.Short)
        .setRequired(true)
        .setMaxLength(30);

    const gameId = new TextInputBuilder()
        .setCustomId("gameid")
        .setLabel("In-Game ID")
        .setStyle(TextInputStyle.Short)
        .setRequired(true)
        .setMaxLength(30);

    modal.addComponents(
        new ActionRowBuilder().addComponents(ign),
        new ActionRowBuilder().addComponents(gameId)
    );

    await interaction.showModal(modal);

    return true;

};

module.exports.customIdPrefixes = ["clan_join_as", "clan_join_eu"];
