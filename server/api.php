<?php
/* Cesta · servidor para un alojamiento con PHP (p. ej. Dondominio).
   Cada familia es un archivo JSON en datos/, con un nombre secreto (el código del enlace de invitación).
   Quien tiene el enlace entra en esa familia; nadie puede ver la lista de familias. */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

$DIR = __DIR__ . '/datos';
const MAX_BODY = 400000;      // bytes por petición
const MAX_FAMILIAS_IP = 10;   // familias nuevas por IP y día
date_default_timezone_set('Europe/Madrid');

function out($x, $code = 200) { http_response_code($code); echo json_encode($x, JSON_UNESCAPED_UNICODE); exit; }
function fail($msg, $code = 400, $kind = 'error') { out(['error' => $msg, 'kind' => $kind], $code); }
function nowMs() { return (int) round(microtime(true) * 1000); }
function startOfTodayMs() { return strtotime('today') * 1000; }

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
$quien = mb_substr(trim((string) (isset($in['quien']) ? $in['quien'] : '')), 0, 40);

/* ---------- catálogo inicial (igual que app.js) ---------- */
function seedState($nombre, $persona) {
  $cats = [['c1', 'Fruta y verdura', '#4E9A2A'], ['c2', 'Frescos', '#C94848'], ['c3', 'Despensa', '#C48A1C'], ['c4', 'Higiene', '#3D6FC2'], ['c5', 'Limpieza', '#1A8C93']];
  $prods = [
    'c1' => ['Peras', 'Kiwis', 'Manzanas', 'Plátanos', 'Mandarinas', 'Uvas', 'Patatas', 'Pimiento', 'Calabacín', 'Puerro', 'Cebolla', 'Ajos'],
    'c2' => ['Leche', 'Yogures', 'Gelatinas', 'Queso', 'Jamón tapas', 'Jamón serrano', 'Jamón York', 'Solomillo', 'Hígado', 'Carne', 'Pollo', 'Pescado'],
    'c3' => ['Magdalenas', 'Tomate frito', 'Sopa', 'Fideos', 'Espirales', 'Pan tostado', 'Nesquik', 'Café', 'Agua', 'Cervezas', 'Arroz', 'Legumbres'],
    'c4' => ['Desodorante', 'Compresas', 'Papel higiénico', 'Jabón de manos'],
    'c5' => ['Det. baño', 'Fairy', 'Oxiaction', 'Det. lavadora', 'Suavizante', 'Vinagre', 'KH7', 'Rollo cocina', 'Servilletas']
  ];
  $st = ['nombre' => $nombre, 'categorias' => [], 'productos' => [], 'personas' => [], 'supers' => [], 'lista' => [], 'historial' => []];
  foreach ($cats as $i => $c) $st['categorias'][] = ['id' => $c[0], 'nombre' => $c[1], 'color' => $c[2], 'orden' => $i + 1];
  $n = 0;
  foreach ($cats as $c) foreach ($prods[$c[0]] as $p) { $n++; $st['productos'][] = ['id' => 'p' . str_pad($n, 3, '0', STR_PAD_LEFT), 'nombre' => $p, 'categoriaId' => $c[0], 'superId' => 's1', 'orden' => $n, 'activo' => true]; }
  $st['personas'][] = ['id' => 'pe1', 'nombre' => $persona ?: 'Yo', 'color' => '#3B6FD8', 'orden' => 1, 'activo' => true];
  $st['supers'][] = ['id' => 's1', 'nombre' => 'Mercadona', 'color' => '#1E8E57', 'logo' => 'mercadona', 'orden' => 1, 'activo' => true];
  $st['supers'][] = ['id' => 's2', 'nombre' => 'Lidl', 'color' => '#0050AA', 'logo' => 'lidl', 'orden' => 2, 'activo' => true];
  return $st;
}

/* ---------- los mismos cambios que applyOp() de app.js ---------- */
function s($v, $max = 80) { return mb_substr(trim((string) $v), 0, $max); }
function &findById(array &$arr, $id, $key = 'id') {
  foreach ($arr as &$x) if (isset($x[$key]) && $x[$key] === $id) return $x;
  $null = null; return $null;
}
function byOrden($a, $b) { return ((float) ($a['orden'] ?? 0)) <=> ((float) ($b['orden'] ?? 0)); }

