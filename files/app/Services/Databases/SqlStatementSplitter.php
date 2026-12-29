<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Databases;

use Generator;

/**
 * Splits an SQL dump into statements while reading it, so a large dump never has to be held in
 * memory. A delimiter inside a string, a quoted name or a comment does not end a statement, and
 * the DELIMITER lines that mysqldump writes around triggers and procedures are understood.
 * Comments stay in the statements; MySQL ignores them, and runs the versioned /*! ones it knows.
 */
final class SqlStatementSplitter
{
    private const int CHUNK = 262144;

    /** Bytes kept ahead of the reader, enough for a DELIMITER line or a delimiter. */
    private const int LOOKAHEAD = 1024;

    /** @var resource */
    private $stream;

    private string $buffer = '';

    private int $pos = 0;

    /** @param resource $stream */
    private function __construct($stream)
    {
        $this->stream = $stream;
    }

    /**
     * @param  resource  $stream
     * @return Generator<int, string>
     */
    public static function split($stream): Generator
    {
        return (new self($stream))->statements();
    }

    /** Whether there is more than whitespace and plain comments; a versioned /*! comment is run. */
    private static function meaningful(string $statement): bool
    {
        $stripped = preg_replace(['~/\*(?!!).*?\*/~s', '~(?:^|\n)[ \t]*(?:--(?:[ \t][^\n]*)?|#[^\n]*)~'], '', $statement);

        return mb_trim($stripped ?? $statement) !== '';
    }

    /** @return Generator<int, string> */
    private function statements(): Generator
    {
        $delimiter = ';';
        $statement = '';
        // What the reader is in: null, a quote character, '--' (to the end of the line) or '/*'.
        $inside = null;

        while ($this->fill()) {
            if ($inside === null) {
                // A DELIMITER command is a line of its own, before any statement.
                if (mb_trim($statement) === '' && preg_match('/\G[ \t\r\n]*DELIMITER[ \t]+(\S+)[ \t]*(?:\r?\n|$)/i', $this->buffer, $match, 0, $this->pos) === 1) {
                    $delimiter = $match[1];
                    $this->pos += mb_strlen($match[0]);
                    $statement = '';

                    continue;
                }

                $first = $delimiter[0];
                $stop = strcspn($this->buffer, "'\"`#-/".$first, $this->pos);
                $statement .= mb_substr($this->buffer, $this->pos, $stop);
                $this->pos += $stop;

                if ($this->short()) {
                    continue;
                }

                if (substr_compare($this->buffer, $delimiter, $this->pos, mb_strlen($delimiter)) === 0) {
                    $this->pos += mb_strlen($delimiter);
                    if (self::meaningful($statement)) {
                        yield mb_trim($statement);
                    }
                    $statement = '';

                    continue;
                }

                $char = $this->buffer[$this->pos];
                $next = $this->buffer[$this->pos + 1] ?? '';

                if ($char === "'" || $char === '"' || $char === '`') {
                    $inside = $char;
                } elseif ($char === '#' || ($char === '-' && $next === '-' && ctype_space($this->buffer[$this->pos + 2] ?? ' '))) {
                    $inside = '--';
                } elseif ($char === '/' && $next === '*') {
                    $inside = '/*';
                    $statement .= '/*';
                    $this->pos += 2;

                    continue;
                }

                $statement .= $char;
                $this->pos++;

                continue;
            }

            if ($inside === '--') {
                $end = mb_strpos($this->buffer, "\n", $this->pos);
                $take = $end === false ? mb_strlen($this->buffer) - $this->pos : $end - $this->pos + 1;
                $statement .= mb_substr($this->buffer, $this->pos, $take);
                $this->pos += $take;
                if ($end !== false) {
                    $inside = null;
                }

                continue;
            }

            if ($inside === '/*') {
                $end = mb_strpos($this->buffer, '*/', $this->pos);
                // Keep a trailing "*" in the buffer: the "/" may come with the next read.
                $take = $end === false ? max(0, mb_strlen($this->buffer) - $this->pos - 1) : $end - $this->pos + 2;
                if ($take === 0 && $end === false) {
                    $statement .= mb_substr($this->buffer, $this->pos);
                    $this->pos = mb_strlen($this->buffer);

                    continue;
                }
                $statement .= mb_substr($this->buffer, $this->pos, $take);
                $this->pos += $take;
                if ($end !== false) {
                    $inside = null;
                }

                continue;
            }

            // In a string or a quoted name: up to the closing quote, minding escapes and doubled quotes.
            $stop = strcspn($this->buffer, $inside === '`' ? '`' : $inside.'\\', $this->pos);
            $statement .= mb_substr($this->buffer, $this->pos, $stop);
            $this->pos += $stop;

            if ($this->short()) {
                continue;
            }

            $char = $this->buffer[$this->pos];
            $next = $this->buffer[$this->pos + 1] ?? '';

            if ($char === '\\' || $next === $inside) {
                $statement .= $char.$next;
                $this->pos += 2;

                continue;
            }

            $statement .= $char;
            $this->pos++;
            $inside = null;
        }

        if (self::meaningful($statement)) {
            yield mb_trim($statement);
        }
    }

    /** Reads ahead when the unread part runs short; false once everything has been read. */
    private function fill(): bool
    {
        $left = mb_strlen($this->buffer) - $this->pos;

        if ($left < self::LOOKAHEAD && ! feof($this->stream)) {
            $chunk = fread($this->stream, self::CHUNK);
            $this->buffer = mb_substr($this->buffer, $this->pos).($chunk === false ? '' : $chunk);
            $this->pos = 0;
            $left = mb_strlen($this->buffer);
        }

        return $left > 0;
    }

    /** Too little is left to tell what comes next, and more can still be read. */
    private function short(): bool
    {
        $left = mb_strlen($this->buffer) - $this->pos;

        return $left === 0 || ($left < 8 && ! feof($this->stream));
    }
}
