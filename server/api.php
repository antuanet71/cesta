<?php
/* Cesta · servidor para un alojamiento con PHP (p. ej. Dondominio).

   CIFRADO DE EXTREMO A EXTREMO: este servidor NO puede leer las listas.
   Cada móvil cifra los cambios con una llave que va en el enlace de invitación, detrás de «#».
   Esa parte del enlace nunca llega al servidor. Aquí solo se guardan trozos cifrados, en orden:
     - snap: la lista completa cifrada en un momento dado (número seq)
     - log:  los cambios cifrados posteriores, numerados
   Cada familia es un archivo datos/f_<sha256 del código>.json. Nadie puede ver la lista de familias. */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

$DIR = __DIR__ . '/datos';
const MAX_BODY = 2000000;     // bytes por petición
const MAX_BLOB = 1500000;     // bytes por trozo cifrado
const MAX_LOG = 2000;         // cambios guardados sin resumir
const MAX_FAMILIAS_IP = 10;   // familias nuevas por IP y día
date_default_timezone_set('Europe/Madrid');

function out($x, $code = 200) { http_response_code($code); echo json_encode($x, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); exit; }
function fail($msg, $code = 400, $kind = 'error') { out(['error' => $msg, 'kind' => $kind], $code); }

if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Usa POST', 405);
$raw = file_get_contents('php://input', false, null, 0, MAX_BODY + 1);
if (strlen($raw) > MAX_BODY) fail('Demasiados datos de una vez', 413);
$in = json_decode($raw, true);
if (!is_array($in)) fail('Petición no válida');

if (!is_dir($DIR)) { @mkdir($DIR, 0750, true); }
if (!is_dir($DIR) || !is_writable($DIR)) fail('El servidor no puede escribir en la carpeta datos/. Revisa sus permisos.', 500);
if (!file_exists("$DIR/.htaccess")) @file_put_contents("$DIR/.htaccess", "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Deny from all\n</IfModule>\n");
if (!file_exists("$DIR/index.html")) @file_put_contents("$DIR/index.html", '');

$action = isset($in['action']) ? $in['action'] : '';

