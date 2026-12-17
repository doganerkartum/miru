"""Live catalogue reads: no image downloads and no database writes.

Personal watch records retain their stable local IDs. Imported movie/TV titles
are matched conservatively; ambiguous remakes are never guessed.
"""
from collections import OrderedDict
from threading import BoundedSemaphore, Lock
from time import monotonic
import unicodedata
from urllib.parse import urlsplit

from flask import current_app

from . import tmdb
from ..utils import image_url


def normalized_title(value):
    return ''.join(char for char in unicodedata.normalize('NFKD', value or '').casefold()
                   if char.isalnum())


def match_title(media, candidates):
    names = {normalized_title(media.title), normalized_title(media.original_title)} - {''}
    reversed_names = {
        normalized_title(' '.join(reversed(name.split(':'))))
        for name in (media.title, media.original_title) if name and name.count(':') == 1
    }
    year = str(media.release_date.year) if media.release_date else None
    matches, adjacent = {}, {}
    for item in candidates:
        if item.get('media_type') != media.media_type:
            continue
        candidate_names = {normalized_title(item.get('title')), normalized_title(item.get('original_title'))} - {''}
        swapped = (media.release_date and item.get('release_date') == media.release_date.isoformat()
                   and reversed_names.intersection(candidate_names))
        if not names.intersection(candidate_names) and not swapped:
            continue
        external_id = str(item.get('external_id', ''))
        if not external_id.isdigit():
            continue
        candidate_year = str(item.get('release_date') or '')[:4]
        if not year or candidate_year == year:
            matches[external_id] = item
        elif (media.media_type == 'movie' and media.runtime_minutes and candidate_year.isdigit()
              and abs(int(candidate_year) - int(year)) == 1):
            adjacent[external_id] = item
    if matches:
        return next(iter(matches)) if len(matches) == 1 else None
    # Festival and theatrical release years can differ; runtime is checked below.
    return next(iter(adjacent)) if len(adjacent) == 1 else None


class CatalogCache:
    def __init__(self):
        self.items = OrderedDict()
        self.lock = Lock()
        self.stripes = [Lock() for _ in range(32)]
        self.requests = BoundedSemaphore(4)

    def get(self, key, loader):
        # Collapse simultaneous poster/backdrop/detail requests for one title.
        with self.stripes[hash(key) % len(self.stripes)]:
            with self.lock:
                entry = self.items.get(key)
                if entry and entry[0] > monotonic():
                    self.items.move_to_end(key)
                    return entry[1]
            if not self.requests.acquire(timeout=15):
                return entry[1] if entry else None
            try:
                value = loader()
                ttl = 6 * 3600 if value else 10 * 60
            except tmdb.TmdbError:
                value = entry[1] if entry else None
                ttl = 30
            finally:
                self.requests.release()
            with self.lock:
                self.items[key] = (monotonic() + ttl, value)
                self.items.move_to_end(key)
                while len(self.items) > 1024:
                    self.items.popitem(last=False)
            return value


def init_live_catalog(app):
    app.extensions['watchtrack_catalog'] = CatalogCache()


def resolve_catalog(media):
    if media.media_type not in {'movie', 'tv', 'anime'} or not current_app.config.get('TMDB_API_KEY'):
        return None

    def load():
        external_id = media.external_id if media.source == 'tmdb' else None
        if external_id is None:
            candidates = tmdb.search(media.title, media.media_type)
            external_id = match_title(media, candidates)
            if external_id is None and media.original_title and media.original_title != media.title:
                external_id = match_title(media, tmdb.search(media.original_title, media.media_type))
        kind = 'tv' if media.media_type == 'anime' else media.media_type
        data = tmdb.summary(external_id, kind) if external_id else None
        if data and media.source != 'tmdb' and media.media_type == 'movie' and media.release_date:
            remote_year = str(data.get('release_date') or '')[:4]
            if remote_year and remote_year != str(media.release_date.year):
                runtime = data.get('runtime')
                if (not remote_year.isdigit() or abs(int(remote_year) - media.release_date.year) != 1
                        or not runtime or not media.runtime_minutes or abs(runtime - media.runtime_minutes) > 3):
                    return None
        return data

    key = (media.source, media.external_id, media.media_type, media.title,
           media.original_title, str(media.release_date), current_app.config.get('TMDB_LANGUAGE'))
    return current_app.extensions['watchtrack_catalog'].get(key, load)


def episode_stills(media, number):
    external_id = (resolve_catalog(media) or {}).get('id')
    if not external_id:
        return {}

    def load():
        episodes = tmdb.preview(external_id, 'tv', number, 'en')['episodes']
        return {ep['number']: ep['image'] for ep in episodes if ep['image']}

    cache = current_app.extensions['watchtrack_catalog']
    return cache.get(('stills', external_id, number), load) or {}


def artwork_location(media, kind):
    data = resolve_catalog(media)
    if data:
        path = data.get(f'{kind}_path')
        if kind == 'backdrop' and not path:
            path = data.get('poster_path')
        if path and str(path).startswith('/') and not str(path).startswith('//'):
            return image_url(path, 'w1280' if kind == 'backdrop' else 'w500')
    # Keep previously available provider images during a temporary TMDB outage.
    fallback = media.poster_url if kind == 'poster' else media.backdrop_url or media.poster_url
    parsed = urlsplit(fallback or '')
    if parsed.scheme == 'https' and parsed.hostname in {
        'image.tmdb.org', 'static.tvmaze.com', 'cdn.myanimelist.net', 's4.anilist.co',
    }:
        return fallback
    return None


def decorate_artwork(payload):
    """Emit lazy image endpoints, without upstream calls on library-list reads."""
    if not current_app.config.get('TMDB_API_KEY'):
        return payload
    if isinstance(payload, list):
        for value in payload:
            decorate_artwork(value)
    elif isinstance(payload, dict):
        media_id = payload.get('media_id', payload.get('id'))
        if payload.get('media_type') in {'movie', 'tv', 'anime'} and isinstance(media_id, int):
            for field, kind in [('poster_url', 'poster'), ('backdrop_url', 'backdrop')]:
                if field in payload:
                    payload[field] = f'/api/library/{media_id}/artwork/{kind}'
        for value in payload.values():
            if isinstance(value, (list, dict)):
                decorate_artwork(value)
    return payload


def overlay_details(payload, media):
    data = resolve_catalog(media)
    if not data:
        return payload
    # Never replace seasons, episode IDs, watch state, title identity, or ratings.
    for target, source in [('overview', 'overview'), ('original_title', 'original_title' if media.media_type == 'movie' else 'original_name'),
                           ('external_status', 'status'), ('vote_average', 'vote_average')]:
        if data.get(source) is not None:
            payload[target] = data[source]
    if data.get('genres'):
        payload['genres'] = [genre['name'] for genre in data['genres'] if genre.get('name')]
    if media.media_type == 'movie' and data.get('runtime'):
        payload['runtime_minutes'] = data['runtime']
    return payload