function applyOp(array &$st, array $op, $por) {
  $now = nowMs();
  $o = isset($op['op']) ? $op['op'] : '';
  switch ($o) {
    case 'setItem': {
      $pid = s($op['productoId'] ?? '', 40); if ($pid === '') break;
      $r = &findById($st['lista'], $pid, 'productoId');
      if ($r === null) { $st['lista'][] = ['productoId' => $pid]; $r = &$st['lista'][count($st['lista']) - 1]; }
      $r = array_merge($r, ['cantidad' => max(1, min(99, (int) ($op['cantidad'] ?? 1))), 'personaId' => s($op['personaId'] ?? '', 40), 'superId' => s($op['superId'] ?? '', 40), 'comprado' => '', 'actualizado' => $now, 'por' => $por]);
      unset($r); break;
    }
    case 'removeItem': $pid = $op['productoId'] ?? ''; $st['lista'] = array_values(array_filter($st['lista'], function ($r) use ($pid) { return $r['productoId'] !== $pid; })); break;
    case 'buy': {
      $r = &findById($st['lista'], $op['productoId'] ?? '', 'productoId');
      if ($r !== null) $r = array_merge($r, ['comprado' => !empty($op['value']) ? $now : '', 'actualizado' => $now, 'por' => $por]);
      unset($r); break;
    }
    case 'addProduct':
      if (findById($st['productos'], $op['id'] ?? '') !== null || s($op['nombre'] ?? '') === '') break;
      $st['productos'][] = ['id' => s($op['id'], 40), 'nombre' => s($op['nombre']), 'categoriaId' => s($op['categoriaId'] ?? '', 40), 'superId' => s($op['superId'] ?? '', 40), 'orden' => count($st['productos']) + 1, 'activo' => true];
      break;
    case 'setProductSuper': { $p = &findById($st['productos'], $op['productoId'] ?? ''); if ($p !== null) $p['superId'] = s($op['superId'] ?? '', 40); unset($p); break; }
    case 'setProductPersona': { $p = &findById($st['productos'], $op['productoId'] ?? ''); if ($p !== null) $p['personaId'] = s($op['personaId'] ?? '', 40); unset($p); break; }
    case 'moveProduct': { $p = &findById($st['productos'], $op['productoId'] ?? ''); if ($p !== null) $p['categoriaId'] = s($op['categoriaId'] ?? '', 40); unset($p); break; }
    case 'renameProduct': { $p = &findById($st['productos'], $op['productoId'] ?? ''); if ($p !== null && s($op['nombre'] ?? '') !== '') $p['nombre'] = s($op['nombre']); unset($p); break; }
    case 'renameCategory': { $c = &findById($st['categorias'], $op['id'] ?? ''); if ($c !== null && s($op['nombre'] ?? '') !== '') $c['nombre'] = s($op['nombre']); unset($c); break; }
    case 'addCategory':
      if (findById($st['categorias'], $op['id'] ?? '') === null && s($op['nombre'] ?? '') !== '')
        $st['categorias'][] = ['id' => s($op['id'], 40), 'nombre' => s($op['nombre']), 'color' => s($op['color'] ?? '#888888', 20), 'orden' => count($st['categorias']) + 1];
      break;
    case 'moveCategory': {
      usort($st['categorias'], 'byOrden');
      $i = -1; foreach ($st['categorias'] as $k => $c) if ($c['id'] === ($op['id'] ?? '')) $i = $k;
      $j = $i + (int) ($op['dir'] ?? 0);
      if ($i >= 0 && $j >= 0 && $j < count($st['categorias'])) { $t = $st['categorias'][$i]; $st['categorias'][$i] = $st['categorias'][$j]; $st['categorias'][$j] = $t; }
      foreach ($st['categorias'] as $k => &$c) $c['orden'] = $k + 1; unset($c);
      break;
    }
    case 'swapSupers': {
      $x = &findById($st['supers'], $op['a'] ?? ''); $y = &findById($st['supers'], $op['b'] ?? '');
      if ($x !== null && $y !== null) { $t = $x['orden']; $x['orden'] = $y['orden']; $y['orden'] = $t; if ($x['orden'] == $y['orden']) $x['orden'] = (float) $x['orden'] + (int) ($op['dir'] ?? 1); }
      unset($x, $y); break;
    }
    case 'restoreProduct': { $p = &findById($st['productos'], $op['productoId'] ?? ''); if ($p !== null) $p['activo'] = true; unset($p); break; }
    case 'removeProduct': {
      $pid = $op['productoId'] ?? '';
      $p = &findById($st['productos'], $pid); if ($p !== null) $p['activo'] = false; unset($p);
      $st['lista'] = array_values(array_filter($st['lista'], function ($r) use ($pid) { return $r['productoId'] !== $pid; }));
      break;
    }
    case 'upsertPersona': {
      if (s($op['nombre'] ?? '') === '') break;
      $p = &findById($st['personas'], $op['id'] ?? '');
      if ($p !== null) $p = array_merge($p, ['nombre' => s($op['nombre'], 40), 'color' => s($op['color'] ?? '', 20), 'activo' => true]);
      else $st['personas'][] = ['id' => s($op['id'] ?? '', 40), 'nombre' => s($op['nombre'], 40), 'color' => s($op['color'] ?? '', 20), 'orden' => count($st['personas']) + 1, 'activo' => true];
      unset($p); break;
    }
    case 'removePersona': {
      $id = $op['id'] ?? '';
      $p = &findById($st['personas'], $id); if ($p !== null) $p['activo'] = false; unset($p);
      foreach ($st['lista'] as &$r) if (($r['personaId'] ?? '') === $id) $r['personaId'] = ''; unset($r);
      foreach ($st['productos'] as &$r) if (($r['personaId'] ?? '') === $id) $r['personaId'] = ''; unset($r);
      break;
    }
    case 'upsertSuper': {
      if (s($op['nombre'] ?? '') === '') break;
      $x = &findById($st['supers'], $op['id'] ?? '');
      $v = ['nombre' => s($op['nombre'], 40), 'color' => s($op['color'] ?? '', 20), 'logo' => s($op['logo'] ?? '', 20), 'activo' => true];
      if ($x !== null) $x = array_merge($x, $v);
      else $st['supers'][] = array_merge(['id' => s($op['id'] ?? '', 40), 'orden' => count($st['supers']) + 1], $v);
      unset($x); break;
    }
    case 'removeSuper': {
      $id = $op['id'] ?? ''; $to = s($op['moveTo'] ?? '', 40);
      $x = &findById($st['supers'], $id); if ($x !== null) $x['activo'] = false; unset($x);
      foreach ($st['lista'] as &$r) if (($r['superId'] ?? '') === $id) $r['superId'] = $to; unset($r);
      foreach ($st['productos'] as &$r) if (($r['superId'] ?? '') === $id) $r['superId'] = $to; unset($r);
      break;
    }
    case 'importAll':
      foreach (['categorias', 'productos', 'personas', 'supers', 'lista'] as $k)
        if (isset($op['data'][$k]) && is_array($op['data'][$k])) $st[$k] = array_values(array_slice($op['data'][$k], 0, 3000));
      break;
    case 'renameFamily': if (s($op['nombre'] ?? '') !== '') $st['nombre'] = s($op['nombre'], 40); break;
  }
}

