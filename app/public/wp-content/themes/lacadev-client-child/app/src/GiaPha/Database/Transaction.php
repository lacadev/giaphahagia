<?php
/**
 * Quản lý transaction InnoDB (hỗ trợ savepoint lồng nhau và tự rollback khi trả WP_Error).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Database;

use RuntimeException;
use Throwable;
use WP_Error;

if (!defined('ABSPATH')) {
    exit;
}

final class Transaction
{
    private static int $depth = 0;

    public static function depth(): int
    {
        return self::$depth;
    }

    /**
     * Chạy closure trong transaction InnoDB.
     * Nếu closure trả về WP_Error hoặc ném exception thì tự động rollback.
     *
     * @template T
     * @param callable(): T $callback
     * @return T
     */
    public static function run(callable $callback)
    {
        global $wpdb;

        $isRoot    = self::$depth === 0;
        $savepoint = 'gp_sp_' . self::$depth;

        $started = $isRoot
            ? $wpdb->query('START TRANSACTION')
            : $wpdb->query("SAVEPOINT {$savepoint}");

        if ($started === false) {
            throw new RuntimeException(
                sprintf('Failed to start database transaction: %s', (string) $wpdb->last_error)
            );
        }

        self::$depth++;
        $finished = false;

        try {
            $result = $callback();

            if ($result instanceof WP_Error) {
                self::rollbackLevel($isRoot, $savepoint);
                self::$depth--;
                $finished = true;
                return $result;
            }

            $committed = $isRoot
                ? $wpdb->query('COMMIT')
                : $wpdb->query("RELEASE SAVEPOINT {$savepoint}");

            if ($committed === false) {
                self::rollbackLevel($isRoot, $savepoint);
                self::$depth--;
                $finished = true;
                throw new RuntimeException(
                    sprintf('Failed to commit database transaction: %s', (string) $wpdb->last_error)
                );
            }

            self::$depth--;
            $finished = true;
            return $result;
        } catch (Throwable $e) {
            if (!$finished) {
                self::rollbackLevel($isRoot, $savepoint);
                self::$depth--;
            }
            throw $e;
        }
    }

    private static function rollbackLevel(bool $isRoot, string $savepoint): void
    {
        global $wpdb;

        if ($isRoot) {
            $wpdb->query('ROLLBACK');
        } else {
            $wpdb->query("ROLLBACK TO SAVEPOINT {$savepoint}");
            $wpdb->query("RELEASE SAVEPOINT {$savepoint}");
        }
    }
}
