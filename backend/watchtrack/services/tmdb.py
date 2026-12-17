import re

from flask import current_app
import requests

from ..utils import image_url, parse_date

BASE_URL = "https://api.themoviedb.org/3"
_JAPANESE_SCRIPT = re.compile(r"[\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f]")


def _english_title(item):
    # TMDB may return the original script even with language=en-US.
    for field in ("title", "name", "original_title", "original_name"):
        title = (item.get(field) or "").strip()
        if title and not _JAPANESE_SCRIPT.search(title):
            return title
    return None


class TmdbError(RuntimeError):
    """TMDB istekleri için kullanıcıya gösterilebilir servis hatası."""


def _get(path, **params):
    timeout = params.pop("_timeout", 12)
    api_key = current_app.config.get("TMDB_API_KEY")
    if not api_key:
        raise TmdbError("TMDB_API_KEY yapılandırılmamış.")
    params["api_key"] = api_key
    params.setdefault("language", current_app.config.get("TMDB_LANGUAGE", "tr-TR"))
    try:
        response = requests.get(f"{BASE_URL}{path}", params=params, timeout=timeout)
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


GENRES = {
    # Movie and TV genre IDs differ on TMDB.
    "action": (28, 10759), "comedy": (35, 35), "drama": (18, 18),
    "animation": (16, 16), "crime": (80, 80), "mystery": (9648, 9648),
    "family": (10751, 10751), "documentary": (99, 99), "fantasy": (14, 10765),
    "scifi": (878, 10765),
}


def search(query, media_type=None, page=1, genre=None, year=None, rating=None, sort=None, since=None, until=None):
    anime = media_type == "anime"
    if anime:
        media_type = "tv"
    endpoint = f"/search/{media_type}" if media_type in {"movie", "tv"} else "/search/multi"
    if query is None:
        endpoint = f"/discover/{media_type}"
        filters = {"with_genres": "16", "with_original_language": "ja"} if anime else {}
        tv = media_type == "tv"
        date_field = "first_air_date" if tv else "primary_release_date"
        if since:
            filters[f"{date_field}.gte"] = since
        if until:
            filters[f"{date_field}.lte"] = until
        if genre:
            genre_id = GENRES[genre][int(tv)]
            filters["with_genres"] = ("16," if anime and genre_id != 16 else "") + str(genre_id)
        if year:
            filters["first_air_date_year" if tv else "primary_release_year"] = year
        if rating:
            filters["vote_average.gte"] = rating
        if sort == "rating":
            filters["vote_count.gte"] = 10
        if sort == "newest" and until:
            filters["vote_count.gte"] = 50
        order = {"rating": "vote_average.desc", "newest": f"{date_field}.desc",
                 "popular": "popularity.desc", "votes": "vote_count.desc"}
        data = _get(endpoint, page=page, include_adult="false", sort_by=order.get(sort, "popularity.desc"), language="en-US", _timeout=(3, 6), **filters)
    else:
        data = _get(endpoint, query=query, page=page, include_adult="false", language="en-US", _timeout=(3, 6))
    results = []
    for item in data.get("results", []):
        item_type = media_type if media_type in {"movie", "tv"} else item.get("media_type")
        is_anime = item_type == "tv" and item.get("original_language") == "ja" and 16 in (item.get("genre_ids") or [])
        if media_type == "tv" and anime != is_anime:
            continue
        if item_type not in {"movie", "tv"}:
            continue
        if genre and GENRES[genre][int(item_type == "tv")] not in (item.get("genre_ids") or []):
            continue
        if year and (item.get("release_date") or item.get("first_air_date") or "")[:4] != year:
            continue
        if rating and (item.get("vote_average") or 0) < int(rating):
            continue
        title = _english_title(item)
        if not title:
            continue
        results.append(
            {
                "source": "tmdb",
                "external_id": str(item["id"]),
                "media_type": "anime" if is_anime else item_type,
                "title": title,
                "original_title": item.get("original_title") or item.get("original_name"),
                "overview": item.get("overview") or "",
                "poster_url": image_url(item.get("poster_path")),
                "backdrop_url": image_url(item.get("backdrop_path"), "w1280"),
                "release_date": item.get("release_date") or item.get("first_air_date"),
                "vote_average": item.get("vote_average"),
                "vote_count": item.get("vote_count", 0),
                "popularity": item.get("popularity", 0),
            }
        )
    return results


def preview(external_id, kind, season, language):
    """Read only the selected season, never import a title for a preview."""
    series = kind != "movie"
    path = f"/{'tv' if series else 'movie'}/{external_id}"
    if season is not None:
        data = _get(f"{path}/season/{season}", language="en-US")
        return {"episodes": [
            {"number": ep["episode_number"], "name": _english_title(ep),
             "date": ep.get("air_date"), "runtime": ep.get("runtime"),
             "image": image_url(ep.get("still_path"), "w300"),
             "overview": ep.get("overview")}
            for ep in data.get("episodes", []) if ep.get("episode_number")
        ]}

    extras = "credits,translations" if language == "tr" else "credits"
    data = _get(path, language="en-US", append_to_response=extras)
    overview = data.get("overview")
    for translation in data.get("translations", {}).get("translations", []):
        if translation.get("iso_639_1") == language:
            overview = translation["data"].get("overview") or overview
            break
    credits = data.get("credits", {})
    people = data.get("created_by", []) if series else [
        person for person in credits.get("crew", []) if person.get("job") == "Director"
    ]
    return {
        "overview": overview, "backdrop_url": image_url(data.get("backdrop_path"), "w1280"),
        "genres": [genre["name"] for genre in data.get("genres", [])],
        "creators": [person["name"] for person in people],
        "runtime": data.get("runtime"), "episode_count": data.get("number_of_episodes"),
        "cast": [{"name": actor["name"], "role": actor.get("character"),
                  "image": image_url(actor.get("profile_path"), "w185")}
                 for actor in credits.get("cast", [])[:16]],
        "seasons": [s["season_number"] for s in data.get("seasons", []) if s["season_number"] > 0],
    }


def details(external_id, media_type):
    if media_type not in {"movie", "tv"}:
        raise TmdbError("Geçersiz TMDB içerik türü.")
    data = _get(f"/{media_type}/{external_id}", language="en-US")
    title = _english_title(data)
    if not title:
        raise TmdbError("TMDB'de bu yapım için İngilizce başlık bulunamadı.")
    genres = [genre["name"] for genre in data.get("genres", [])]
    payload = {
        "source": "tmdb",
        "external_id": str(data["id"]),
        "media_type": media_type,
        "title": title,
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