function isBlob($b) { return is_string($b) && strlen($b) <= MAX_BLOB && preg_match('/^[A-Za-z0-9_\-]+$/', $b); }
function famPath($token) {
  global $DIR;
  if (!is_string($token) || !preg_match('/^[a-z0-9]{20,64}$/', $token)) return null;
  return "$DIR/f_" . hash('sha256', $token) . '.json';
}
function plantillaEstado($token) {
  global $DIR;
  $pl = @file_get_contents("$DIR/plantilla.txt");
  if ($pl && $pl !== hash('sha256', $token) && !file_exists("$DIR/plantilla.json")) return 'ninguna';
  return $pl ? ($pl === hash('sha256', $token) ? 'mia' : 'otra') : 'ninguna';
}
/* Abre el archivo de la familia con bloqueo, para que dos móviles no se pisen */
function withFamily($token, callable $fn) {
  $path = famPath($token);
  if (!$path || !file_exists($path)) fail('Este enlace de familia no existe. Pide que te lo vuelvan a enviar.', 404, 'nofam');
  $fh = fopen($path, 'c+'); if (!$fh) fail('No se puede abrir la familia', 500);
  flock($fh, LOCK_EX);
  $st = json_decode(stream_get_contents($fh), true);
  if (!is_array($st)) { flock($fh, LOCK_UN); fclose($fh); fail('Los datos de la familia están dañados', 500); }
  $res = $fn($st);
  if (!empty($res['save'])) {
    $json = json_encode($st, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    ftruncate($fh, 0); rewind($fh); fwrite($fh, $json); fflush($fh);
  }
  flock($fh, LOCK_UN); fclose($fh);
  return $res['out'];
}
/* Lo que necesita un móvil que ya tiene la lista hasta «since» */
function delta(array $st, $since, $token) {
  $r = ['head' => $st['head'], 'snapSeq' => $st['snap'] ? $st['snap']['seq'] : -1, 'plantilla' => plantillaEstado($token)];
  $since = (int) $since;
  if ($st['snap'] && ($since < $st['snap']['seq'] || $since > $st['head'])) { $r['snap'] = $st['snap']; $since = $st['snap']['seq']; }
  $r['ops'] = array_values(array_filter($st['log'], function ($o) use ($since) { return $o['seq'] > $since; }));
  return $r;
}

switch ($action) {
  case 'create': {
    // El móvil manda la lista inicial ya cifrada
    if (!isBlob($in['snap'] ?? null)) fail('Faltan los datos de la lista');
    $ip = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . date('Y-m-d'));
    $lim = "$DIR/limite.json";
    $l = file_exists($lim) ? (json_decode(file_get_contents($lim), true) ?: []) : [];
    if (($l['dia'] ?? '') !== date('Y-m-d')) $l = ['dia' => date('Y-m-d'), 'ips' => []];
    if (($l['ips'][$ip] ?? 0) >= MAX_FAMILIAS_IP) fail('Se han creado demasiadas listas hoy desde aquí. Prueba mañana.', 429);
    $l['ips'][$ip] = ($l['ips'][$ip] ?? 0) + 1; file_put_contents($lim, json_encode($l), LOCK_EX);
    $token = bin2hex(random_bytes(12));
    $st = ['v' => 2, 'head' => 0, 'snap' => ['seq' => 0, 'data' => $in['snap']], 'log' => []];
    file_put_contents(famPath($token), json_encode($st, JSON_UNESCAPED_SLASHES), LOCK_EX);
    out(['token' => $token, 'head' => 0, 'snapSeq' => 0, 'ops' => [], 'plantilla' => 'ninguna']);
  }
  case 'template': {
    // Lista de inicio para familias nuevas: solo catálogo, categorías y súpers (sin nada personal). No va cifrada.
    $t = @file_get_contents("$DIR/plantilla.json");
    out(['plantilla' => $t ? json_decode($t, true) : null]);
  }
  case 'load': {
    $tok = $in['token'] ?? '';
    out(withFamily($tok, function (&$st) use ($in, $tok) {
      if (($st['v'] ?? 1) < 2) return ['out' => ['legacy' => true, 'plantilla' => plantillaEstado($tok)]];
      return ['out' => delta($st, $in['since'] ?? -1, $tok)];
    }));
  }
  case 'ops': {
    $tok = $in['token'] ?? ''; $blobs = $in['ops'] ?? null;
    if (!is_array($blobs) || count($blobs) > 200) fail('Cambios no válidos');
    foreach ($blobs as $b) if (!isBlob($b)) fail('Cambios no válidos');
    out(withFamily($tok, function (&$st) use ($in, $blobs, $tok) {
      if (($st['v'] ?? 1) < 2) fail('Esta lista hay que abrirla primero con la versión nueva', 409, 'legacy');
      foreach ($blobs as $b) { $st['head']++; $st['log'][] = ['seq' => $st['head'], 'data' => $b]; }
      if (count($st['log']) > MAX_LOG) fail('Hay demasiados cambios sin resumir. Abre la app con conexión.', 409);
      return ['save' => true, 'out' => delta($st, $in['since'] ?? -1, $tok)];
    }));
  }
  case 'snap': {
    // Un móvil manda la lista completa cifrada hasta el cambio «seq»: se borran los cambios anteriores
    $tok = $in['token'] ?? ''; $seq = (int) ($in['seq'] ?? -1);
    if (!isBlob($in['data'] ?? null)) fail('Datos no válidos');
    out(withFamily($tok, function (&$st) use ($in, $seq) {
      $legacy = ($st['v'] ?? 1) < 2;
      if ($legacy) {
        // Paso de la versión sin cifrar: la primera vez que un móvil la abre con la versión nueva
        if (empty($in['migrate'])) fail('Esta lista hay que abrirla primero con la versión nueva', 409, 'legacy');
        $st = ['v' => 2, 'head' => 0, 'snap' => ['seq' => 0, 'data' => $in['data']], 'log' => []];
        return ['save' => true, 'out' => ['ok' => true, 'snapSeq' => 0, 'head' => 0]];
      }
      if ($seq > $st['head'] || ($st['snap'] && $seq <= $st['snap']['seq'])) return ['out' => ['ok' => false, 'snapSeq' => $st['snap']['seq'], 'head' => $st['head']]];
      $st['snap'] = ['seq' => $seq, 'data' => $in['data']];
      $st['log'] = array_values(array_filter($st['log'], function ($o) use ($seq) { return $o['seq'] > $seq; }));
      return ['save' => true, 'out' => ['ok' => true, 'snapSeq' => $seq, 'head' => $st['head']]];
    }));
  }
  case 'legacy': {
    // Solo para pasar al formato cifrado una lista de la versión anterior: se entrega una vez y se borra
    $tok = $in['token'] ?? '';
    out(withFamily($tok, function (&$st) {
      if (($st['v'] ?? 1) >= 2) return ['out' => ['legacy' => false]];
      $x = $st; unset($x['historial']);
      return ['out' => ['legacy' => true, 'state' => $x]];
    }));
  }
  case 'plantilla': {
    // La primera lista que lo pide se queda como plantilla; solo esa puede actualizarla o quitarla
    $tok = $in['token'] ?? ''; $path = famPath($tok);
    if (!$path || !file_exists($path)) fail('Este enlace de familia no existe.', 404, 'nofam');
    $h = hash('sha256', $tok); $pl = @file_get_contents("$DIR/plantilla.txt");
    // Si la plantilla no llegó a guardarse (versión anterior), otra lista puede ocupar su sitio
    if ($pl && $pl !== $h && file_exists("$DIR/plantilla.json")) fail('Ya hay otra lista que sirve de inicio para las familias nuevas.');
    if (!empty($in['value'])) {
      $d = $in['data'] ?? null;
      if (!is_array($d) || !is_array($d['categorias'] ?? null) || !is_array($d['productos'] ?? null) || !is_array($d['supers'] ?? null)) fail('Datos no válidos');
      $clean = ['categorias' => array_slice($d['categorias'], 0, 200), 'productos' => array_slice($d['productos'], 0, 3000), 'supers' => array_slice($d['supers'], 0, 100)];
      $j = json_encode($clean, JSON_UNESCAPED_UNICODE);
      if (strlen($j) > 600000) fail('La lista es demasiado grande');
      file_put_contents("$DIR/plantilla.json", $j, LOCK_EX);
      file_put_contents("$DIR/plantilla.txt", $h, LOCK_EX);
    } else { @unlink("$DIR/plantilla.txt"); @unlink("$DIR/plantilla.json"); }
    out(['plantilla' => plantillaEstado($tok)]);
  }
  default: fail('Acción desconocida');
}
