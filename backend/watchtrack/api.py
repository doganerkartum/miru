from collections import Counter, defaultdict
import random
from datetime import date, datetime, timedelta, timezone

from flask import Blueprint, current_app, jsonify, redirect, request
from sqlalchemy import and_, func, or_
from sqlalchemy.orm import selectinload

from .extensions import db
from .models import Episode, EpisodeProgress, Media, Season, User, WatchEntry
from .seed import seed_database
from .serializers import media_card, media_detail
from .services import get_external_media, search_catalog
from .services import tmdb
from .services.live_catalog import normalized_title
from .utils import VALID_MEDIA_TYPES, VALID_STATUSES, clamp_rating, iso, parse_date

api_bp = Blueprint("api", __name__)


@api_bp.get("/preview/<kind>/<int:external_id>")
@api_bp.get("/preview/<kind>/<int:external_id>/seasons/<int:season>")
def preview(kind, external_id, season=None):
    if kind not in VALID_MEDIA_TYPES or (kind == "movie" and season is not None):
        return jsonify(error="Invalid preview"), 404
    language = request.accept_languages.best_match(["en", "tr"], default="en")
    try:
        return jsonify(tmdb.preview(external_id, kind, season, language))
    except tmdb.TmdbError as exc:
        return jsonify(error=str(exc)), 502


@api_bp.after_request
def live_artwork_links(response):
    endpoints = {'api.library', 'api.library_detail', 'api.random_library_item', 'api.dashboard',
                 'api.history', 'api.upcoming', 'api.update_library', 'api.add_to_library',
                 'api.update_episode_progress', 'api.bulk_episode_progress'}
    if current_app.config.get('TMDB_API_KEY') and response.status_code < 300 and response.is_json and request.endpoint in endpoints:
        from .services.live_catalog import decorate_artwork
        response.set_data(current_app.json.dumps(decorate_artwork(response.get_json())))
    return response


def _user():
    user = User.query.order_by(User.id).first()
    if not user:
        db.create_all()
        seed_database()
        user = User.query.order_by(User.id).first()
    return user


def _entry_or_404(media_id):
    entry = (
        WatchEntry.query.options(
            selectinload(WatchEntry.media).selectinload(Media.seasons).selectinload(Season.episodes).selectinload(Episode.progress)
        )
        .filter_by(user_id=_user().id, media_id=media_id)
        .first()
    )
    if not entry:
        return None, (jsonify({"error": "İçerik izleme listenizde bulunamadı."}), 404)
    return entry, None


@api_bp.get("/health")
def health():
    return jsonify({"status": "ok", "app": "WatchTrack"})


@api_bp.get("/meta")
def meta():
    return jsonify(
        {
            "tmdb_configured": bool(current_app.config.get("TMDB_API_KEY")),
            "statuses": ["watching", "watchlist", "completed", "dropped", "rewatching"],
            "media_types": ["movie", "tv", "anime"],
        }
    )


@api_bp.get("/dashboard")
def dashboard():
    from .dashboard import build_dashboard
    return jsonify(**build_dashboard(_user().id), live_releases=bool(current_app.config.get("TMDB_API_KEY")))


LIBRARY_GENRES = {
    "action": {"Action", "Aksiyon", "Aksiyon & Macera", "Action & Adventure"},
    "adventure": {"Adventure", "Macera", "Aksiyon & Macera", "Action & Adventure"},
    "animation": {"Animation", "Animasyon", "Anime"},
    "comedy": {"Comedy", "Komedi"}, "crime": {"Crime", "Suç"},
    "drama": {"Drama", "Dram"}, "family": {"Family", "Aile"},
    "fantasy": {"Fantasy", "Fantastik", "Sci-Fi & Fantasy", "Bilim Kurgu & Fantazi"},
    "scifi": {"Sci-Fi", "Science Fiction", "Science-Fiction", "Bilim Kurgu", "Bilim-Kurgu",
              "Sci-Fi & Fantasy", "Bilim Kurgu & Fantazi"},
    "horror": {"Horror", "Korku"}, "thriller": {"Thriller", "Gerilim"},
    "romance": {"Romance", "Romantik"}, "mystery": {"Mystery", "Gizem"},
    "documentary": {"Documentary", "Belgesel"},
}


def _library_filters(query):
    year = request.args.get("year", type=int)
    since = request.args.get("since", type=int)
    rating = request.args.get("rating", type=int)
    genre = LIBRARY_GENRES.get(request.args.get("genre"))
    if year and 1888 <= year < 9999:
        query = query.filter(Media.release_date.between(date(year, 1, 1), date(year, 12, 31)))
    elif since and 1888 <= since <= date.today().year:
        query = query.filter(Media.release_date.between(date(since, 1, 1), date.today()))
    if rating and 1 <= rating <= 10:
        query = query.filter(Media.vote_average >= rating)
    if genre:
        # Match complete JSON labels on both SQLite and PostgreSQL.
        rows = query.with_entities(Media.id, Media.genres)
        ids = [mid for mid, labels in rows if genre.intersection(labels or [])]
        query = query.filter(Media.id.in_(ids))
    return query


