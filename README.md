# Gençlik 2053 · Hackathon albümü

Katılımcılar hesap açmadan fotoğraf yükler; takım kaptanları kendi takımlarını yönetir.

- `docs/` — site sayfaları (GitHub Pages yayınlar)
- `supabase/` — veritabanı (`schema.sql`) ve sunucu kodu (`functions/api`)

## Sıfırdan kurulum (kendi kopyan)

Gerekenler: GitHub hesabı, ücretsiz [Supabase](https://supabase.com) hesabı, [Git](https://git-scm.com) ve [Node.js](https://nodejs.org). Kopyan boş başlar; asıl sitedeki takımlar ve fotoğraflar gelmez.

Aşağıda `KULLANICI` GitHub kullanıcı adın, `PROJE` Supabase proje kimliğin (proje adresi `https://PROJE.supabase.co`).

1. GitHub'da bu depoyu **Fork** ile kopyala, sonra bilgisayarına indir:

       git clone https://github.com/KULLANICI/genclik-2053.git
       cd genclik-2053

2. Supabase'de yeni bir proje aç. **SQL Editor** bölümüne `supabase/schema.sql` dosyasının tamamını yapıştırıp çalıştır.
3. `docs/app.js`, `docs/kure.js`, `docs/index.html` ve `docs/kure.html` içinde `zkcrmiixgrtznvmkllju` geçen her yeri `PROJE` ile değiştir.
4. Giriş yap, gizli değişkenleri ayarla ve sunucuyu yayınla:

       npx supabase login
       npx supabase secrets set ADMIN_KEY=UZUN-RASTGELE-BIR-ANAHTAR SITE_ORIGIN=https://KULLANICI.github.io --project-ref PROJE
       npx supabase functions deploy api --project-ref PROJE --use-api --no-verify-jwt

   `SITE_ORIGIN` küçük harfle, sonunda `/` ve depo adı olmadan yazılır.
5. Değişiklikleri gönder:

       git commit -am "Kendi Supabase projeme bağla"
       git push

6. GitHub'da **Settings → Pages** altında `main` dalını ve `/docs` klasörünü seç. Site birkaç dakika sonra `https://KULLANICI.github.io/genclik-2053/` adresinde açılır.

## Yönetici

1. Sitede kayıt ol veya giriş yap.
2. Adresin sonuna `#yonetici` ekle ve yönetici anahtarını bir kez gir.
3. Artık normal girişle yöneticisin. Fotoğraf ve takım silme düğmeleri görünür; **Kullanıcılar** panelinden yönetici ekleyebilirsin.

Yönetici hesabı silinemez, son yöneticinin yetkisi alınamaz. Yönetici anahtarı Supabase'de `ADMIN_KEY` gizli değişkenidir.

## Projeyi başka birine devretme

Yeni sahibin GitHub ve Supabase hesabı olmalı. Sırayla:

1. **Site:** Yeni sahip sitede kayıt olur. Sen **Kullanıcılar → Yönetici yap** dersin.
2. **Supabase:** Yeni sahip seni kendi organizasyonuna davet eder. Sen projede **Project Settings → General → Transfer project** ile projeyi o organizasyona aktarırsın. Proje adresi değişmez, veriler korunur.
3. **GitHub:** Depoda **Settings → Danger Zone → Transfer ownership**. Aktarımdan sonra yeni sahip **Settings → Pages** altında `main` dalı ve `/docs` klasörünün seçili olduğunu kontrol eder. Site adresi `https://YENI-KULLANICI.github.io/genclik-2053/` olur.
4. **Zorunlu ayar:** Supabase'de **Edge Functions → Secrets** bölümünde `SITE_ORIGIN` değerini `https://YENI-KULLANICI.github.io` yap (sonunda `/` ve depo adı olmadan, küçük harflerle). Yapılmazsa sitede giriş ve yükleme çalışmaz.
5. **Güvenlik:** Yeni sahip `ADMIN_KEY` değerini değiştirir, sonra senin hesabından **Yetkiyi al** der.
6. Sen Supabase organizasyonundan ayrılır ve eski erişim token'larını silersin.

Yalnızca etkinlik için site adresi değişmesin isteniyorsa 3 ve 4. adımlar yerine yeni sahip depoya ortak (collaborator) olarak eklenebilir.

## Değişiklik yayınlama

- Sayfalar: `docs/` içindeki değişikliği `git push` ile gönder.
- Sunucu: `npx supabase functions deploy api --project-ref zkcrmiixgrtznvmkllju --use-api --no-verify-jwt`

## Notlar

- Takımlar kaptan dahil en fazla 4 kişidir.
- `schema.sql` değiştiyse sunucu kodundan **önce** veritabanında çalıştır.

- Ücretsiz Supabase projesi bir süre kullanılmazsa duraklatılır. Etkinlikten önce siteyi açıp kontrol et.
- Ücretsiz veritabanı 500 MB'tır; galeri sınıra yaklaşınca yüklemeyi durdurur.
- Sitede ad, e-posta ve fotoğraf tutulur. Katılımcılara bildir, isteyeni sil.
