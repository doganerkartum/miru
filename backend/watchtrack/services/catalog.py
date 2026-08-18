from flask import current_app

from . import jikan, tmdb


def search_catalog(query, media_type=None, page=1):
    results = []
    warnings = []
    if media_type in (None, "all", "movie", "tv"):
        if current_app.config.get("TMDB_API_KEY"):
            try:
                tmdb_type = media_type if media_type in {"movie", "tv"} else None
                results.extend(tmdb.search(query, tmdb_type, page))
            except tmdb.TmdbError as exc:
                warnings.append(str(exc))
        else:
            warnings.append("TMDB anahtarı eklenmediği için film ve dizi sonuçları yerel katalogdan gösteriliyor.")
    if media_type in (None, "all", "anime"):
        try:
            results.extend(jikan.search(query, page))
        except jikan.JikanError as exc:
            warnings.append(str(exc))
    return results, warnings


def get_external_media(source, external_id, media_type):
    if source == "tmdb":
        return tmdb.details(external_id, media_type)
    if source == "jikan":
        return jikan.details(external_id)
    raise ValueError("Desteklenmeyen veri kaynağı.")