@api_bp.get("/library")
def library():
    user = _user()
    page = max(request.args.get("page", 1, type=int), 1)
    per_page = min(max(request.args.get("per_page", 48, type=int), 1), 60)
    query = (
        WatchEntry.query.options(selectinload(WatchEntry.media))
        .join(WatchEntry.media)
        .filter(WatchEntry.user_id == user.id)
    )
    status = request.args.get("status")
    favorite = request.args.get("favorite", "").strip().lower()
    media_type = request.args.get("type")
    search = request.args.get("q", "").strip()
    if status and status != "all":
        if status == "current":
            query = query.filter(WatchEntry.status.in_(["watching", "rewatching"]))
        else:
            query = query.filter(WatchEntry.status == status)
    if favorite in {"1", "true", "yes"}:
        query = query.filter(WatchEntry.is_favorite.is_(True))
    if media_type and media_type != "all":
        query = query.filter(Media.media_type == media_type)
    if search:
        query = query.filter(or_(Media.title.ilike(f"%{search}%"), Media.original_title.ilike(f"%{search}%")))
    query = _library_filters(query)
    order = {
        "newest": Media.release_date.desc().nullslast(),
        "oldest": Media.release_date.asc().nullslast(),
        "rating": Media.vote_average.desc().nullslast(),
        "personal": WatchEntry.rating.desc().nullslast(),
        "title": func.lower(Media.title).asc(),
        "reverse": func.lower(Media.title).desc(),
    }.get(request.args.get("sort"), WatchEntry.is_favorite.desc())
    total = query.order_by(None).count()
    entries = (
        query.order_by(order, func.lower(Media.title).asc(), Media.title.asc(), WatchEntry.id.asc())
        .offset((page - 1) * per_page)
        .limit(per_page)
        .all()
    )
    media_ids = [entry.media_id for entry in entries]
    watched_counts = {}
    episode_counts = {}
    next_episodes = {}
    if media_ids:
        watched_counts = dict(
            db.session.query(Season.media_id, func.count(EpisodeProgress.id))
            .select_from(EpisodeProgress)
            .join(Episode, EpisodeProgress.episode_id == Episode.id)
            .join(Season, Episode.season_id == Season.id)
            .filter(
                EpisodeProgress.user_id == user.id,
                EpisodeProgress.watched.is_(True),
                Season.media_id.in_(media_ids),
            )
            .group_by(Season.media_id)
            .all()
        )
        missing_totals = [entry.media_id for entry in entries if not entry.media.total_episodes]
        if missing_totals:
            episode_counts = dict(
                db.session.query(Season.media_id, func.count(Episode.id))
                .select_from(Episode)
                .join(Season, Episode.season_id == Season.id)
                .filter(Season.media_id.in_(missing_totals))
                .group_by(Season.media_id)
                .all()
            )
        if status == "current":
            next_episode_rows = (
                db.session.query(
                    Season.media_id,
                    Episode.id,
                    Season.season_number,
                    Episode.episode_number,
                    Episode.name,
                    Episode.air_date,
                )
                .select_from(Episode)
                .join(Season, Episode.season_id == Season.id)
                .outerjoin(
                    EpisodeProgress,
                    and_(
                        EpisodeProgress.episode_id == Episode.id,
                        EpisodeProgress.user_id == user.id,
                    ),
                )
                .filter(
                    Season.media_id.in_(media_ids),
                    or_(Episode.air_date.is_(None), Episode.air_date <= date.today()),
                    or_(EpisodeProgress.id.is_(None), EpisodeProgress.watched.is_(False)),
                )
                .order_by(Season.media_id, Season.season_number, Episode.episode_number)
                .all()
            )
            for media_id, episode_id, season_number, episode_number, name, air_date in next_episode_rows:
                next_episodes.setdefault(
                    media_id,
                    {
                        "id": episode_id,
                        "season_number": season_number,
                        "episode_number": episode_number,
                        "name": name,
                        "air_date": iso(air_date),
                    },
                )
    counts = dict(
        db.session.query(WatchEntry.status, func.count(WatchEntry.id))
        .filter_by(user_id=user.id)
        .group_by(WatchEntry.status)
        .all()
    )
    items = [
        media_card(
            entry,
            user.id,
            watched_count=watched_counts.get(entry.media_id, 0),
            total_count=entry.media.total_episodes or episode_counts.get(entry.media_id, 0),
            next_episode=next_episodes.get(entry.media_id),
        )
        for entry in entries
    ]
    return jsonify(
        {
            "items": items,
            "counts": counts,
            "total": total,
            "page": page,
            "per_page": per_page,
            "has_more": page * per_page < total,
        }
    )


