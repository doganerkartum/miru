import html
import re
import time
import unicodedata
from difflib import SequenceMatcher

import requests

from ..utils import parse_date

BASE_URL = "https://api.tvmaze.com"


def find_show(title, session=None, tvdb_id=None):
    """TVMaze'de güvenilir bir başlık eşleşmesi bulup bölüm verisiyle döndürür."""
    client = session or requests.Session()
    if tvdb_id:
        lookup = _request(client, "/lookup/shows", thetvdb=tvdb_id, allow_not_found=True)
        if lookup is not None:
            matched = lookup.json()
            detail = _request(client, f"/shows/{matched['id']}", embed="episodes").json()
            return normalize_show(detail, title)
    query_title = re.sub(r"\s*\((19|20)\d{2}\)\s*$", "", title or "").strip()
    response = _request(client, "/search/shows", q=query_title)
    candidates = response.json()
    if not candidates:
        return None

    wanted = _normalize_title(title)
    scored = []
    for candidate in candidates[:10]:
        show = candidate.get("show") or {}
        name = show.get("name") or ""
        aliases = [name]
        externals = show.get("externals") or {}
        aliases.extend(str(value) for value in externals.values() if value)
        score = max(SequenceMatcher(None, wanted, _normalize_title(alias)).ratio() for alias in aliases)
        if _normalize_title(name) == wanted:
            score = 1.0
        scored.append((score, show))
    score, best = max(scored, key=lambda item: item[0])
    if score < 0.72:
        return None

    detail = _request(client, f"/shows/{best['id']}", embed="episodes").json()
    return normalize_show(detail, title)


def normalize_show(data, imported_title):
    episodes = []
    for item in (data.get("_embedded") or {}).get("episodes", []):
        season_number = item.get("season")
        episode_number = item.get("number")
        if season_number is None or episode_number is None:
            continue
        image = item.get("image") or {}
        episodes.append(
            {
                "external_id": str(item.get("id") or ""),
                "season_number": int(season_number),
                "episode_number": int(episode_number),
                "name": item.get("name") or f"Bölüm {episode_number}",
                "overview": _strip_html(item.get("summary")),
                "air_date": parse_date(item.get("airdate")),
                "runtime_minutes": item.get("runtime"),
                "still_url": image.get("original") or image.get("medium"),
            }
        )
    image = data.get("image") or {}
    network = data.get("network") or data.get("webChannel") or {}
    country = network.get("country") or {}
    is_anime = data.get("type") == "Animation" and (
        data.get("language") == "Japanese" or country.get("code") == "JP"
    )
    return {
        "tvmaze_id": str(data.get("id") or ""),
        "title": imported_title,
        "matched_title": data.get("name"),
        "media_type": "anime" if is_anime else "tv",
        "overview": _strip_html(data.get("summary")),
        "poster_url": image.get("original") or image.get("medium"),
        "release_date": parse_date(data.get("premiered")),
        "end_date": parse_date(data.get("ended")),
        "episode_runtime": data.get("averageRuntime") or data.get("runtime"),
        "genres": data.get("genres") or [],
        "external_status": data.get("status"),
        "vote_average": (data.get("rating") or {}).get("average"),
        "episodes": episodes,
    }


def _request(session, path, allow_not_found=False, **params):
    for attempt in range(4):
        response = session.get(f"{BASE_URL}{path}", params=params, timeout=15)
        if allow_not_found and response.status_code == 404:
            return None
        if response.status_code != 429:
            response.raise_for_status()
            return response
        wait_seconds = int(response.headers.get("Retry-After", "10"))
        time.sleep(min(max(wait_seconds, 2), 15))
    response.raise_for_status()


def _normalize_title(value):
    value = unicodedata.normalize("NFKD", value or "").encode("ascii", "ignore").decode().lower()
    value = re.sub(r"\((19|20)\d{2}\)", "", value)
    return re.sub(r"[^a-z0-9]+", " ", value).strip()


def _strip_html(value):
    if not value:
        return ""
    return html.unescape(re.sub(r"<[^>]+>", "", value)).strip()
