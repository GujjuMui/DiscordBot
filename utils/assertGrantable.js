// Shared safety check for every path where the bot grants a role
// to a member on their own action (Verify button, self-roles,
// tryout pass, clan application) or from configuration
// (/verification config verified_role, /selfroles faction-add).
//
// Returns an error string when the role must not be granted this
// way, or null when it is safe. This is the backstop that keeps a
// misconfigured or later-edited privileged role from becoming
// self-serve: even if an admin points a feature at an admin role,
// the grant is refused at click time.
const dangerousPermissions = require("../config/dangerousPermissions");

module.exports = function assertGrantable(guild, role) {
    if (!guild || !role) {
        return "That role no longer exists.";
    }
    if (role.id === guild.id) {
        return "The @everyone role cannot be granted.";
    }
    if (role.managed) {
        return "That role is managed by an integration and cannot be granted.";
    }
    if (dangerousPermissions.some(permission => role.permissions?.has(permission))) {
        return "That role contains dangerous permissions and cannot be granted this way.";
    }
    const botHighest = guild.members?.me?.roles?.highest?.position;
    if (typeof botHighest === "number" && role.position >= botHighest) {
        return "That role is equal to or higher than my highest role.";
    }
    return null;
};
