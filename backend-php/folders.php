<?php
// GET /api/folders.php  -> Returns all folders with video counts
require_once __DIR__ . '/config.php';

$pdo = get_db();
$stmt = $pdo->query("
    SELECT
        f.id,
        f.name,
        f.slug,
        f.description,
        f.thumbnail_url,
        f.sort_order,
        f.created_at,
        COUNT(v.id) AS video_count,
        COALESCE(SUM(v.duration_seconds), 0) AS total_duration_seconds
    FROM folders f
    LEFT JOIN videos v ON v.folder_id = f.id
    GROUP BY f.id
    ORDER BY f.sort_order ASC, f.id ASC
");

$folders = array_map(function ($row) {
    $row['id'] = (int)$row['id'];
    $row['sort_order'] = (int)$row['sort_order'];
    $row['video_count'] = (int)$row['video_count'];
    $row['total_duration_seconds'] = (int)$row['total_duration_seconds'];
    return $row;
}, $stmt->fetchAll());

json_response(['folders' => $folders]);