@api_bp.get("/library/random")
def random_library_item():
    user = _user()
    query = (
        WatchEntry.query.options(selectinload(WatchEntry.media))
        .join(WatchEntry.media)
        .filter(WatchEntry.user_id == user.id)
    )
    status = request.args.get("status")
    media_type = request.args.get("type")
    search = request.args.get("q", "").strip()
    exclude_id = request.args.get("exclude_id", type=int)
    if status and status != "all":
        if status == "current":
            query = query.filter(WatchEntry.status.in_(["watching", "rewatching"]))
        else:
            query = query.filter(WatchEntry.status == status)
    if media_type and media_type != "all":
        query = query.filter(Media.media_type == media_type)
    if search:
        query = query.filter(or_(Media.title.ilike(f"%{search}%"), Media.original_title.ilike(f"%{search}%")))

    query = _library_filters(query)
    entry = None
    if exclude_id:
        entry = query.filter(Media.id != exclude_id).order_by(func.random()).first()
    if not entry:
        entry = query.order_by(func.random()).first()
    if not entry:
        return jsonify({"error": "Bu filtrede seçilebilecek bir yapım yok."}), 404
    return jsonify(media_card(entry, user.id))


def _library_detail(entry):
    data = media_detail(entry, entry.user_id)
    media = entry.media
    # TMDB also packages certain TV arcs as movies. Reuse the tracked season,
    # never create a second copy of its episodes or progress.
    arc = { "1828693": ("73223", 2) }.get(media.external_id)
    if media.source == "tmdb" and media.media_type == "movie" and arc:
        series_id, number = arc
        parent = (WatchEntry.query.join(WatchEntry.media)
                  .filter(WatchEntry.user_id == entry.user_id, Media.source == "tmdb",
                          Media.external_id == series_id, Media.media_type.in_(["anime", "tv"]))
                  .order_by(Media.media_type).first())
        if parent:
            owner, error = _entry_or_404(parent.media_id)
            if not error:
                season = next((s for s in media_detail(owner, entry.user_id)["seasons"]
                               if s["season_number"] == number and s["episodes"]), None)
                if season:
                    data["linked_season"] = {"media_id": parent.media_id, "season": season}
    return data


@api_bp.get("/library/<int:media_id>")
def library_detail(media_id):
    entry, error = _entry_or_404(media_id)
    if error:
        return error
    from .services.live_catalog import overlay_details
    return jsonify(overlay_details(_library_detail(entry), entry.media))


@api_bp.post('/library/<int:media_id>/sync-episodes')
def sync_episodes(media_id):
    from sqlalchemy.exc import IntegrityError
    from .services.episode_sync import fill_missing_episodes
    entry, error = _entry_or_404(media_id)
    if error:
        return error
    try:
        added = fill_missing_episodes(entry.media)
        if added:
            db.session.commit()
    except tmdb.TmdbError as exc:
        db.session.rollback()
        return jsonify(error=str(exc)), 502
    except IntegrityError:
        db.session.rollback()
        return jsonify(error="Episode sync conflict"), 409
    return jsonify(added=added, total_episodes=entry.media.total_episodes,
                   total_seasons=entry.media.total_seasons)


@api_bp.get('/library/<int:media_id>/seasons/<int:number>/stills')
def season_stills(media_id, number):
    media = (Media.query.join(WatchEntry).join(Season, Season.media_id == Media.id)
             .filter(Media.id == media_id, WatchEntry.user_id == _user().id,
                     Season.season_number == number).first())
    if not media:
        return jsonify(error="Season not found"), 404
    from .services.live_catalog import episode_stills
    return jsonify(episode_stills(media, number))


@api_bp.get('/library/<int:media_id>/artwork/<kind>')
def media_artwork(media_id, kind):
    if kind not in {'poster', 'backdrop'}:
        return jsonify({'error': 'Geçersiz görsel türü.'}), 404
    # No external URLs or credentials are accepted from the browser.
    media = (Media.query.join(WatchEntry).filter(Media.id == media_id,
             WatchEntry.user_id == _user().id).first())
    if media is None:
        return jsonify({'error': 'İçerik izleme listenizde bulunamadı.'}), 404
    from .services.live_catalog import artwork_location
    location = artwork_location(media, kind)
    if not location:
        response = jsonify({'error': 'Bu yapım için güvenilir bir poster eşleşmesi bulunamadı.'})
        response.status_code = 404
        response.headers['Cache-Control'] = 'private, max-age=30'
        return response
    response = redirect(location, code=302)
    response.headers['Cache-Control'] = 'private, max-age=300'
    response.headers['Referrer-Policy'] = 'no-referrer'
    return response


