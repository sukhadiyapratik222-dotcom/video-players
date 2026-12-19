<?php
// GET /api/video.php?id=1  -> Returns a single video + its folder
require_once __DIR__ . '/config.php';

$id = isset($_GET['id']) ? filter_var($_GET['id'], FILTER_VALIDATE_INT) : false;
if ($id === false || $id <= 0) {
    json_error('Invalid video id parameter', 400);
}

$pdo = get_db();
$stmt = $pdo->prepare("
    SELECT
        v.id, v.folder_id, v.title, v.description, v.duration_seconds,
        v.thumbnail_url, v.hls_url, v.sort_order, v.created_at,
        f.name AS folder_name, f.slug AS folder_slug
    FROM videos v
    INNER JOIN folders f ON f.id = v.folder_id
    WHERE v.id = :id
");
$stmt->execute([':id' => $id]);
$video = $stmt->fetch();

if (!$video) {
    json_error('Video not found', 404);
}

$video['id'] = (int)$video['id'];
$video['folder_id'] = (int)$video['folder_id'];
$video['duration_seconds'] = (int)$video['duration_seconds'];
$video['sort_order'] = (int)$video['sort_order'];

json_response(['video' => $video]);
