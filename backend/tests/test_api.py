from datetime import date, timedelta

from watchtrack.extensions import db
from watchtrack.models import Episode


def test_health_and_seeded_library(client):
    assert client.get("/api/health").get_json()["status"] == "ok"
    response = client.get("/api/library")
    assert response.status_code == 200
    data = response.get_json()
    assert data["total"] == 5
    assert {item["media_type"] for item in data["items"]} == {"movie", "tv", "anime"}
    current = client.get("/api/library?status=current").get_json()
    assert current["total"] == 2
    assert all(item["watch"]["status"] in {"watching", "rewatching"} for item in current["items"])
    first_page = client.get("/api/library?per_page=2&page=1").get_json()
    assert len(first_page["items"]) == 2
    assert first_page["total"] == 5
    assert first_page["page"] == 1
    assert first_page["has_more"] is True


def test_library_filters_before_pagination_and_random_pick(client):
    params = "genre=scifi&rating=8&sort=newest"
    first = client.get("/api/library?per_page=1&" + params).json
    assert first["total"] == 2 and first["has_more"]
    assert first["items"][0]["title"].startswith("Dune")
    pick = client.get("/api/library/random?year=2017&" + params).json
    assert pick["title"] == "Dark"
    assert client.get("/api/library?since=2024&" + params).json["total"] == 1


def test_library_is_alphabetical_across_pages(client):
    library = client.get("/api/library?per_page=60").get_json()["items"]
    titles = [item["title"] for item in library]
    assert titles == sorted(titles, key=str.casefold)

    first_page = client.get("/api/library?per_page=2&page=1").get_json()["items"]
    second_page = client.get("/api/library?per_page=2&page=2").get_json()["items"]
    paged_titles = [item["title"] for item in first_page + second_page]
    assert paged_titles == titles[:4]


def test_favorites_are_persistent_listed_first_and_filterable(client):
    items = client.get("/api/library?per_page=60").get_json()["items"]
    favorite_target = items[-1]

    response = client.patch(
        f"/api/library/{favorite_target['id']}",
        json={"is_favorite": True},
    )
    assert response.status_code == 200
    assert response.get_json()["watch"]["is_favorite"] is True

    reordered = client.get("/api/library?per_page=60").get_json()["items"]
    assert reordered[0]["id"] == favorite_target["id"]

    favorites = client.get("/api/library?favorite=true&per_page=60").get_json()
    assert favorites["total"] == 1
    assert favorites["items"][0]["id"] == favorite_target["id"]

    invalid = client.patch(
        f"/api/library/{favorite_target['id']}",
        json={"is_favorite": "yes"},
    )
    assert invalid.status_code == 400


def test_random_library_item_respects_filters_and_avoids_repeat(client):
    items = client.get("/api/library?per_page=60").get_json()["items"]
    first, second = items[:2]
    for item in (first, second):
        response = client.patch(f"/api/library/{item['id']}", json={"status": "watchlist"})
        assert response.status_code == 200

    picked = client.get(f"/api/library/random?status=watchlist&exclude_id={first['id']}")
    assert picked.status_code == 200
    picked_item = picked.get_json()
    assert picked_item["watch"]["status"] == "watchlist"
    assert picked_item["id"] != first["id"]

    filtered = client.get(f"/api/library/random?status=watchlist&type={first['media_type']}")
    assert filtered.status_code == 200
    assert filtered.get_json()["media_type"] == first["media_type"]

    exact = client.get(f"/api/library/random?status=watchlist&q={first['title']}&exclude_id={first['id']}")
    assert exact.status_code == 200
    assert exact.get_json()["id"] == first["id"]
    assert client.get("/api/library/random?status=watchlist&q=definitely-not-a-title").status_code == 404


def test_history_groups_before_pagination(client):
    raw = client.get("/api/history?type=anime&per_page=60").json
    grouped = client.get("/api/history?type=anime&grouped=1&per_page=1").json
    assert grouped["total"] == raw["total"]
    card, = grouped["items"]
    expected = [row["id"] for row in raw["items"] if row["media_id"] == card["media_id"]
                and row["watched_at"][:10] == card["watched_at"][:10]]
    assert [ep["id"] for ep in card["episodes"]] == expected
    assert grouped["has_more"] == (len(expected) < raw["total"])


