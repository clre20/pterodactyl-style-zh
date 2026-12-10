<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Daemon;

use Illuminate\Http\Client\Response;
use Pterodactyl\Models\Node;

final readonly class NodeClient
{
    private function __construct(private DaemonConnection $connection) {}

    public static function forNode(Node $node): self
    {
        return new self(DaemonConnection::forNode($node));
    }

    /** @return array<mixed> */
    public function systemInformation(?int $version = null): array
    {
        $response = $this->connection->request('GET', '/api/system', [
            'query' => $version === null ? [] : ['v' => $version],
        ]);

        return $this->connection->decode($response);
    }

    /**
     * Every server on the node with its state and usage, in one request. Each entry is
     * validated like ServerClient::details(); `configuration.uuid` identifies the server.
     *
     * @return list<array{state?: string, is_suspended?: bool, utilization?: array<string, mixed>, configuration?: array<string, mixed>}>
     */
    public function servers(?int $timeout = null): array
    {
        $response = $this->connection->request('GET', '/api/servers', $timeout === null ? [] : ['timeout' => $timeout], useStatusCode: false);
        $data = $this->connection->decode($response, [
            'data' => ['present', 'array', 'list'],
            'data.*' => ['array'],
            'data.*.state' => ['sometimes', 'string'],
            'data.*.is_suspended' => ['sometimes', 'boolean:strict'],
            'data.*.configuration' => ['sometimes', 'array'],
            'data.*.configuration.uuid' => ['sometimes', 'string'],
            'data.*.utilization' => ['sometimes', 'array'],
            'data.*.utilization.memory_bytes' => ['sometimes', 'integer:strict'],
            'data.*.utilization.cpu_absolute' => ['sometimes', 'numeric:strict'],
            'data.*.utilization.disk_bytes' => ['sometimes', 'integer:strict'],
            'data.*.utilization.uptime' => ['sometimes', 'integer:strict'],
            'data.*.utilization.network' => ['sometimes', 'array'],
            'data.*.utilization.network.rx_bytes' => ['sometimes', 'integer:strict'],
            'data.*.utilization.network.tx_bytes' => ['sometimes', 'integer:strict'],
        ], expectsList: true);

        /** @var list<array{state?: string, is_suspended?: bool, utilization?: array<string, mixed>, configuration?: array<string, mixed>}> $data */
        return $data;
    }

    public function update(Node $node): Response
    {
        return $this->connection->request('POST', '/api/update', ['json' => $node->getConfiguration()]);
    }

    /** @param list<string> $servers */
    public function deauthorize(string $user, array $servers = []): void
    {
        $this->connection->request('POST', '/api/deauthorize-user', ['json' => ['user' => $user, 'servers' => $servers]]);
    }
}
