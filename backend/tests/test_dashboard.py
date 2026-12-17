from datetime import date, datetime, timedelta, timezone

from sqlalchemy import event

from watchtrack.dashboard import build_dashboard
from watchtrack.extensions import db
from watchtrack.models import Episode, EpisodeProgress, Media, Season, User, WatchEntry


TODAY = date(2026, 9, 8)


def make_user(name='dashboard-tester'):
    user = User(username=name, display_name=name)
    db.session.add(user)
    db.session.flush()
    return user


def make_title(user, key, status='watching', kind='tv', runtime=24, rating=None, genres=None):
    media = Media(source='test', external_id=key, media_type=kind, title=key,
                  episode_runtime=runtime if kind != 'movie' else None,
                  runtime_minutes=runtime if kind == 'movie' else None,
                  genres=genres or [], total_episodes=0)
    db.session.add(media)
    db.session.flush()
    entry = WatchEntry(user_id=user.id, media_id=media.id, status=status, rating=rating)
    db.session.add(entry)
    db.session.flush()
    return media, entry


def add_episode(user, media, number, watched=False, when=None, air_date=None):
    season = Season.query.filter_by(media_id=media.id, season_number=1).first()
    if not season:
        season = Season(media_id=media.id, season_number=1, name='Season 1')
        db.session.add(season)
        db.session.flush()
    episode = Episode(season_id=season.id, episode_number=number, name=f'Episode {number}', air_date=air_date)
    db.session.add(episode)
    db.session.flush()
    if watched:
        db.session.add(EpisodeProgress(user_id=user.id, episode_id=episode.id, watched=True, watched_at=when))
    db.session.flush()
    return episode


def test_dashboard_endpoint_updates_after_episode_completion(client):
    response = client.get('/api/dashboard')
    assert response.status_code == 200
    data = response.get_json()
    assert data['stats']['library_size'] == 5
    assert len(data['activity']['days']) == 7
    item = next(item for item in data['current'] if item['next_episode'])
    response = client.patch(f"/api/episodes/{item['next_episode']['id']}/progress", json={'watched': True})
    assert response.status_code == 200
    updated = next(entry for entry in client.get('/api/dashboard').get_json()['current'] if entry['id'] == item['id'])
    assert updated['watched_episodes'] == item['watched_episodes'] + 1
    assert updated['next_episode']['id'] != item['next_episode']['id']
    assert client.patch(f"/api/library/{item['id']}", json={'status': 'completed'}).status_code == 200
    assert item['id'] not in [entry['id'] for entry in client.get('/api/dashboard').get_json()['current']]


def test_calendar_includes_completed_releases_and_merges_new_dates(app, monkeypatch):
    from watchtrack.services import releases
    user = make_user()
    title, _ = make_title(user, 'Returning show', status='completed')
    dropped, _ = make_title(user, 'Dropped show', status='dropped')
    today = date.today()
    add_episode(user, title, 1, watched=True, air_date=today)
    add_episode(user, dropped, 1, air_date=today)
    assert [row['title'] for row in build_dashboard(user.id, today)['upcoming']] == ['Returning show']
    app.config['TMDB_API_KEY'] = 'test'
    later = today + timedelta(days=12)
    monkeypatch.setattr(releases, '_cached_schedule', lambda *_: ('123', {
        (1, 1): (today.isoformat(), 'Premiere'), (1, 2): (later.isoformat(), 'Next'),
    }, False))
    items, _ = releases.release_calendar(user.id, today, later)
    assert [item['episode_name'] for item in items] == ['Premiere', 'Next']
    assert Episode.query.filter_by(name='Next').count() == 0


def test_empty_dashboard_is_complete_and_read_only(app):
    user = make_user()
    db.session.commit()
    result = build_dashboard(user.id, TODAY)
    assert result['current'] == result['watchlist'] == result['upcoming'] == []
    assert result['activity']['total'] == result['activity']['streak'] == 0
    assert len(result['activity']['days']) == 7
    assert result['stats']['average_rating'] is None
    assert result['stats']['total_hours'] == 0
    assert not db.session.new and not db.session.dirty


