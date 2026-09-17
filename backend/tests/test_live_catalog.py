from concurrent.futures import ThreadPoolExecutor
from datetime import date
from unittest.mock import Mock

import pytest
import requests

from watchtrack.extensions import db
from watchtrack.models import Media, User, WatchEntry
from watchtrack.services import tmdb
from watchtrack.services.live_catalog import CatalogCache, match_title


@pytest.fixture()
def imported_movie(app, monkeypatch):
    app.config['TMDB_API_KEY'] = 'test-server-key-not-real'
    media = Media(source='tvtime', external_id='imported-300', media_type='movie',
                  title='300', release_date=date(2006, 12, 9), runtime_minutes=117, genres=[])
    db.session.add(media)
    db.session.flush()
    entry = WatchEntry(user_id=User.query.first().id, media_id=media.id, status='completed',
                       watched_at=date(2024, 2, 3), rating=9, review='Keep this note', is_favorite=True)
    db.session.add(entry)
    db.session.commit()
    search = Mock(return_value=[{'external_id': '1271', 'title': '300', 'original_title': '300',
                                 'media_type': 'movie', 'release_date': '2006-12-09'}])
    summary = Mock(return_value={'id': 1271, 'poster_path': '/poster.jpg', 'backdrop_path': '/backdrop.jpg',
                                'overview': 'Live description', 'original_title': '300',
                                'runtime': 118, 'genres': [{'name': 'Action'}], 'vote_average': 7.2})
    monkeypatch.setattr(tmdb, 'search', search)
    monkeypatch.setattr(tmdb, 'summary', summary)
    return media, entry, search, summary


def test_lists_emit_lazy_artwork_without_upstream_calls(client, imported_movie):
    media, _, search, summary = imported_movie
    response = client.get('/api/library?status=completed')
    item = next(item for item in response.json['items'] if item['id'] == media.id)
    assert item['poster_url'] == f'/api/library/{media.id}/artwork/poster'
    assert item['backdrop_url'] == f'/api/library/{media.id}/artwork/backdrop'
    search.assert_not_called()
    summary.assert_not_called()
    assert 'test-server-key-not-real' not in response.get_data(as_text=True)


def test_artwork_uses_tmdb_cdn_and_shares_ephemeral_cache(client, imported_movie):
    media, entry, search, summary = imported_movie
    poster = client.get(f'/api/library/{media.id}/artwork/poster')
    assert poster.status_code == 302
    assert poster.location == 'https://image.tmdb.org/t/p/w500/poster.jpg'
    backdrop = client.get(f'/api/library/{media.id}/artwork/backdrop')
    assert backdrop.location == 'https://image.tmdb.org/t/p/w1280/backdrop.jpg'
    assert 'private' in poster.headers['Cache-Control']
    search.assert_called_once_with('300', 'movie')
    summary.assert_called_once_with('1271', 'movie')
    db.session.expire_all()
    assert media.poster_url is None and media.backdrop_url is None
    assert media.source == 'tvtime' and media.external_id == 'imported-300'
    assert entry.status == 'completed' and entry.rating == 9 and entry.is_favorite
    assert entry.watched_at == date(2024, 2, 3) and entry.review == 'Keep this note'


def test_detail_uses_live_catalogue_without_overwriting_saved_data(client, imported_movie):
    media, _, _, _ = imported_movie
    response = client.get(f'/api/library/{media.id}')
    assert response.json['overview'] == 'Live description'
    assert response.json['runtime_minutes'] == 118
    assert response.json['genres'] == ['Action']
    assert response.json['watch']['rating'] == 9
    db.session.expire_all()
    assert media.overview is None and media.runtime_minutes == 117 and media.genres == []


def test_dashboard_history_and_random_picker_use_live_artwork(client, imported_movie):
    media, entry, _, _ = imported_movie
    item = next(item for item in client.get('/api/history').json['items'] if item['media_id'] == media.id)
    assert item['poster_url'].endswith(f'/{media.id}/artwork/poster')
    entry.status = 'watchlist'
    db.session.commit()
    picks = client.get('/api/dashboard').json['watchlist']
    assert next(item for item in picks if item['id'] == media.id)['poster_url'].endswith('/artwork/poster')
    assert client.get('/api/library/random?status=watchlist&q=300').json['poster_url'].endswith('/artwork/poster')


def test_known_tmdb_id_does_not_search_by_title(client, imported_movie):
    media, _, search, summary = imported_movie
    media.source, media.external_id = 'tmdb', '1271'
    db.session.commit()
    assert client.get(f'/api/library/{media.id}/artwork/poster').status_code == 302
    search.assert_not_called()
    summary.assert_called_once_with('1271', 'movie')


