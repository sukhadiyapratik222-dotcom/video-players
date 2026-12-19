<?php
// ============================================================
// Protected Admin Video Upload & Management API
//
// POST   /api/admin_videos.php
//   - multipart/form-data (upload HLS .zip, raw .mp4, or link existing URL)
//   - application/json    { action: "update", id, folder_id, title, description, duration_seconds, hls_url }
// DELETE /api/admin_videos.php?id=5
//
// NOTE: Hostinger Shared Hosting disables exec()/shell_exec(), so FFmpeg
// cannot run server-side. Upload a zipped HLS folder (created with
// convert-to-hls.ps1) for instant extraction, OR upload a raw .mp4.
// ============================================================

require_once __DIR__ . '/auth.php';
api_method(['POST', 'DELETE']);

require_admin();
$pdo = admin_db();

$videosRoot = realpath(__DIR__ . '/../videos');
if ($videosRoot === false) {
    $videosRoot = __DIR__ . '/../videos';
    if (!is_dir($videosRoot) && !mkdir($videosRoot, 0755, true)) {
        api_error('Could not create videos directory on server.', 500);
    }
    $videosRoot = realpath($videosRoot);
}

function ensure_dir(string $dir): void {
    if (!is_dir($dir) && !mkdir($dir, 0755, true)) {
        api_error('Could not create folder on server: ' . basename($dir), 500);
    }
}

function make_unique_slug_dir(string $parentDir, string $baseSlug): array {
    $slug = $baseSlug;
    $n = 1;
    while (file_exists($parentDir . '/' . $slug)) {
        $slug = $baseSlug . '-' . (++$n);
    }
    $full = $parentDir . '/' . $slug;
    ensure_dir($full);
    return [$slug, $full];
}

function safe_extract_hls_zip(string $zipTmpPath, string $destDir): array {
    if (!class_exists('ZipArchive')) {
        api_error('PHP ZipArchive extension is not enabled on this server.', 500);
    }

    $zip = new ZipArchive();
    if ($zip->open($zipTmpPath) !== true) {
        api_error('Could not open uploaded ZIP archive.', 400);
    }

    $allowedExt = ['m3u8', 'ts', 'm4s', 'mp4', 'jpg', 'jpeg', 'png', 'webp'];
    $entries = [];

    for ($i = 0; $i < $zip->numFiles; $i++) {
        $name = str_replace('\\', '/', $zip->getNameIndex($i));
        if ($name === '' || substr($name, -1) === '/') {
            continue;
        }
        // Reject hidden files, __MACOSX, absolute paths, and path traversal
        if (
            strpos($name, "\0") !== false ||
            strpos($name, '..') !== false ||
            $name[0] === '/' ||
            preg_match('#^(?:__MACOSX/|.*/\.)#i', $name) ||
            $name[0] === '.'
        ) {
            continue;
        }

        $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
        if (!in_array($ext, $allowedExt, true)) {
            continue;
        }
        $entries[] = ['index' => $i, 'name' => $name];
    }

    if (empty($entries)) {
        $zip->close();
        api_error('ZIP file does not contain valid HLS files (.m3u8, .ts, .jpg).', 400);
    }

    // If every entry shares one top-level wrapper folder (e.g. video-02/master.m3u8), strip it
    $firstParts = [];
    $allHaveSlash = true;
    foreach ($entries as $e) {
        if (strpos($e['name'], '/') === false) {
            $allHaveSlash = false;
            break;
        }
        $firstParts[explode('/', $e['name'], 2)[0]] = true;
    }
    $stripPrefix = ($allHaveSlash && count($firstParts) === 1) ? array_key_first($firstParts) . '/' : '';

    $hasMaster = false;
    $hasIndex = false;
    $thumbRel = null;

    foreach ($entries as $e) {
        $rel = ($stripPrefix !== '' && strpos($e['name'], $stripPrefix) === 0)
            ? substr($e['name'], strlen($stripPrefix))
            : $e['name'];
        $rel = ltrim($rel, '/');
        if ($rel === '' || strpos($rel, '..') !== false) {
            continue;
        }

        $target = $destDir . '/' . $rel;
        ensure_dir(dirname($target));

        $stream = $zip->getStream($zip->getNameIndex($e['index']));
        if ($stream === false) {
            continue;
        }
        $out = fopen($target, 'wb');
        if ($out !== false) {
            stream_copy_to_stream($stream, $out);
            fclose($out);
        }
        fclose($stream);

        if ($rel === 'master.m3u8') $hasMaster = true;
        if ($rel === 'index.m3u8') $hasIndex = true;
        if ($thumbRel === null && preg_match('/^(?:thumb|thumbnail|poster)\.(jpg|jpeg|png|webp)$/i', $rel)) {
            $thumbRel = $rel;
        }
    }

    $zip->close();

    if (!$hasMaster && $hasIndex) {
        // Generate minimal master.m3u8 so playlist URL stays consistent
        file_put_contents($destDir . '/master.m3u8', "#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-STREAM-INF:BANDWIDTH=1000000\nindex.m3u8\n");
        $hasMaster = true;
    }

    if (!$hasMaster) {
        api_error('Uploaded ZIP must contain master.m3u8 (or index.m3u8). Convert the video with convert-to-hls.ps1 first.', 400);
    }

    return [
        'playlist' => 'master.m3u8',
        'thumb'    => $thumbRel,
    ];
}

