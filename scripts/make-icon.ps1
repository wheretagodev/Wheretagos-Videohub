# Wheretago's VideoHub icon: the gold pig (ui/logo.svg) on a black tile with a gold play badge, drawn with Windows'
# own System.Drawing and packed as PNG-in-ICO. The Desktop shortcut uses data\app.ico.
#   powershell -NoProfile -File scripts\make-icon.ps1 data\app.ico
param([Parameter(Mandatory = $true)][string]$Out)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

# the logo is one evenodd path of straight lines (M x y L x y … Z), 631x631: read it as polygons
$svg = Get-Content -LiteralPath (Join-Path $PSScriptRoot '..\ui\logo.svg') -Raw
$d = [regex]::Match($svg, ' d="([^"]+)"').Groups[1].Value
$polys = foreach ($part in ($d -split 'Z' | Where-Object { $_.Trim() })) {
  $nums = [regex]::Matches($part, '-?\d+(\.\d+)?') | ForEach-Object { [single]$_.Value }
  , (0..($nums.Count / 2 - 1) | ForEach-Object { New-Object System.Drawing.PointF $nums[2 * $_], $nums[2 * $_ + 1] })
}
$gold = [System.Drawing.Color]::FromArgb(255, 212, 175, 55)
$black = [System.Drawing.Color]::FromArgb(255, 10, 10, 10)

function New-IconPng([int]$s) {
  $bmp = New-Object System.Drawing.Bitmap $s, $s
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'; $g.Clear([System.Drawing.Color]::Transparent)
  # black rounded tile
  $r = [single]($s * 0.2); $w = [single]($s - 1); $tile = New-Object System.Drawing.Drawing2D.GraphicsPath
  $tile.AddArc(0, 0, $r * 2, $r * 2, 180, 90); $tile.AddArc($w - $r * 2, 0, $r * 2, $r * 2, 270, 90)
  $tile.AddArc($w - $r * 2, $w - $r * 2, $r * 2, $r * 2, 0, 90); $tile.AddArc(0, $w - $r * 2, $r * 2, $r * 2, 90, 90); $tile.CloseFigure()
  $g.FillPath((New-Object System.Drawing.SolidBrush $black), $tile)
  # the pig, scaled into the tile
  $pig = New-Object System.Drawing.Drawing2D.GraphicsPath ([System.Drawing.Drawing2D.FillMode]::Alternate)
  foreach ($p in $polys) { $pig.AddPolygon([System.Drawing.PointF[]]$p) }
  $m = New-Object System.Drawing.Drawing2D.Matrix
  $k = [single]($s * 0.86 / 631); $m.Translate([single]($s * 0.04), [single]($s * 0.03)); $m.Scale($k, $k); $pig.Transform($m)
  $g.FillPath((New-Object System.Drawing.SolidBrush $gold), $pig)
  # play badge, bottom right: gold disc with a black ring and a black triangle
  $bd = [single]($s * 0.42); $bx = [single]($s - $bd - $s * 0.03); $by = $bx
  $ring = [single]([Math]::Max(1, $s * 0.035))
  $g.FillEllipse((New-Object System.Drawing.SolidBrush $black), [single]($bx - $ring), [single]($by - $ring), [single]($bd + 2 * $ring), [single]($bd + 2 * $ring))
  $g.FillEllipse((New-Object System.Drawing.SolidBrush $gold), $bx, $by, $bd, $bd)
  $cx = $bx + $bd / 2; $cy = $by + $bd / 2; $t = $bd * 0.24
  $tri = [System.Drawing.PointF[]]@((New-Object System.Drawing.PointF ([single]($cx - $t * 0.75)), ([single]($cy - $t))), (New-Object System.Drawing.PointF ([single]($cx - $t * 0.75)), ([single]($cy + $t))), (New-Object System.Drawing.PointF ([single]($cx + $t * 1.1)), ([single]$cy)))
  $g.FillPolygon((New-Object System.Drawing.SolidBrush $black), $tri)
  $g.Dispose()
  $ms = New-Object System.IO.MemoryStream; $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
  return , $ms.ToArray()
}
$sizes = 256, 48, 32, 16
$pngs = $sizes | ForEach-Object { , (New-IconPng $_) }
$ico = New-Object System.IO.MemoryStream; $bw = New-Object System.IO.BinaryWriter $ico
$bw.Write([uint16]0); $bw.Write([uint16]1); $bw.Write([uint16]$sizes.Count)
$off = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
  $sz = $sizes[$i]; $b = if ($sz -ge 256) { 0 } else { $sz }
  $bw.Write([byte]$b); $bw.Write([byte]$b); $bw.Write([byte]0); $bw.Write([byte]0)
  $bw.Write([uint16]1); $bw.Write([uint16]32); $bw.Write([uint32]$pngs[$i].Length); $bw.Write([uint32]$off)
  $off += $pngs[$i].Length
}
foreach ($p in $pngs) { $bw.Write($p) }
New-Item -ItemType Directory -Force (Split-Path -Parent $Out) | Out-Null
[System.IO.File]::WriteAllBytes($Out, $ico.ToArray())
# a preview PNG next to it (256 px), to look at
[System.IO.File]::WriteAllBytes(($Out -replace '\.ico$', '.png'), $pngs[0])
