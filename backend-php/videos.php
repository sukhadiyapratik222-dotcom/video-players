<?php
// GET /api/videos.php?folder_id=1 -> Returns folder info + videos (login required)
// GET /api/videos.php             -> Returns all videos (users see published only)
require_once __DIR__ . '/auth.php';
api_method(['GET']);

$user = require_auth();
$isAdmin = $user['role'] === 'admin';
$pdo = get_db();
$folderId = isset($_GET['folder_id']) ? filter_var($_GET['folder_id'], FILTER_VALIDATE_INT) : null;

if (isset($_GET['folder_id']) && ($folderId === false || $folderId <= 0)) {
    api_error('Invalid folder_id parameter.', 400);
}

if ($folderId !== null) {
    $folderSql = $isAdmin
        ? "SELECT id, name, slug, description, thumbnail_url, sort_order, is_published, created_at FROM folders WHERE id = :id"
        : "SELECT id, name, slug, description, thumbnail_url, sort_order, is_published, created_at FROM folders WHERE id = :id AND is_published = 1";
    $folderStmt = $pdo->prepare($folderSql);
    $folderStmt->execute([':id' => $folderId]);
    $folder = $folderStmt->fetch();

    if (!$folder) {
        api_error('Folder not found.', 404);
    }
    $folder['id'] = (int)$folder['id'];
    $folder['sort_order'] = (int)$folder['sort_order'];
    $folder['is_published'] = (bool)$folder['is_published'];

    $videoSql = $isAdmin
        ? "SELECT id, folder_id, title, description, duration_seconds, thumbnail_url, hls_url, sort_order, is_published, created_at
           FROM videos WHERE folder_id = :folder_id ORDER BY sort_order ASC, id ASC"
        : "SELECT id, folder_id, title, description, duration_seconds, thumbnail_url, hls_url, sort_order, is_published, created_at
           FROM videos WHERE folder_id = :folder_id AND is_published = 1 ORDER BY sort_order ASC, id ASC";
    $stmt = $pdo->prepare($videoSql);
    $stmt->execute([':folder_id' => $folderId]);
} else {
    $folder = null;
    $videoSql = $isAdmin
        ? "SELECT id, folder_id, title, description, duration_seconds, thumbnail_url, hls_url, sort_order, is_published, created_at
           FROM videos ORDER BY folder_id ASC, sort_order ASC, id ASC"
        : "SELECT v.id, v.folder_id, v.title, v.description, v.duration_seconds, v.thumbnail_url, v.hls_url, v.sort_order, v.is_published, v.created_at
           FROM videos v INNER JOIN folders f ON f.id = v.folder_id
           WHERE v.is_published = 1 AND f.is_published = 1
           ORDER BY v.folder_id ASC, v.sort_order ASC, v.id ASC";
    $stmt = $pdo->query($videoSql);
}

$videos = array_map(function ($row) {
    $row['id'] = (int)$row['id'];
    $row['folder_id'] = (int)$row['folder_id'];
    $row['duration_seconds'] = (int)$row['duration_seconds'];
    $row['sort_order'] = (int)$row['sort_order'];
    $row['is_published'] = (bool)$row['is_published'];
    return $row;
}, $stmt->fetchAll());

api_json([
    'folder' => $folder,
    'videos' => $videos,
]);
