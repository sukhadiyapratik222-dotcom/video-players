<?php
// GET /api/videos.php?folder_id=1  -> Returns folder info + its videos
// GET /api/videos.php              -> Returns all videos
require_once __DIR__ . '/config.php';

$pdo = get_db();
$folderId = isset($_GET['folder_id']) ? filter_var($_GET['folder_id'], FILTER_VALIDATE_INT) : null;

if (isset($_GET['folder_id']) && ($folderId === false || $folderId <= 0)) {
    json_error('Invalid folder_id parameter', 400);
}

if ($folderId !== null) {
    $folderStmt = $pdo->prepare("
        SELECT id, name, slug, description, thumbnail_url, sort_order, created_at
        FROM folders
        WHERE id = :id
    ");
    $folderStmt->execute([':id' => $folderId]);
    $folder = $folderStmt->fetch();

    if (!$folder) {
        json_error('Folder not found', 404);
    }

    $folder['id'] = (int)$folder['id'];
    $folder['sort_order'] = (int)$folder['sort_order'];

    $stmt = $pdo->prepare("
        SELECT id, folder_id, title, description, duration_seconds, thumbnail_url, hls_url, sort_order, created_at
        FROM videos
        WHERE folder_id = :folder_id
        ORDER BY sort_order ASC, id ASC
    ");
    $stmt->execute([':folder_id' => $folderId]);
} else {
    $folder = null;
    $stmt = $pdo->query("
        SELECT id, folder_id, title, description, duration_seconds, thumbnail_url, hls_url, sort_order, created_at
        FROM videos
        ORDER BY folder_id ASC, sort_order ASC, id ASC
    ");
}

$videos = array_map(function ($row) {
    $row['id'] = (int)$row['id'];
    $row['folder_id'] = (int)$row['folder_id'];
    $row['duration_seconds'] = (int)$row['duration_seconds'];
    $row['sort_order'] = (int)$row['sort_order'];
    return $row;
}, $stmt->fetchAll());

json_response([
    'folder' => $folder,
    'videos' => $videos,
]);
