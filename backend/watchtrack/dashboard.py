"""Read-only home summary, built from the user's existing library and watch log."""
from collections import Counter
from datetime import datetime, timedelta, timezone

from sqlalchemy import and_, func, or_
from sqlalchemy.orm import selectinload

from .extensions import db
from .models import Episode, EpisodeProgress, Media, Season, WatchEntry
from .serializers import media_card
from .utils import iso


def build_dashboard(user_id, today=None):
    today = today or datetime.now(timezone.utc).date()
    entries = WatchEntry.query.options(selectinload(WatchEntry.media)).filter_by(user_id=user_id).all()
    # Scalar rows avoid loading every season, episode, and progress relationship.
    watched = (
        db.session.query(Season.media_id, EpisodeProgress.watched_at, Episode.runtime_minutes, Media.episode_runtime)
        .select_from(EpisodeProgress).join(Episode).join(Season).join(Media)
        .join(WatchEntry, and_(WatchEntry.media_id == Media.id, WatchEntry.user_id == user_id))
        .filter(EpisodeProgress.user_id == user_id, EpisodeProgress.watched.is_(True)).all()
    )
    counts, activity, latest = Counter(), Counter(), {}
    minutes = 0
    for media_id, watched_at, episode_runtime, media_runtime in watched:
        counts[media_id] += 1
        minutes += episode_runtime or media_runtime or 0
        if watched_at:
            watched_at = watched_at.replace(tzinfo=timezone.utc) if watched_at.tzinfo is None else watched_at.astimezone(timezone.utc)
            day = watched_at.date()
            activity[day] += 1
            latest[media_id] = max(latest.get(media_id, ''), watched_at.isoformat())
    completed_movies = [entry for entry in entries if entry.media.media_type == 'movie' and entry.status == 'completed']
    minutes += sum(entry.media.runtime_minutes or 0 for entry in completed_movies)
    for entry in entries:
        if entry.media.media_type == 'movie' and entry.watched_at:
            activity[entry.watched_at] += 1
    streak, day = 0, today if activity[today] else today - timedelta(days=1)
    while activity[day]:
        streak += 1
        day -= timedelta(days=1)
    days = [{'date': iso(today - timedelta(days=offset)), 'count': activity[today - timedelta(days=offset)]} for offset in range(6, -1, -1)]

    current = sorted(
        [entry for entry in entries if entry.status in {'watching', 'rewatching'}],
        key=lambda entry: (latest.get(entry.media_id, ''), entry.is_favorite, entry.updated_at.isoformat(), -entry.id), reverse=True,
    )[:6]
    current_ids = [entry.media_id for entry in current]
    next_episodes = {}
    if current_ids:
        pending = (
            db.session.query(Season.media_id, Episode.id, Season.season_number, Episode.episode_number, Episode.name, Episode.air_date)
            .select_from(Episode).join(Season)
            .outerjoin(EpisodeProgress, and_(EpisodeProgress.episode_id == Episode.id, EpisodeProgress.user_id == user_id))
            .filter(Season.media_id.in_(current_ids), or_(Episode.air_date.is_(None), Episode.air_date <= today),
                    or_(EpisodeProgress.id.is_(None), EpisodeProgress.watched.is_(False)))
            .order_by(Season.season_number, Episode.episode_number).all()
        )
        for row in pending:
            next_episodes.setdefault(row.media_id, {'id': row.id, 'season_number': row.season_number,
                'episode_number': row.episode_number, 'name': row.name, 'air_date': iso(row.air_date)})
    missing = [entry.media_id for entry in current if not entry.media.total_episodes]
    totals = dict(db.session.query(Season.media_id, func.count(Episode.id)).join(Episode)
        .filter(Season.media_id.in_(missing)).group_by(Season.media_id).all()) if missing else {}

    # Explainable preferences: genres from titles personally rated at least 7/10.
    tastes = Counter()
    for entry in entries:
        if entry.rating is not None and entry.rating >= 7:
            for genre in entry.media.genres or []:
                tastes[genre] += entry.rating - 6
    candidates = [entry for entry in entries if entry.status == 'watchlist']
    candidates.sort(key=lambda entry: (
        sum(tastes[genre] for genre in entry.media.genres or []), entry.is_favorite,
        entry.media.vote_average or 0, -entry.id,
    ), reverse=True)
    picks = []
    for entry in candidates:
        media = entry.media
        matching = [genre for genre in media.genres or [] if tastes[genre] > 0]
        picks.append({'id': media.id, 'title': media.title, 'media_type': media.media_type,
            'poster_url': media.poster_url, 'release_date': iso(media.release_date),
            'pick_runtime': media.runtime_minutes if media.media_type == 'movie' else media.episode_runtime,
            'match_genre': max(matching, key=tastes.get) if matching else None})
    upcoming = (
        db.session.query(Media.id, Media.title, Media.media_type, Season.season_number,
                         Episode.episode_number, Episode.air_date)
        .select_from(Episode).join(Season).join(Media)
        .join(WatchEntry, and_(WatchEntry.media_id == Media.id, WatchEntry.user_id == user_id))
        .outerjoin(EpisodeProgress, and_(EpisodeProgress.episode_id == Episode.id, EpisodeProgress.user_id == user_id))
        .filter(WatchEntry.status.in_(['watching', 'watchlist', 'rewatching']),
                Episode.air_date >= today, Episode.air_date <= today + timedelta(days=45),
                or_(EpisodeProgress.id.is_(None), EpisodeProgress.watched.is_(False)))
        .order_by(Episode.air_date, Media.title, Season.season_number, Episode.episode_number).limit(4).all()
    )
    ratings = [entry.rating for entry in entries if entry.rating is not None]
    return {
        'current': [media_card(entry, user_id, watched_count=counts[entry.media_id],
                    total_count=entry.media.total_episodes or totals.get(entry.media_id, 0),
                    next_episode=next_episodes.get(entry.media_id)) for entry in current],
        'watchlist': picks,
        'activity': {'today': iso(today), 'days': days, 'total': sum(day['count'] for day in days), 'streak': streak},
        'upcoming': [{'media_id': row.id, 'title': row.title, 'media_type': row.media_type,
            'season_number': row.season_number, 'episode_number': row.episode_number, 'air_date': iso(row.air_date)} for row in upcoming],
        'stats': {'total_episodes': len(watched), 'total_movies': len(completed_movies),
            'total_hours': round(minutes / 60, 1), 'library_size': len(entries),
            'average_rating': round(sum(ratings) / len(ratings), 1) if ratings else None},
    }