def _history_datetime(value):
    if isinstance(value, datetime):
        return value.replace(tzinfo=value.tzinfo or timezone.utc).astimezone(timezone.utc)
    if isinstance(value, date):
        return datetime.combine(value, datetime.max.time(), tzinfo=timezone.utc)
    return datetime.min.replace(tzinfo=timezone.utc)


@api_bp.get("/history/calendar")
def history_calendar():
    user = _user()
    media_type = request.args.get("type", "all")
    month_value = request.args.get("month", "").strip()
    if media_type != "all" and media_type not in VALID_MEDIA_TYPES:
        return jsonify({"error": "Geçersiz içerik türü."}), 400
    try:
        month_start = datetime.strptime(month_value, "%Y-%m").date().replace(day=1)
    except ValueError:
        return jsonify({"error": "Geçersiz ay."}), 400
    if month_start.strftime("%Y-%m") != month_value:
        return jsonify({"error": "Geçersiz ay."}), 400
    month_end = (month_start.replace(day=28) + timedelta(days=4)).replace(day=1)
    counts = Counter()

    if media_type in {"all", "tv", "anime"}:
        episode_day = func.date(EpisodeProgress.watched_at)
        episode_query = (
            db.session.query(episode_day.label("day"), func.count(EpisodeProgress.id))
            .select_from(EpisodeProgress)
            .join(Episode, EpisodeProgress.episode_id == Episode.id)
            .join(Season, Episode.season_id == Season.id)
            .join(Media, Season.media_id == Media.id)
            .join(
                WatchEntry,
                and_(WatchEntry.media_id == Media.id, WatchEntry.user_id == user.id),
            )
            .filter(
                EpisodeProgress.user_id == user.id,
                EpisodeProgress.watched.is_(True),
                EpisodeProgress.watched_at.is_not(None),
                episode_day >= month_start,
                episode_day < month_end,
            )
            .group_by(episode_day)
        )
        if media_type != "all":
            episode_query = episode_query.filter(Media.media_type == media_type)
        for day, count in episode_query.all():
            day_value = day.isoformat() if isinstance(day, date) else str(day)
            counts[day_value] += count

    if media_type in {"all", "movie"}:
        movie_query = (
            db.session.query(WatchEntry.watched_at, func.count(WatchEntry.id))
            .join(WatchEntry.media)
            .filter(
                WatchEntry.user_id == user.id,
                Media.media_type == "movie",
                WatchEntry.watched_at.is_not(None),
                WatchEntry.watched_at >= month_start,
                WatchEntry.watched_at < month_end,
            )
            .group_by(WatchEntry.watched_at)
        )
        for day, count in movie_query.all():
            counts[day.isoformat()] += count

    return jsonify(
        {
            "month": month_value,
            "days": [{"date": day, "count": counts[day]} for day in sorted(counts)],
            "total": sum(counts.values()),
        }
    )


@api_bp.get("/history")
def history():
    user = _user()
    page = max(request.args.get("page", 1, type=int), 1)
    per_page = min(max(request.args.get("per_page", 40, type=int), 1), 60)
    media_type = request.args.get("type", "all")
    date_value = request.args.get("date", "").strip()
    selected_date = parse_date(date_value) if date_value else None
    if media_type != "all" and media_type not in VALID_MEDIA_TYPES:
        return jsonify({"error": "Geçersiz içerik türü."}), 400
    if date_value and selected_date is None:
        return jsonify({"error": "Geçersiz tarih."}), 400

    events = []
    if media_type in {"all", "tv", "anime"}:
        episode_query = (
            db.session.query(EpisodeProgress, Episode, Season, Media)
            .select_from(EpisodeProgress)
            .join(Episode, EpisodeProgress.episode_id == Episode.id)
            .join(Season, Episode.season_id == Season.id)
            .join(Media, Season.media_id == Media.id)
            .join(
                WatchEntry,
                and_(WatchEntry.media_id == Media.id, WatchEntry.user_id == user.id),
            )
            .filter(
                EpisodeProgress.user_id == user.id,
                EpisodeProgress.watched.is_(True),
                EpisodeProgress.watched_at.is_not(None),
            )
        )
        if media_type != "all":
            episode_query = episode_query.filter(Media.media_type == media_type)
        if selected_date:
            episode_query = episode_query.filter(func.date(EpisodeProgress.watched_at) == selected_date.isoformat())
        for progress, episode, season, media in episode_query.all():
            events.append(
                {
                    "id": f"episode-{progress.id}",
                    "kind": "episode",
                    "media_id": media.id,
                    "media_type": media.media_type,
                    "title": media.title,
                    "poster_url": media.poster_url,
                    "watched_at": iso(progress.watched_at),
                    "rating": progress.rating,
                    "season_number": season.season_number,
                    "episode_number": episode.episode_number,
                    "episode_name": episode.name,
                    "_sort_at": _history_datetime(progress.watched_at),
                }
            )

    if media_type in {"all", "movie"}:
        movie_query = (
            WatchEntry.query.options(selectinload(WatchEntry.media))
            .join(WatchEntry.media)
            .filter(
                WatchEntry.user_id == user.id,
                Media.media_type == "movie",
                WatchEntry.watched_at.is_not(None),
            )
        )
        if selected_date:
            movie_query = movie_query.filter(WatchEntry.watched_at == selected_date)
        movie_entries = movie_query.all()
        for entry in movie_entries:
            events.append(
                {
                    "id": f"movie-{entry.id}",
                    "kind": "movie",
                    "media_id": entry.media.id,
                    "media_type": entry.media.media_type,
                    "title": entry.media.title,
                    "poster_url": entry.media.poster_url,
                    "watched_at": iso(entry.watched_at),
                    "rating": entry.rating,
                    "season_number": None,
                    "episode_number": None,
                    "episode_name": None,
                    "_sort_at": _history_datetime(entry.watched_at),
                }
            )

    events.sort(key=lambda item: (item["_sort_at"], item["id"]), reverse=True)
    total = len(events)
    if request.args.get("grouped") == "1":
        # Paginate cards, not episodes: a long session must stay on one page.
        cards = {}
        for event in events:
            if event["kind"] == "movie":
                cards[event["id"]] = event
                continue
            key = (event["watched_at"][:10], event["media_id"])
            if key not in cards:
                cards[key] = {field: event[field] for field in (
                    "id", "kind", "media_id", "media_type", "title", "poster_url", "watched_at"
                )}
                cards[key]["episodes"] = []
            cards[key]["episodes"].append({field: event[field] for field in (
                "id", "watched_at", "rating", "season_number", "episode_number", "episode_name"
            )})
        events = list(cards.values())
    start = (page - 1) * per_page
    items = [{key: value for key, value in item.items() if key != "_sort_at"} for item in events[start:start + per_page]]
    return jsonify(
        {
            "items": items,
            "total": total,
            "page": page,
            "per_page": per_page,
            "has_more": page * per_page < len(events),
            "selected_date": iso(selected_date),
        }
    )


