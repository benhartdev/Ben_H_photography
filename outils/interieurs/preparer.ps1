# Prépare les photos d'intérieur pour l'Atelier :
#  - copie allégée (2560 px de large au plus) dans photos-web/interieurs/
#  - efface les tableaux déjà accrochés en reconstituant le mur (zones listées ci-dessous)
# Lancer depuis la racine du projet :  powershell -ExecutionPolicy Bypass -File outils/interieurs/preparer.ps1
#   (ajouter des noms à la fin pour ne traiter que ces pièces, ex. : ... preparer.ps1 loft-cuir)
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System; using System.Drawing; using System.Drawing.Imaging; using System.Runtime.InteropServices;
public static class Mur {
  // Remplit le rectangle (fractions de l'image) en prolongeant le mur qui l'entoure (patch de Coons)
  public static void Effacer(Bitmap bmp, double fx0, double fy0, double fx1, double fy1, int seed, int far, bool basLibre) {
    int W = bmp.Width, H = bmp.Height;
    int x0 = (int)(fx0 * W), y0 = (int)(fy0 * H), x1 = (int)(fx1 * W), y1 = (int)(fy1 * H);
    var data = bmp.LockBits(new Rectangle(0, 0, W, H), ImageLockMode.ReadWrite, PixelFormat.Format24bppRgb);
    int stride = data.Stride; byte[] px = new byte[stride * H];
    Marshal.Copy(data.Scan0, px, 0, px.Length);
    int near = 5, blur = 12, w = x1 - x0, h = y1 - y0;
    Func<int,int,int,double> P = (x, y, c) => px[Math.Max(0,Math.Min(H-1,y)) * stride + Math.Max(0,Math.Min(W-1,x)) * 3 + c];
    // bords : médiane d'une bande prise un peu à distance (ignore bord de toile, ombre, poussière)
    var buf = new System.Collections.Generic.List<double>();
    Func<int,int,int,int,int,double> Med = (cx, cy, dx, dy, c) => {
      buf.Clear();
      for (int k = -blur; k <= blur; k += 2) for (int b = near; b <= far; b += 2)
        buf.Add(dy != 0 ? P(cx + k, cy + dy * b, c) : P(cx + dx * b, cy + k, c));
      buf.Sort(); return buf[buf.Count / 2];
    };
    double[,] T = new double[w+1,3], B = new double[w+1,3], L = new double[h+1,3], R = new double[h+1,3];
    for (int i = 0; i <= w; i++) for (int c = 0; c < 3; c++) { T[i,c] = Med(x0+i, y0, 0, -1, c); B[i,c] = Med(x0+i, y1, 0, 1, c); }
    for (int j = 0; j <= h; j++) for (int c = 0; c < 3; c++) { L[j,c] = Med(x0, y0+j, -1, 0, c); R[j,c] = Med(x1, y0+j, 1, 0, c); }
    // lissage des bords (évite les rayures)
    Action<double[,], int> Lisse = (A, n) => {
      double[,] tmp = (double[,])A.Clone(); int r = 24;
      for (int i = 0; i <= n; i++) for (int c = 0; c < 3; c++) { double sm = 0; int m = 0;
        for (int k = -r; k <= r; k++) { int q = i + k; if (q < 0 || q > n) continue; sm += tmp[q,c]; m++; } A[i,c] = sm / m; }
    };
    Lisse(T, w); Lisse(B, w); Lisse(L, h); Lisse(R, h);
    // bas encombré (objets posés devant) : le bord du bas est déduit des côtés gauche et droit
    if (basLibre) for (int i = 0; i <= w; i++) for (int c = 0; c < 3; c++) { double t = (double)i / w; B[i,c] = Math.Max(B[i,c], (1-t)*L[h,c] + t*R[h,c]); }   // le plus clair : ignore les objets sombres
    double noise = 0; int nn = 0;
    // grain du mur (écart moyen entre un pixel et la moyenne du bord)
    for (int i = 0; i <= w; i += 3) { noise += Math.Abs(P(x0+i, y0-near, 1) - T[i,1]); nn++; }
    noise = noise / Math.Max(nn,1) * 1.1;
    var rnd = new Random(seed);
    int F = 28;   // fondu autour de la zone : pas de marche visible au bord
    for (int j = -F; j <= h + F; j++) {
      int yy = y0 + j; if (yy < 0 || yy >= H) continue;
      if (basLibre && j > h + 4) continue;   // pas de fondu par-dessus les objets du bas
      double v = (double)j / h; int jc = Math.Max(0, Math.Min(h, j));
      for (int i = -F; i <= w + F; i++) {
        int xx = x0 + i; if (xx < 0 || xx >= W) continue;
        double u = (double)i / w; int ic = Math.Max(0, Math.Min(w, i));
        double dOut = Math.Max(Math.Max(-i, i - w), Math.Max(-j, j - h));   // distance hors zone
        double a = dOut <= 0 ? 1 : 1 - dOut / F; if (a <= 0) continue;
        a = a * a * (3 - 2 * a);
        double g = (rnd.NextDouble() + rnd.NextDouble() - 1.0) * noise;
        for (int c = 0; c < 3; c++) {
          double val = (1-v)*T[ic,c] + v*B[ic,c] + (1-u)*L[jc,c] + u*R[jc,c]
            - ((1-u)*(1-v)*T[0,c] + u*(1-v)*T[w,c] + (1-u)*v*B[0,c] + u*v*B[w,c]);
          val += g;
          int k = yy * stride + xx * 3 + c;
          px[k] = (byte)Math.Max(0, Math.Min(255, Math.Round(px[k] * (1 - a) + val * a)));
        }
      }
    }
    Marshal.Copy(px, 0, data.Scan0, px.Length);
    bmp.UnlockBits(data);
  }
  // Variante pour un mur uni éclairé par des reflets colorés : on modélise le mur (dégradé doux)
  // à partir de zones « témoins » éloignées, puis on repeint les rectangles avec un bord fondu.
  static double[] Fit(byte[] px, int stride, int W, int H, double[][] temoins, int c) {
    double[,] A = new double[6,7];
    foreach (var t in temoins) {
      int xa = (int)(t[0]*W), ya = (int)(t[1]*H), xb = (int)(t[2]*W), yb = (int)(t[3]*H);
      for (int y = ya; y < yb; y += 4) for (int x = xa; x < xb; x += 4) {
        double u = (double)x / W, v = (double)y / H;
        double[] f = { 1, u, v, u*u, u*v, v*v };
        double val = px[y*stride + x*3 + c];
        for (int i = 0; i < 6; i++) { for (int j = 0; j < 6; j++) A[i,j] += f[i]*f[j]; A[i,6] += f[i]*val; }
      }
    }
    for (int i = 0; i < 6; i++) {            // Gauss
      int piv = i; for (int r = i+1; r < 6; r++) if (Math.Abs(A[r,i]) > Math.Abs(A[piv,i])) piv = r;
      for (int k = 0; k < 7; k++) { double tmp = A[i,k]; A[i,k] = A[piv,k]; A[piv,k] = tmp; }
      for (int r = 0; r < 6; r++) if (r != i) { double m = A[r,i] / A[i,i]; for (int k = i; k < 7; k++) A[r,k] -= m * A[i,k]; }
    }
    double[] co = new double[6]; for (int i = 0; i < 6; i++) co[i] = A[i,6] / A[i,i];
    return co;
  }
  // Agrandit la photo vers le haut (mur uni) : ajoute f × hauteur de mur au-dessus,
  // en prolongeant la couleur du haut de chaque colonne, avec un léger assombrissement vers le plafond.
  public static Bitmap Etendre(Bitmap src, double f) {
    int W = src.Width, H = src.Height, add = (int)(H * f), H2 = H + add;
    var dst = new Bitmap(W, H2, PixelFormat.Format24bppRgb);
    using (var g = Graphics.FromImage(dst)) g.DrawImage(src, 0, add, W, H);
    var data = dst.LockBits(new Rectangle(0, 0, W, H2), ImageLockMode.ReadWrite, PixelFormat.Format24bppRgb);
    int stride = data.Stride; byte[] px = new byte[stride * H2];
    Marshal.Copy(data.Scan0, px, 0, px.Length);
    int band = 60, r = 80, F = 40;
    // couleur de référence de chaque colonne : médiane d'une bande prise en haut du mur d'origine
    double[,] col = new double[W, 3]; var buf = new System.Collections.Generic.List<double>();
    for (int x = 0; x < W; x++) for (int c = 0; c < 3; c++) {
      buf.Clear();
      for (int y = add + 6; y < add + 6 + band; y += 3) buf.Add(px[y * stride + x * 3 + c]);
      buf.Sort(); col[x, c] = buf[buf.Count / 2];
    }
    double[,] sm = new double[W, 3];   // lissage horizontal
    for (int x = 0; x < W; x++) for (int c = 0; c < 3; c++) { double s = 0; int m = 0;
      for (int k = -r; k <= r; k++) { int q = x + k; if (q < 0 || q >= W) continue; s += col[q, c]; m++; } sm[x, c] = s / m; }
    var rnd = new Random(11);
    for (int y = 0; y < add + F; y++) {
      double t = Math.Max(0, (double)(add - y) / add);              // 0 au raccord, 1 tout en haut
      double a = y < add ? 1 : 1 - (double)(y - add) / F;            // fondu sur les 40 premières lignes d'origine
      a = a * a * (3 - 2 * a);
      double dark = 1 - 0.07 * t * t;
      for (int x = 0; x < W; x++) {
        double g = (rnd.NextDouble() + rnd.NextDouble() - 1.0) * 1.4;
        for (int c = 0; c < 3; c++) {
          int i = y * stride + x * 3 + c;
          double v = sm[x, c] * dark + g;
          px[i] = (byte)Math.Max(0, Math.Min(255, Math.Round(px[i] * (1 - a) + v * a)));
        }
      }
    }
    Marshal.Copy(px, 0, data.Scan0, px.Length);
    dst.UnlockBits(data);
    return dst;
  }
  // Netteté douce (masque flou 3x3) : utile après un agrandissement
  public static void Affiner(Bitmap bmp, double amount) {
    int W = bmp.Width, H = bmp.Height;
    var data = bmp.LockBits(new Rectangle(0, 0, W, H), ImageLockMode.ReadWrite, PixelFormat.Format24bppRgb);
    int stride = data.Stride; byte[] px = new byte[stride * H]; Marshal.Copy(data.Scan0, px, 0, px.Length);
    byte[] o = (byte[])px.Clone();
    for (int y = 1; y < H - 1; y++) for (int x = 1; x < W - 1; x++) for (int c = 0; c < 3; c++) {
      int i = y * stride + x * 3 + c; double sm = 0;
      for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) sm += o[i + dy * stride + dx * 3];
      double v = o[i] + amount * (o[i] - sm / 9.0);
      px[i] = (byte)Math.Max(0, Math.Min(255, Math.Round(v)));
    }
    Marshal.Copy(px, 0, data.Scan0, px.Length); bmp.UnlockBits(data);
  }
  public static void Repeindre(Bitmap bmp, double[][] zones, double[][] temoins, int feather) {
    int W = bmp.Width, H = bmp.Height;
    var data = bmp.LockBits(new Rectangle(0, 0, W, H), ImageLockMode.ReadWrite, PixelFormat.Format24bppRgb);
    int stride = data.Stride; byte[] px = new byte[stride * H];
    Marshal.Copy(data.Scan0, px, 0, px.Length);
    double[][] co = new double[3][]; for (int c = 0; c < 3; c++) co[c] = Fit(px, stride, W, H, temoins, c);
    // masque : distance (en px) à l'extérieur de l'union des zones, pour le fondu
    var rnd = new Random(7);
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) {
      double best = 0;
      foreach (var z in zones) {
        double dx = Math.Min(x - z[0]*W, z[2]*W - x), dy = Math.Min(y - z[1]*H, z[3]*H - y);
        double d = Math.Min(dx, dy);           // > 0 à l'intérieur
        double a = Math.Max(0, Math.Min(1, (d + feather) / (2.0 * feather)));
        a = a * a * (3 - 2 * a);
        if (a > best) best = a;
      }
      if (best <= 0) continue;
      double u = (double)x / W, v = (double)y / H;
      double g = (rnd.NextDouble() + rnd.NextDouble() - 1.0) * 1.6;
      for (int c = 0; c < 3; c++) {
        double[] k = co[c];
        double m = k[0] + k[1]*u + k[2]*v + k[3]*u*u + k[4]*u*v + k[5]*v*v + g;
        int i = y*stride + x*3 + c;
        px[i] = (byte)Math.Max(0, Math.Min(255, Math.Round(px[i] * (1 - best) + m * best)));
      }
    }
    Marshal.Copy(px, 0, data.Scan0, px.Length);
    bmp.UnlockBits(data);
  }
}
"@

