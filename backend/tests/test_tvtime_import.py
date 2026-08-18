import csv
import io
import zipfile

from watchtrack.importers.tvtime import import_tvtime_archive
from watchtrack.models import EpisodeProgress, Media, WatchEntry


def _csv_bytes(rows, fieldnames):
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=fieldnames)
    writer.writeheader()
    writer.writerows(rows)
    return output.getvalue().encode("utf-8")


def test_tvtime_import_is_idempotent(app, tmp_path, monkeypatch):
    archive = tmp_path / "tvtime.zip"
    movie_fields = ["movie_name", "type", "release_date", "runtime", "created_at", "watch_count", "rewatch_count"]
    movie_rows = [
        {"movie_name": "Import Movie", "type": "follow", "release_date": "2024-01-02", "runtime": "7200", "created_at": "2025-01-01 10:00:00"},
        {"movie_name": "Import Movie", "type": "watch", "release_date": "2024-01-02", "runtime": "7200", "created_at": "2025-02-03 11:00:00", "watch_count": "1"},
    ]
    series_fields = ["key", "series_name", "s_id", "s_no", "ep_no", "ep_id", "is_followed", "is_for_later", "is_archived", "followed_at", "created_at", "runtime"]
    series_rows = [
        {"key": "user-series-a", "series_name": "Import Series", "s_id": "999", "is_followed": "true", "is_for_later": "false", "is_archived": "false", "followed_at": "2025-01-01 10:00:00", "runtime": "3600"},
        {"key": "watch-episode-a-1", "series_name": "Import Series", "s_id": "999", "s_no": "1", "ep_no": "1", "ep_id": "111", "created_at": "2025-01-02 10:00:00", "runtime": "3600"},
        {"key": "watch-episode-a-2", "series_name": "Import Series", "s_id": "999", "s_no": "1", "ep_no": "2", "ep_id": "112", "created_at": "2025-01-03 10:00:00", "runtime": "3600"},
    ]
    with zipfile.ZipFile(archive, "w") as target:
        target.writestr("tracking-prod-records.csv", _csv_bytes(movie_rows, movie_fields))
        target.writestr("tracking-prod-records-v2.csv", _csv_bytes(series_rows, series_fields))

    monkeypatch.setattr("watchtrack.importers.tvtime.find_show", lambda *_args, **_kwargs: None)
    monkeypatch.setattr("watchtrack.importers.tvtime.find_anime", lambda *_args, **_kwargs: None)
    with app.app_context():
        first = import_tvtime_archive(archive)
        second = import_tvtime_archive(archive)
        assert first["movies_created"] == 1
        assert first["series_created"] == 1
        assert second["movies_created"] == 0
        assert Media.query.filter_by(title="Import Movie").count() == 1
        assert Media.query.filter_by(title="Import Series").count() == 1
        movie = Media.query.filter_by(title="Import Movie").one()
        assert movie.runtime_minutes == 120
        assert WatchEntry.query.filter_by(media_id=movie.id).one().status == "completed"
        series = Media.query.filter_by(title="Import Series").one()
        assert WatchEntry.query.filter_by(media_id=series.id).one().status == "completed"
        assert EpisodeProgress.query.filter_by(watched=True).count() == 11
