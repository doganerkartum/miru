from threading import Barrier
from unittest.mock import patch

from watchtrack.services import catalog, tmdb


def test_random_categories_run_concurrently_and_cache_is_isolated(app):
    app.config['TMDB_API_KEY'] = 'test-only'
    barrier = Barrier(3)

    def search(query, kind, page):
        barrier.wait(timeout=3)
        return [{'title': kind}]

    with patch.object(tmdb, 'search', side_effect=search) as remote:
        results, warnings = catalog.search_catalog(None, 'all')
        assert not warnings
        results[0]['in_library'] = True
        cached, _ = catalog.search_catalog(None, 'all')
        assert 'in_library' not in cached[0]
        assert remote.call_count == 3


def test_failed_category_is_retried_without_losing_other_results(app):
    app.config['TMDB_API_KEY'] = 'test-only'

    def search(query, kind, page):
        if kind == 'anime':
            raise tmdb.TmdbError('Unavailable')
        return [{'title': kind}]

    with patch.object(tmdb, 'search', side_effect=search) as remote:
        results, warnings = catalog.search_catalog(None, 'all')
        assert len(results) == 2 and warnings == ['Unavailable']
        catalog.search_catalog(None, 'all')
        assert remote.call_count == 4
