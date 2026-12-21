<?php
// ============================================================
// Protected Admin Video Metadata API (admin role + CSRF)
// Videos are uploaded via FTP (converted with convert-to-hls.ps1);
// PHP accepts metadata and validated paths/URLs ONLY (no uploads).
//
// GET    /api/admin_videos.php[?folder_id=1]
// POST   /api/admin_videos.php           -> Create video entry
// PUT    /api/admin_videos.php           -> Update OR reorder { action: 'reorder', order: [...] }
// DELETE /api/admin_videos.php?id=5      -> Delete video metadata row
// ============================================================
require_once __DIR__ . '/auth.php';
api_method(['GET', 'POST', 'PUT', 'DELETE']);
require_admin();
require_csrf();

$pdo = get_db();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $folderId = isset($_GET['folder_id']) ? filter_var($_GET['folder_id'], FILTER_VALIDATE_INT) : null;
    if ($folderId !== null && $folderId > 0) {
        $stmt = $pdo->prepare("
            SELECT id, folder_id, title, description, duration_seconds, thumbnail_url, hls_url, sort_order, is_published, created_at
            FROM videos WHERE folder_id = :fid ORDER BY sort_order ASC, id ASC
        ");
        $stmt->execute([':fid' => $folderId]);
    } else {
        $stmt = $pdo->query("
            SELECT id, folder_id, title, description, duration_seconds, thumbnail_url, hls_url, sort_order, is_published, created_at
            FROM videos ORDER BY folder_id ASC, sort_order ASC, id ASC
        ");
    }
    $videos = array_map(function ($row) {
        $row['id'] = (int)$row['id'];
        $row['folder_id'] = (int)$row['folder_id'];
        $row['duration_seconds'] = (int)$row['duration_seconds'];
        $row['sort_order'] = (int)$row['sort_order'];
        $row['is_published'] = (bool)$row['is_published'];
        return $row;
    }, $stmt->fetchAll());
    api_json(['videos' => $videos]);
}

if ($method === 'DELETE') {
    $id = isset($_GET['id']) ? filter_var($_GET['id'], FILTER_VALIDATE_INT) : false;
    if ($id === false || $id <= 0) {
        api_error('Invalid video id.', 400);
    }
    $del = $pdo->prepare("DELETE FROM videos WHERE id = :id");
    $del->execute([':id' => $id]);
    if ($del->rowCount() === 0) {
        api_error('Video not found.', 404);
    }
    api_json(['deleted' => true, 'id' => $id]);
}

$body = read_json_body();

if ($method === 'PUT' && ($body['action'] ?? '') === 'reorder') {
    $order = $body['order'] ?? [];
    if (!is_array($order) || empty($order)) {
        api_error('Order list is required.', 400);
    }
    $pdo->beginTransaction();
    try {
        $upd = $pdo->prepare("UPDATE videos SET sort_order = :sort WHERE id = :id");
        $pos = 1;
        foreach ($order as $rawId) {
            $vid = filter_var($rawId, FILTER_VALIDATE_INT);
            if ($vid && $vid > 0) {
                $upd->execute([':sort' => $pos++, ':id' => $vid]);
            }
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        api_error('Failed to reorder videos.', 500);
    }
    api_json(['reordered' => true]);
}

$folderId = filter_var($body['folder_id'] ?? null, FILTER_VALIDATE_INT);
$title = trim((string)($body['title'] ?? ''));
$description = trim((string)($body['description'] ?? ''));
$duration = max(0, (int)($body['duration_seconds'] ?? 0));
$hlsUrl = validate_media_url((string)($body['hls_url'] ?? ''), true);
$thumbUrl = validate_media_url((string)($body['thumbnail_url'] ?? ''), false);
$isPublished = array_key_exists('is_published', $body) ? ($body['is_published'] ? 1 : 0) : 1;

if (!$folderId || $folderId <= 0) {
    api_error('Please select a valid folder.', 400);
}
if ($title === '' || mb_strlen($title) > 200) {
    api_error('Video title is required (max 200 characters).', 400);
}

$fCheck = $pdo->prepare("SELECT id FROM folders WHERE id = :id LIMIT 1");
$fCheck->execute([':id' => $folderId]);
if (!$fCheck->fetch()) {
    api_error('Selected folder does not exist.', 404);
}

if ($method === 'PUT') {
    $id = filter_var($body['id'] ?? null, FILTER_VALIDATE_INT);
    if (!$id || $id <= 0) {
        api_error('Valid video id is required.', 400);
    }
    $upd = $pdo->prepare("
        UPDATE videos
        SET folder_id = :fid,
            title = :title,
            description = :desc,
            duration_seconds = :dur,
            hls_url = :hls,
            thumbnail_url = :thumb,
            is_published = :pub
        WHERE id = :id
    ");
    $upd->execute([
        ':fid'   => $folderId,
        ':title' => $title,
        ':desc'  => $description,
        ':dur'   => $duration,
        ':hls'   => $hlsUrl,
        ':thumb' => $thumbUrl,
        ':pub'   => $isPublished,
        ':id'    => $id,
    ]);
    api_json(['updated' => true, 'id' => $id]);
}

// POST -> Create video
$maxSortStmt = $pdo->prepare("SELECT COALESCE(MAX(sort_order), 0) FROM videos WHERE folder_id = :fid");
$maxSortStmt->execute([':fid' => $folderId]);
$nextSort = (int)$maxSortStmt->fetchColumn() + 1;

$ins = $pdo->prepare("
    INSERT INTO videos (folder_id, title, description, duration_seconds, thumbnail_url, hls_url, sort_order, is_published)
    VALUES (:fid, :title, :desc, :dur, :thumb, :hls, :sort, :pub)
");
$ins->execute([
    ':fid'   => $folderId,
    ':title' => $title,
    ':desc'  => $description,
    ':dur'   => $duration,
    ':thumb' => $thumbUrl,
    ':hls'   => $hlsUrl,
    ':sort'  => $nextSort,
    ':pub'   => $isPublished,
]);

api_json([
    'video' => [
        'id'               => (int)$pdo->lastInsertId(),
        'folder_id'        => $folderId,
        'title'            => $title,
        'description'      => $description,
        'duration_seconds' => $duration,
        'thumbnail_url'    => $thumbUrl,
        'hls_url'          => $hlsUrl,
        'sort_order'       => $nextSort,
        'is_published'     => (bool)$isPublished,
    ],
], 201);
