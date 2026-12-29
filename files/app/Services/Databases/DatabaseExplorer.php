<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Databases;

use Illuminate\Support\Facades\Crypt;
use PDO;
use PDOException;
use PDOStatement;
use Pterodactyl\Exceptions\DisplayException;
use Pterodactyl\Models\Database;
use Throwable;

/**
 * Reads and writes the contents of a server's database (pterodactyl-style-zh): its tables and
 * rows, SQL the user runs, a dump to download and a dump to load. Everything goes through the
 * database's own account, so the database server itself keeps the user inside their database.
 *
 * @phpstan-type Cell array{v: string|null, t?: 'binary'|'truncated'}
 */
final class DatabaseExplorer
{
    /** Longest text a cell shows; the rest is cut off. */
    public const int CELL_LIMIT = 2000;

    /** Rows a query result shows at most. */
    public const int QUERY_ROWS = 500;

    /** Seconds a statement the user runs may take. */
    private const int STATEMENT_SECONDS = 30;

    /** Rows per INSERT in a dump. */
    private const int DUMP_BATCH = 200;

    private function __construct(private readonly PDO $pdo, private readonly string $schema) {}

    /**
     * @throws DisplayException when the panel cannot sign in to the database
     */
    public static function connect(Database $database, bool $buffered = true): self
    {
        $host = $database->host;

        try {
            $pdo = new PDO(
                sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $host->host, $host->port, $database->database),
                $database->username,
                Crypt::decrypt($database->password),
                [
                    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_TIMEOUT => 5,
                    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_NUM,
                    PDO::ATTR_STRINGIFY_FETCHES => true,
                    // One statement at a time: what was asked is what runs.
                    PDO::MYSQL_ATTR_MULTI_STATEMENTS => false,
                    PDO::MYSQL_ATTR_USE_BUFFERED_QUERY => $buffered,
                ],
            );
        } catch (PDOException $exception) {
            throw new DisplayException(self::connectionMessage($exception), $exception);
        }

