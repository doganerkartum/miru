from unittest.mock import patch

from watchtrack.services import tmdb


def test_movie_preview(client):
    movie = {"overview": "Summary", "runtime": 112, "credits": {
        "crew": [{"job": "Director", "name": "Director A"}],
        "cast": [{"name": "Actor A", "character": "Hero"}],
    }}
    with patch.object(tmdb, "_get", return_value=movie) as get:
        result = client.get("/api/preview/movie/12").get_json()
        get.assert_called_once_with("/movie/12", language="en-US", append_to_response="credits")
    assert result["creators"] == ["Director A"]
    assert result["cast"][0]["role"] == "Hero"
    assert client.get("/api/preview/movie/12/seasons/1").status_code == 404


def test_anime_preview_loads_season_separately(client):
    with patch.object(tmdb, "_get", return_value={"seasons": [{"season_number": 2}]}) as get:
        assert client.get("/api/preview/anime/7").get_json()["seasons"] == [2]
        get.assert_called_once()
        get.return_value = {"episodes": [{"episode_number": 1, "name": "Pilot"}]}
        result = client.get("/api/preview/anime/7/seasons/2").get_json()
        get.assert_called_with("/tv/7/season/2", language="en-US")
        assert result["episodes"][0]["name"] == "Pilot"
