import requests
import re
import time
import unicodedata
from difflib import SequenceMatcher

from ..utils import parse_date

BASE_URL = "https://api.jikan.moe/v4"


class JikanError(RuntimeError):
    """Jikan istekleri için kullanıcıya gösterilebilir servis hatası."""


def _get(path, **params):
    try:
        response = requests.get(f"{BASE_URL}{path}", params=params, timeout=15)
        response.raise_for_status()
        return response.json()
    except requests.RequestException as exc:
        raise JikanError("Jikan servisine şu anda ulaşılamıyor.") from exc


def search(query, page=1):
    data = _get("/anime", q=query, page=page, limit=15, sfw="true", order_by="popularity")
    results = []
    for item in data.get("data", []):
        images = item.get("images", {}).get("jpg", {})
        results.append(
            {
                "source": "jikan",
                "external_id": str(item["mal_id"]),
                "media_type": "anime",
                "title": item.get("title_english") or item.get("title") or "İsimsiz",
                "original_title": item.get("title_japanese") or item.get("title"),
                "overview": item.get("synopsis") or "",
                "poster_url": images.get("large_image_url") or images.get("image_url"),
                "backdrop_url": None,
                "release_date": (item.get("aired", {}).get("from") or "")[:10] or None,
                "vote_average": item.get("score"),
            }
        )
    return results


def details(external_id):
    data = _get(f"/anime/{external_id}/full").get("data", {})
    images = data.get("images", {}).get("jpg", {})
    title = data.get("title_english") or data.get("title") or "İsimsiz"
    episodes = []
    page = 1
    while True:
        episode_page = _get(f"/anime/{external_id}/episodes", page=page)
        for ep in episode_page.get("data", []):
            episodes.append(
                {
                    "external_id": str(ep.get("mal_id", "")),
                    "episode_number": ep.get("mal_id"),
                    "name": ep.get("title") or f"Bölüm {ep.get('mal_id')}",
                    "overview": "",
                    "air_date": parse_date(ep.get("aired")),
                    "runtime_minutes": data.get("duration") and _duration_minutes(data.get("duration")),
                    "still_url": None,
                }
            )
        pagination = episode_page.get("pagination", {})
        if not pagination.get("has_next_page") or page >= 4:
            break
        page += 1

    episode_count = data.get("episodes") or len(episodes)
    if not episodes and episode_count:
        episodes = [
            {
                "external_id": str(number),
                "episode_number": number,
                "name": f"Bölüm {number}",
                "overview": "",
                "air_date": None,
                "runtime_minutes": _duration_minutes(data.get("duration")),
                "still_url": None,
            }
            for number in range(1, min(episode_count, 100) + 1)
        ]
    return {
        "source": "jikan",
        "external_id": str(data["mal_id"]),
        "media_type": "anime",
        "title": title,
        "original_title": data.get("title_japanese") or data.get("title"),
        "overview": data.get("synopsis") or "",
        "poster_url": images.get("large_image_url") or images.get("image_url"),
        "backdrop_url": data.get("trailer", {}).get("images", {}).get("maximum_image_url"),
        "release_date": parse_date(data.get("aired", {}).get("from")),
        "end_date": parse_date(data.get("aired", {}).get("to")),
        "runtime_minutes": None,
        "episode_runtime": _duration_minutes(data.get("duration")),
        "genres": [genre["name"] for genre in data.get("genres", [])],
        "external_status": data.get("status"),
        "vote_average": data.get("score"),
        "total_seasons": 1 if episode_count else 0,
        "total_episodes": episode_count or 0,
        "seasons": [
            {
                "season_number": 1,
                "name": "Sezon 1",
                "overview": "",
                "air_date": parse_date(data.get("aired", {}).get("from")),
                "poster_url": images.get("large_image_url") or images.get("image_url"),
                "episodes": episodes,
            }
        ]
        if episodes
        else [],
    }


def find_metadata(title, session=None):
    """TV Time'da eşleşmeyen anime başlıkları için hafif Jikan metadata eşleşmesi."""
    client = session or requests.Session()
    response = None
    for attempt in range(4):
        try:
            response = client.get(f"{BASE_URL}/anime", params={"q": title, "limit": 8, "sfw": "true"}, timeout=15)
            if response.status_code == 429:
                time.sleep(2 + attempt)
                continue
            response.raise_for_status()
            break
        except requests.RequestException as exc:
            if attempt == 3:
                raise JikanError("Jikan servisine şu anda ulaşılamıyor.") from exc
            time.sleep(1 + attempt)
    if response is None or not response.ok:
        return None

    wanted = _normalize_title(title)
    candidates = []
    for item in response.json().get("data", []):
        aliases = [item.get("title"), item.get("title_english"), item.get("title_japanese")]
        aliases.extend(item.get("title_synonyms") or [])
        score = max(
            (SequenceMatcher(None, wanted, _normalize_title(alias)).ratio() for alias in aliases if alias),
            default=0,
        )
        candidates.append((score, item))
    if not candidates:
        return None
    score, item = max(candidates, key=lambda value: value[0])
    if score < 0.58:
        return None
    images = item.get("images", {}).get("jpg", {})
    return {
        "jikan_id": str(item.get("mal_id") or ""),
        "title": title,
        "matched_title": item.get("title_english") or item.get("title"),
        "media_type": "anime",
        "overview": item.get("synopsis") or "",
        "poster_url": images.get("large_image_url") or images.get("image_url"),
        "release_date": parse_date(item.get("aired", {}).get("from")),
        "end_date": parse_date(item.get("aired", {}).get("to")),
        "episode_runtime": _duration_minutes(item.get("duration")),
        "genres": [genre["name"] for genre in item.get("genres", [])],
        "external_status": item.get("status"),
        "vote_average": item.get("score"),
        "episodes": [],
    }


def _duration_minutes(value):
    if not value:
        return None
    minutes = 0
    parts = value.lower().split()
    for index, part in enumerate(parts):
        if part.startswith("hr") and index:
            minutes += int(parts[index - 1]) * 60
        if part.startswith("min") and index:
            minutes += int(parts[index - 1])
    return minutes or None


def _normalize_title(value):
    normalized = unicodedata.normalize("NFKD", value or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", normalized).strip()
