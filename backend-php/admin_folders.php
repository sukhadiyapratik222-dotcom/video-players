<?php
// Protected Admin Folder Management API (admin role + CSRF for writes)
// GET    /api/admin_folders.php        -> List all folders (including hidden)
// POST   /api/admin_folders.php        -> Create folder
// PUT    /api/admin_folders.php        -> Edit folder OR reorder { action: 'reorder', order: [...] }
// DELETE /api/admin_folders.php?id=3   -> Delete folder (and its DB video rows)
require_once __DIR__ . '/auth.php';
api_method(['GET', 'POST', 'PUT', 'DELETE']);
require_admin();
require_csrf();

$pdo = get_db();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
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
    $folders = array_map(function ($row) {
        $row['id'] = (int)$row['id'];
        $row['sort_order'] = (int)$row['sort_order'];
        $row['is_published'] = (bool)$row['is_published'];
        $row['video_count'] = (int)$row['video_count'];
        $row['total_duration_seconds'] = (int)$row['total_duration_seconds'];
        return $row;
    }, $stmt->fetchAll());
    api_json(['folders' => $folders]);
}

if ($method === 'POST') {
    $body = read_json_body();
    $name = trim((string)($body['name'] ?? ''));
    $description = trim((string)($body['description'] ?? ''));
    $thumbUrl = validate_media_url((string)($body['thumbnail_url'] ?? ''), false);
    $isPublished = array_key_exists('is_published', $body) ? ($body['is_published'] ? 1 : 0) : 1;

    if ($name === '' || mb_strlen($name) > 120) {
        api_error('Folder name is required (max 120 characters).', 400);
    }

    $baseSlug = slugify($name);
    $slug = $baseSlug;
    $suffix = 1;
    $check = $pdo->prepare("SELECT id FROM folders WHERE slug = :s LIMIT 1");
    while (true) {
        $check->execute([':s' => $slug]);
        if (!$check->fetch()) {
            break;
        }
        $slug = $baseSlug . '-' . (++$suffix);
    }

    $maxSort = (int)$pdo->query("SELECT COALESCE(MAX(sort_order), 0) FROM folders")->fetchColumn();
    $stmt = $pdo->prepare("
        INSERT INTO folders (name, slug, description, thumbnail_url, sort_order, is_published)
        VALUES (:name, :slug, :desc, :thumb, :sort, :pub)
    ");
    $stmt->execute([
        ':name'  => $name,
        ':slug'  => $slug,
        ':desc'  => mb_substr($description, 0, 255),
        ':thumb' => $thumbUrl,
        ':sort'  => $maxSort + 1,
        ':pub'   => $isPublished,
    ]);

    api_json([
        'folder' => [
            'id'                     => (int)$pdo->lastInsertId(),
            'name'                   => $name,
            'slug'                   => $slug,
            'description'            => mb_substr($description, 0, 255),
            'thumbnail_url'          => $thumbUrl,
            'sort_order'             => $maxSort + 1,
            'is_published'           => (bool)$isPublished,
            'video_count'            => 0,
            'total_duration_seconds' => 0,
        ],
    ], 201);
}

if ($method === 'PUT') {
    $body = read_json_body();

    if (($body['action'] ?? '') === 'reorder') {
        $order = $body['order'] ?? [];
        if (!is_array($order) || empty($order)) {
            api_error('Order list is required.', 400);
        }
        $pdo->beginTransaction();
        try {
            $upd = $pdo->prepare("UPDATE folders SET sort_order = :sort WHERE id = :id");
            $pos = 1;
            foreach ($order as $rawId) {
                $fid = filter_var($rawId, FILTER_VALIDATE_INT);
                if ($fid && $fid > 0) {
                    $upd->execute([':sort' => $pos++, ':id' => $fid]);
                }
            }
            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            api_error('Failed to reorder folders.', 500);
        }
        api_json(['reordered' => true]);
    }

    $id = filter_var($body['id'] ?? null, FILTER_VALIDATE_INT);
    $name = trim((string)($body['name'] ?? ''));
    $description = trim((string)($body['description'] ?? ''));
    $thumbUrl = validate_media_url((string)($body['thumbnail_url'] ?? ''), false);
    $isPublished = array_key_exists('is_published', $body) ? ($body['is_published'] ? 1 : 0) : 1;

    if (!$id || $id <= 0) {
        api_error('Invalid folder id.', 400);
    }
    if ($name === '' || mb_strlen($name) > 120) {
        api_error('Folder name is required (max 120 characters).', 400);
    }

    $upd = $pdo->prepare("
        UPDATE folders
        SET name = :name, description = :desc, thumbnail_url = :thumb, is_published = :pub
        WHERE id = :id
    ");
    $upd->execute([
        ':name'  => $name,
        ':desc'  => mb_substr($description, 0, 255),
        ':thumb' => $thumbUrl,
        ':pub'   => $isPublished,
        ':id'    => $id,
    ]);

    api_json(['updated' => true, 'id' => $id]);
}

// DELETE
$folderId = isset($_GET['id']) ? filter_var($_GET['id'], FILTER_VALIDATE_INT) : false;
if ($folderId === false || $folderId <= 0) {
    api_error('Invalid folder id.', 400);
}

$del = $pdo->prepare("DELETE FROM folders WHERE id = :id");
$del->execute([':id' => $folderId]);
if ($del->rowCount() === 0) {
    api_error('Folder not found.', 404);
}

api_json(['deleted' => true, 'id' => $folderId]);
