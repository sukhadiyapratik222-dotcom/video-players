<?php
// GET /api/video.php?id=1 -> Returns a single video + its folder (login required)
require_once __DIR__ . '/auth.php';
api_method(['GET']);

$user = require_auth();
$isAdmin = $user['role'] === 'admin';

$id = isset($_GET['id']) ? filter_var($_GET['id'], FILTER_VALIDATE_INT) : false;
if ($id === false || $id <= 0) {
    api_error('Invalid video id parameter.', 400);
}

$pdo = get_db();
$sql = "
    SELECT
        v.id, v.folder_id, v.title, v.description, v.duration_seconds,
        v.thumbnail_url, v.hls_url, v.sort_order, v.is_published, v.created_at,
        f.name AS folder_name, f.slug AS folder_slug
    FROM videos v
    INNER JOIN folders f ON f.id = v.folder_id
    WHERE v.id = :id" . ($isAdmin ? '' : ' AND v.is_published = 1 AND f.is_published = 1');

$stmt = $pdo->prepare($sql);
$stmt->execute([':id' => $id]);
$video = $stmt->fetch();

if (!$video) {
    api_error('Video not found.', 404);
}

$video['id'] = (int)$video['id'];
$video['folder_id'] = (int)$video['folder_id'];
$video['duration_seconds'] = (int)$video['duration_seconds'];
$video['sort_order'] = (int)$video['sort_order'];
$video['is_published'] = (bool)$video['is_published'];

api_json(['video' => $video]);
