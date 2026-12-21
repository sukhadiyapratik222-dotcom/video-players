<?php
// GET /api/folders.php -> Returns folders (login required; users see published only)
require_once __DIR__ . '/auth.php';
api_method(['GET']);

$user = require_auth();
$isAdmin = $user['role'] === 'admin';
$pdo = get_db();

if ($isAdmin) {
    $stmt = $pdo->query("
        SELECT
            f.id, f.name, f.slug, f.description, f.thumbnail_url, f.sort_order, f.is_published, f.created_at,
            COUNT(v.id) AS video_count,
            COALESCE(SUM(v.duration_seconds), 0) AS total_duration_seconds
        FROM folders f
        LEFT JOIN videos v ON v.folder_id = f.id
        GROUP BY f.id
        ORDER BY f.sort_order ASC, f.id ASC
    ");
} else {
    $stmt = $pdo->query("
        SELECT
            f.id, f.name, f.slug, f.description, f.thumbnail_url, f.sort_order, f.is_published, f.created_at,
            COUNT(v.id) AS video_count,
            COALESCE(SUM(v.duration_seconds), 0) AS total_duration_seconds
        FROM folders f
        LEFT JOIN videos v ON v.folder_id = f.id AND v.is_published = 1
        WHERE f.is_published = 1
        GROUP BY f.id
        ORDER BY f.sort_order ASC, f.id ASC
    ");
}

$folders = array_map(function ($row) {
    $row['id'] = (int)$row['id'];
    $row['sort_order'] = (int)$row['sort_order'];
    $row['is_published'] = (bool)$row['is_published'];
    $row['video_count'] = (int)$row['video_count'];
    $row['total_duration_seconds'] = (int)$row['total_duration_seconds'];
    return $row;
}, $stmt->fetchAll());

api_json(['folders' => $folders]);
