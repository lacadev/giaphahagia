<?php
/**
 * Xuất dữ liệu gia phả sang chuẩn GEDCOM 5.5.1 (UTF-8) — GP-08 P6.
 *
 * Bao gồm:
 * - INDI: NAME, SEX, BIRT (DATE + TIME), DEAT (DATE + TIME), BURI (PLAC + MAP/LATI/LONG), NOTE
 * - FAM: HUSB, WIFE, CHIL dựng từ bảng quan hệ
 * - Tôn trọng PrivacyFilter khi khách xuất (ẩn ngày/tháng/giờ sinh + ghi chú của người còn sống nếu công tắc P7 bật).
 *
 * @package LacaDevClientChild
 */

declare(strict_types=1);

namespace App\GiaPha\Services;

use App\GiaPha\Auth\Capabilities;
use App\GiaPha\Models\PersonRepository;
use App\GiaPha\Models\RelationshipRepository;

if (!defined('ABSPATH')) {
    exit;
}

final class GedcomExporter
{
    private const MONTHS = [
        1  => 'JAN', 2 => 'FEB', 3 => 'MAR', 4 => 'APR',
        5  => 'MAY', 6 => 'JUN', 7 => 'JUL', 8 => 'AUG',
        9  => 'SEP', 10 => 'OCT', 11 => 'NOV', 12 => 'DEC',
    ];

