<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Route;
use Pterodactyl\Enum\ResourceLimit;
use Pterodactyl\Http\Controllers\Api\Client;
use Pterodactyl\Http\Controllers\Api\Client\AccountController;
use Pterodactyl\Http\Controllers\Api\Client\ActivityLogController;
use Pterodactyl\Http\Controllers\Api\Client\ActivityLogFilterController;
use Pterodactyl\Http\Controllers\Api\Client\ApiKeyController;
use Pterodactyl\Http\Controllers\Api\Client\ClientController;
use Pterodactyl\Http\Controllers\Api\Client\ExtensionProgressController;
use Pterodactyl\Http\Controllers\Api\Client\Servers\BackupController;
use Pterodactyl\Http\Controllers\Api\Client\Servers\CommandController;
use Pterodactyl\Http\Controllers\Api\Client\Servers\DatabaseController;
use Pterodactyl\Http\Controllers\Api\Client\Servers\FileController;
use Pterodactyl\Http\Controllers\Api\Client\Servers\FileUploadController;
use Pterodactyl\Http\Controllers\Api\Client\Servers\LogController;
use Pterodactyl\Http\Controllers\Api\Client\Servers\MinecraftController;
use Pterodactyl\Http\Controllers\Api\Client\Servers\NetworkAllocationController;
use Pterodactyl\Http\Controllers\Api\Client\Servers\PowerController;
use Pterodactyl\Http\Controllers\Api\Client\Servers\ResourceUtilizationController;
use Pterodactyl\Http\Controllers\Api\Client\Servers\ScheduleController;
use Pterodactyl\Http\Controllers\Api\Client\Servers\ScheduleTaskController;
use Pterodactyl\Http\Controllers\Api\Client\Servers\ServerController;
use Pterodactyl\Http\Controllers\Api\Client\Servers\SettingsController;
use Pterodactyl\Http\Controllers\Api\Client\Servers\StartupController;
use Pterodactyl\Http\Controllers\Api\Client\Servers\SubuserController;
use Pterodactyl\Http\Controllers\Api\Client\Servers\WebsocketController;
use Pterodactyl\Http\Controllers\Api\Client\SSHKeyController;
use Pterodactyl\Http\Controllers\Api\Client\TwoFactorController;
use Pterodactyl\Http\Middleware\Activity\AccountSubject;
use Pterodactyl\Http\Middleware\Activity\ServerSubject;
use Pterodactyl\Http\Middleware\Api\Client\Server\AuthenticateServerAccess;
use Pterodactyl\Http\Middleware\Api\Client\Server\ResourceBelongsToServer;
use Pterodactyl\Http\Middleware\RequireTwoFactorAuthentication;

/*
|--------------------------------------------------------------------------
| Client Control API
|--------------------------------------------------------------------------
|
| Endpoint: /api/client
|
*/
Route::get('/', [ClientController::class, 'index'])->name('api:client.index');
Route::get('/permissions', [ClientController::class, 'permissions']);
Route::get('/resources', Client\ResourceOverviewController::class)->name('api:client.resources');

// Self-service servers (pterodactyl-style-zh). Outside the server group so an owner can still
// delete a server whose install failed; QuotaController checks access and server state itself.
Route::get('/quota', [Client\QuotaController::class, 'index'])->name('api:client.quota');
Route::post('/quota/servers', [Client\QuotaController::class, 'store'])->middleware('throttle:10,1');
Route::get('/servers/{server}/quota', [Client\QuotaController::class, 'show']);
Route::put('/servers/{server}/quota', [Client\QuotaController::class, 'update'])->middleware('throttle:10,1');
Route::delete('/servers/{server}/quota', [Client\QuotaController::class, 'destroy'])->middleware('throttle:10,1');
Route::get('/extension-progress/{extension}/{job}', [ExtensionProgressController::class, 'user'])->where('extension', '[a-z][a-z0-9-]{0,47}')->whereUuid('job')->name('api:client.extension-progress');

