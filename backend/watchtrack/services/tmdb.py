from flask import current_app
import requests

from ..utils import image_url, parse_date

BASE_URL = "https://api.themoviedb.org/3"


class TmdbError(RuntimeError):
    """TMDB istekleri için kullanıcıya gösterilebilir servis hatası."""


def _get(path, **params):
    api_key = current_app.config.get("TMDB_API_KEY")
    if not api_key:
        raise TmdbError("TMDB_API_KEY yapılandırılmamış.")
    params.update({"api_key": api_key, "language": current_app.config.get("TMDB_LANGUAGE", "tr-TR")})
    try:
        response = requests.get(f"{BASE_URL}{path}", params=params, timeout=12)
        response.raise_for_status()
        return response.json()
    except requests.RequestException:
        # Request exceptions can contain a URL with the server-side API key.
        raise TmdbError("TMDB servisine şu anda ulaşılamıyor.") from None


def summary(external_id, media_type):
    """Fetch catalogue metadata without downloading every season and episode."""
    if media_type not in {'movie', 'tv'} or not str(external_id).isdigit():
        raise TmdbError("Geçersiz TMDB içerik kimliği.")
    return _get(f'/{media_type}/{external_id}')


def search(query, media_type=None, page=1):
    endpoint = f"/search/{media_type}" if media_type in {"movie", "tv"} else "/search/multi"
    data = _get(endpoint, query=query, page=page, include_adult="false")
    results = []
    for item in data.get("results", []):
        item_type = media_type if media_type in {"movie", "tv"} else item.get("media_type")
        if item_type not in {"movie", "tv"}:
            continue
        results.append(
            {
                "source": "tmdb",
                "external_id": str(item["id"]),
                "media_type": item_type,
                "title": item.get("title") or item.get("name") or "İsimsiz",
                "original_title": item.get("original_title") or item.get("original_name"),
                "overview": item.get("overview") or "",
                "poster_url": image_url(item.get("poster_path")),
                "backdrop_url": image_url(item.get("backdrop_path"), "w1280"),
                "release_date": item.get("release_date") or item.get("first_air_date"),
                "vote_average": item.get("vote_average"),
            }
        )
    return results


def details(external_id, media_type):
    if media_type not in {"movie", "tv"}:
        raise TmdbError("Geçersiz TMDB içerik türü.")
    data = _get(f"/{media_type}/{external_id}")
    genres = [genre["name"] for genre in data.get("genres", [])]
    payload = {
        "source": "tmdb",
        "external_id": str(data["id"]),
        "media_type": media_type,
        "title": data.get("title") or data.get("name") or "İsimsiz",
        "original_title": data.get("original_title") or data.get("original_name"),
        "overview": data.get("overview") or "",
        "poster_url": image_url(data.get("poster_path")),
        "backdrop_url": image_url(data.get("backdrop_path"), "w1280"),
        "release_date": parse_date(data.get("release_date") or data.get("first_air_date")),
        "end_date": parse_date(data.get("last_air_date")),
        "runtime_minutes": data.get("runtime"),
        "episode_runtime": (data.get("episode_run_time") or [None])[0],
        "genres": genres,
        "external_status": data.get("status"),
        "vote_average": data.get("vote_average"),
        "total_seasons": data.get("number_of_seasons", 0) if media_type == "tv" else 0,
        "total_episodes": data.get("number_of_episodes", 0) if media_type == "tv" else 0,
        "seasons": [],
    }
    if media_type == "tv":
        for season_info in data.get("seasons", []):
            number = season_info.get("season_number")
            if number is None or number < 1:
                continue
            season_data = _get(f"/tv/{external_id}/season/{number}")
            payload["seasons"].append(
                {
                    "season_number": number,
                    "name": season_data.get("name") or f"Sezon {number}",
                    "overview": season_data.get("overview") or "",
                    "air_date": parse_date(season_data.get("air_date")),
                    "poster_url": image_url(season_data.get("poster_path")),
                    "episodes": [
                        {
                            "external_id": str(ep.get("id", "")),
                            "episode_number": ep.get("episode_number"),
                            "name": ep.get("name") or f"Bölüm {ep.get('episode_number')}",
                            "overview": ep.get("overview") or "",
                            "air_date": parse_date(ep.get("air_date")),
                            "runtime_minutes": ep.get("runtime") or payload["episode_runtime"],
                            "still_url": image_url(ep.get("still_path"), "w300"),
                        }
                        for ep in season_data.get("episodes", [])
                        if ep.get("episode_number")
                    ],
                }
            )
    return payload
