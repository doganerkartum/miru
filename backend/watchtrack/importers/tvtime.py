import csv
import hashlib
import io
import re
import unicodedata
import zipfile
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

import requests
from ..extensions import db
from ..models import Episode, EpisodeProgress, Media, Season, User, WatchEntry
from ..services.tvmaze import find_show
from ..services.anilist import AniListError, find_anime
from ..utils import parse_date


def import_tvtime_archive(archive_path, enrich=True, progress_callback=None):
    """TV Time GDPR ZIP arşivini mevcut kullanıcının kütüphanesine idempotent biçimde aktarır."""
    archive_path = Path(archive_path)
    if not archive_path.is_file():
        raise ValueError("TV Time arşivi bulunamadı.")

    with zipfile.ZipFile(archive_path) as archive:
        required = {"tracking-prod-records.csv", "tracking-prod-records-v2.csv"}
        if not required.issubset(archive.namelist()):
            raise ValueError("Bu ZIP desteklenen bir TV Time GDPR dışa aktarımı değil.")
        movie_rows = _read_csv(archive, "tracking-prod-records.csv")
        series_rows = _read_csv(archive, "tracking-prod-records-v2.csv")

    user = User.query.order_by(User.id).first()
    if not user:
        user = User(username="local", display_name="Ben")
        db.session.add(user)
        db.session.flush()

    summary = {
        "movies_created": 0,
        "movies_updated": 0,
        "series_created": 0,
        "series_updated": 0,
        "episodes_created": 0,
        "episode_progress_created": 0,
        "episode_progress_updated": 0,
        "enriched": 0,
        "unmatched": 0,
    }
    media_index = _media_index()
    _import_movies(movie_rows, user, media_index, summary)

    series_groups = _group_series(series_rows)
    session = requests.Session()
    session.headers.update({"User-Agent": "WatchTrack/1.0 (personal TV Time import)"})
    total = len(series_groups)
    for index, (title, group) in enumerate(sorted(series_groups.items()), start=1):
        enriched = None
        existing_media = _find_media(media_index, title, {"tv", "anime"})
        if (
            existing_media
            and existing_media.media_type == "anime"
            and existing_media.poster_url
            and existing_media.external_status == "Imported"
        ):
            existing_media.external_status = "Metadata matched"
        already_enriched = bool(
            existing_media
            and existing_media.external_status
            and existing_media.external_status != "Imported"
        )
        if enrich and not already_enriched:
            try:
                enriched = find_show(title, session=session, tvdb_id=(group["summary"] or {}).get("s_id"))
            except requests.RequestException:
                enriched = None
            if not enriched:
                try:
                    enriched = find_anime(title, session=session)
                except AniListError:
                    enriched = None
        if enriched:
            summary["enriched"] += 1
        elif not already_enriched:
            summary["unmatched"] += 1
        _import_series(title, group, enriched, user, media_index, summary)
        if progress_callback and (index == 1 or index % 10 == 0 or index == total):
            progress_callback(index, total, title, bool(enriched or already_enriched))
        if index % 25 == 0:
            db.session.flush()

    db.session.commit()
    summary["movies_total"] = len({row.get("movie_name") for row in movie_rows if row.get("movie_name")})
    summary["series_total"] = total
    summary["episode_progress_total"] = EpisodeProgress.query.filter_by(user_id=user.id, watched=True).count()
    summary["library_total"] = WatchEntry.query.filter_by(user_id=user.id).count()
    return summary


def _import_movies(rows, user, media_index, summary):
    groups = defaultdict(list)
    for row in rows:
        title = (row.get("movie_name") or "").strip()
        if title:
            groups[title].append(row)
    for title, records in groups.items():
        follow = next((row for row in records if row.get("type") == "follow"), records[0])
        watch = next((row for row in records if row.get("type") == "watch"), None)
        to_watch = next((row for row in records if row.get("type") == "towatch"), None)
        rewatch = next((row for row in records if row.get("type") == "rewatch_count"), None)
        imported_release = parse_date(follow.get("release_date"))
        media = _find_media(media_index, title, {"movie"}, release_date=imported_release)
        created = media is None
        if created:
            identity = hashlib.sha1(f"movie:{title}:{(follow.get('release_date') or '')[:10]}".encode()).hexdigest()[:20]
            media = Media(source="tvtime", external_id=identity, media_type="movie", title=title, genres=[])
            db.session.add(media)
            db.session.flush()
            _index_media(media_index, media)
        media.release_date = media.release_date or imported_release
        media.runtime_minutes = media.runtime_minutes or _seconds_to_minutes(follow.get("runtime"))
        media.external_status = media.external_status or "Imported"
        entry = WatchEntry.query.filter_by(user_id=user.id, media_id=media.id).first()
        if not entry:
            entry = WatchEntry(user=user, media=media)
            db.session.add(entry)
        if watch:
            entry.status = "completed"
            entry.watched_at = _parse_datetime(watch.get("created_at")).date() if _parse_datetime(watch.get("created_at")) else entry.watched_at
            entry.completed_at = entry.watched_at
        elif to_watch:
            entry.status = "watchlist"
        elif not entry.status:
            entry.status = "watchlist"
        imported_rewatch = _safe_int((rewatch or {}).get("rewatch_count"))
        watch_count = _safe_int((watch or {}).get("watch_count"))
        entry.rewatch_count = max(entry.rewatch_count or 0, imported_rewatch, max(0, watch_count - 1))
        summary["movies_created" if created else "movies_updated"] += 1


