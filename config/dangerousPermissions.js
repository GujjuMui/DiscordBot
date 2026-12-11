const { PermissionsBitField } = require("discord.js");

/**
 * Discord permission flags considered dangerous for role assignment.
 * A role carrying any of these must never be self-granted (verify
 * button, self-roles, tryout pass) or mass-granted (/giverole)
 * without an administrator deliberately assigning it by hand.
 */
const dangerousPermissions = [
    PermissionsBitField.Flags.Administrator,
    PermissionsBitField.Flags.ManageGuild,
    PermissionsBitField.Flags.ManageRoles,
    PermissionsBitField.Flags.ManageChannels,
    PermissionsBitField.Flags.ManageWebhooks,
    PermissionsBitField.Flags.ManageMessages,
    PermissionsBitField.Flags.ManageThreads,
    PermissionsBitField.Flags.ManageEvents,
    PermissionsBitField.Flags.ManageGuildExpressions,
    PermissionsBitField.Flags.ManageEmojisAndStickers,
    PermissionsBitField.Flags.ManageNicknames,
    PermissionsBitField.Flags.BanMembers,
    PermissionsBitField.Flags.KickMembers,
    PermissionsBitField.Flags.ModerateMembers,
    PermissionsBitField.Flags.MentionEveryone,
    PermissionsBitField.Flags.ViewAuditLog,
    PermissionsBitField.Flags.MoveMembers,
    PermissionsBitField.Flags.MuteMembers,
    PermissionsBitField.Flags.DeafenMembers,
    PermissionsBitField.Flags.CreateInstantInvite
];

module.exports = dangerousPermissions;
