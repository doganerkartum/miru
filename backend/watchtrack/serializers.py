from .utils import iso


def media_card(entry, user_id, *, watched_count=None, total_count=None, next_episode=None):
    media = entry.media
    total = total_count if total_count is not None else (
        media.total_episodes or sum(len(season.episodes) for season in media.seasons)
    )
    watched = watched_count if watched_count is not None else sum(
        1
        for season in media.seasons
        for episode in season.episodes
        for progress in episode.progress
        if progress.user_id == user_id and progress.watched
    )
    return {
        "id": media.id,
        "source": media.source,
        "external_id": media.external_id,
        "media_type": media.media_type,
        "title": media.title,
        "original_title": media.original_title,
        "overview": media.overview or "",
        "poster_url": media.poster_url,
        "backdrop_url": media.backdrop_url,
        "release_date": iso(media.release_date),
        "genres": media.genres or [],
        "external_status": media.external_status,
        "vote_average": media.vote_average,
        "runtime_minutes": media.runtime_minutes,
        "episode_runtime": media.episode_runtime,
        "total_seasons": media.total_seasons,
        "total_episodes": total,
        "watched_episodes": watched,
        "progress_percent": round((watched / total) * 100) if total else (100 if entry.status == "completed" else 0),
        "next_episode": next_episode,
        "watch": {
            "id": entry.id,
            "status": entry.status,
            "is_favorite": entry.is_favorite,
            "started_at": iso(entry.started_at),
            "completed_at": iso(entry.completed_at),
            "watched_at": iso(entry.watched_at),
            "rating": entry.rating,
            "review": entry.review or "",
            "rewatch_count": entry.rewatch_count,
            "updated_at": iso(entry.updated_at),
        },
    }


def media_detail(entry, user_id):
    data = media_card(entry, user_id)
    media = entry.media
    episode_ratings = []
    seasons = []
    for season in media.seasons:
        season_episodes = []
        season_ratings = []
        watched_count = 0
        for episode in season.episodes:
            progress = next((item for item in episode.progress if item.user_id == user_id), None)
            if progress and progress.watched:
                watched_count += 1
            if progress and progress.rating is not None:
                season_ratings.append(progress.rating)
                episode_ratings.append(progress.rating)
            season_episodes.append(
                {
                    "id": episode.id,
                    "episode_number": episode.episode_number,
                    "name": episode.name,
                    "overview": episode.overview or "",
                    "air_date": iso(episode.air_date),
                    "runtime_minutes": episode.runtime_minutes,
                    "still_url": episode.still_url,
                    "progress": {
                        "watched": bool(progress and progress.watched),
                        "watched_at": iso(progress.watched_at) if progress else None,
                        "rating": progress.rating if progress else None,
                        "note": progress.note or "" if progress else "",
                    },
                }
            )
        seasons.append(
            {
                "id": season.id,
                "season_number": season.season_number,
                "name": season.name,
                "overview": season.overview or "",
                "air_date": iso(season.air_date),
                "poster_url": season.poster_url,
                "watched_count": watched_count,
                "episode_count": len(season_episodes),
                "average_rating": round(sum(season_ratings) / len(season_ratings), 1) if season_ratings else None,
                "episodes": season_episodes,
            }
        )
    data["seasons"] = seasons
    data["episode_average_rating"] = round(sum(episode_ratings) / len(episode_ratings), 1) if episode_ratings else None
    return data