Route::prefix('/account')->middleware(AccountSubject::class)->group(function (): void {
    Route::prefix('/')->withoutMiddleware(RequireTwoFactorAuthentication::class)->group(function (): void {
        Route::get('/', [AccountController::class, 'index'])->name('api:client.account');
        Route::get('/two-factor', [TwoFactorController::class, 'index']);
        Route::post('/two-factor', [TwoFactorController::class, 'store']);
        Route::post('/two-factor/disable', [TwoFactorController::class, 'delete']);
        // Reachable while two-factor setup is still required, so that page can be read.
        Route::put('/language', [AccountController::class, 'updateLanguage'])->name('api:client.account.update-language');
    });

    Route::put('/email', [AccountController::class, 'updateEmail'])
        ->middleware('throttle')
        ->name('api:client.account.update-email');
    Route::put('/password', [AccountController::class, 'updatePassword'])->name('api:client.account.update-password');
    Route::post('/avatar', [AccountController::class, 'updateAvatar'])->name('api:client.account.update-avatar');
    Route::delete('/avatar', [AccountController::class, 'deleteAvatar'])->name('api:client.account.delete-avatar');

    Route::get('/activity', ActivityLogController::class)->name('api:client.account.activity');
    Route::get('/activity/filters', ActivityLogFilterController::class)->name('api:client.account.activity.filters');

    Route::get('/api-keys', [ApiKeyController::class, 'index']);
    Route::post('/api-keys', [ApiKeyController::class, 'store']);
    Route::delete('/api-keys/{identifier}', [ApiKeyController::class, 'delete']);
    // pterodactyl-style-zh: limiting a key to some servers and permissions.
    Route::get('/api-keys/scopes', [Client\ApiKeyScopeController::class, 'index']);
    Route::put('/api-keys/{identifier}/scopes', [Client\ApiKeyScopeController::class, 'update']);

    Route::prefix('/ssh-keys')->group(function (): void {
        Route::get('/', [SSHKeyController::class, 'index']);
        Route::post('/', [SSHKeyController::class, 'store']);
        Route::post('/remove', [SSHKeyController::class, 'delete']);
    });
});

