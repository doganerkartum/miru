import html
import re
import time
import unicodedata
from difflib import SequenceMatcher

import requests

from ..utils import parse_date

API_URL = "https://graphql.anilist.co"
QUERY = """
query ($search: String!) {
  Page(page: 1, perPage: 8) {
    media(search: $search, type: ANIME, sort: SEARCH_MATCH) {
      id
      title { romaji english native }
      synonyms
      description(asHtml: false)
      coverImage { extraLarge large }
      startDate { year month day }
      endDate { year month day }
      duration
      genres
      status
      averageScore
      episodes
    }
  }
}
"""


class AniListError(RuntimeError):
    """AniList metadata eşleştirme hatası."""


def find_anime(title, session=None):
    client = session or requests.Session()
    search_title = (title or "").replace("×", "x").replace("’", "'")
    if " – " in search_title:
        search_title = search_title.split(" – ", 1)[0]
    response = None
    for attempt in range(4):
        try:
            response = client.post(API_URL, json={"query": QUERY, "variables": {"search": search_title}}, timeout=20)
            if response.status_code == 429:
                time.sleep(2 + attempt)
                continue
            response.raise_for_status()
            break
        except requests.RequestException as exc:
            if attempt == 3:
                raise AniListError("AniList servisine şu anda ulaşılamıyor.") from exc
            time.sleep(1 + attempt)
    if response is None or not response.ok:
        return None

    wanted = _normalize(title)
    candidates = []
    for item in response.json().get("data", {}).get("Page", {}).get("media", []):
        names = list((item.get("title") or {}).values()) + (item.get("synonyms") or [])
        score = max((SequenceMatcher(None, wanted, _normalize(name)).ratio() for name in names if name), default=0)
        candidates.append((score, item))
    if not candidates:
        return None
    score, item = max(candidates, key=lambda value: value[0])
    if score < 0.58:
        return None
    titles = item.get("title") or {}
    return {
        "anilist_id": str(item.get("id") or ""),
        "title": title,
        "matched_title": titles.get("english") or titles.get("romaji") or titles.get("native"),
        "media_type": "anime",
        "overview": html.unescape(re.sub(r"<[^>]+>", "", item.get("description") or "")).strip(),
        "poster_url": (item.get("coverImage") or {}).get("extraLarge") or (item.get("coverImage") or {}).get("large"),
        "release_date": _anilist_date(item.get("startDate")),
        "end_date": _anilist_date(item.get("endDate")),
        "episode_runtime": item.get("duration"),
        "genres": item.get("genres") or [],
        "external_status": (item.get("status") or "").replace("_", " ").title(),
        "vote_average": round(item["averageScore"] / 10, 1) if item.get("averageScore") else None,
        "episodes": [],
    }


def _anilist_date(value):
    value = value or {}
    if not value.get("year"):
        return None
    return parse_date(f"{value['year']:04d}-{value.get('month') or 1:02d}-{value.get('day') or 1:02d}")


def _normalize(value):
    normalized = unicodedata.normalize("NFKD", value or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", normalized).strip()
