# ============================================================
# Convert an MP4 video into HLS chunks + master.m3u8 + thumb.jpg
#
# Modes:
#   -Mode copy (DEFAULT - FASTEST, recommended for Hostinger Shared Hosting)
#       No re-encoding! Splits into 10s .ts chunks in seconds.
#       Keeps exact original video size & quality.
#
#   -Mode abr (Compact multi-quality auto-switching)
#       Encodes compact 360p + 720p (skips upscaling) with veryfast preset.
#
# Usage:
#   .\convert-to-hls.ps1 -InputFile "C:\videos\lesson1.mp4" -OutputDir ".\out\folder-1\video-01"
#   .\convert-to-hls.ps1 -InputFile "C:\videos\lesson1.mp4" -OutputDir ".\out\folder-1\video-01" -Mode abr
# ============================================================

param(
    [Parameter(Mandatory = $true)]
    [string]$InputFile,

    [Parameter(Mandatory = $true)]
    [string]$OutputDir,

    [ValidateSet("copy", "abr")]
    [string]$Mode = "copy",

    [int]$SegmentSeconds = 10
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $InputFile)) {
    throw "Input file not found: $InputFile"
}

if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
    throw "ffmpeg not found. Install it first with: scoop install ffmpeg"
}

# Helper to write UTF-8 without BOM (safe for Safari/iOS and hls.js)
function Write-Utf8NoBom([string]$Path, [string]$Content) {
    $resolved = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Path)
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($resolved, $Content, $utf8NoBom)
}

# Probe source metadata (audio, width, height, bitrate, duration)
$hasAudio = $false
$srcWidth = 1280
$srcHeight = 720
$srcBitrate = 1000000
$durationSec = 0

if (Get-Command ffprobe -ErrorAction SilentlyContinue) {
    $audioProbe = & ffprobe -v error -select_streams a:0 -show_entries stream=codec_type -of csv=p=0 "$InputFile"
    if ($audioProbe -and $audioProbe.Trim() -eq "audio") {
        $hasAudio = $true
    }

    $dimProbe = & ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 "$InputFile"
    if ($dimProbe -match "^(\d+),(\d+)$") {
        $srcWidth = [int]$Matches[1]
        $srcHeight = [int]$Matches[2]
    }

    $fmtProbe = & ffprobe -v error -show_entries format=bit_rate,duration -of csv=p=0 "$InputFile"
    if ($fmtProbe) {
        $parts = $fmtProbe.Trim().Split(",")
        if ($parts.Length -ge 1 -and $parts[0] -match "^\d+(\.\d+)?$") {
            $durationSec = [math]::Round([double]$parts[0])
        }
        if ($parts.Length -ge 2 -and $parts[1] -match "^\d+$") {
            $srcBitrate = [int]$parts[1]
        }
    }
}

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null

# Generate thumbnail (at 3 seconds, or 0s if video is shorter)
$thumbPath = Join-Path $OutputDir "thumb.jpg"
$thumbSeek = if ($durationSec -gt 0 -and $durationSec -lt 4) { "00:00:00" } else { "00:00:03" }
Write-Host "Creating thumbnail..." -ForegroundColor Cyan
& ffmpeg -y -v error -ss $thumbSeek -i "$InputFile" -vframes 1 -vf "scale=w=640:h=-2" -update 1 -q:v 4 "$thumbPath"

$masterLines = New-Object System.Collections.Generic.List[string]
$masterLines.Add("#EXTM3U")
$masterLines.Add("#EXT-X-VERSION:3")

