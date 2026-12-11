const { EmbedBuilder } = require("discord.js");
const { COLORS } = require("../config/constants");

const footer = {
    text: "HORNET • Shadow Fight Arena Management"
};

function home() {

    return new EmbedBuilder()

        .setColor("#f1c40f")

        .setTitle("📖 HORNET Help")

        .setDescription(
            "Welcome to **HORNET**.\n\n" +
            "Select a category from the dropdown below."
        )

        .addFields({
            name: "Available Categories",
            value:
                "💬 Public\n" +
                "🛡️ Trusted\n" +
                "🛡️ Moderator\n" +
                "👑 Owner\n" +
                "ℹ️ About"
        })

        .setFooter(footer)

        .setTimestamp();

}

function publicCommands() {

    return new EmbedBuilder()

        .setColor(COLORS.PRIMARY)

        .setTitle("💬 Public Commands")

        .setDescription(

            "`/about` • Learn about HORNET\n\n" +

            "`/help` • Open the help menu"

        )

        .setFooter(footer);

}

function trustedCommands() {

    return new EmbedBuilder()

        .setColor(COLORS.INFO)

        .setTitle("🛡️ Trusted Commands")

        .setDescription(

            "**Cards**\n" +

            "`/cards`\n" +
            "`/savecard`\n" +
            "`/editcard`\n\n" +

            "**Artwork**\n" +

            "`/arts`\n" +
            "`/saveart`\n" +
            "`/editart`\n\n" +

            "**Links**\n" +

            "`/links`\n" +
            "`/addlink`"

        )

        .setFooter(footer);

}

function moderatorCommands() {

    return new EmbedBuilder()

        .setColor("#e67e22")

        .setTitle("🛡️ Moderator Commands")

        .setDescription(

            "**Member Management**\n\n" +

            "`/member add`\n" +
            "Add a user to FATE AS or FATE EU.\n\n" +

            "`/member remove`\n" +
            "Remove a user from a clan.\n\n" +

            "`/member transfer`\n" +
            "Transfer a member between AS and EU.\n\n" +

            "**Gallery Management**\n\n" +

            "`/deletecard`\n\n" +

            "`/deleteart`\n\n" +

            "**Links**\n\n" +

            "`/deletelink`"

        )

        .setFooter(footer);

}
function ownerCommands() {

    return new EmbedBuilder()

        .setColor(COLORS.ERROR)

        .setTitle("👑 Owner Commands")

        .setDescription(

            "**Server Management**\n\n" +

            "`/setup`\n" +
            "`/clan setup`\n\n" +

            "**Trusted Users**\n\n" +

            "`/trust`\n" +
            "`/untrust`\n" +
            "`/trustedlist`\n\n" +

            "**Verification**\n\n" +

            "`/verification`\n\n" +

            "**Auto Replies**\n\n" +

            "`/autoreply add`\n" +
            "`/autoreply remove`\n" +
            "`/autoreply list`\n\n" +

            "**Utilities**\n\n" +

            "`/say`\n" +
            "`/editsay`\n" +
            "`/spam`\n" +
            "`/stopspam`\n" +
            "`/giverole`\n" +
            "`/refreshgallery`\n" +
            "`/servermap`\n" +
            "`/diagnostics`\n" +
            "`/sync`\n" +
            "`/selfroles` - Create or refresh the self-role panel"

        )

        .setFooter(footer);

}

function about() {

    return new EmbedBuilder()

        .setColor("#9b59b6")

        .setTitle("ℹ️ About HORNET")

        .setDescription(

            "**HORNET** is a Shadow Fight Arena management bot.\n\n" +

            "Features include:\n\n" +

            "• Card Gallery\n" +
            "• Artwork Gallery\n" +
            "• Link Library\n" +
            "• Tournament Tools\n" +
            "• Staff Utilities" 

        )

        .setFooter(footer);

}

module.exports = {

    home,

    publicCommands,

    trustedCommands,

    moderatorCommands,

    ownerCommands,

    about

};