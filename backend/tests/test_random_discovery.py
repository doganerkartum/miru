from unittest.mock import patch
from datetime import date, timedelta


def test_newest_and_after_date_limits(app, client):
    app.config['TMDB_API_KEY'] = 'test-only'
    today = date.today()
    yesterday = today - timedelta(days=1)
    dates = [yesterday.isoformat(), today.isoformat(), '2043-01-01', None]
    rows = [dict(id=i, name='Sample', first_air_date=d) for i, d in enumerate(dates, 1)]
    with patch('watchtrack.services.tmdb._get', return_value={'results': rows}) as get:
        url = '/api/search?type=tv&sort=newest'
        results = client.get(url + '&random=1').json['results']
        assert [x['release_date'] for x in results] == dates[1::-1]
        assert get.call_args.kwargs['first_air_date.lte'] == today.isoformat()
        assert get.call_args.kwargs['vote_count.gte'] == 50
        for mode in ('random=1', 'q=Sample'):
            results = client.get(f'{url}&{mode}&after={yesterday}').json['results']
            assert [x['release_date'] for x in results] == [today.isoformat()]
        assert get.call_args_list[1].kwargs['first_air_date.gte'] == today.isoformat()
        assert client.get(url + '&random=1&after=invalid').status_code == 400


def test_popularity_and_vote_count_are_distinct(app, client):
    app.config['TMDB_API_KEY'] = 'test-only'
    movies = [dict(id=1, title='Classic', popularity=4, vote_count=500),
              dict(id=2, title='Trending', popularity=20, vote_count=100)]
    with patch('watchtrack.services.tmdb._get', return_value={'results': movies}) as get:
        for sort, field, first in [('popular', 'popularity', 'Trending'), ('votes', 'vote_count', 'Classic')]:
            for mode in ('random=1', 'q=sample'):
                data = client.get(f'/api/search?type=movie&sort={sort}&{mode}').json
                assert data['results'][0]['title'] == first
                if mode == 'random=1':
                    assert get.call_args.kwargs['sort_by'] == field + '.desc'


def test_filtered_discovery_and_search(app, client):
    app.config['TMDB_API_KEY'] = 'test-only'
    anime = dict(original_language='ja', genre_ids=[16, 10759], first_air_date='2024-01-15', name='Sky')
    items = [dict(anime, id=1, vote_average=7), dict(anime, id=2, vote_average=8),
             dict(anime, id=3, vote_average=6), dict(anime, id=4, vote_average=9, genre_ids=[16])]
    filters = '&type=anime&genre=action&rating=7&year=2024&sort=rating'
    with patch('watchtrack.services.tmdb._get', return_value={'results': items}) as get:
        for mode in ('random=1', 'q=Sky'):
            data = client.get('/api/search?' + mode + filters).get_json()
            assert [i['external_id'] for i in data['results']] == ['2', '1']
        assert get.call_args_list[0].kwargs['with_genres'] == '16,10759'
        assert get.call_args_list[0].kwargs['first_air_date_year'] == '2024'
        client.get('/api/search?q=Sky&type=anime')
        assert get.call_count == 3
    assert client.get('/api/search?q=Sky&rating=bad').status_code == 400


def test_random_discovery_uses_random_page_and_marks_library(client):
    with patch('watchtrack.api.search_catalog', return_value=([{
        'source': 'tmdb', 'external_id': '999999', 'media_type': 'movie', 'title': 'Random movie',
    }], [])) as catalog:
        response = client.get('/api/search?random=1&type=movie')
    assert response.status_code == 200
    assert catalog.call_args.args[0:2] == (None, 'movie')
    assert 1 <= catalog.call_args.args[2] <= 20
    assert any(item['title'] == 'Random movie' and not item['in_library'] for item in response.json['results'])


def test_random_discovery_rejects_invalid_type(client):
    assert client.get('/api/search?random=1&type=invalid').status_code == 400


def test_anime_search_keeps_only_japanese_animation(app, client):
    from watchtrack.services import tmdb
    from watchtrack.services.catalog import get_external_media
    app.config['TMDB_API_KEY'] = 'test-only'
    shows = [{'id': 42, 'name': 'Example', 'original_language': 'ja', 'genre_ids': [16]},
             {'id': 43, 'name': 'Drama', 'original_language': 'ja', 'genre_ids': [18]}]
    with patch.object(tmdb, '_get', return_value={'results': shows}):
        data = client.get('/api/search?random=1&type=anime').get_json()
    assert not data['warnings'] and len(data['results']) == 1
    item = data['results'][0]
    assert item['media_type'] == 'anime' and item['source'] == 'tmdb'
    with patch.object(tmdb, 'details', return_value={'media_type': 'tv'}) as details:
        assert get_external_media('tmdb', item['external_id'], 'anime')['media_type'] == 'anime'
        details.assert_called_once_with('42', 'tv')


def test_tmdb_random_uses_discover_endpoint(app):
    from watchtrack.services import tmdb
    with patch.object(tmdb, '_get', return_value={'results': []}) as get:
        assert tmdb.search(None, 'tv', 3) == []
    assert get.call_args.args == ('/discover/tv',)
    assert get.call_args.kwargs['page'] == 3


def test_anime_random_has_no_search_query(app):
    from watchtrack.services import tmdb
    with patch.object(tmdb, '_get', return_value={'data': []}) as get:
        assert tmdb.search(None, 'anime', 4) == []
    assert 'query' not in get.call_args.kwargs
    assert get.call_args.kwargs['with_original_language'] == 'ja'