@api_bp.post("/library")
def add_to_library():
    payload = request.get_json(silent=True) or {}
    source = payload.get("source")
    external_id = str(payload.get("external_id", ""))
    media_type = payload.get("media_type")
    status = payload.get("status", "watchlist")
    if not source or not external_id or media_type not in VALID_MEDIA_TYPES or status not in VALID_STATUSES:
        return jsonify({"error": "Kaynak, içerik kimliği, tür ve geçerli bir durum gereklidir."}), 400

    user = _user()
    media = Media.query.filter_by(source=source, external_id=external_id, media_type=media_type).first()
    if media:
        entry = WatchEntry.query.filter_by(user_id=user.id, media_id=media.id).first()
        if entry:
            entry.status = status
            _apply_status_dates(entry, status)
            if status == "completed":
                _mark_all_episodes_watched(entry, user.id)
            db.session.commit()
            return jsonify(media_card(entry, user.id))
    else:
        try:
            details = get_external_media(source, external_id, media_type)
        except (ValueError, RuntimeError) as exc:
            return jsonify({"error": str(exc)}), 502
        media = _store_external_media(details)

    entry = WatchEntry(user=user, media=media, status=status)
    _apply_status_dates(entry, status)
    db.session.add(entry)
    if status == "completed":
        _mark_all_episodes_watched(entry, user.id)
    db.session.commit()
    return jsonify(media_card(entry, user.id)), 201


@api_bp.patch("/library/<int:media_id>")
def update_library(media_id):
    entry, error = _entry_or_404(media_id)
    if error:
        return error
    payload = request.get_json(silent=True) or {}
    try:
        if "status" in payload:
            if payload["status"] not in VALID_STATUSES:
                return jsonify({"error": "Geçersiz izleme durumu."}), 400
            entry.status = payload["status"]
            _apply_status_dates(entry, entry.status)
            if entry.status == "completed":
                _mark_all_episodes_watched(entry, entry.user_id)
        if "rating" in payload:
            entry.rating = clamp_rating(payload["rating"])
        if "is_favorite" in payload:
            if not isinstance(payload["is_favorite"], bool):
                return jsonify({"error": "Favori değeri doğru veya yanlış olmalıdır."}), 400
            entry.is_favorite = payload["is_favorite"]
        if "review" in payload:
            entry.review = str(payload["review"] or "")[:5000]
        if "started_at" in payload:
            entry.started_at = parse_date(payload["started_at"])
        if "completed_at" in payload:
            entry.completed_at = parse_date(payload["completed_at"])
        if "watched_at" in payload:
            entry.watched_at = parse_date(payload["watched_at"])
        if "rewatch_count" in payload:
            entry.rewatch_count = max(0, int(payload["rewatch_count"]))
    except (TypeError, ValueError) as exc:
        return jsonify({"error": str(exc)}), 400
    db.session.commit()
    return jsonify(_library_detail(entry))