    public static function export(): string
    {
        $rawPersons     = PersonRepository::findAll();
        $rawRels        = RelationshipRepository::findAll();
        $maskLiving     = PrivacyFilter::shouldMaskLiving();
        $canViewMembers = Capabilities::can(Capabilities::CAP_VIEW);

        $siteName = wp_specialchars_decode((string) get_bloginfo('name'), ENT_QUOTES);

        $lines = [
            '0 HEAD',
            '1 SOUR GIAPHA_HO_HA',
            '2 NAME ' . self::cleanLine($siteName),
            '2 VERS 1.1.0',
            '1 GEDC',
            '2 VERS 5.5.1',
            '2 FORM LINEAGE-LINKED',
            '1 CHAR UTF-8',
            '1 DATE ' . strtoupper(gmdate('d M Y')),
            '2 TIME ' . gmdate('H:i:s'),
        ];

        $idToIndi  = [];
        $personById = [];
        $counter   = 1;
        foreach ($rawPersons as $p) {
            $pid              = (string) $p['id'];
            $idToIndi[$pid]   = '@I' . $counter++ . '@';
            $personById[$pid] = $p;
        }

        // 1. Dựng nhóm gia đình (FAM) từ quan hệ hôn nhân + cha-con
        $families     = []; // key => ['husb' => ?string, 'wife' => ?string, 'children' => string[]]
        $marriagePairs = [];
        $parentsOf    = [];

        foreach ($rawRels as $r) {
            $type = (string) $r['type'];
            $pa   = (string) $r['person_a'];
            $pb   = (string) $r['person_b'];
            if (!isset($idToIndi[$pa], $idToIndi[$pb])) {
                continue;
            }
            if ($type === 'marriage') {
                $pair = strcmp($pa, $pb) < 0 ? "{$pa}|{$pb}" : "{$pb}|{$pa}";
                if (!isset($marriagePairs[$pair])) {
                    $marriagePairs[$pair] = [
                        'p1'         => $pa,
                        'p2'         => $pb,
                        'status'     => isset($r['status']) && is_string($r['status']) ? $r['status'] : 'active',
                        'ended_year' => isset($r['ended_year']) && $r['ended_year'] !== null && $r['ended_year'] !== '' ? (int) $r['ended_year'] : null,
                    ];
                }
            } elseif ($type === 'biological_child' || $type === 'adopted_child') {
                $parentsOf[$pb][] = $pa;
            }
        }

        foreach ($marriagePairs as $pairKey => $m) {
            [$husb, $wife] = self::assignHusbWife($m['p1'], $m['p2'], $personById);
            $families[$pairKey] = [
                'husb'       => $husb,
                'wife'       => $wife,
                'status'     => $m['status'],
                'ended_year' => $m['ended_year'],
                'children'   => [],
            ];
        }

        foreach ($parentsOf as $childId => $pList) {
            $pList = array_values(array_unique($pList));
            if (count($pList) >= 2) {
                $a    = $pList[0];
                $b    = $pList[1];
                $key  = strcmp($a, $b) < 0 ? "{$a}|{$b}" : "{$b}|{$a}";
                if (!isset($families[$key])) {
                    [$husb, $wife] = self::assignHusbWife($a, $b, $personById);
                    $families[$key] = ['husb' => $husb, 'wife' => $wife, 'children' => []];
                }
                $families[$key]['children'][] = $childId;
            } elseif (count($pList) === 1) {
                $only   = $pList[0];
                $matched = null;
                foreach ($families as $fKey => $fam) {
                    if ($fam['husb'] === $only || $fam['wife'] === $only) {
                        $matched = $fKey;
                        break;
                    }
                }
                if ($matched !== null) {
                    $families[$matched]['children'][] = $childId;
                } else {
                    $sKey = "single|{$only}";
                    if (!isset($families[$sKey])) {
                        $gender = (string) ($personById[$only]['gender'] ?? 'male');
                        $families[$sKey] = [
                            'husb'     => $gender === 'female' ? null : $only,
                            'wife'     => $gender === 'female' ? $only : null,
                            'children' => [],
                        ];
                    }
                    $families[$sKey]['children'][] = $childId;
                }
            }
        }

        // Gán mã @F1@, @F2@... và lập chỉ mục FAMS / FAMC cho từng INDI
        $famRecords = [];
        $famsByPid  = [];
        $famcByPid  = [];
        $fCounter   = 1;
        foreach ($families as $fam) {
            $fid = '@F' . $fCounter++ . '@';
            $fam['fid']   = $fid;
            $fam['children'] = array_values(array_unique($fam['children']));
            $famRecords[] = $fam;

            if ($fam['husb'] !== null) {
                $famsByPid[$fam['husb']][] = $fid;
            }
            if ($fam['wife'] !== null) {
                $famsByPid[$fam['wife']][] = $fid;
            }
            foreach ($fam['children'] as $cid) {
                $famcByPid[$cid][] = $fid;
            }
        }

        // 2. In các bản ghi INDI
        foreach ($rawPersons as $p) {
            $pid       = (string) $p['id'];
            $indiId    = $idToIndi[$pid];
            $isDeceased = !empty($p['is_deceased']);
            $hideLiving = $maskLiving && !$isDeceased;

            $lines[] = "0 {$indiId} INDI";
            $lines[] = '1 NAME ' . self::formatGedcomName((string) $p['full_name']);
            if (!empty($p['other_names'])) {
                $lines[] = '2 NICK ' . self::cleanLine((string) $p['other_names']);
            }
            $sex     = $p['gender'] === 'female' ? 'F' : ($p['gender'] === 'male' ? 'M' : 'U');
            $lines[] = "1 SEX {$sex}";

            // BIRT
            $bYear  = isset($p['birth_year']) ? (int) $p['birth_year'] : null;
            $bMonth = (!$hideLiving && isset($p['birth_month'])) ? (int) $p['birth_month'] : null;
            $bDay   = (!$hideLiving && isset($p['birth_day'])) ? (int) $p['birth_day'] : null;
            $bTime  = (!$hideLiving && !empty($p['birth_time'])) ? Validator::formatTimeShort((string) $p['birth_time']) : null;
            $bDate  = self::formatGedcomDate($bYear, $bMonth, $bDay);
            if ($bDate !== null || $bTime !== null) {
                $lines[] = '1 BIRT';
                if ($bDate !== null) {
                    $lines[] = "2 DATE {$bDate}";
                }
                if ($bTime !== null) {
                    $lines[] = "2 TIME {$bTime}:00";
                }
            }

            // DEAT
            if ($isDeceased) {
                $dDate = self::formatGedcomDate(
                    isset($p['death_year']) ? (int) $p['death_year'] : null,
                    isset($p['death_month']) ? (int) $p['death_month'] : null,
                    isset($p['death_day']) ? (int) $p['death_day'] : null
                );
                $dTime = !empty($p['death_time']) ? Validator::formatTimeShort((string) $p['death_time']) : null;
                if ($dDate !== null || $dTime !== null) {
                    $lines[] = '1 DEAT';
                    if ($dDate !== null) {
                        $lines[] = "2 DATE {$dDate}";
                    }
                    if ($dTime !== null) {
                        $lines[] = "2 TIME {$dTime}:00";
                    }
                } else {
                    $lines[] = '1 DEAT Y';
                }

                // BURI
                $placeParts = array_filter([
                    isset($p['burial_place']) ? trim((string) $p['burial_place']) : '',
                    isset($p['grave_area']) ? trim((string) $p['grave_area']) : '',
                    isset($p['grave_row']) ? trim((string) $p['grave_row']) : '',
                    isset($p['grave_number']) ? trim((string) $p['grave_number']) : '',
                ]);
                $hasCoords = isset($p['grave_lat'], $p['grave_lng']) && $p['grave_lat'] !== null && $p['grave_lng'] !== null;
                if ($placeParts !== [] || $hasCoords) {
                    $lines[] = '1 BURI';
                    if ($placeParts !== []) {
                        $lines[] = '2 PLAC ' . self::cleanLine(implode(', ', $placeParts));
                        if ($hasCoords) {
                            $lat = (float) $p['grave_lat'];
                            $lng = (float) $p['grave_lng'];
                            $lines[] = '3 MAP';
                            $lines[] = '4 LATI ' . ($lat >= 0 ? 'N' : 'S') . number_format(abs($lat), 6, '.', '');
                            $lines[] = '4 LONG ' . ($lng >= 0 ? 'E' : 'W') . number_format(abs($lng), 6, '.', '');
                        }
                    }
                }
            }

            if (!$hideLiving && !empty($p['note'])) {
                self::appendNoteLines($lines, (string) $p['note']);
            }

            foreach ($famsByPid[$pid] ?? [] as $fid) {
                $lines[] = "1 FAMS {$fid}";
            }
            foreach ($famcByPid[$pid] ?? [] as $fid) {
                $lines[] = "1 FAMC {$fid}";
            }
        }

        // 3. In các bản ghi FAM
        foreach ($famRecords as $fam) {
            $lines[] = "0 {$fam['fid']} FAM";
            if ($fam['husb'] !== null && isset($idToIndi[$fam['husb']])) {
                $lines[] = '1 HUSB ' . $idToIndi[$fam['husb']];
            }
            if ($fam['wife'] !== null && isset($idToIndi[$fam['wife']])) {
                $lines[] = '1 WIFE ' . $idToIndi[$fam['wife']];
            }
            if ($canViewMembers && (($fam['status'] ?? 'active') === 'divorced')) {
                $endedYear = $fam['ended_year'] ?? null;
                if (is_int($endedYear) && $endedYear >= 1000) {
                    $lines[] = '1 DIV';
                    $lines[] = '2 DATE ' . $endedYear;
                } else {
                    $lines[] = '1 DIV Y';
                }
            }
            foreach ($fam['children'] as $cid) {
                if (isset($idToIndi[$cid])) {
                    $lines[] = '1 CHIL ' . $idToIndi[$cid];
                }
            }
        }

        $lines[] = '0 TRLR';
        return implode("\r\n", $lines) . "\r\n";
    }

