// Sitenin sunucu kodu. query(sql, params) -> { rows, count } veren bir Postgres bağlantısıyla çalışır.
const encoder = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
const random = size => hex(crypto.getRandomValues(new Uint8Array(size)));
const digest = async value => hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
const MAX_PHOTO_CHARS = 350_000_000; // ücretsiz veritabanı 500 MB

class Failure extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
const fail = (message, status) => { throw new Failure(message, status); };

async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: 100000 }, key, 256));
}

function secureEquals(a, b) {
  let difference = a.length ^ b.length;
  for (let index = 0; index < a.length; index++) difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return difference === 0;
}

export function createHandler(query, env) {
  const all = async (sql, ...params) => (await query(sql, params)).rows;
  const one = async (sql, ...params) => (await all(sql, ...params))[0] ?? null;
  const run = async (sql, ...params) => (await query(sql, params)).count;
  const token = request => request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];

  async function limit(key, max, minutes) {
    const now = Date.now();
    await run('DELETE FROM app.hits WHERE at<$1', now - 86400000);
    const { n } = await one('SELECT count(*)::int AS n FROM app.hits WHERE key=$1 AND at>$2', key, now - minutes * 60000);
    if (n >= max) fail('Çok fazla deneme yapıldı. Biraz sonra tekrar dene.', 429);
    await run('INSERT INTO app.hits VALUES($1,$2)', key, now);
  }

  async function startSession(user) {
    const value = random(32);
    await run('INSERT INTO app.sessions VALUES($1,$2,$3)', await digest(value), user.id, Date.now() + 14 * 86400000);
    return { user: { name: user.name }, token: value };
  }

  function readEmail(input) {
    const email = String(input.email ?? '').trim().toLowerCase();
    if (email.length > 254 || !/^\S+@\S+\.\S+$/.test(email)) fail('Geçerli bir e-posta adresi gir.');
    return email;
  }
  function readPassword(input) {
    const password = typeof input.password === 'string' ? input.password : '';
    if (password.length < 8 || password.length > 128) fail('Şifre 8–128 karakter olmalı.');
    return password;
  }

  async function register(input, ip) {
    await limit('register:' + ip, 60, 60);
    const email = readEmail(input), password = readPassword(input);
    const name = String(input.name ?? '').trim();
    if (name.length < 2 || name.length > 40) fail('Görünen ad 2–40 karakter olmalı.');
    if (await one('SELECT 1 AS x FROM app.banned WHERE email=$1', email)) fail('Bu e-posta ile kayıt engellendi.', 403);
    const salt = random(16);
    const user = { id: crypto.randomUUID(), name };
    const added = await run('INSERT INTO app.users(id,name,email,password,created) VALUES($1,$2,$3,$4,$5) ON CONFLICT(email) DO NOTHING',
      user.id, name, email, `${salt}:${await passwordHash(password, salt)}`, Date.now());
    if (!added) fail('Bu e-posta için zaten bir hesap var. Giriş yapabilirsin.', 409);
    return startSession(user);
  }

  async function login(input, ip) {
    const email = readEmail(input), password = readPassword(input);
    await limit(`login:${ip}:${email}`, 10, 15);
    const user = await one('SELECT id,name,password FROM app.users WHERE email=$1', email);
    const [salt, expected] = (user?.password ?? `${'0'.repeat(32)}:${'0'.repeat(64)}`).split(':');
    if (!secureEquals(await passwordHash(password, salt), expected) || !user) fail('E-posta veya şifre hatalı.', 401);
    return startSession(user);
  }

  async function resetPassword(input, ip, issue) {
    await limit('reset:' + ip, 20, 60);
    const email = readEmail(input);
    const now = Date.now();
    const user = await one('SELECT id FROM app.users WHERE email=$1', email);
    if (issue) {
      if (!env.RESEND_API_KEY || !env.RESET_FROM) fail('E-posta gönderimi henüz yapılandırılmadı.', 503);
      if (!user) return { ok: true };
      const code = random(4).toUpperCase(), nonce = random(16);
      const issued = await run('INSERT INTO app.password_resets AS r VALUES($1,$2,$3,$4,$5,0) ON CONFLICT(user_id) DO UPDATE SET nonce=excluded.nonce,proof=excluded.proof,issued=excluded.issued,expires=excluded.expires,attempts=0 WHERE r.issued<=$6',
        user.id, nonce, await passwordHash(code, nonce), now, now + 600000, now - 60000);
      if (issued) {
        try {
          const sent = await fetch('https://api.resend.com/emails', { method: 'POST', signal: AbortSignal.timeout(10000), headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: env.RESET_FROM, to: [email], subject: 'Gençlik 2053 şifre sıfırlama kodu', text: 'Şifre sıfırlama kodun: ' + code + '\nBu kod 10 dakika geçerlidir.' }) });
          if (!sent.ok) throw Error('delivery');
        } catch {
          await run('UPDATE app.password_resets SET expires=0 WHERE user_id=$1 AND nonce=$2', user.id, nonce);
          fail('Kod gönderilemedi. Bir dakika sonra yeniden dene.', 503);
        }
      }
      return { ok: true };
    }
    const code = String(input.code ?? '').trim().toUpperCase();
    const password = readPassword(input);
    const invalid = 'Kod geçersiz veya süresi dolmuş.';
    if (!user || !/^[0-9A-F]{8}$/.test(code)) fail(invalid);
    const reset = await one('UPDATE app.password_resets SET attempts=attempts+1 WHERE user_id=$1 AND attempts<5 AND expires>$2 RETURNING nonce,proof', user.id, now);
    if (!reset || !secureEquals(await passwordHash(code, reset.nonce), reset.proof)) fail(invalid);
    const salt = random(16);
    if (!await run('DELETE FROM app.password_resets WHERE user_id=$1 AND nonce=$2', user.id, reset.nonce)) fail(invalid);
    await run('UPDATE app.users SET password=$1 WHERE id=$2', `${salt}:${await passwordHash(password, salt)}`, user.id);
    await run('DELETE FROM app.sessions WHERE user_id=$1', user.id);
    return { ok: true };
  }

  async function event(user) {
    const teams = await all('SELECT t.id,t.name,length(t.logo)>0 AS logo,length(t.portrait)>0 AS portrait,COALESCE(t.captain_name,u.name) AS captain,t.captain_linkedin AS linkedin FROM app.teams t JOIN app.users u ON u.id=t.captain ORDER BY t.created DESC');
    const members = await all('SELECT id,team,name,linkedin,length(portrait)>0 AS photo FROM app.roster ORDER BY created');
    for (const team of teams) team.members = members.filter(m => m.team === team.id);
    const photos = await all('SELECT id,caption FROM app.photos ORDER BY created DESC');
    const own = user ? await one('SELECT id FROM app.teams WHERE captain=$1', user.id) : null;
    return { teams, photos, user: user?.name, admin: !!user?.is_admin, own };
  }

  async function image(kind, id) {
    const [table, column] = { captain: ['teams', 'portrait'], logo: ['teams', 'logo'], portrait: ['roster', 'portrait'], photo: ['photos', 'image'] }[kind];
    const row = await one(`SELECT ${column} AS data FROM app.${table} WHERE id=$1`, id);
    if (!row?.data) fail('Görsel bulunamadı.', 404);
    return row.data;
  }

  async function adminAction(path, input) {
    const id = String(input.id ?? '');
    if (path === '/api/users') return {
      users: await all('SELECT u.id,u.name,u.email,u.is_admin AS admin,t.name AS team FROM app.users u LEFT JOIN app.teams t ON t.captain=u.id ORDER BY u.created DESC'),
      banned: await all('SELECT email FROM app.banned ORDER BY created DESC'),
    };
    if (path === '/api/remove-team') {
      if (!await run('DELETE FROM app.teams WHERE id=$1', id)) fail('Takım bulunamadı.', 404);
    } else if (path === '/api/unban') {
      await run('DELETE FROM app.banned WHERE email=$1', String(input.email ?? ''));
    } else {
      const target = await one('SELECT email,is_admin FROM app.users WHERE id=$1', id);
      if (!target) fail('Kullanıcı bulunamadı.', 404);
      if (path === '/api/set-admin') {
        if (input.value === true) await run('UPDATE app.users SET is_admin=true WHERE id=$1', id);
        // Tek SQL komutu: son yöneticinin yetkisi alınamaz.
        else if (!await run('UPDATE app.users SET is_admin=false WHERE id=$1 AND (SELECT count(*) FROM app.users WHERE is_admin)>1', id)) fail('Son yöneticinin yetkisi alınamaz.', 409);
      } else {
        if (target.is_admin) fail('Yönetici hesabı silinemez. Önce yetkisini al.', 409);
        await run('INSERT INTO app.banned VALUES($1,$2) ON CONFLICT DO NOTHING', target.email, Date.now());
        await run('DELETE FROM app.users WHERE id=$1 AND NOT is_admin', id);
      }
    }
    return { ok: true };
  }

  function readImage(input) {
    const pic = input.image ?? '';
    if (typeof pic !== 'string' || pic.length > 1900000) fail('Görsel çok büyük.');
    if (pic) {
      let binary;
      try { binary = atob(pic); } catch { fail('Geçersiz görsel.'); }
      if (!binary.startsWith('\xff\xd8\xff') || !binary.endsWith('\xff\xd9')) fail('JPEG görsel gerekli.');
    }
    return pic;
  }

  // Alan hiç gönderilmediyse null döner (mevcut link korunur); boş metin linki kaldırır.
  function readLinkedin(input) {
    if (input.linkedin === undefined) return null;
    const value = String(input.linkedin).trim();
    if (!value) return '';
    let url;
    try { url = new URL(/^https?:\/\//i.test(value) ? value : 'https://' + value); } catch { url = null; }
    if (value.length > 200 || !url || !/(^|\.)linkedin\.com$/.test(url.hostname) || url.pathname === '/' || url.username || url.password || url.port) fail('Geçerli bir LinkedIn profil linki gir (örnek: linkedin.com/in/adin).');
    url.protocol = 'https:';
    return url.href;
  }

  async function post(path, input, user, request, ip) {
    if (path === '/api/register') return register(input, ip);
    if (path === '/api/login') return login(input, ip);
    if (path === '/api/forgot' || path === '/api/reset') return resetPassword(input, ip, path === '/api/forgot');
    if (path === '/api/logout') {
      if (token(request)) await run('DELETE FROM app.sessions WHERE token=$1', await digest(token(request)));
      return { user: null };
    }
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (path === '/api/photo') {
      await limit('photo:' + ip, 150, 60);
      const pic = readImage(input);
      if (!pic || name.length > 140) fail('Fotoğraf seç ve açıklamayı 140 karakterle sınırla.');
      if (typeof input.key !== 'string' || !/^[a-f0-9]{64}$/.test(input.key)) fail('Silme anahtarı eksik.');
      const { used } = await one('SELECT COALESCE(sum(length(image)),0)::int AS used FROM app.photos');
      if (used + pic.length > MAX_PHOTO_CHARS) fail('Galeri doldu. Yöneticiye haber ver.', 507);
      await run('INSERT INTO app.photos VALUES($1,$2,$3,$4)', await digest(input.key), name, pic, Date.now());
      return { ok: true };
    }
    if (path === '/api/remove-photo') {
      const allowed = user?.is_admin || (/^[a-f0-9]{64}$/.test(input.key ?? '') && await digest(input.key) === input.id);
      if (!allowed || !await run('DELETE FROM app.photos WHERE id=$1', String(input.id))) fail('Bu fotoğrafı silme yetkin yok veya fotoğraf kaldırılmış.', 403);
      return { ok: true };
    }
    if (!user) fail('Giriş gerekli.', 401);

    if (path === '/api/claim-admin') {
      await limit('claim:' + ip, 10, 15);
      if (!env.ADMIN_KEY || typeof input.key !== 'string' || !secureEquals(await digest(input.key), await digest(env.ADMIN_KEY))) fail('Yönetici anahtarı hatalı.', 403);
      await run('UPDATE app.users SET is_admin=true WHERE id=$1', user.id);
      return { ok: true };
    }
    if (['/api/users', '/api/remove-team', '/api/ban-user', '/api/unban', '/api/set-admin'].includes(path)) {
      if (!user.is_admin) fail('Yönetici yetkisi gerekli.', 403);
      return adminAction(path, input);
    }

    const pic = readImage(input);
    const clear = input.clearImage === 'on';
    const id = crypto.randomUUID();
    const named = what => { if (!name || name.length > 80) fail(`${what} 1–80 karakter olmalı.`); };
    const team = await one('SELECT id FROM app.teams WHERE captain=$1', user.id);
    if (path === '/api/create') {
      named('Takım adı');
      if (!await run("INSERT INTO app.teams(id,name,logo,portrait,captain,created) VALUES($1,$2,$3,'',$4,$5) ON CONFLICT(captain) DO NOTHING", id, name, pic, user.id, Date.now())) fail('Zaten bir takımın var.', 409);
      return { ok: true };
    }
    if (!team) fail('Takım kaptanı olmalısın.', 403);
    if (path === '/api/delete-own-team') {
      await run('DELETE FROM app.teams WHERE id=$1', team.id);
    } else if (path === '/api/edit') {
      named('Takım adı');
      await run("UPDATE app.teams SET name=$1,logo=CASE WHEN $2::boolean THEN '' ELSE COALESCE(NULLIF($3,''),logo) END WHERE id=$4", name, clear, pic, team.id);
    } else if (path === '/api/captain-photo') {
      named('Kaptan adı');
      await run("UPDATE app.teams SET captain_name=$1,portrait=CASE WHEN $2::boolean THEN '' ELSE COALESCE(NULLIF($3,''),portrait) END,captain_linkedin=COALESCE($5,captain_linkedin) WHERE id=$4", name, clear, pic, team.id, readLinkedin(input));
    } else if (path === '/api/member') {
      named('Üye adı');
      const { n } = await one('SELECT count(*)::int AS n FROM app.roster WHERE team=$1', team.id);
      if (n >= 30) fail('Bir takımda en fazla 30 üye olabilir.');
      await run('INSERT INTO app.roster(id,team,name,portrait,created,linkedin) VALUES($1,$2,$3,$4,$5,$6)', id, team.id, name, pic, Date.now(), readLinkedin(input) ?? '');
    } else if (path === '/api/edit-member' || path === '/api/remove-member') {
      const member = String(input.member ?? '');
      let changed;
      if (path === '/api/remove-member') changed = await run('DELETE FROM app.roster WHERE id=$1 AND team=$2', member, team.id);
      else {
        named('Üye adı');
        changed = await run("UPDATE app.roster SET name=$1,portrait=CASE WHEN $2::boolean THEN '' ELSE COALESCE(NULLIF($3,''),portrait) END,linkedin=COALESCE($6,linkedin) WHERE id=$4 AND team=$5", name, clear, pic, member, team.id, readLinkedin(input));
      }
      if (!changed) fail('Üye bulunamadı veya düzenleme yetkin yok.', 403);
    } else fail('Bulunamadı.', 404);
    return { ok: true };
  }

  return async function handle(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    const origin = request.headers.get('Origin');
    const allowed = origin === env.SITE_ORIGIN;
    const cors = { 'Access-Control-Allow-Origin': env.SITE_ORIGIN, Vary: 'Origin' };
    const json = (data, status = 200) => Response.json(data, { status, headers: { ...cors, 'Cache-Control': 'no-store' } });
    try {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400' } });

      const picture = path.match(/^\/api\/image\/(logo|portrait|captain|photo)\/([a-f0-9-]+)$/);
      if (picture && request.method === 'GET') {
        const data = await image(picture[1], picture[2]);
        const headers = { 'Cache-Control': 'public, no-cache', ETag: `"${await digest(data)}"` };
        if (request.headers.get('If-None-Match') === headers.ETag) return new Response(null, { status: 304, headers });
        // ?indir: tarayıcı görseli açmak yerine dosya olarak kaydeder.
        if (picture[1] === 'photo' && url.searchParams.has('indir')) headers['Content-Disposition'] = `attachment; filename="genclik2053-${picture[2].slice(0, 8)}.jpg"`;
        return new Response(Uint8Array.from(atob(data), c => c.charCodeAt(0)), { headers: { ...headers, 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff' } });
      }

      let input;
      if (request.method === 'POST') {
        if (!allowed) fail('İstek doğrulanamadı.', 403);
        if (!request.headers.get('Content-Type')?.startsWith('application/json')) fail('Geçersiz istek.', 415);
        const body = await request.text();
        if (body.length > 3100000) fail('İstek çok uzun.', 413);
        input = JSON.parse(body) ?? {};
      } else if (request.method !== 'GET' || path !== '/api/event') fail('Bulunamadı.', 404);

      const value = token(request);
      const user = value ? await one('SELECT u.id,u.name,u.is_admin FROM app.sessions s JOIN app.users u ON u.id=s.user_id WHERE s.token=$1 AND s.expires>$2', await digest(value), Date.now()) : null;
      if (request.method === 'GET') return json(await event(user));
      const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'yok';
      return json(await post(path, input, user, request, ip));
    } catch (error) {
      if (error instanceof Failure) return json({ error: error.message }, error.status);
      if (error instanceof SyntaxError) return json({ error: 'Geçersiz istek.' }, 400);
      console.error(error.message);
      return json({ error: 'Bir hata oluştu. Lütfen tekrar dene.' }, 500);
    }
  };
}
