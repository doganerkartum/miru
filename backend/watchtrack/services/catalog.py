from flask import current_app
from concurrent.futures import ThreadPoolExecutor
from collections import OrderedDict
from copy import deepcopy
from threading import Lock
from time import monotonic

from . import tmdb

_workers = ThreadPoolExecutor(max_workers=6, thread_name_prefix="catalog")
_cache_lock = Lock()


def _cached_search(app, query, media_type, page, filters):
    key = (query, media_type, page, filters)
    with _cache_lock:
        cache = app.extensions.setdefault("catalog_search_cache", OrderedDict())
        hit = cache.get(key)
        if hit and monotonic() - hit[0] < 300:
            cache.move_to_end(key)
            return deepcopy(hit[1])
    with app.app_context():
        results = tmdb.search(query, media_type, page, **dict(filters))
    with _cache_lock:
        cache[key] = (monotonic(), deepcopy(results))
        cache.move_to_end(key)
        while len(cache) > 128:
            cache.popitem(last=False)
    return results


def search_catalog(query, media_type=None, page=1, filters=()):
    results = []
    warnings = []
    jobs = []
    app = current_app._get_current_object()
    if not app.config.get("TMDB_API_KEY"):
        return [], ["TMDB_API_KEY yapılandırılmamış."]
    kind = None if media_type == "all" else media_type
    kinds = ("movie", "tv", "anime") if query is None and kind is None else (kind,)
    for kind in kinds:
        jobs.append(_workers.submit(_cached_search, app, query, kind, page, filters))
    for job in jobs:
        try:
            results.extend(job.result())
        except tmdb.TmdbError as exc:
            warnings.append(str(exc))
    return results, warnings


def get_external_media(source, external_id, media_type):
    if source == "tmdb":
        if media_type == "anime":
            details = tmdb.details(external_id, "tv")
            details["media_type"] = "anime"
            return details
        return tmdb.details(external_id, media_type)
    raise ValueError("Desteklenmeyen veri kaynağı.")