if ($Mode -eq "copy") {
    Write-Host "Splitting into ${SegmentSeconds}s HLS chunks (instant copy mode - no re-encoding)..." -ForegroundColor Cyan

    $playlistPath = Join-Path $OutputDir "index.m3u8"
    $segmentPattern = Join-Path $OutputDir "seg_%03d.ts"

    $ffArgs = @(
        "-y", "-i", $InputFile,
        "-c", "copy",
        "-start_number", "0",
        "-hls_time", "$SegmentSeconds",
        "-hls_playlist_type", "vod",
        "-hls_list_size", "0",
        "-hls_segment_filename", $segmentPattern,
        $playlistPath
    )

    & ffmpeg @ffArgs
    if ($LASTEXITCODE -ne 0) {
        throw "FFmpeg failed during copy-mode HLS split."
    }

    $masterLines.Add("#EXT-X-STREAM-INF:BANDWIDTH=$srcBitrate,RESOLUTION=${srcWidth}x${srcHeight}")
    $masterLines.Add("index.m3u8")
} else {
    # Compact lecture-friendly ABR ladder (skips qualities higher than source)
    $allQualities = @(
        @{ Name = "360p"; Height = 360; Width = 640;  VideoBitrate = "350k"; MaxRate = "450k"; BufSize = "700k";  AudioBitrate = "64k";  Bandwidth = 480000 },
        @{ Name = "720p"; Height = 720; Width = 1280; VideoBitrate = "800k"; MaxRate = "950k"; BufSize = "1600k"; AudioBitrate = "96k";  Bandwidth = 1000000 }
    )
    $qualities = @($allQualities | Where-Object { $_.Height -le $srcHeight })
    if ($qualities.Count -eq 0) {
        $qualities = @($allQualities[0])
    }

    foreach ($q in $qualities) {
        $qDir = Join-Path $OutputDir $q.Name
        New-Item -ItemType Directory -Force -Path $qDir | Out-Null

        $playlistPath = Join-Path $qDir "index.m3u8"
        $segmentPattern = Join-Path $qDir "seg_%03d.ts"

        Write-Host "Encoding $($q.Name) (compact veryfast mode)..." -ForegroundColor Cyan

        $ffArgs = @(
            "-y", "-i", $InputFile,
            "-vf", "scale=w=-2:h=$($q.Height)",
            "-c:v", "libx264",
            "-profile:v", "main",
            "-preset", "veryfast",
            "-crf", "24",
            "-sc_threshold", "0",
            "-force_key_frames", "expr:gte(t,n_forced*$SegmentSeconds)",
            "-b:v", $q.VideoBitrate,
            "-maxrate", $q.MaxRate,
            "-bufsize", $q.BufSize
        )

        if ($hasAudio) {
            $ffArgs += @(
                "-c:a", "aac",
                "-ar", "48000",
                "-b:a", $q.AudioBitrate,
                "-ac", "2"
            )
        } else {
            $ffArgs += @("-an")
        }

        $ffArgs += @(
            "-hls_time", "$SegmentSeconds",
            "-hls_playlist_type", "vod",
            "-hls_list_size", "0",
            "-hls_flags", "independent_segments",
            "-hls_segment_filename", $segmentPattern,
            $playlistPath
        )

        & ffmpeg @ffArgs
        if ($LASTEXITCODE -ne 0) {
            throw "FFmpeg failed while encoding $($q.Name)"
        }

        $masterLines.Add("#EXT-X-STREAM-INF:BANDWIDTH=$($q.Bandwidth),RESOLUTION=$($q.Width)x$($q.Height)")
        $masterLines.Add("$($q.Name)/index.m3u8")
    }
}

$masterPath = Join-Path $OutputDir "master.m3u8"
Write-Utf8NoBom -Path $masterPath -Content (($masterLines -join "`n") + "`n")

$totalSizeMB = [math]::Round(((Get-ChildItem -Recurse -File $OutputDir | Measure-Object -Property Length -Sum).Sum / 1MB), 1)
Write-Host ""
Write-Host "Done! Mode: $Mode | Duration: ${durationSec}s | Source: ${srcWidth}x${srcHeight} | Output size: ${totalSizeMB} MB" -ForegroundColor Green
Write-Host "Upload folder '$OutputDir' to Hostinger public_html/videos/..." -ForegroundColor Green
Write-Host "Master playlist: $masterPath" -ForegroundColor Green
