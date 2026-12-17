"""Merge local release dates with cached TMDB schedules, without changing progress."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from threading import Lock
from time import monotonic

from flask import current_app

from ..extensions import db
from ..models import Episode, Media, Season, WatchEntry
from . import tmdb
from .live_catalog import resolve_catalog


_pool = ThreadPoolExecutor(max_workers=3, thread_name_prefix="release-calendar")
_lock = Lock()


def _remote_dates(app, title):
    with app.app_context():
        data = resolve_catalog(title)
        if not data or not data.get("id"):
            return None, {}
        today = date.today().isoformat()
        next_ep = data.get("next_episode_to_air") or {}
        numbers = {s["season_number"] for s in data.get("seasons", [])
                   if s["season_number"] > 0 and (s.get("air_date") or "") >= today}
        if next_ep.get("season_number"):
            numbers.add(next_ep["season_number"])
        if data.get("in_production") and data.get("number_of_seasons"):
            numbers.add(data["number_of_seasons"])
        episodes = {}
        if next_ep.get("episode_number") and next_ep.get("air_date"):
            episodes[(next_ep["season_number"], next_ep["episode_number"])] = (
                next_ep["air_date"], next_ep.get("name"))
        for number in sorted(numbers):
            try:
                season = tmdb.preview(data["id"], "tv", number, "en")
            except tmdb.TmdbError:
                continue
            for ep in season["episodes"]:
                if ep["date"]:
                    episodes[(number, ep["number"])] = (ep["date"], ep["name"])
        return str(data["id"]), episodes


def _cached_schedule(title, refresh):
    app = current_app._get_current_object()
    key = (title.source, title.external_id, title.media_type, title.title, title.release_date)
    with _lock:
        cache = app.extensions.setdefault("release_dates", {})
        expires, job = cache.get(key, (0, None))
        if refresh and expires <= monotonic() and (not job or job.done()):
            job = _pool.submit(_remote_dates, app, title)
            cache[key] = (monotonic() + 6 * 3600, job)
        if not job or not job.done():
            return None, {}, bool(job)
        if job.exception():
            return None, {}, False
        external_id, episodes = job.result()
        return external_id, episodes, False


def release_calendar(user_id, start, end, refresh=False):
    titles = (db.session.query(Media.id, Media.title, Media.original_title, Media.media_type,
                               Media.source, Media.external_id, Media.release_date, Media.poster_url)
              .join(WatchEntry).filter(WatchEntry.user_id == user_id, WatchEntry.status != "dropped",
                                       Media.media_type.in_(["tv", "anime"]))
              .order_by((Media.source == "tmdb").desc(), Media.id).all())
    dates = {title.id: {} for title in titles}
    rows = (db.session.query(Season.media_id, Season.season_number, Episode.episode_number,
                             Episode.air_date, Episode.name)
            .join(Episode, Episode.season_id == Season.id)
            .filter(Season.media_id.in_(dates.keys()), Episode.air_date.between(start, end)))
    for mid, season, number, air_date, name in rows:
        dates[mid][(season, number)] = (air_date.isoformat(), name)
    pending = False
    results = {}
    for title in titles:
        external_id = title.external_id if title.source == "tmdb" else None
        schedule = dates[title.id]
        if current_app.config.get("TMDB_API_KEY"):
            remote_id, remote, loading = _cached_schedule(title, refresh)
            pending |= loading
            external_id = remote_id or external_id
            for key, value in remote.items():
                if value[0] >= date.today().isoformat() or key in schedule:
                    schedule[key] = value
        for (season, number), (day, name) in schedule.items():
            if not start.isoformat() <= day <= end.isoformat():
                continue
            identity = ("tmdb", external_id) if external_id else ("local", title.id)
            results.setdefault((identity, season, number), {
                "media_id": title.id, "title": title.title, "media_type": title.media_type,
                "poster_url": title.poster_url, "season_number": season, "episode_number": number,
                "episode_name": name or f"Episode {number}", "air_date": day,
            })
    return sorted(results.values(), key=lambda i: (i["air_date"], i["title"], i["season_number"], i["episode_number"])), pending