        return new self($pdo, $database->database);
    }

    public static function quoteName(string $name): string
    {
        return '`'.str_replace('`', '``', $name).'`';
    }

    /** How the MySQL error reads to the user, without the server's internals. */
    public static function errorMessage(PDOException $exception): string
    {
        $info = $exception->errorInfo;

        return is_array($info) && isset($info[2]) ? (string) $info[2] : $exception->getMessage();
    }

    /**
     * @return list<array{name: string, type: string, engine: string|null, rows: int, size: int, collation: string|null}>
     */
    public function tables(): array
    {
        $statement = $this->pdo->prepare(
            'SELECT TABLE_NAME, TABLE_TYPE, ENGINE, TABLE_ROWS, COALESCE(DATA_LENGTH, 0) + COALESCE(INDEX_LENGTH, 0), TABLE_COLLATION
             FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME'
        );
        $statement->execute([$this->schema]);

        return array_map(fn (array $row): array => [
            'name' => (string) $row[0],
            'type' => $row[1] === 'VIEW' ? 'view' : 'table',
            'engine' => $row[2],
            'rows' => (int) $row[3],
            'size' => (int) $row[4],
            'collation' => $row[5],
        ], $statement->fetchAll());
    }

    /** Whether the database has this table or view. */
    public function hasTable(string $table): bool
    {
        $statement = $this->pdo->prepare('SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?');
        $statement->execute([$this->schema, $table]);

        return $statement->fetchColumn() !== false;
    }

    /**
     * @return list<array{name: string, type: string, nullable: bool, key: string, default: string|null, extra: string}>
     */
    public function columns(string $table): array
    {
        $statement = $this->pdo->prepare(
            'SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_KEY, COLUMN_DEFAULT, EXTRA
             FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION'
        );
        $statement->execute([$this->schema, $table]);

        return array_map(fn (array $row): array => [
            'name' => (string) $row[0],
            'type' => (string) $row[1],
            'nullable' => $row[2] === 'YES',
            'key' => (string) $row[3],
            'default' => $row[4],
            'extra' => (string) $row[5],
        ], $statement->fetchAll());
    }

    /**
     * A page of a table's rows. The columns given to sort by must be the table's own.
     *
     * @return array{total: int, estimated: bool, rows: list<list<Cell>>}
     */
    public function rows(string $table, int $page, int $perPage, ?string $sort, bool $descending): array
    {
        $quoted = self::quoteName($table);
        $estimate = $this->pdo->prepare('SELECT TABLE_ROWS FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?');
        $estimate->execute([$this->schema, $table]);
        $estimated = (int) $estimate->fetchColumn();

        // Counting a very large InnoDB table reads all of it; past a million rows the estimate will do.
        $exact = $estimated < 1_000_000;
        $total = $exact ? (int) $this->pdo->query("SELECT COUNT(*) FROM $quoted")->fetchColumn() : $estimated;

        $order = $sort !== null ? ' ORDER BY '.self::quoteName($sort).($descending ? ' DESC' : ' ASC') : '';
        $offset = max(0, ($page - 1) * $perPage);
        $result = $this->pdo->query("SELECT * FROM $quoted$order LIMIT $perPage OFFSET $offset");

        return [
            'total' => $total,
            'estimated' => ! $exact,
            'rows' => array_map(fn (array $row): array => array_map(self::cell(...), $row), $result->fetchAll()),
        ];
    }

    /** The statement that creates the table or view, as the database prints it. */
    public function createStatement(string $table, string $type): string
    {
        $row = $this->pdo->query(($type === 'view' ? 'SHOW CREATE VIEW ' : 'SHOW CREATE TABLE ').self::quoteName($table))->fetch();

        return is_array($row) ? (string) ($row[1] ?? '') : '';
    }

    /**
     * Runs one statement. A statement that returns rows shows the first ones; any other shows
     * how many rows it changed.
     *
     * @return array{columns: list<string>, rows: list<list<Cell>>, affected: int|null, truncated: bool, duration: float}
     */
    public function run(string $sql): array
    {
        $this->limitStatementTime();
        $started = microtime(true);
        $statement = $this->pdo->query($sql);
        $columns = [];
        $rows = [];
        $truncated = false;

        if ($statement instanceof PDOStatement && $statement->columnCount() > 0) {
            for ($index = 0; $index < $statement->columnCount(); $index++) {
                $meta = $statement->getColumnMeta($index);
                $columns[] = is_array($meta) ? (string) $meta['name'] : "#$index";
            }

            while (($row = $statement->fetch()) !== false) {
                if (count($rows) >= self::QUERY_ROWS) {
                    $truncated = true;
                    break;
                }
                $rows[] = array_map(self::cell(...), $row);
            }
            $statement->closeCursor();
        }

        return [
            'columns' => $columns,
            'rows' => $rows,
            'affected' => $columns === [] && $statement instanceof PDOStatement ? $statement->rowCount() : null,
            'truncated' => $truncated,
            'duration' => round((microtime(true) - $started) * 1000, 1),
        ];
    }

    /**
     * Writes the database as SQL: each table with its rows, then each view.
     *
     * @param  callable(string): void  $write
     */
    public function dump(callable $write, string $panel): void
    {
        $tables = $this->tables();
        $write(sprintf(
            "-- %s SQL dump\n-- Database: %s\n-- Created: %s\n\nSET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS = 0;\nSET SQL_MODE = 'NO_AUTO_VALUE_ON_ZERO';\n\n",
            $panel,
            $this->schema,
            now()->toIso8601String(),
        ));

        foreach ($tables as $table) {
            if ($table['type'] !== 'table') {
                continue;
            }

            $name = self::quoteName($table['name']);
            $write("--\n-- Table $name\n--\n\nDROP TABLE IF EXISTS $name;\n".$this->createStatement($table['name'], 'table').";\n\n");

            // A second, unbuffered connection would be needed to stream; pages keep memory bounded instead.
            $offset = 0;
            do {
                $rows = $this->pdo->query("SELECT * FROM $name LIMIT ".(self::DUMP_BATCH * 10)." OFFSET $offset")->fetchAll();
                foreach (array_chunk($rows, self::DUMP_BATCH) as $batch) {
                    $values = array_map(fn (array $row): string => '('.implode(', ', array_map($this->literal(...), $row)).')', $batch);
                    $write("INSERT INTO $name VALUES\n".implode(",\n", $values).";\n");
                }
                $offset += count($rows);
            } while (count($rows) === self::DUMP_BATCH * 10);

            $write("\n");
        }

        foreach ($tables as $table) {
            if ($table['type'] === 'view') {
                $name = self::quoteName($table['name']);
                // The view's definer is an account of this database server; leave it to whoever loads the dump.
                $create = preg_replace('/\sDEFINER=`[^`]*`@`[^`]*`/', '', $this->createStatement($table['name'], 'view'));
                $write("DROP VIEW IF EXISTS $name;\n$create;\n\n");
            }
        }

        $write("SET FOREIGN_KEY_CHECKS = 1;\n");
    }

    /**
     * Runs every statement of a dump, stopping at the first one that fails. With $wipe the tables
     * and views already there are dropped first.
     *
     * @param  resource  $stream
     * @return array{executed: int, error: array{statement: int, message: string, sql: string}|null}
     */
    public function import($stream, bool $wipe): array
    {
        $this->pdo->exec('SET FOREIGN_KEY_CHECKS = 0');

        if ($wipe) {
            $this->wipe();
        }

        $executed = 0;
        $error = null;

        try {
            foreach (SqlStatementSplitter::split($stream) as $sql) {
                try {
                    $statement = $this->pdo->query($sql);
                    if ($statement instanceof PDOStatement) {
                        $statement->closeCursor();
                    }
                } catch (PDOException $exception) {
                    $error = [
                        'statement' => $executed + 1,
                        'message' => $exception->errorInfo[2] ?? $exception->getMessage(),
                        'sql' => mb_strimwidth($sql, 0, 400, '…'),
                    ];
                    break;
                }
                $executed++;
            }
        } finally {
            try {
                $this->pdo->exec('SET FOREIGN_KEY_CHECKS = 1');
            } catch (Throwable) {
                // The connection is closed with the request anyway.
            }
        }

        return ['executed' => $executed, 'error' => $error];
    }

    /** Drops every view and table of the database. */
    public function wipe(): int
    {
        $tables = $this->tables();
        foreach ($tables as $table) {
            $this->pdo->exec(($table['type'] === 'view' ? 'DROP VIEW IF EXISTS ' : 'DROP TABLE IF EXISTS ').self::quoteName($table['name']));
        }

        return count($tables);
    }

    private static function connectionMessage(PDOException $exception): string
    {
        $code = (int) ($exception->errorInfo[1] ?? $exception->getCode());

        return match ($code) {
            1044, 1045 => __('The panel could not sign in to this database. If it only accepts connections from certain addresses, allow the panel\'s address too.'),
            2002, 2003, 2005, 2006 => __('The database server could not be reached from the panel.'),
            default => __('The database could not be opened: :message', ['message' => self::errorMessage($exception)]),
        };
    }

    /**
     * A cell as the browser shows it: text, NULL, or binary data shown as hex.
     *
     * @return Cell
     */
    private static function cell(mixed $value): array
    {
        if ($value === null) {
            return ['v' => null];
        }

        $text = (string) $value;
        if (! mb_check_encoding($text, 'UTF-8')) {
            return ['v' => '0x'.bin2hex(mb_substr($text, 0, 64)).(mb_strlen($text) > 64 ? '…' : ''), 't' => 'binary'];
        }

        if (mb_strlen($text) > self::CELL_LIMIT) {
            return ['v' => mb_substr($text, 0, self::CELL_LIMIT), 't' => 'truncated'];
        }

        return ['v' => $text];
    }

    /** A value as SQL: NULL, text in quotes, or binary data as a hex literal. */
    private function literal(mixed $value): string
    {
        if ($value === null) {
            return 'NULL';
        }

        $text = (string) $value;
        if ($text !== '' && ! mb_check_encoding($text, 'UTF-8')) {
            return '0x'.bin2hex($text);
        }

        return $this->pdo->quote($text);
    }

    private function limitStatementTime(): void
    {
        // MariaDB and MySQL name the limit differently; whichever the server does not know fails quietly.
        foreach (['SET SESSION max_statement_time = '.self::STATEMENT_SECONDS, 'SET SESSION max_execution_time = '.(self::STATEMENT_SECONDS * 1000)] as $sql) {
            try {
                $this->pdo->exec($sql);
            } catch (PDOException) {
                // Not this server's variable.
            }
        }
    }
}