/* Lo comprado antes de hoy pasa al historial (para calcular más adelante cada cuánto se compra algo) */
function tidy(array &$st) {
  $t0 = startOfTodayMs(); $keep = [];
  if (!isset($st['historial'])) $st['historial'] = [];
  foreach ($st['lista'] as $r) {
    if (!empty($r['comprado']) && (float) $r['comprado'] < $t0) $st['historial'][] = ['productoId' => $r['productoId'], 'cantidad' => $r['cantidad'] ?? 1, 'superId' => $r['superId'] ?? '', 'personaId' => $r['personaId'] ?? '', 'fecha' => $r['comprado'], 'por' => $r['por'] ?? ''];
    else $keep[] = $r;
  }
  $st['lista'] = $keep;
  if (count($st['historial']) > 3000) $st['historial'] = array_slice($st['historial'], -3000);
}
function forClient(array $st, $token) {
  global $DIR;
  unset($st['historial']);
  $pl = @file_get_contents("$DIR/plantilla.txt");
  $st['plantilla'] = $pl ? ($pl === hash('sha256', $token) ? 'mia' : 'otra') : 'ninguna';
  $st['id'] = 'fam'; $st['token'] = $token; $st['hojaUrl'] = '';
  return $st;
}

/* ---------- archivo de cada familia, con bloqueo para que dos móviles no se pisen ---------- */
function famPath($token) {
  global $DIR;
  if (!is_string($token) || !preg_match('/^[a-z0-9]{20,64}$/', $token)) return null;
  return "$DIR/f_" . hash('sha256', $token) . '.json';
}
function withFamily($token, callable $fn) {
  $path = famPath($token);
  if (!$path || !file_exists($path)) fail('Este enlace de familia no existe. Pide que te lo vuelvan a enviar.', 404, 'nofam');
  $fh = fopen($path, 'c+'); if (!$fh) fail('No se puede abrir la familia', 500);
  flock($fh, LOCK_EX);
  $st = json_decode(stream_get_contents($fh), true);
  if (!is_array($st)) { flock($fh, LOCK_UN); fclose($fh); fail('Los datos de la familia están dañados', 500); }
  $changed = $fn($st);
  if ($changed) {
    $json = json_encode($st, JSON_UNESCAPED_UNICODE);
    @copy($path, $path . '.bak');
    ftruncate($fh, 0); rewind($fh); fwrite($fh, $json); fflush($fh);
  }
  flock($fh, LOCK_UN); fclose($fh);
  return $st;
}