@api_bp.delete("/library/<int:media_id>")
def remove_from_library(media_id):
    entry, error = _entry_or_404(media_id)
    if error:
        return error
    db.session.delete(entry)
    db.session.commit()
    return "", 204


@api_bp.patch("/episodes/<int:episode_id>/progress")
def update_episode_progress(episode_id):
    user = _user()
    episode = db.session.get(Episode, episode_id)
    if not episode:
        return jsonify({"error": "Bölüm bulunamadı."}), 404
    entry = WatchEntry.query.filter_by(user_id=user.id, media_id=episode.season.media_id).first()
    if not entry:
        return jsonify({"error": "Bu içerik izleme listenizde değil."}), 404
    payload = request.get_json(silent=True) or {}
    progress = EpisodeProgress.query.filter_by(user_id=user.id, episode_id=episode.id).first()
    if not progress:
        progress = EpisodeProgress(user=user, episode=episode)
        db.session.add(progress)
    watched_changed = "watched" in payload
    if "include_previous" in payload and not isinstance(payload["include_previous"], bool):
        return jsonify({"error": "include_previous must be a boolean."}), 400
    try:
        if "watched" in payload:
            progress.watched = bool(payload["watched"])
            progress.watched_at = datetime.now(timezone.utc) if progress.watched else None
        if "rating" in payload:
            progress.rating = clamp_rating(payload["rating"])
        if "note" in payload:
            progress.note = str(payload["note"] or "")[:2000]
    except (TypeError, ValueError) as exc:
        return jsonify({"error": str(exc)}), 400
    db.session.flush()
    if payload.get("include_previous") and payload.get("watched") is True:
        now = datetime.now(timezone.utc)
        earlier = Episode.query.join(Episode.season).filter(
            Season.media_id == episode.season.media_id,
            or_(
                Season.season_number.between(1, episode.season.season_number - 1),
                and_(Episode.season_id == episode.season_id,
                     Episode.episode_number < episode.episode_number),
            ),
            or_(Episode.air_date.is_(None), Episode.air_date <= now.date()),
        ).all()
        existing = {item.episode_id: item for item in EpisodeProgress.query.filter(
            EpisodeProgress.user_id == user.id,
            EpisodeProgress.episode_id.in_([item.id for item in earlier]),
        ).all()} if earlier else {}
        for previous in earlier:
            item = existing.get(previous.id)
            if item is None:
                item = EpisodeProgress(user=user, episode=previous)
                db.session.add(item)
            if not item.watched:
                item.watched = True
                item.watched_at = now
        db.session.flush()
    if watched_changed:
        _sync_status_from_episode_progress(entry, user.id)
    db.session.commit()
    refreshed, _ = _entry_or_404(entry.media_id)
    return jsonify(media_detail(refreshed, user.id))


@api_bp.post("/library/<int:media_id>/episodes/bulk")
def bulk_episode_progress(media_id):
    entry, error = _entry_or_404(media_id)
    if error:
        return error
    payload = request.get_json(silent=True) or {}
    watched = bool(payload.get("watched", True))
    season_number = payload.get("season_number")
    today = date.today()
    episodes = [
        episode
        for season in entry.media.seasons
        if season_number is None or season.season_number == int(season_number)
        for episode in season.episodes
        if not episode.air_date or episode.air_date <= today
    ]
    user = _user()
    existing = {progress.episode_id: progress for progress in EpisodeProgress.query.filter_by(user_id=user.id).filter(EpisodeProgress.episode_id.in_([ep.id for ep in episodes])).all()} if episodes else {}
    for episode in episodes:
        progress = existing.get(episode.id) or EpisodeProgress(user=user, episode=episode)
        progress.watched = watched
        progress.watched_at = datetime.now(timezone.utc) if watched else None
        db.session.add(progress)
    db.session.flush()
    _sync_status_from_episode_progress(entry, user.id)
    db.session.commit()
    refreshed, _ = _entry_or_404(media_id)
    return jsonify(media_detail(refreshed, user.id))


