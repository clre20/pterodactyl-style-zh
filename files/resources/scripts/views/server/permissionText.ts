import { __ } from '@/i18n';

/**
 * The core subuser permissions as the panel shows them. The catalogue comes from the server in English
 * (Permission::$permissions); extension permissions keep the text their extension sends.
 */
const groupTitles = new Map<string, string>([
    ['websocket', __('websocket')],
    ['control', __('control')],
    // "user" alone is an admin user elsewhere; this group is about subusers.
    ['user', __('user', { context: 'permission' })],
    ['file', __('file')],
    ['backup', __('backup')],
    ['allocation', __('allocation')],
    ['startup', __('startup')],
    ['database', __('database')],
    ['schedule', __('schedule')],
    ['settings', __('settings')],
    ['activity', __('activity')],
    // pterodactyl-style-zh
    ['tools', __('tools', { context: 'permission' })],
    ['minecraft', __('minecraft', { context: 'permission' })],
]);

const descriptions = new Map<string, string>([
    [
        'websocket',
        __(
            'Allows the user to connect to the server websocket, giving them access to view console output and realtime server stats.'
        ),
    ],
    [
        'control',
        __("Permissions that control a user's ability to control the power state of a server, or send commands."),
    ],
    [
        'user',
        __(
            'Permissions that allow a user to manage other subusers on a server. They will never be able to edit their own account, or assign permissions they do not have themselves.'
        ),
    ],
    ['file', __("Permissions that control a user's ability to modify the filesystem for this server.")],
    ['backup', __("Permissions that control a user's ability to generate and manage server backups.")],
    ['allocation', __("Permissions that control a user's ability to modify the port allocations for this server.")],
    ['startup', __("Permissions that control a user's ability to view this server's startup parameters.")],
    ['database', __("Permissions that control a user's access to the database management for this server.")],
    ['schedule', __("Permissions that control a user's access to the schedule management for this server.")],
    ['settings', __("Permissions that control a user's access to the settings for this server.")],
    ['activity', __("Permissions that control a user's access to the server activity logs.")],
    [
        'tools',
        __(
            'Permissions for the extra server tools of this panel: quick commands, the startup command, switching the core and the contents of databases.'
        ),
    ],
    [
        'minecraft',
        __(
            'Permissions for the Minecraft page: players, mods and plugins, versions, the MOTD, settings and crash analysis.'
        ),
    ],
    [
        'tools.quick-commands',
        __(
            'Allows a user to add, change and remove the quick commands of the console. Pressing them only needs control.console.'
        ),
    ],
    [
        'tools.startup-command',
        __(
            'Allows a user to write the startup command of the server, where an administrator allows it. Also needs startup.update.'
        ),
    ],
    [
        'tools.switch-core',
        __(
            'Allows a user to move the server to another core (egg) an administrator grouped with it. Also needs settings.reinstall.'
        ),
    ],
    [
        'tools.database-browse',
        __(
            'Allows a user to see the tables and rows of the databases and download them. Also needs database.view_password.'
        ),
    ],
    [
        'tools.database-write',
        __('Allows a user to run SQL on the databases and load SQL files into them. Also needs database.update.'),
    ],
    [
        'minecraft.players',
        __('Allows a user to manage the whitelist, operators and bans, and act on players who are online.'),
    ],
    [
        'minecraft.addons',
        __(
            'Allows a user to install, turn on or off and delete mods and plugins. Also needs the file permissions for each action.'
        ),
    ],
    ['minecraft.version', __('Allows a user to change the game version and install another server core.')],
    ['minecraft.motd', __('Allows a user to design the MOTD shown in the multiplayer list.')],
    ['minecraft.settings', __('Allows a user to change server.properties.')],
    ['minecraft.crash', __('Allows a user to read the logs and crash reports and have them analysed.')],
    ['websocket.connect', __('Allows a user to connect to the websocket instance for a server to stream the console.')],
    ['control.console', __('Allows a user to send commands to the server instance via the console.')],
    ['control.start', __('Allows a user to start the server if it is stopped.')],
    ['control.stop', __('Allows a user to stop a server if it is running.')],
    [
        'control.restart',
        __(
            'Allows a user to perform a server restart. This allows them to start the server if it is offline, but not put the server in a completely stopped state.'
        ),
    ],
    ['user.create', __('Allows a user to create new subusers for the server.')],
    ['user.read', __('Allows the user to view subusers and their permissions for the server.')],
    ['user.update', __('Allows a user to modify other subusers.')],
    ['user.delete', __('Allows a user to delete a subuser from the server.')],
    [
        'file.create',
        __(
            'Allows a user to create additional files and folders via the Panel. Uploading, pulling remote files, and decompressing archives also require the update permission.'
        ),
    ],
    [
        'file.read',
        __('Allows a user to view the contents of a directory, but not view the contents of or download files.'),
    ],
    [
        'file.read-content',
        __('Allows a user to view the contents of a given file. This will also allow the user to download files.'),
    ],
    ['file.update', __('Allows a user to update the contents of an existing file or directory.')],
    ['file.delete', __('Allows a user to delete files or directories.')],
    [
        'file.archive',
        __(
            'Allows a user to archive the contents of a directory as well as decompress existing archives on the system.'
        ),
    ],
    [
        'file.sftp',
        __('Allows a user to connect to SFTP and manage server files using the other assigned file permissions.'),
    ],
    ['backup.create', __('Allows a user to create new backups for this server.')],
    ['backup.read', __('Allows a user to view all backups that exist for this server.')],
    ['backup.delete', __('Allows a user to remove backups from the system.')],
    [
        'backup.download',
        __(
            'Allows a user to download a backup for the server. Danger: this allows a user to access all files for the server in the backup.'
        ),
    ],
    [
        'backup.restore',
        __(
            'Allows a user to restore a backup for the server. Danger: this allows the user to delete all of the server files in the process.'
        ),
    ],
    [
        'allocation.read',
        __(
            'Allows a user to view all allocations currently assigned to this server. Users with any level of access to this server can always view the primary allocation.'
        ),
    ],
    ['allocation.create', __('Allows a user to assign additional allocations to the server.')],
    [
        'allocation.update',
        __('Allows a user to change the primary server allocation and attach notes to each allocation.'),
    ],
    ['allocation.delete', __('Allows a user to delete an allocation from the server.')],
    ['startup.read', __('Allows a user to view the startup variables for a server.')],
    ['startup.update', __('Allows a user to modify the startup variables for the server.')],
    ['startup.docker-image', __('Allows a user to modify the Docker image used when running the server.')],
    ['database.create', __('Allows a user to create a new database for this server.')],
    ['database.read', __('Allows a user to view the database associated with this server.')],
    [
        'database.update',
        __(
            'Allows a user to rotate the password on a database instance. If the user does not have the view_password permission they will not see the updated password.'
        ),
    ],
    ['database.delete', __('Allows a user to remove a database instance from this server.')],
    [
        'database.view_password',
        __('Allows a user to view the password associated with a database instance for this server.'),
    ],
    ['schedule.create', __('Allows a user to create new schedules for this server.')],
    ['schedule.read', __('Allows a user to view schedules and the tasks associated with them for this server.')],
    ['schedule.update', __('Allows a user to update schedules and schedule tasks for this server.')],
    ['schedule.delete', __('Allows a user to delete schedules for this server.')],
    ['settings.rename', __('Allows a user to rename this server and change the description of it.')],
    ['settings.reinstall', __('Allows a user to trigger a reinstall of this server.')],
    ['activity.read', __('Allows a user to view the activity logs for the server.')],
]);