def _group_series(rows):
    groups = defaultdict(lambda: {"summary": None, "episodes": []})
    for row in rows:
        title = (row.get("series_name") or "").strip()
        if not title:
            continue
        if (row.get("key") or "").startswith("user-series-"):
            groups[title]["summary"] = row
        elif (row.get("key") or "").startswith("watch-episode-"):
            groups[title]["episodes"].append(row)
    return groups


def _import_series(title, group, enriched, user, media_index, result):
    record = group["summary"] or (group["episodes"][0] if group["episodes"] else {})
    imported_type = enriched.get("media_type", "tv") if enriched else "tv"
    media = _find_media(media_index, title, {"tv", "anime"})
    created = media is None
    if created:
        external_id = str(record.get("s_id") or hashlib.sha1(f"series:{title}".encode()).hexdigest()[:20])
        media = Media(source="tvtime", external_id=external_id, media_type=imported_type, title=title, genres=[])
        db.session.add(media)
        db.session.flush()
        _index_media(media_index, media)
    elif media.source == "tvtime" and enriched:
        media.media_type = imported_type

    if enriched:
        media.original_title = media.original_title or enriched.get("matched_title")
        media.overview = media.overview or enriched.get("overview")
        media.poster_url = media.poster_url or enriched.get("poster_url")
        media.release_date = media.release_date or enriched.get("release_date")
        media.end_date = media.end_date or enriched.get("end_date")
        media.episode_runtime = media.episode_runtime or enriched.get("episode_runtime")
        media.genres = media.genres or enriched.get("genres") or []
        if not media.external_status or media.external_status == "Imported":
            media.external_status = enriched.get("external_status") or "Metadata matched"
        media.vote_average = media.vote_average or enriched.get("vote_average")
        _merge_enriched_episodes(media, enriched.get("episodes") or [], result)
    else:
        media.episode_runtime = media.episode_runtime or _seconds_to_minutes(record.get("runtime"))
        media.external_status = media.external_status or "Imported"

    episode_rows = _deduplicate_episode_rows(group["episodes"])
    _ensure_imported_episodes(media, episode_rows, result)
    _remove_duplicate_year_seasons(media)
    media.total_seasons = len({season.season_number for season in media.seasons if season.season_number > 0})
    media.total_episodes = sum(len(season.episodes) for season in media.seasons)

    entry = WatchEntry.query.filter_by(user_id=user.id, media_id=media.id).first()
    if not entry:
        entry = WatchEntry(user=user, media=media)
        db.session.add(entry)
    watched_count = len(episode_rows)
    is_later = _truthy(record.get("is_for_later"))
    is_archived = _truthy(record.get("is_archived"))
    if is_archived:
        imported_status = "dropped"
    elif is_later or watched_count == 0:
        imported_status = "watchlist"
    elif media.total_episodes and watched_count >= media.total_episodes:
        imported_status = "completed"
    elif media.external_status == "Ended" and media.total_episodes and watched_count / media.total_episodes >= 0.95:
        # TV Time ve TVMaze bazı finalleri/özel bölümleri farklı numaralandırabiliyor.
        # Biten bir yapımda bu küçük eşleşme farkı kullanıcıyı yanlışlıkla "izleniyor"da tutmamalı.
        imported_status = "completed"
    else:
        imported_status = "watching"
    if created or entry.status == "watchlist" or imported_status == "completed":
        entry.status = imported_status
    followed = _parse_datetime(record.get("followed_at"))
    watched_dates = [_parse_datetime(row.get("created_at")) for row in episode_rows]
    watched_dates = [value for value in watched_dates if value]
    entry.started_at = entry.started_at or (min(watched_dates).date() if watched_dates else followed.date() if followed else None)
    if imported_status == "completed" and watched_dates:
        entry.completed_at = max(watched_dates).date()

    progress_by_episode = {
        progress.episode_id: progress
        for season in media.seasons
        for episode in season.episodes
        for progress in episode.progress
        if progress.user_id == user.id
    }
    episode_map = {(episode.season.season_number, episode.episode_number): episode for season in media.seasons for episode in season.episodes}
    for row in episode_rows:
        key = (_safe_int(row.get("s_no")), _safe_int(row.get("ep_no")))
        episode = episode_map.get(key)
        if not episode:
            continue
        progress = progress_by_episode.get(episode.id)
        if not progress:
            progress = EpisodeProgress(user=user, episode=episode)
            db.session.add(progress)
            progress_by_episode[episode.id] = progress
            result["episode_progress_created"] += 1
        else:
            result["episode_progress_updated"] += 1
        progress.watched = True
        imported_date = _parse_datetime(row.get("created_at"))
        if imported_date and not progress.watched_at:
            progress.watched_at = imported_date
    result["series_created" if created else "series_updated"] += 1