def test_ambiguous_or_wrong_year_match_is_not_guessed(client, imported_movie):
    media, _, search, summary = imported_movie
    candidate = search.return_value[0]
    search.return_value = [candidate, {**candidate, 'external_id': '999'}]
    assert client.get(f'/api/library/{media.id}/artwork/poster').status_code == 404
    assert client.get(f'/api/library/{media.id}/artwork/poster').status_code == 404
    search.assert_called_once()
    summary.assert_not_called()
    assert match_title(media, [{**candidate, 'release_date': '2020-01-01'}]) is None
    assert match_title(media, [{**candidate, 'media_type': 'tv'}]) is None


def test_missing_key_keeps_saved_urls_without_network(client, app, imported_movie):
    media, _, search, summary = imported_movie
    app.config['TMDB_API_KEY'] = ''
    media.poster_url = 'https://image.tmdb.org/t/p/w500/saved.jpg'
    db.session.commit()
    item = next(item for item in client.get('/api/library').json['items'] if item['id'] == media.id)
    assert item['poster_url'] == media.poster_url
    assert client.get(f'/api/library/{media.id}/artwork/poster').location == media.poster_url
    search.assert_not_called()
    summary.assert_not_called()


def test_festival_year_difference_requires_matching_runtime(client, app, imported_movie):
    media, _, search, summary = imported_movie
    search.return_value[0]['release_date'] = '2007-03-07'
    summary.return_value.update(release_date='2007-03-07', runtime=117)
    assert client.get(f'/api/library/{media.id}/artwork/poster').status_code == 302
    app.extensions['watchtrack_catalog'] = CatalogCache()
    summary.return_value['runtime'] = 160
    assert client.get(f'/api/library/{media.id}/artwork/poster').status_code == 404


def test_exact_year_is_preferred_and_adjacent_year_ambiguity_is_rejected(imported_movie):
    media, _, search, _ = imported_movie
    exact = search.return_value[0]
    nearby = {**exact, 'external_id': '999', 'release_date': '2007-01-01'}
    assert match_title(media, [nearby, exact]) == exact['external_id']
    assert match_title(media, [nearby, {**nearby, 'external_id': '998'}]) is None


def test_provider_failure_has_short_retry_and_safe_fallback(client, imported_movie):
    media, _, search, _ = imported_movie
    search.side_effect = tmdb.TmdbError('TMDB unavailable')
    media.poster_url = 'https://image.tmdb.org/t/p/w500/saved.jpg'
    db.session.commit()
    for _ in range(2):
        assert client.get(f'/api/library/{media.id}/artwork/poster').location == media.poster_url
    search.assert_called_once()


def test_artwork_does_not_serve_unowned_titles_or_arbitrary_redirects(client, imported_movie):
    media, entry, search, summary = imported_movie
    summary.return_value = {'poster_path': 'https://untrusted.example/image.jpg'}
    media.poster_url = 'https://untrusted.example/image.jpg'
    db.session.commit()
    assert client.get(f'/api/library/{media.id}/artwork/poster').status_code == 404
    assert client.get(f'/api/library/{media.id}/artwork/other').status_code == 404
    db.session.delete(entry)
    db.session.commit()
    assert client.get(f'/api/library/{media.id}/artwork/poster').status_code == 404
    assert client.get('/api/library/999999/artwork/poster').status_code == 404


def test_cache_expires_and_preserves_stale_success_during_failure(monkeypatch):
    from watchtrack.services import live_catalog
    now = [100.0]
    monkeypatch.setattr(live_catalog, 'monotonic', lambda: now[0])
    cache = CatalogCache()
    loader = Mock(return_value={'poster_path': '/old.jpg'})
    assert cache.get('a', loader)['poster_path'] == '/old.jpg'
    now[0] += 6 * 3600 + 1
    loader.side_effect = tmdb.TmdbError('unavailable')
    assert cache.get('a', loader)['poster_path'] == '/old.jpg'
    assert cache.get('a', loader)['poster_path'] == '/old.jpg'
    assert loader.call_count == 2
    now[0] += 31
    loader.side_effect = None
    loader.return_value = {'poster_path': '/new.jpg'}
    assert cache.get('a', loader)['poster_path'] == '/new.jpg'


def test_simultaneous_artwork_requests_share_one_lookup():
    cache = CatalogCache()
    loader = Mock(return_value={'poster_path': '/poster.jpg'})
    with ThreadPoolExecutor(max_workers=8) as executor:
        results = list(executor.map(lambda _: cache.get('same-title', loader), range(16)))
    assert all(result == loader.return_value for result in results)
    loader.assert_called_once()


def test_tmdb_failure_does_not_expose_credential_in_traceback(app, monkeypatch):
    import traceback
    app.config['TMDB_API_KEY'] = 'test-server-key-not-real'
    monkeypatch.setattr(tmdb.requests, 'get', Mock(side_effect=requests.RequestException('https://example.test?api_key=test-server-key-not-real')))
    with pytest.raises(tmdb.TmdbError) as error:
        tmdb._get('/movie/1271')
    assert 'test-server-key-not-real' not in ''.join(traceback.format_exception(error.value))