$racine = (Get-Location).Path
$src = Join-Path $racine 'photos\interieurs'
$dst = Join-Path $racine 'photos-web\interieurs'
New-Item -ItemType Directory -Force $dst | Out-Null

# nom de sortie, fichier d'origine, zones à effacer (gauche, haut, droite, bas en fractions)
# decoupe = @(gauche, haut, droite, bas) en pixels : une pièce prise dans une planche de plusieurs photos
# agrandir = 2 : agrandit la pièce (planche en petite définition), avec une netteté douce
# Pour ne traiter que certaines pièces :  ... -File outils/interieurs/preparer.ps1 loft-cuir loft-sombre
$planche = "Galerie d’intérieurs loft contemporains-2.png"
$liste = @(
  @{ nom = 'loft-cuir';    src = $planche; decoupe = @(0, 0, 762, 506);      agrandir = 2 },
  @{ nom = 'loft-sombre';  src = $planche; decoupe = @(776, 0, 1536, 506);   agrandir = 2 },
  @{ nom = 'loft-brique';  src = $planche; decoupe = @(0, 519, 762, 1024);   agrandir = 2 },
  @{ nom = 'loft-console'; src = $planche; decoupe = @(776, 519, 1536, 1024); agrandir = 2 },
  # Noir & or AVEC la toile Subrosa de Benjamin (présentation de ce tableau-là) : aucune retouche
  @{ nom = 'noir-or-toile'; src = 'upscaled_black_white_gold_interior_liaison.jpg' },
  # salon classique avec un cadre doré vide : on y place seulement les photos carrées
  @{ nom = 'georges-v';     src = 'interieur georges V.jpg' },
  @{ nom = 'salon-luxe';    src = 'senza 2 luxe.jpg';
     # 5e valeur : distance d'échantillonnage ; 6e = 1 : bas encombré (bougeoirs), déduit des côtés
     zones = @(,@(0.455, 0.314, 0.582, 0.601, 9, 1)) },
  @{ nom = 'salon-noir-or'; src = 'upscaled_black_white_gold_interior_liaison.jpg';
     zones = @(,@(0.385, 0.262, 0.657, 0.532)) },
  @{ nom = 'console-bois';  src = '0H7A9423-HDR-compoZOLA.jpg';
     repeindre = @(@(0.205, 0.105, 0.452, 0.738), @(0.418, 0.0, 0.668, 0.645), @(0.452, 0.0, 0.70, 0.40));
     temoins = @(@(0.04, 0.02, 0.17, 0.50), @(0.72, 0.02, 0.90, 0.58), @(0.24, 0.0, 0.62, 0.018), @(0.25, 0.755, 0.44, 0.78));
     haut = 0.45 }   # photo serrée : on ajoute 45 % de mur au-dessus (place pour les grands formats)
)

$enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$ep = New-Object System.Drawing.Imaging.EncoderParameters 1
$ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]86)

foreach ($e in $liste) {
  if ($args.Count -gt 0 -and -not ($args -contains $e.nom)) { continue }
  $img = [System.Drawing.Image]::FromFile((Join-Path $src $e.src))
  $sx = 0; $sy = 0; $sw = $img.Width; $sh = $img.Height
  if ($e.decoupe) { $sx = $e.decoupe[0]; $sy = $e.decoupe[1]; $sw = $e.decoupe[2] - $sx; $sh = $e.decoupe[3] - $sy }
  $s = [Math]::Min(1.0, 2560.0 / $sw)
  if ($e.agrandir) { $s = [double]$e.agrandir }
  $W = [int]($sw * $s); $H = [int]($sh * $s)
  $bmp = New-Object System.Drawing.Bitmap $W, $H, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = 'HighQualityBicubic'
  $g.PixelOffsetMode = 'HighQuality'
  $ia = New-Object System.Drawing.Imaging.ImageAttributes
  $ia.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)   # pas de liseré sombre sur les bords
  $g.DrawImage($img, (New-Object System.Drawing.Rectangle 0, 0, $W, $H), $sx, $sy, $sw, $sh, [System.Drawing.GraphicsUnit]::Pixel, $ia)
  $g.Dispose(); $img.Dispose()
  if ($e.agrandir) { [Mur]::Affiner($bmp, 0.6) }
  $k = 1
  if ($e.repeindre) { $pl = 40; if ($e.plume) { $pl = [int]$e.plume }; [Mur]::Repeindre($bmp, [double[][]]$e.repeindre, [double[][]]$e.temoins, $pl) }
  foreach ($z in @($e.zones | Where-Object { $_ })) { $far = 26; if ($z.Count -gt 4) { $far = [int]$z[4] }; [Mur]::Effacer($bmp, $z[0], $z[1], $z[2], $z[3], $k, $far, ($z.Count -gt 5 -and $z[5] -eq 1)); $k++ }
  if ($e.haut) { $big = [Mur]::Etendre($bmp, [double]$e.haut); $bmp.Dispose(); $bmp = $big; $H = $bmp.Height }
  $out = Join-Path $dst ($e.nom + '.jpg')
  $bmp.Save($out, $enc, $ep)
  $bmp.Dispose()
  "{0}  {1}x{2}" -f $e.nom, $W, $H
}