switch ($action) {
  case 'create': {
    $nombre = s($in['familia'] ?? '', 40) ?: 'Mi familia';
    $ip = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . date('Y-m-d'));
    $lim = "$DIR/limite.json";
    $l = file_exists($lim) ? (json_decode(file_get_contents($lim), true) ?: []) : [];
    if (($l['dia'] ?? '') !== date('Y-m-d')) $l = ['dia' => date('Y-m-d'), 'ips' => []];
    if (($l['ips'][$ip] ?? 0) >= MAX_FAMILIAS_IP) fail('Se han creado demasiadas familias hoy desde aquí. Prueba mañana.', 429);
    $l['ips'][$ip] = ($l['ips'][$ip] ?? 0) + 1; file_put_contents($lim, json_encode($l), LOCK_EX);
    $token = bin2hex(random_bytes(12));
    $st = seedState($nombre, $quien);
    // Las familias nuevas empiezan con el catálogo, las categorías y los súpers de la lista «plantilla» (sin lo apuntado ni sus personas)
    $pl = @file_get_contents("$DIR/plantilla.txt");
    if ($pl && preg_match('/^[a-f0-9]{64}$/', $pl) && file_exists("$DIR/f_$pl.json")) {
      $t = json_decode(file_get_contents("$DIR/f_$pl.json"), true);
      if (is_array($t)) {
        $st['categorias'] = $t['categorias'];
        $st['supers'] = array_values(array_filter($t['supers'], function ($x) { return ($x['activo'] ?? true) !== false; }));
        $st['productos'] = array_values(array_map(function ($x) { unset($x['personaId']); return $x; }, array_filter($t['productos'], function ($x) { return ($x['activo'] ?? true) !== false; })));
      }
    }
    if (isset($in['importar']) && is_array($in['importar'])) {
      // Traer el catálogo de la versión de Google
      $im = $in['importar'];
      foreach (['categorias', 'productos', 'personas', 'supers', 'lista'] as $k) if (isset($im[$k]) && is_array($im[$k])) $st[$k] = array_slice($im[$k], 0, 3000);
      if (!empty($im['nombre']) && empty($in['familia'])) $st['nombre'] = s($im['nombre'], 40);
    }
    file_put_contents(famPath($token), json_encode($st, JSON_UNESCAPED_UNICODE), LOCK_EX);
    out(['token' => $token, 'state' => forClient($st, $token)]);
  }
  case 'load': {
    $tok = $in['token'] ?? '';
    $st = withFamily($tok, function (&$st) { $n = count($st['lista']); tidy($st); return count($st['lista']) !== $n; });
    out(['state' => forClient($st, $tok)]);
  }
  case 'ops': {
    $tok = $in['token'] ?? ''; $ops = $in['ops'] ?? null;
    if (!is_array($ops) || count($ops) > 500) fail('Cambios no válidos');
    $st = withFamily($tok, function (&$st) use ($ops, $quien) { foreach ($ops as $op) if (is_array($op)) applyOp($st, $op, $quien); tidy($st); return true; });
    out(['state' => forClient($st, $tok)]);
  }
  case 'plantilla': {
    // La primera lista que lo pide se queda como plantilla; solo esa puede dejar de serlo
    $tok = $in['token'] ?? ''; $path = famPath($tok);
    if (!$path || !file_exists($path)) fail('Este enlace de familia no existe.', 404, 'nofam');
    $h = hash('sha256', $tok); $pl = @file_get_contents("$DIR/plantilla.txt");
    if ($pl && $pl !== $h) fail('Ya hay otra lista que sirve de inicio para las familias nuevas.');
    if (!empty($in['value'])) file_put_contents("$DIR/plantilla.txt", $h, LOCK_EX); else @unlink("$DIR/plantilla.txt");
    $st = json_decode(file_get_contents($path), true);
    out(['state' => forClient($st, $tok)]);
  }
  default: fail('Acción desconocida');
}
