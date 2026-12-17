from datetime import date, datetime, timedelta, timezone

from .extensions import db
from .models import Episode, EpisodeProgress, Media, Season, User, WatchEntry


POSTERS = {
    "dark": "https://image.tmdb.org/t/p/w500/apbrbWs8M9lyOpJYU5WXrpFbk1Z.jpg",
    "dark_bg": "https://image.tmdb.org/t/p/w1280/3lBDg3i6nn5R2NKFCJ6oKyUo2j5.jpg",
    "dune": "https://image.tmdb.org/t/p/w500/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg",
    "dune_bg": "https://image.tmdb.org/t/p/w1280/xOMo8BRK7PfcJv9JCnx7s5hj0PX.jpg",
    "frieren": "https://cdn.myanimelist.net/images/anime/1015/138006l.jpg",
    "spirited": "https://image.tmdb.org/t/p/w500/39wmItIWsg5sZMyRUHLkWBcuVCM.jpg",
    "bear": "https://image.tmdb.org/t/p/w500/sHFlbKS3WLqMnp9t2ghADIJFnuQ.jpg",
}


def seed_database():
    if User.query.first():
        return False

    user = User(username="local", display_name="Ben")
    db.session.add(user)
    db.session.flush()

    dark = _media(
        source="tmdb", external_id="70523", media_type="tv", title="Dark",
        original_title="Dark", overview="Bir çocuğun kaybolması, dört aileyi üç kuşağa yayılan akıl almaz bir gizemin içine çeker.",
        poster_url=POSTERS["dark"], backdrop_url=POSTERS["dark_bg"], release_date=date(2017, 12, 1),
        end_date=date(2020, 6, 27), episode_runtime=53, genres=["Dram", "Gizem", "Bilim Kurgu"],
        external_status="Ended", vote_average=8.4, total_seasons=3, total_episodes=12,
    )
    _add_season(dark, 1, ["Sırlar", "Yalanlar", "Geçmiş ve Gelecek", "Çifte Hayatlar", "Gerçekler", "Sic Mundus"], date(2017, 12, 1), 53)
    _add_season(dark, 2, ["Başlangıçlar ve Sonlar", "Karanlık Madde", "Hayaletler", "Yolcular", "Kayıp ve Bulundu", "Sonsuz Döngü"], date(2019, 6, 21), 54)
    db.session.add(dark)

    dune = _media(
        source="tmdb", external_id="693134", media_type="movie", title="Dune: Çöl Gezegeni Bölüm İki",
        original_title="Dune: Part Two", overview="Paul Atreides, ailesini yok edenlere karşı intikam yolculuğunda Chani ve Fremenlerle birleşir.",
        poster_url=POSTERS["dune"], backdrop_url=POSTERS["dune_bg"], release_date=date(2024, 2, 27),
        runtime_minutes=166, genres=["Bilim Kurgu", "Macera"], external_status="Released", vote_average=8.1,
    )
    db.session.add(dune)

    frieren = _media(
        source="tmdb", external_id="209867", media_type="anime", title="Frieren: Beyond Journey's End",
        original_title="Sousou no Frieren", overview="Kahramanların zaferinden sonra elf büyücü Frieren, insan hayatının kısalığını anlamaya başlayan yeni bir yolculuğa çıkar.",
        poster_url=POSTERS["frieren"], release_date=date(2023, 9, 29), episode_runtime=24,
        genres=["Macera", "Dram", "Fantastik"], external_status="Finished Airing", vote_average=9.3,
        total_seasons=1, total_episodes=8,
    )
    _add_season(frieren, 1, ["Yolculuğun Sonu", "Sihir Olmak Zorunda Değildi", "Ölümcül Büyü", "Ruhların Dinlendiği Yer", "Ölülerin Hayaletleri", "Köyün Kahramanı", "Bir Peri Masalı Gibi", "Frieren the Slayer"], date(2023, 9, 29), 24)
    db.session.add(frieren)

    spirited = _media(
        source="tmdb", external_id="129", media_type="movie", title="Ruhların Kaçışı",
        original_title="千と千尋の神隠し", overview="Chihiro, ailesini kurtarmak için ruhların hüküm sürdüğü büyülü bir dünyada cesaretini keşfeder.",
        poster_url=POSTERS["spirited"], release_date=date(2001, 7, 20), runtime_minutes=125,
        genres=["Animasyon", "Aile", "Fantastik"], external_status="Released", vote_average=8.5,
    )
    db.session.add(spirited)

    bear = _media(
        source="tmdb", external_id="136315", media_type="tv", title="The Bear",
        original_title="The Bear", overview="Genç bir şef, ailesinin sandviç dükkânını ve kendisini toparlamak için Chicago'ya döner.",
        poster_url=POSTERS["bear"], release_date=date(2022, 6, 23), episode_runtime=32,
        genres=["Dram", "Komedi"], external_status="Returning Series", vote_average=8.2,
        total_seasons=1, total_episodes=6,
    )
    _add_season(bear, 1, ["System", "Hands", "Brigade", "Dogs", "Sheridan", "Ceres"], date(2022, 6, 23), 32)
    db.session.add(bear)
    db.session.flush()

    today = date.today()
    entries = [
        WatchEntry(user=user, media=dark, status="watching", started_at=today - timedelta(days=25), rating=8.8),
        WatchEntry(user=user, media=dune, status="completed", watched_at=today - timedelta(days=45), completed_at=today - timedelta(days=45), rating=9.0, review="Görüntü ve ses tasarımı muazzam; büyük perdede karşılığını fazlasıyla veriyor."),
        WatchEntry(user=user, media=frieren, status="watching", started_at=today - timedelta(days=12), rating=9.4),
        WatchEntry(user=user, media=spirited, status="completed", watched_at=today - timedelta(days=190), completed_at=today - timedelta(days=190), rating=9.2, review="Her izleyişte başka bir ayrıntısı açılan zamansız bir film."),
        WatchEntry(user=user, media=bear, status="watchlist"),
    ]
    db.session.add_all(entries)
    db.session.flush()

    for index, episode in enumerate(dark.seasons[0].episodes[:4]):
        db.session.add(EpisodeProgress(user=user, episode=episode, watched=True, watched_at=datetime.now(timezone.utc) - timedelta(days=8-index), rating=8 + index * 0.4, note=""))
    for index, episode in enumerate(frieren.seasons[0].episodes[:5]):
        db.session.add(EpisodeProgress(user=user, episode=episode, watched=True, watched_at=datetime.now(timezone.utc) - timedelta(days=5-index), rating=8.8 + index * 0.2, note="Sakin anlatımı çok güçlü." if index == 1 else ""))

    db.session.commit()
    return True


def _media(**kwargs):
    return Media(**kwargs)


def _add_season(media, number, episode_names, first_air_date, runtime):
    season = Season(season_number=number, name=f"Sezon {number}", air_date=first_air_date)
    for index, name in enumerate(episode_names, start=1):
        season.episodes.append(
            Episode(
                external_id=f"{media.external_id}-s{number}e{index}", episode_number=index, name=name,
                air_date=first_air_date + timedelta(days=index - 1), runtime_minutes=runtime,
            )
        )
    media.seasons.append(season)