// DELETE video metadata row
if ($_SERVER['REQUEST_METHOD'] === 'DELETE') {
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

// JSON update request
$contentType = $_SERVER['CONTENT_TYPE'] ?? '';
if (stripos($contentType, 'application/json') !== false) {
    $body = read_json_body();
    if (($body['action'] ?? '') !== 'update') {
        api_error('Unsupported action.', 400);
    }

    $id = filter_var($body['id'] ?? null, FILTER_VALIDATE_INT);
    $folderId = filter_var($body['folder_id'] ?? null, FILTER_VALIDATE_INT);
    $title = trim((string)($body['title'] ?? ''));
    $description = trim((string)($body['description'] ?? ''));
    $duration = max(0, (int)($body['duration_seconds'] ?? 0));
    $hlsUrl = trim((string)($body['hls_url'] ?? ''));
    $thumbUrl = trim((string)($body['thumbnail_url'] ?? ''));

    if (!$id || $id <= 0 || !$folderId || $folderId <= 0) {
        api_error('Valid video id and folder_id are required.', 400);
    }
    if ($title === '' || strlen($title) > 200) {
        api_error('Video title is required (max 200 characters).', 400);
    }
    if ($hlsUrl === '') {
        api_error('Video URL (hls_url) is required.', 400);
    }

    $fCheck = $pdo->prepare("SELECT id FROM folders WHERE id = :id LIMIT 1");
    $fCheck->execute([':id' => $folderId]);
    if (!$fCheck->fetch()) {
        api_error('Selected folder does not exist.', 404);
    }

    $upd = $pdo->prepare("
        UPDATE videos
        SET folder_id = :fid,
            title = :title,
            description = :desc,
            duration_seconds = :dur,
            hls_url = :hls,
            thumbnail_url = :thumb
        WHERE id = :id
    ");
    $upd->execute([
        ':fid'   => $folderId,
        ':title' => $title,
        ':desc'  => $description,
        ':dur'   => $duration,
        ':hls'   => $hlsUrl,
        ':thumb' => $thumbUrl !== '' ? $thumbUrl : null,
        ':id'    => $id,
    ]);

    api_json(['updated' => true, 'id' => $id]);
}

// Multipart upload / create video
$folderId = filter_var($_POST['folder_id'] ?? null, FILTER_VALIDATE_INT);
$title = trim((string)($_POST['title'] ?? ''));
$description = trim((string)($_POST['description'] ?? ''));
$duration = max(0, (int)($_POST['duration_seconds'] ?? 0));
$uploadType = trim((string)($_POST['upload_type'] ?? 'zip')); // zip | mp4 | url
$customSlug = trim((string)($_POST['folder_name'] ?? ''));

if (!$folderId || $folderId <= 0) {
    api_error('Please select a folder.', 400);
}
if ($title === '' || strlen($title) > 200) {
    api_error('Please enter a video title (max 200 characters).', 400);
}

$fStmt = $pdo->prepare("SELECT id, name FROM folders WHERE id = :id LIMIT 1");
$fStmt->execute([':id' => $folderId]);
$folder = $fStmt->fetch();
if (!$folder) {
    api_error('Selected folder does not exist.', 404);
}

$folderDiskDir = $videosRoot . '/folder-' . $folderId;
$baseSlug = slugify($customSlug !== '' ? $customSlug : $title);
$hlsUrl = '';
$thumbUrl = trim((string)($_POST['thumbnail_url'] ?? ''));

if ($uploadType === 'url') {
    $hlsUrl = trim((string)($_POST['hls_url'] ?? ''));
    if ($hlsUrl === '') {
        api_error('Please provide the master.m3u8 or .mp4 URL.', 400);
    }
    if (!preg_match('#^(?:/videos/|https?://)#i', $hlsUrl)) {
        api_error('URL must start with /videos/ or https://', 400);
    }
} elseif ($uploadType === 'zip') {
    if (empty($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
        api_error('Please select a valid HLS .zip file to upload.', 400);
    }
    $ext = strtolower(pathinfo($_FILES['file']['name'], PATHINFO_EXTENSION));
    if ($ext !== 'zip') {
        api_error('Only .zip files are allowed in HLS ZIP mode.', 400);
    }

    ensure_dir($folderDiskDir);
    [$slug, $destDir] = make_unique_slug_dir($folderDiskDir, $baseSlug);
    $extracted = safe_extract_hls_zip($_FILES['file']['tmp_name'], $destDir);

    $hlsUrl = "/videos/folder-{$folderId}/{$slug}/{$extracted['playlist']}";
    if ($thumbUrl === '' && $extracted['thumb']) {
        $thumbUrl = "/videos/folder-{$folderId}/{$slug}/{$extracted['thumb']}";
    }
} elseif ($uploadType === 'mp4') {
    if (empty($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
        api_error('Please select a valid .mp4 video file to upload.', 400);
    }
    $ext = strtolower(pathinfo($_FILES['file']['name'], PATHINFO_EXTENSION));
    if ($ext !== 'mp4') {
        api_error('Only .mp4 files are allowed in direct video upload mode.', 400);
    }

    ensure_dir($folderDiskDir);
    [$slug, $destDir] = make_unique_slug_dir($folderDiskDir, $baseSlug);
    $targetFile = $destDir . '/video.mp4';

    if (!move_uploaded_file($_FILES['file']['tmp_name'], $targetFile)) {
        api_error('Failed to save uploaded video on server.', 500);
    }
    $hlsUrl = "/videos/folder-{$folderId}/{$slug}/video.mp4";
} else {
    api_error('Invalid upload_type. Use zip, mp4, or url.', 400);
}

$maxSortStmt = $pdo->prepare("SELECT COALESCE(MAX(sort_order), 0) FROM videos WHERE folder_id = :fid");
$maxSortStmt->execute([':fid' => $folderId]);
$nextSort = (int)$maxSortStmt->fetchColumn() + 1;

$ins = $pdo->prepare("
    INSERT INTO videos (folder_id, title, description, duration_seconds, thumbnail_url, hls_url, sort_order)
    VALUES (:fid, :title, :desc, :dur, :thumb, :hls, :sort)
");
$ins->execute([
    ':fid'   => $folderId,
    ':title' => $title,
    ':desc'  => $description,
    ':dur'   => $duration,
    ':thumb' => $thumbUrl !== '' ? $thumbUrl : null,
    ':hls'   => $hlsUrl,
    ':sort'  => $nextSort,
]);

$newId = (int)$pdo->lastInsertId();
api_json([
    'video' => [
        'id'               => $newId,
        'folder_id'        => $folderId,
        'title'            => $title,
        'description'      => $description,
        'duration_seconds' => $duration,
        'thumbnail_url'    => $thumbUrl !== '' ? $thumbUrl : null,
        'hls_url'          => $hlsUrl,
        'sort_order'       => $nextSort,
    ],
], 201);
