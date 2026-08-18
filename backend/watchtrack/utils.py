from datetime import date, datetime


VALID_STATUSES = {"watching", "watchlist", "completed", "dropped", "rewatching"}
VALID_MEDIA_TYPES = {"movie", "tv", "anime"}


def parse_date(value):
    if not value:
        return None
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(str(value)[:10])
    except (TypeError, ValueError):
        return None


def iso(value):
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    return None


def clamp_rating(value):
    if value in (None, ""):
        return None
    rating = float(value)
    if not 1 <= rating <= 10:
        raise ValueError("Puan 1 ile 10 arasında olmalıdır.")
    return round(rating, 1)


def image_url(path, size="w500"):
    if not path:
        return None
    if str(path).startswith("http"):
        return path
    return f"https://image.tmdb.org/t/p/{size}{path}"

