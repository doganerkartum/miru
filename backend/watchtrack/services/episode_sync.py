from ..models import Episode, Season
from . import tmdb
from .live_catalog import resolve_catalog


def fill_missing_episodes(media):
    """Append missing catalogue rows only. The caller owns the transaction."""
    if media.media_type not in {"anime", "tv"}:
        return 0
    existing = {s.season_number: s for s in media.seasons}
    count = sum(len(s.episodes) for s in existing.values())
    regular = [s for s in existing.values() if s.season_number > 0]
    empty = [s.season_number for s in regular if not s.episodes]
    complete = count and count >= media.total_episodes and len(regular) >= media.total_seasons
    if complete and not empty:
        return 0
    remote = resolve_catalog(media)
    if not remote or not remote.get("id"):
        return 0
    if media.source != "tmdb" and (
        not media.release_date or remote.get("first_air_date") != media.release_date.isoformat()
    ):
        return 0
    if complete and not any(s.get("episode_count") and s["season_number"] in empty
                            for s in remote.get("seasons", [])):
        return 0
    details = tmdb.details(remote["id"], "tv")
    added = 0
    for data in details["seasons"]:
        number = data["season_number"]
        if number < 1 or not data["episodes"]:
            continue
        season = existing.get(number)
        if season is None:
            season = Season(**{k: data[k] for k in ("season_number", "name", "overview", "air_date", "poster_url")})
            media.seasons.append(season)
            existing[number] = season
        seen = {ep.episode_number for ep in season.episodes}
        for episode in data["episodes"]:
            if episode["episode_number"] not in seen:
                season.episodes.append(Episode(**episode))
                seen.add(episode["episode_number"])
                added += 1
    if added:
        media.total_seasons = max(media.total_seasons, sum(n > 0 for n in existing))
        media.total_episodes = max(media.total_episodes, count + added)
    return added
