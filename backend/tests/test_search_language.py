from unittest.mock import Mock, patch

import pytest
from watchtrack.services import tmdb


@pytest.mark.parametrize('query', ['Spirited Away', None])
def test_search_and_discovery_request_english_even_with_turkish_config(app, query):
    app.config.update(TMDB_API_KEY='test-only', TMDB_LANGUAGE='tr-TR')
    response = Mock()
    response.json.return_value = {'results': [{'id': 1, 'title': 'Spirited Away', 'original_title': '千と千尋の神隠し'}]}
    with patch.object(tmdb.requests, 'get', return_value=response) as get:
        results = tmdb.search(query, 'movie')
    assert get.call_args.kwargs['params']['language'] == 'en-US'
    assert results[0]['title'] == 'Spirited Away'


def test_original_title_is_fallback(app):
    with patch.object(tmdb, '_get', return_value={'results': [{'id': 1, 'original_name': 'Original'}]}):
        assert tmdb.search('Original', 'tv')[0]['title'] == 'Original'


def test_anime_prefers_english(app):
    with patch.object(tmdb, '_get', return_value={'results': [{'id': 1, 'name': 'English title', 'original_language': 'ja', 'genre_ids': [16]}]}):
        assert tmdb.search('title', 'anime')[0]['title'] == 'English title'


@pytest.mark.parametrize("query", [None, "Shin-chan"])
def test_untranslated_duplicate_is_hidden(app, query):
    anime = {"original_name": "クレヨンしんちゃん", "original_language": "ja", "genre_ids": [16]}
    results = [dict(anime, id=1, name="クレヨンしんちゃん"), dict(anime, id=2, name="Crayon Shin-chan")]
    with patch.object(tmdb, "_get", return_value={"results": results}) as get:
        assert [row["title"] for row in tmdb.search(query, "anime")] == ["Crayon Shin-chan"]
        get.assert_called_once()


def test_adding_anime_keeps_english_title_and_original_for_matching(app):
    data = {"id": 25707, "name": "Captain Tsubasa", "original_name": "キャプテン翼"}
    with patch.object(tmdb, "_get", return_value=data) as get:
        result = tmdb.details("25707", "tv")
    get.assert_called_once_with("/tv/25707", language="en-US")
    assert result["title"] == "Captain Tsubasa"
    assert result["original_title"] == "キャプテン翼"