def test_last_watched_order_next_episode_and_future_dates(app):
    user = make_user()
    early, _ = make_title(user, 'Alphabetically first')
    recent, _ = make_title(user, 'Z most recently watched')
    add_episode(user, early, 1, True, datetime(2026, 9, 6, 12))
    add_episode(user, recent, 1, True, datetime(2026, 9, 8, 12))
    pending = add_episode(user, recent, 2, air_date=TODAY)
    future = add_episode(user, recent, 3, air_date=TODAY + timedelta(days=1))
    result = build_dashboard(user.id, TODAY)
    assert result['current'][0]['id'] == recent.id
    assert result['current'][0]['next_episode']['id'] == pending.id
    assert result['current'][0]['total_episodes'] == 3
    assert result['stats']['total_hours'] == .8
    db.session.add(EpisodeProgress(user_id=user.id, episode_id=pending.id, watched=True))
    db.session.flush()
    assert build_dashboard(user.id, TODAY)['current'][0]['next_episode'] is None
    assert future.episode_number in [item['episode_number'] for item in result['upcoming']]


def test_activity_days_streak_and_movie_dates(app):
    user = make_user()
    show, _ = make_title(user, 'Daily series')
    add_episode(user, show, 1, True, datetime(2026, 9, 7, 23, 59))
    add_episode(user, show, 2, True, datetime(2026, 9, 6, 23, 59))
    # Undated imported progress counts in totals, never as a fabricated day.
    add_episode(user, show, 3, True)
    _, movie = make_title(user, 'Film log', status='rewatching', kind='movie', runtime=90)
    movie.watched_at = TODAY
    db.session.flush()
    result = build_dashboard(user.id, TODAY)
    assert result['activity']['streak'] == 3
    assert [day['count'] for day in result['activity']['days']][-3:] == [1, 1, 1]
    assert result['activity']['total'] == 3
    assert result['stats']['total_episodes'] == 3
    movie.watched_at = None
    db.session.flush()
    assert build_dashboard(user.id, TODAY)['activity']['streak'] == 2
    assert build_dashboard(user.id, TODAY + timedelta(days=1))['activity']['streak'] == 0


def test_user_isolation_and_removed_titles(app):
    first, second = make_user('first'), make_user('second')
    media, entry = make_title(first, 'Shared title')
    episode = add_episode(first, media, 1, True, datetime(2026, 9, 8))
    db.session.add(WatchEntry(user_id=second.id, media_id=media.id, status='watching'))
    db.session.flush()
    result = build_dashboard(second.id, TODAY)
    assert result['stats']['total_episodes'] == result['activity']['total'] == 0
    assert result['current'][0]['next_episode']['id'] == episode.id
    db.session.delete(entry)
    db.session.flush()
    assert build_dashboard(first.id, TODAY)['stats']['total_episodes'] == 0


def test_watchlist_recommendations_are_explainable_and_filterable(app):
    user = make_user()
    make_title(user, 'Rated', status='completed', rating=9, genres=['Mystery'])
    matched, _ = make_title(user, 'Matched anime', status='watchlist', kind='anime', genres=['Mystery'])
    make_title(user, 'Long movie', status='watchlist', kind='movie', runtime=160)
    make_title(user, 'Unknown runtime', status='watchlist', runtime=None)
    result = build_dashboard(user.id, TODAY)['watchlist']
    assert result[0]['id'] == matched.id
    assert result[0]['match_genre'] == 'Mystery'
    assert result[0]['pick_runtime'] == 24
    assert len(result) == 3
    assert any(item['pick_runtime'] is None for item in result)
    assert any(item['pick_runtime'] == 160 for item in result)


def test_dashboard_query_count_does_not_grow_with_library(app):
    user = make_user()
    for index in range(30):
        media, _ = make_title(user, f'Title {index}')
        add_episode(user, media, 1)
    db.session.commit()
    user_id = user.id
    statements = []
    def record(_conn, _cursor, statement, _params, _context, _many):
        statements.append(statement)
    event.listen(db.engine, 'before_cursor_execute', record)
    try:
        result = build_dashboard(user_id, TODAY)
    finally:
        event.remove(db.engine, 'before_cursor_execute', record)
    assert len(result['current']) == 6
    assert len(statements) <= 7


def test_default_today_uses_utc(app, monkeypatch):
    import watchtrack.dashboard as dashboard
    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            assert tz == timezone.utc
            return datetime(2026, 9, 7, 23, 30, tzinfo=timezone.utc)
    monkeypatch.setattr(dashboard, 'datetime', Clock)
    user = make_user()
    assert build_dashboard(user.id)['activity']['today'] == '2026-09-07'