@api_bp.get("/search")
def search():
    query = request.args.get("q", "").strip()
    random_mode = request.args.get("random") == "1"
    media_type = request.args.get("type", "all")
    try:
        page = min(500, max(1, int(request.args.get("page", 1))))
    except ValueError:
        page = 1
    if len(query) < 2 and not random_mode:
        return jsonify({"results": [], "warnings": [], "query": query})
    if media_type not in VALID_MEDIA_TYPES | {"all"}:
        return jsonify({"error": "Geçersiz içerik türü."}), 400
    filters = {k: request.args[k] for k in ("genre", "year", "rating", "sort") if request.args.get(k)}
    sort = filters.get("sort")
    year_filter = filters.get("year", "")
    after = request.args.get("after", "")
    start = parse_date(after)
    today = date.today()
    if (("genre" in filters and filters["genre"] not in tmdb.GENRES)
            or (year_filter and not (len(year_filter) == 4 and year_filter.isdecimal() and 1888 <= int(year_filter) <= today.year + 5))
            or (after and (year_filter or not start or start.isoformat() != after or start >= today))
            or filters.get("rating", "0") not in tuple("0123456789")
            or sort not in (None, "rating", "newest", "title", "popular", "votes")):
        return jsonify(error="Invalid filters"), 400
    if start:
        filters["since"] = (start + timedelta(days=1)).isoformat()
    if start or (sort == "newest" and (not year_filter or int(year_filter) <= today.year)):
        filters["until"] = today.isoformat()
    if random_mode:
        if "page" not in request.args:
            page = 1 if filters else random.randint(1, 20)
        query = ""
    results, warnings = search_catalog(None if random_mode else query, media_type, page, tuple(filters.items()))
    if not current_app.config.get("TMDB_API_KEY"):
        local_query = Media.query.filter(
            or_(Media.title.ilike(f"%{query}%"), Media.original_title.ilike(f"%{query}%")),
            Media.media_type.in_([media_type] if media_type != "all" else VALID_MEDIA_TYPES),
        ).all()
        results.extend([_local_search_result(media) for media in local_query])
    library_keys = {}
    library_titles = {}
    rows = db.session.query(Media.id, Media.source, Media.external_id, Media.media_type,
                            Media.title, Media.original_title, Media.release_date).join(
        WatchEntry, WatchEntry.media_id == Media.id
    ).filter(WatchEntry.user_id == _user().id)
    for row in rows:
        library_keys[(row.source, str(row.external_id), row.media_type)] = row.id
        if row.release_date:
            for name in (row.title, row.original_title):
                if normalized_title(name):
                    library_titles[(normalized_title(name), str(row.release_date.year), row.media_type)] = (row.source, row.id)
    seen = set()
    unique = []
    for item in results:
        if "until" in filters:
            released = parse_date(item.get("release_date"))
            if not released or released > today or (start and released <= start):
                continue
        key = (item["source"], str(item["external_id"]), item["media_type"])
        if key in seen:
            continue
        seen.add(key)
        library_id = library_keys.get(key)
        if not library_id and key[0] == "tmdb" and key[2] == "anime":
            library_id = library_keys.get(("tmdb", key[1], "tv"))
        if not library_id and item.get("release_date"):
            year = str(item["release_date"])[:4]
            for name in (item.get("title"), item.get("original_title")):
                match = library_titles.get((normalized_title(name), year, item["media_type"]))
                if match and match[0] != item["source"]:
                    library_id = match[1]
                    break
        item["in_library"] = library_id is not None
        item["library_id"] = library_id
        unique.append(item)
    if random_mode and filters:
        unique = [item for item in unique if not item["in_library"]]
    metrics = {"rating": "vote_average", "popular": "popularity", "votes": "vote_count"}
    if sort in metrics:
        unique.sort(key=lambda i: i.get(metrics[sort]) or 0, reverse=True)
    elif sort == "newest":
        unique.sort(key=lambda i: i.get("release_date") or "", reverse=True)
    elif sort == "title":
        unique.sort(key=lambda i: i["title"].casefold())
    elif random_mode:
        random.shuffle(unique)
    return jsonify({"results": unique[:20], "reserve": unique[20:], "page": page,
                    "warnings": warnings, "query": query})


@api_bp.get("/upcoming")
def upcoming():
    user = _user()
    start = parse_date(request.args.get("start")) if "start" in request.args else date.today()
    if not start or start.year > 9998:
        return jsonify(error="Invalid start date"), 400
    days = min(max(request.args.get("days", 120, type=int), 1), 365)
    from .services.releases import release_calendar
    items, pending = release_calendar(user.id, start, start + timedelta(days=days),
                                      refresh=request.args.get("live") == "1")
    return jsonify(items=items, total=len(items), refreshing=pending)