def test_history_combines_movies_and_episodes_with_filters_and_pagination(client):
    history = client.get("/api/history?per_page=60").get_json()
    assert history["total"] == 11
    assert {item["kind"] for item in history["items"]} == {"movie", "episode"}
    watched_dates = [item["watched_at"][:10] for item in history["items"]]
    assert watched_dates == sorted(watched_dates, reverse=True)

    movies = client.get("/api/history?type=movie&per_page=60").get_json()
    assert movies["total"] == 2
    assert all(item["kind"] == "movie" for item in movies["items"])

    anime = client.get("/api/history?type=anime&per_page=2&page=1").get_json()
    assert anime["total"] == 5
    assert len(anime["items"]) == 2
    assert anime["has_more"] is True
    assert all(item["media_type"] == "anime" for item in anime["items"])

    selected_date = history["items"][0]["watched_at"][:10]
    selected_day = client.get(f"/api/history?date={selected_date}&per_page=60").get_json()
    assert selected_day["total"] >= 1
    assert selected_day["selected_date"] == selected_date
    assert all(item["watched_at"][:10] == selected_date for item in selected_day["items"])

    month = selected_date[:7]
    calendar = client.get(f"/api/history/calendar?month={month}").get_json()
    expected_counts = {}
    for item in history["items"]:
        day = item["watched_at"][:10]
        if day.startswith(month):
            expected_counts[day] = expected_counts.get(day, 0) + 1
    assert calendar["month"] == month
    assert calendar["total"] == sum(expected_counts.values())
    assert {item["date"]: item["count"] for item in calendar["days"]} == expected_counts

    anime_calendar = client.get(f"/api/history/calendar?month={month}&type=anime").get_json()
    anime_history = client.get("/api/history?type=anime&per_page=60").get_json()
    expected_anime_count = sum(
        item["watched_at"][:7] == month for item in anime_history["items"]
    )
    assert anime_calendar["total"] == expected_anime_count

    assert client.get("/api/history?type=invalid").status_code == 400
    assert client.get("/api/history?date=2026-99-99").status_code == 400
    assert client.get("/api/history/calendar?month=2026-99").status_code == 400
    assert client.get(f"/api/history/calendar?month={month}&type=invalid").status_code == 400


def test_episode_progress_rating_and_note(client):
    library = client.get("/api/library?type=tv").get_json()["items"]
    dark = next(item for item in library if item["title"] == "Dark")
    detail = client.get(f"/api/library/{dark['id']}").get_json()
    episode = detail["seasons"][0]["episodes"][4]
    response = client.patch(f"/api/episodes/{episode['id']}/progress", json={"watched": True, "rating": 9, "note": "Harika bölüm"})
    assert response.status_code == 200
    updated = response.get_json()
    updated_episode = updated["seasons"][0]["episodes"][4]
    assert updated_episode["progress"] == {"watched": True, "watched_at": updated_episode["progress"]["watched_at"], "rating": 9.0, "note": "Harika bölüm"}
    assert updated["watched_episodes"] == 5


def test_current_library_exposes_and_advances_next_episode(client):
    current = client.get("/api/library?status=current").get_json()["items"]
    dark = next(item for item in current if item["title"] == "Dark")
    assert dark["next_episode"]["season_number"] == 1
    assert dark["next_episode"]["episode_number"] == 5

    response = client.patch(
        f"/api/episodes/{dark['next_episode']['id']}/progress",
        json={"watched": True},
    )
    assert response.status_code == 200

    refreshed = client.get("/api/library?status=current").get_json()["items"]
    dark = next(item for item in refreshed if item["title"] == "Dark")
    assert dark["next_episode"]["episode_number"] == 6


def test_all_episodes_automatically_complete_and_unwatch_reopens(client):
    dark = next(item for item in client.get("/api/library?type=tv").get_json()["items"] if item["title"] == "Dark")
    completed = client.post(f"/api/library/{dark['id']}/episodes/bulk", json={"watched": True})
    assert completed.status_code == 200
    completed_data = completed.get_json()
    assert completed_data["watch"]["status"] == "completed"
    first_episode = completed_data["seasons"][0]["episodes"][0]
    reopened = client.patch(f"/api/episodes/{first_episode['id']}/progress", json={"watched": False})
    assert reopened.status_code == 200
    assert reopened.get_json()["watch"]["status"] == "watching"


def test_manual_completed_status_marks_every_episode_watched(client):
    dark = next(item for item in client.get("/api/library?type=tv").get_json()["items"] if item["title"] == "Dark")
    response = client.patch(f"/api/library/{dark['id']}", json={"status": "completed"})
    assert response.status_code == 200
    completed = response.get_json()
    assert completed["watch"]["status"] == "completed"
    assert completed["watched_episodes"] == completed["total_episodes"]
    assert all(
        episode["progress"]["watched"]
        for season in completed["seasons"]
        for episode in season["episodes"]
    )


def test_movie_log_and_status_validation(client):
    movie = client.get("/api/library?type=movie").get_json()["items"][0]
    response = client.patch(f"/api/library/{movie['id']}", json={"status": "completed", "rating": 8.5, "watched_at": "2026-01-12", "review": "Çok iyi."})
    assert response.status_code == 200
    assert response.get_json()["watch"]["rating"] == 8.5
    invalid = client.patch(f"/api/library/{movie['id']}", json={"rating": 11})
    assert invalid.status_code == 400


def test_local_search_without_tmdb_key(client):
    response = client.get("/api/search?q=Dune&type=movie")
    assert response.status_code == 200
    data = response.get_json()
    assert data["results"][0]["title"].startswith("Dune")
    assert data["results"][0]["in_library"] is True
    assert data["warnings"]


def test_upcoming_and_statistics(client, app):
    with app.app_context():
        episode = Episode.query.first()
        episode.air_date = date.today() + timedelta(days=4)
        db.session.commit()
    upcoming = client.get("/api/upcoming?days=30").get_json()
    assert upcoming["total"] >= 1
    stats = client.get("/api/stats").get_json()
    assert stats["total_episodes"] == 9
    assert stats["total_movies"] == 2
    assert stats["total_minutes"] > 0
    assert stats["top_genre"]