const keyLabels = new Map<string, string>([
    ['archive', __('archive')],
    ['connect', __('connect')],
    ['console', __('console')],
    ['create', __('create')],
    ['delete', __('delete')],
    ['docker-image', __('docker-image')],
    ['download', __('download')],
    ['read', __('read')],
    ['read-content', __('read-content')],
    ['reinstall', __('reinstall')],
    ['rename', __('rename')],
    ['restart', __('restart')],
    ['restore', __('restore')],
    ['sftp', __('sftp')],
    ['start', __('start')],
    ['stop', __('stop')],
    ['update', __('update')],
    ['view_password', __('view_password')],
    ['quick-commands', __('quick-commands')],
    ['startup-command', __('startup-command')],
    ['switch-core', __('switch-core')],
    ['database-browse', __('database-browse')],
    ['database-write', __('database-write')],
    ['players', __('players')],
    ['addons', __('addons')],
    ['version', __('version')],
    ['motd', __('motd')],
    ['settings', __('settings', { context: 'permission' })],
    ['crash', __('crash')],
]);

/** A permission group's name for display, such as `control`. */
export const permissionGroupTitle = (group: string): string => groupTitles.get(group) ?? group;

/** The description of a group (`control`) or permission (`control.start`), or the server's text. */
export const permissionDescription = (key: string, fallback: string): string => descriptions.get(key) ?? fallback;

/** A permission's name within its group for display, such as `start`. */
export const permissionLabel = (group: string, key: string): string =>
    descriptions.has(`${group}.${key}`) ? (keyLabels.get(key) ?? key) : key;