def _merge_enriched_episodes(media, rows, result):
    season_map = {season.season_number: season for season in media.seasons}
    for row in rows:
        number = row["season_number"]
        season = season_map.get(number)
        if not season:
            season = Season(media=media, season_number=number, name="Özel Bölümler" if number == 0 else f"Sezon {number}")
            db.session.add(season)
            season_map[number] = season
        existing = next((episode for episode in season.episodes if episode.episode_number == row["episode_number"]), None)
        if not existing:
            existing = Episode(season=season, episode_number=row["episode_number"], name=row["name"])
            db.session.add(existing)
            result["episodes_created"] += 1
        existing.external_id = existing.external_id or row.get("external_id")
        existing.name = row.get("name") or existing.name
        existing.overview = existing.overview or row.get("overview")
        existing.air_date = existing.air_date or row.get("air_date")
        existing.runtime_minutes = existing.runtime_minutes or row.get("runtime_minutes")
        existing.still_url = existing.still_url or row.get("still_url")
    db.session.flush()


def _remove_duplicate_year_seasons(media):
    """TVMaze ve TV Time farklı sezon şemaları kullandığında eklenen kopyaları temizler."""
    normal_seasons = [season for season in media.seasons if season.season_number < 100]
    year_seasons = [season for season in media.seasons if season.season_number >= 1900]
    if not normal_seasons or not year_seasons:
        return
    for season in year_seasons:
        has_user_data = any(
            progress.watched or progress.rating is not None or bool(progress.note)
            for episode in season.episodes
            for progress in episode.progress
        )
        if not has_user_data:
            media.seasons.remove(season)
    db.session.flush()


def _ensure_imported_episodes(media, rows, result):
    season_map = {season.season_number: season for season in media.seasons}
    for row in rows:
        season_number = _safe_int(row.get("s_no"))
        episode_number = _safe_int(row.get("ep_no"))
        if episode_number <= 0:
            continue
        season = season_map.get(season_number)
        if not season:
            season = Season(media=media, season_number=season_number, name="Özel Bölümler" if season_number == 0 else f"Sezon {season_number}")
            db.session.add(season)
            season_map[season_number] = season
        episode = next((item for item in season.episodes if item.episode_number == episode_number), None)
        if not episode:
            episode = Episode(
                season=season,
                external_id=str(row.get("ep_id") or ""),
                episode_number=episode_number,
                name=f"Bölüm {episode_number}",
                runtime_minutes=_seconds_to_minutes(row.get("runtime")) or media.episode_runtime,
            )
            db.session.add(episode)
            result["episodes_created"] += 1
    db.session.flush()


def _read_csv(archive, name):
    with archive.open(name) as raw:
        with io.TextIOWrapper(raw, encoding="utf-8-sig", newline="") as text:
            return list(csv.DictReader(text))


def _media_index():
    index = defaultdict(list)
    for media in Media.query.all():
        _index_media(index, media)
    return index


def _index_media(index, media):
    index[_normalize_title(media.title)].append(media)
    if media.original_title:
        index[_normalize_title(media.original_title)].append(media)


def _find_media(index, title, media_types, release_date=None):
    candidates = [media for media in index.get(_normalize_title(title), []) if media.media_type in media_types]
    if release_date and candidates:
        same_year = [media for media in candidates if media.release_date and media.release_date.year == release_date.year]
        if same_year:
            return same_year[0]
        undated = [media for media in candidates if not media.release_date]
        return undated[0] if undated else None
    return candidates[0] if candidates else None


def _normalize_title(value):
    normalized = unicodedata.normalize("NFKD", value or "").encode("ascii", "ignore").decode().lower()
    normalized = re.sub(r"\((19|20)\d{2}\)", "", normalized)
    return re.sub(r"[^a-z0-9]+", " ", normalized).strip()


def _deduplicate_episode_rows(rows):
    unique = {}
    for row in rows:
        key = (_safe_int(row.get("s_no")), _safe_int(row.get("ep_no")))
        if key[1] > 0:
            unique[key] = row
    return list(unique.values())


def _parse_datetime(value):
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def _seconds_to_minutes(value):
    try:
        seconds = int(float(value))
        return max(1, round(seconds / 60)) if seconds else None
    except (TypeError, ValueError):
        return None


def _safe_int(value):
    try:
        return int(float(value or 0))
    except (TypeError, ValueError):
        return 0


def _truthy(value):
    return str(value or "").strip().lower() in {"1", "true", "yes"}