/*
|--------------------------------------------------------------------------
| Client Control API
|--------------------------------------------------------------------------
|
| Endpoint: /api/client/servers/{server}
|
*/
Route::group([
    'prefix' => '/servers/{server}',
    'middleware' => [
        ServerSubject::class,
        AuthenticateServerAccess::class,
        ResourceBelongsToServer::class,
        // pterodactyl-style-zh: an API key limited to some servers cannot reach the others.
        Pterodactyl\Http\Middleware\Api\Client\Server\EnforceApiKeyScope::class,
    ],
], function (): void {
    Route::get('/', [ServerController::class, 'index'])->name('api:client:server.view');
    Route::middleware([ResourceLimit::Websocket->middleware()])
        ->get('/websocket', WebsocketController::class)
        ->name('api:client:server.ws');
    Route::get('/resources', ResourceUtilizationController::class)->name('api:client:server.resources');
    Route::get('/logs', LogController::class)->name('api:client:server.logs');
    Route::get('/extension-progress/{extension}/{job}', [ExtensionProgressController::class, 'server'])->where('extension', '[a-z][a-z0-9-]{0,47}')->whereUuid('job')->name('api:client:server.extension-progress');
    Route::get('/activity', Client\Servers\ActivityLogController::class)->name('api:client:server.activity');
    Route::get('/activity/filters', Client\Servers\ActivityLogFilterController::class)->name('api:client:server.activity.filters');

    Route::post('/command', [CommandController::class, 'index']);
    Route::get('/quick-commands', [Client\Servers\QuickCommandController::class, 'index']);
    Route::put('/quick-commands', [Client\Servers\QuickCommandController::class, 'update'])->middleware('throttle:30,1');
    Route::post('/power', [PowerController::class, 'index']);

    Route::group(['prefix' => '/databases'], function (): void {
        Route::get('/', [DatabaseController::class, 'index']);
        Route::middleware([ResourceLimit::Database->middleware()])
            ->post('/', [DatabaseController::class, 'store']);
        Route::post('/{database}/rotate-password', [DatabaseController::class, 'rotatePassword']);
        Route::delete('/{database}', [DatabaseController::class, 'delete']);

        // pterodactyl-style-zh: the database's contents.
        Route::get('/{database}/explorer/tables', [Client\Servers\DatabaseExplorerController::class, 'tables']);
        Route::get('/{database}/explorer/tables/{table}', [Client\Servers\DatabaseExplorerController::class, 'table'])->where('table', '[^/]{1,64}');
        Route::post('/{database}/explorer/query', [Client\Servers\DatabaseExplorerController::class, 'query'])->middleware('throttle:60,1');
        Route::get('/{database}/explorer/export', [Client\Servers\DatabaseExplorerController::class, 'export'])->middleware('throttle:10,1');
        Route::post('/{database}/explorer/import', [Client\Servers\DatabaseExplorerController::class, 'import'])->middleware('throttle:10,1');
    });

    Route::group(['prefix' => '/files'], function (): void {
        Route::get('/list', [FileController::class, 'directory']);
        Route::get('/contents', [FileController::class, 'contents']);
        Route::get('/download', [FileController::class, 'download']);
        Route::put('/rename', [FileController::class, 'rename']);
        Route::post('/copy', [FileController::class, 'copy']);
        Route::post('/write', [FileController::class, 'write']);
        Route::post('/compress', [FileController::class, 'compress']);
        Route::post('/decompress', [FileController::class, 'decompress']);
        Route::post('/unarchive', [Client\Servers\UnarchiveController::class, 'start']);
        Route::post('/unarchive/resolve', [Client\Servers\UnarchiveController::class, 'resolve']);
        Route::post('/unarchive/cancel', [Client\Servers\UnarchiveController::class, 'cancel']);
        Route::post('/delete', [FileController::class, 'delete']);
        Route::post('/create-folder', [FileController::class, 'create']);
        Route::post('/chmod', [FileController::class, 'chmod']);
        Route::middleware([ResourceLimit::FilePull->middleware()])
            ->post('/pull', [FileController::class, 'pull']);
        Route::get('/upload', FileUploadController::class);
    });

    Route::group(['prefix' => '/schedules'], function (): void {
        Route::get('/', [ScheduleController::class, 'index']);
        Route::middleware([ResourceLimit::Schedule->middleware()])
            ->post('/', [ScheduleController::class, 'store']);
        Route::get('/{schedule}', [ScheduleController::class, 'view']);
        Route::post('/{schedule}', [ScheduleController::class, 'update']);
        Route::post('/{schedule}/execute', [ScheduleController::class, 'execute']);
        Route::delete('/{schedule}', [ScheduleController::class, 'delete']);

        Route::post('/{schedule}/tasks', [ScheduleTaskController::class, 'store']);
        Route::post('/{schedule}/tasks/{task}', [ScheduleTaskController::class, 'update']);
        Route::delete('/{schedule}/tasks/{task}', [ScheduleTaskController::class, 'delete']);
    });

    Route::group(['prefix' => '/network'], function (): void {
        Route::get('/allocations', [NetworkAllocationController::class, 'index']);
        Route::middleware([ResourceLimit::Allocation->middleware()])
            ->post('/allocations', [NetworkAllocationController::class, 'store']);
        Route::post('/allocations/{allocation}', [NetworkAllocationController::class, 'update']);
        Route::post('/allocations/{allocation}/primary', [NetworkAllocationController::class, 'setPrimary']);
        Route::delete('/allocations/{allocation}', [NetworkAllocationController::class, 'delete']);
    });

    Route::group(['prefix' => '/users'], function (): void {
        Route::get('/', [SubuserController::class, 'index']);
        Route::middleware([ResourceLimit::Subuser->middleware()])
            ->post('/', [SubuserController::class, 'store']);
        Route::get('/{user}', [SubuserController::class, 'view']);
        Route::post('/{user}', [SubuserController::class, 'update']);
        Route::delete('/{user}', [SubuserController::class, 'delete']);
    });

    Route::group(['prefix' => '/backups'], function (): void {
        Route::get('/', [BackupController::class, 'index']);
        Route::post('/', [BackupController::class, 'store']);
        Route::get('/{backup}', [BackupController::class, 'view']);
        Route::get('/{backup}/download', [BackupController::class, 'download']);
        Route::post('/{backup}/lock', [BackupController::class, 'toggleLock']);
        Route::middleware([ResourceLimit::Backup->middleware()])
            ->post('/{backup}/restore', [BackupController::class, 'restore']);
        Route::delete('/{backup}', [BackupController::class, 'delete']);
    });

    Route::group(['prefix' => '/startup'], function (): void {
        Route::get('/', [StartupController::class, 'index']);
        Route::put('/variable', [StartupController::class, 'update']);
        Route::put('/command', [StartupController::class, 'command']);
    });

    Route::group(['prefix' => '/minecraft'], function (): void {
        Route::get('/status', [MinecraftController::class, 'status']);
        Route::get('/lists', [MinecraftController::class, 'lists']);
        Route::post('/lists/{list}', [MinecraftController::class, 'updateList'])->whereIn('list', ['whitelist', 'ops', 'banned']);
        Route::post('/kick', [MinecraftController::class, 'kick']);
        Route::post('/whitelist', [MinecraftController::class, 'whitelist']);
        Route::get('/properties', [MinecraftController::class, 'properties']);
        Route::put('/properties', [MinecraftController::class, 'updateProperties']);

        Route::get('/addons', [Client\Servers\MinecraftToolsController::class, 'addons']);
        Route::post('/addons/toggle', [Client\Servers\MinecraftToolsController::class, 'toggle']);
        Route::post('/addons/delete', [Client\Servers\MinecraftToolsController::class, 'delete']);
        Route::post('/addons/install', [Client\Servers\MinecraftToolsController::class, 'install'])->middleware('throttle:30,1');
        Route::get('/modrinth/search', [Client\Servers\MinecraftToolsController::class, 'search'])->middleware('throttle:60,1');
        Route::get('/modrinth/projects/{project}/versions', [Client\Servers\MinecraftToolsController::class, 'projectVersions'])->middleware('throttle:60,1');
        Route::get('/versions', [Client\Servers\MinecraftToolsController::class, 'versions']);
        Route::get('/sources', [Client\Servers\MinecraftToolsController::class, 'sources']);
        Route::get('/icon', [Client\Servers\MinecraftToolsController::class, 'icon']);
        Route::get('/curseforge/search', [Client\Servers\MinecraftToolsController::class, 'curseforgeSearch'])->middleware('throttle:60,1');
        Route::get('/curseforge/projects/{project}/files', [Client\Servers\MinecraftToolsController::class, 'curseforgeFiles'])->middleware('throttle:60,1');
        Route::get('/cores', [Client\Servers\CoreInstallerController::class, 'types']);
        Route::get('/cores/install', [Client\Servers\CoreInstallerController::class, 'progress']);
        Route::post('/cores/install', [Client\Servers\CoreInstallerController::class, 'install'])->middleware('throttle:10,1');
        Route::get('/cores/{type}', [Client\Servers\CoreInstallerController::class, 'versions'])->where('type', '[A-Z0-9_]{2,32}');
        Route::get('/cores/{type}/{version}', [Client\Servers\CoreInstallerController::class, 'builds'])->where('type', '[A-Z0-9_]{2,32}')->where('version', '[\w.+\-]{1,48}');
        Route::get('/logs', [Client\Servers\MinecraftToolsController::class, 'logs']);
        Route::get('/logs/read', [Client\Servers\MinecraftToolsController::class, 'log']);
    });

    Route::group(['prefix' => '/settings'], function (): void {
        Route::post('/rename', [SettingsController::class, 'rename']);
        Route::post('/reinstall', [SettingsController::class, 'reinstall']);
        Route::put('/docker-image', [SettingsController::class, 'dockerImage']);
        // pterodactyl-style-zh: move to another egg that shares a tag with this one.
        Route::get('/eggs', [Client\Servers\EggSwitchController::class, 'index']);
        Route::put('/egg', [Client\Servers\EggSwitchController::class, 'update'])->middleware('throttle:5,1');
    });
});
