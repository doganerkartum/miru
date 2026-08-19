# WatchTrack

WatchTrack; dizi, film ve animeleri tek kişisel arşivde tutan, bölüm ilerlemesi, puan, not, izleme günlüğü, yayın takvimi ve istatistikler sunan responsive bir web uygulamasıdır.

## Özellikler

- TMDB ile film/dizi, Jikan (MyAnimeList) ile anime arama
- İzleniyor, İzlenecek, Tamamlandı, Yarım Bırakıldı ve Tekrar İzleniyor durumları
- Sezon/bölüm listeleri; tek bölüm veya tüm sezon için izlendi işareti
- Bölüm başına 1–10 puan ve kısa not; sezon ve dizi bölüm ortalamaları
- Film puanı, izleme tarihi, tekrar izleme sayısı ve yorum
- Takip edilen yapımlar için gelecekteki bölümler takvimi
- Bölüm/film sayısı, toplam süre, tür dağılımı ve yıllık aktivite grafikleri
- Kalıcı Türkçe/İngilizce dil seçeneği, koyu/açık tema ve telefon, tablet, masaüstü uyumlu arayüz
- Tek kullanıcıyla hazır; tüm kullanıcı verileri ilişkisel olduğu için ileride çoklu kullanıcıya genişletilebilir

## Hızlı kurulum (Windows / PowerShell)

Gereksinimler: Python 3.11+, Node.js 20+ ve npm.

```powershell
.\setup.ps1
.\start.ps1
```

Sonra tarayıcıda `http://localhost:5173` adresini açın. `setup.ps1` sanal ortamı, Python ve npm paketlerini, SQLite veritabanını, migration'ı ve demo verisini otomatik hazırlar. `start.ps1` iki geliştirme sunucusunu birlikte açar; durdurmak için aynı pencerede `Ctrl+C` kullanın.

## Ayrı ayrı çalıştırma

Backend:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m flask --app run.py db upgrade
python -m flask --app run.py seed
python run.py
```

Backend `http://localhost:5000`, sağlık kontrolü `http://localhost:5000/api/health` üzerinde çalışır.

Frontend (ikinci terminal):

```powershell
cd frontend
npm install
npm run dev
```

Frontend `http://localhost:5173` üzerinde çalışır ve `/api` isteklerini Flask'a yönlendirir.

## Ortam değişkenleri

`backend/.env.example` dosyası kurulumda `backend/.env` olarak kopyalanır:

| Değişken | Açıklama | Varsayılan |
| --- | --- | --- |
| `DATABASE_URL` | SQLAlchemy veritabanı bağlantısı | `sqlite:///watchtrack.sqlite3` |
| `TMDB_API_KEY` | Film ve dizi canlı araması için TMDB v3 API anahtarı | boş |
| `TMDB_LANGUAGE` | TMDB sonuç dili | `tr-TR` |
| `SECRET_KEY` | Üretim ortamı uygulama anahtarı | yerel geliştirme değeri |
| `FRONTEND_ORIGIN` | CORS için frontend adresi | `http://localhost:5173` |

TMDB anahtarı olmadan uygulama tamamen açılır; film/dizi araması seed katalogla sınırlı kalır, Jikan anime araması canlı çalışır. Canlı film/dizi araması için [TMDB API ayarlarından](https://www.themoviedb.org/settings/api) bir anahtar alıp `backend/.env` içindeki `TMDB_API_KEY=` satırına ekleyin ve backend'i yeniden başlatın.

Frontend gerekirse `frontend/.env` içindeki `VITE_API_BASE_URL` ile başka bir API adresine yönlendirilebilir.

## PostgreSQL'e geçiş

PostgreSQL veritabanını oluşturduktan sonra yalnızca bağlantıyı değiştirin:

```env
DATABASE_URL=postgresql://kullanici:parola@localhost:5432/watchtrack
```

Ardından:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m flask --app run.py db upgrade
python -m flask --app run.py seed
```

Kod değişikliği gerekmez. Migration altyapısı SQLite ve PostgreSQL için ortaktır.

## Test ve üretim build'i

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -q

cd ..\frontend
npm test
npm run build
```

Frontend üretim çıktısı `frontend/dist` klasörüne yazılır. Flask için üretim başlangıç hedefi `run:app`'tir; Linux/Azure App Service üzerinde örnek komut: `gunicorn --bind 0.0.0.0:8000 run:app`.

## Proje yapısı

```text
backend/
  run.py                    Flask giriş noktası
  watchtrack/
    models.py               User, Media, Season, Episode ve ilerleme modelleri
    api.py                  REST API uçları ve istatistik sorguları
    services/               TMDB ve Jikan istemcileri
    serializers.py          API cevap biçimleri ve ortalama hesapları
    seed.py                 İlk açılış demo arşivi
  migrations/               Alembic/Flask-Migrate şeması
  tests/                    Backend entegrasyon testleri
frontend/
  src/pages/                Ana sayfa, arşiv, keşfet, detay, takvim, istatistik
  src/components/           Tekrar kullanılan arayüz parçaları
  src/api.js                Flask API istemcisi
  src/styles.css            Tema ve responsive tasarım
setup.ps1                   Tek komut kurulum
start.ps1                   Backend + frontend birlikte çalıştırma
```

## Demo veri

İlk kurulum; Dark, Dune: Çöl Gezegeni Bölüm İki, Frieren, Ruhların Kaçışı ve The Bear ile örnek izleme ilerlemeleri, puanlar ve yorumlar ekler. `flask seed` yalnızca veritabanında kullanıcı yoksa çalışır; mevcut kayıtları tekrar etmez veya üzerine yazmaz.

## TV Time verisi aktarma

TV Time GDPR dışa aktarım ZIP'i doğrudan içe aktarılabilir:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m flask --app run.py import-tvtime "C:\veri\gdpr-data.zip"
```

Komut film durumlarını, izleme tarihlerini, tekrar sayılarını, takip edilen dizileri ve bölüm ilerlemelerini aktarır. Dizi başlıkları ücretsiz TVMaze verisiyle poster, tür, sezon ve bölüm bilgileriyle; TVMaze'de bulunmayan animeler ise AniList metadata'sıyla zenginleştirilir. Komut idempotenttir; aynı arşiv tekrar çalıştırıldığında yapım veya bölüm ilerlemesi çoğaltılmaz. Yalnızca hızlı ve çevrimdışı aktarım için `--no-enrich` kullanılabilir.
