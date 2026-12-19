<?php
// Protected Admin Folder Management API
// POST   /api/admin_folders.php        -> Create folder { name, description }
// DELETE /api/admin_folders.php?id=3   -> Delete folder (and its DB video rows)
require_once __DIR__ . '/auth.php';
api_method(['POST', 'DELETE']);

require_admin();
$pdo = admin_db();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $body = read_json_body();
    $name = trim((string)($body['name'] ?? ''));
    $description = trim((string)($body['description'] ?? ''));

    if ($name === '' || strlen($name) > 120) {
        api_error('Folder name is required (max 120 characters).', 400);
    }

    $baseSlug = slugify($name);
    $slug = $baseSlug;
    $suffix = 1;
    $check = $pdo->prepare("SELECT id FROM folders WHERE slug = :s LIMIT 1");
    while (true) {
        $check->execute([':s' => $slug]);
        if (!$check->fetch()) break;
        $slug = $baseSlug . '-' . (++$suffix);
    }

    $maxSort = (int)$pdo->query("SELECT COALESCE(MAX(sort_order), 0) FROM folders")->fetchColumn();
    $stmt = $pdo->prepare("
        INSERT INTO folders (name, slug, description, sort_order)
        VALUES (:name, :slug, :desc, :sort)
    ");
    $stmt->execute([
        ':name' => $name,
        ':slug' => $slug,
        ':desc' => substr($description, 0, 255),
        ':sort' => $maxSort + 1,
    ]);

    $id = (int)$pdo->lastInsertId();
    api_json([
        'folder' => [
            'id' => $id,
            'name' => $name,
            'slug' => $slug,
            'description' => $description,
            'sort_order' => $maxSort + 1,
            'video_count' => 0,
            'total_duration_seconds' => 0,
        ],
    ], 201);
}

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