@api_bp.get("/stats")
def stats():
    user = _user()
    entries = WatchEntry.query.options(selectinload(WatchEntry.media)).filter_by(user_id=user.id).all()
    total_movies = sum(1 for entry in entries if entry.media.media_type == "movie" and entry.status == "completed")
    total_minutes = sum((entry.media.runtime_minutes or 0) for entry in entries if entry.media.media_type == "movie" and entry.status == "completed")
    genres = Counter()
    years = defaultdict(lambda: {"movies": 0, "episodes": 0, "minutes": 0})
    ratings = []
    for entry in entries:
        if entry.status in {"watching", "completed", "rewatching"}:
            genres.update(entry.media.genres or [])
        if entry.rating is not None:
            ratings.append(entry.rating)
        if entry.media.media_type == "movie" and entry.status == "completed" and entry.watched_at:
            years[str(entry.watched_at.year)]["movies"] += 1
            years[str(entry.watched_at.year)]["minutes"] += entry.media.runtime_minutes or 0
    watched_episodes = (
        db.session.query(EpisodeProgress.watched_at, Episode.runtime_minutes, Media.episode_runtime)
        .select_from(EpisodeProgress)
        .join(Episode, EpisodeProgress.episode_id == Episode.id)
        .join(Season, Episode.season_id == Season.id)
        .join(Media, Season.media_id == Media.id)
        .filter(EpisodeProgress.user_id == user.id, EpisodeProgress.watched.is_(True))
        .all()
    )
    for watched_at, episode_runtime, media_runtime in watched_episodes:
        minutes = episode_runtime or media_runtime or 0
        total_minutes += minutes
        watched_date = watched_at.date() if watched_at else None
        if watched_date:
            years[str(watched_date.year)]["episodes"] += 1
            years[str(watched_date.year)]["minutes"] += minutes
    return jsonify(
        {
            "total_episodes": len(watched_episodes),
            "total_movies": total_movies,
            "total_minutes": total_minutes,
            "total_hours": round(total_minutes / 60, 1),
            "library_size": len(entries),
            "average_rating": round(sum(ratings) / len(ratings), 1) if ratings else None,
            "top_genre": genres.most_common(1)[0][0] if genres else None,
            "genres": [{"name": name, "count": count} for name, count in genres.most_common(8)],
            "years": [{"year": year, **data} for year, data in sorted(years.items())],
            "status_counts": dict(Counter(entry.status for entry in entries)),
            "type_counts": dict(Counter(entry.media.media_type for entry in entries)),
        }
    )


def _apply_status_dates(entry, status):
    today = date.today()
    if status in {"watching", "rewatching"} and not entry.started_at:
        entry.started_at = today
    if status == "completed":
        entry.completed_at = entry.completed_at or today
        if entry.media and entry.media.media_type == "movie":
            entry.watched_at = entry.watched_at or today


def _sync_status_from_episode_progress(entry, user_id):
    """Bölümlerin tamamı işaretlendiğinde dizi durumunu otomatik eşitler."""
    if entry.media.media_type == "movie" or entry.status == "dropped":
        return
    total = (
        db.session.query(func.count(Episode.id))
        .select_from(Episode)
        .join(Season, Episode.season_id == Season.id)
        .filter(Season.media_id == entry.media_id)
        .scalar()
        or 0
    )
    watched = (
        db.session.query(func.count(EpisodeProgress.id))
        .select_from(EpisodeProgress)
        .join(Episode, EpisodeProgress.episode_id == Episode.id)
        .join(Season, Episode.season_id == Season.id)
        .filter(
            EpisodeProgress.user_id == user_id,
            EpisodeProgress.watched.is_(True),
            Season.media_id == entry.media_id,
        )
        .scalar()
        or 0
    )
    if total and watched >= total:
        entry.status = "completed"
        entry.completed_at = entry.completed_at or date.today()
    elif entry.status == "completed" and watched < total:
        entry.status = "watching"
        entry.completed_at = None


def _mark_all_episodes_watched(entry, user_id):
    """Bir dizi/anime tamamlandığında bilinen bütün bölümlerini izlendi yapar."""
    if entry.media.media_type == "movie":
        return
    watched_at = datetime.now(timezone.utc)
    for season in entry.media.seasons:
        for episode in season.episodes:
            progress = next((item for item in episode.progress if item.user_id == user_id), None)
            if not progress:
                progress = EpisodeProgress(user_id=user_id, episode=episode)
                db.session.add(progress)
            progress.watched = True
            progress.watched_at = progress.watched_at or watched_at


def _store_external_media(details):
    fields = {key: details.get(key) for key in [
        "source", "external_id", "media_type", "title", "original_title", "overview", "poster_url",
        "backdrop_url", "release_date", "end_date", "runtime_minutes", "episode_runtime", "genres",
        "external_status", "vote_average", "total_seasons", "total_episodes"
    ]}
    media = Media(**fields)
    for season_data in details.get("seasons", []):
        season = Season(**{key: season_data.get(key) for key in ["season_number", "name", "overview", "air_date", "poster_url"]})
        for episode_data in season_data.get("episodes", []):
            season.episodes.append(Episode(**{key: episode_data.get(key) for key in ["external_id", "episode_number", "name", "overview", "air_date", "runtime_minutes", "still_url"]}))
        media.seasons.append(season)
    db.session.add(media)
    db.session.flush()
    return media


def _local_search_result(media):
    return {
        "source": media.source,
        "external_id": media.external_id,
        "media_type": media.media_type,
        "title": media.title,
        "original_title": media.original_title,
        "overview": media.overview or "",
        "poster_url": media.poster_url,
        "backdrop_url": media.backdrop_url,
        "release_date": iso(media.release_date),
        "vote_average": media.vote_average,
    }