    /**
     * @param array<string, array<string, mixed>> $personById
     * @return array{0: string, 1: string}
     */
    private static function assignHusbWife(string $p1, string $p2, array $personById): array
    {
        $g1 = (string) ($personById[$p1]['gender'] ?? 'male');
        $g2 = (string) ($personById[$p2]['gender'] ?? 'female');
        if ($g1 === 'female' && $g2 !== 'female') {
            return [$p2, $p1];
        }
        return [$p1, $p2];
    }

    private static function formatGedcomName(string $fullName): string
    {
        $clean = self::cleanLine($fullName);
        $parts = preg_split('/\s+/u', $clean, 2);
        if (is_array($parts) && count($parts) === 2) {
            // Tên Việt: Họ đứng đầu -> dạng "Tên Đệm /Họ/" để các phần mềm phả hệ nhận đúng họ
            return "{$parts[1]} /{$parts[0]}/";
        }
        return "/{$clean}/";
    }

    private static function formatGedcomDate(?int $year, ?int $month, ?int $day): ?string
    {
        if ($year === null || $year <= 0) {
            return null;
        }
        if ($month !== null && isset(self::MONTHS[$month])) {
            $mStr = self::MONTHS[$month];
            if ($day !== null && $day >= 1 && $day <= 31) {
                return "{$day} {$mStr} {$year}";
            }
            return "{$mStr} {$year}";
        }
        return (string) $year;
    }

    /**
     * @param string[] $lines
     */
    private static function appendNoteLines(array &$lines, string $note): void
    {
        $parts = preg_split('/\r\n|\r|\n/', trim($note));
        if (!is_array($parts) || $parts === []) {
            return;
        }
        foreach ($parts as $idx => $line) {
            $tag     = $idx === 0 ? '1 NOTE' : '2 CONT';
            $lines[] = $tag . ' ' . self::cleanLine($line);
        }
    }

    private static function cleanLine(string $text): string
    {
        return trim((string) preg_replace('/[\r\n\x00-\x1F]+/', ' ', $text));
    }
}
