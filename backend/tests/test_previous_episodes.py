from watchtrack.models import Media, Episode, EpisodeProgress
from watchtrack.extensions import db


def season_episodes():
    media = Media.query.filter_by(title='Dark').one()
    season = media.seasons[0]
    numbers = {episode.episode_number for episode in season.episodes}
    for number in range(1, 10):
        if number not in numbers:
            db.session.add(Episode(season=season, episode_number=number, name=f'Episode {number}'))
    db.session.commit()
    return sorted(season.episodes, key=lambda item: item.episode_number)


def test_marking_eighth_marks_previous_and_preserves_notes(client):
    episodes = season_episodes()
    first, eighth = episodes[0], episodes[7]
    client.patch(f'/api/episodes/{first.id}/progress', json={'watched': True, 'rating': 9, 'note': 'Keep this'})
    original_date = EpisodeProgress.query.filter_by(episode_id=first.id).one().watched_at
    for episode in episodes[1:8]:
        client.patch(f'/api/episodes/{episode.id}/progress', json={'watched': False})
    response = client.patch(f'/api/episodes/{eighth.id}/progress', json={'watched': True, 'include_previous': True})
    assert response.status_code == 200
    for episode in episodes[:8]:
        assert EpisodeProgress.query.filter_by(episode_id=episode.id).one().watched
    preserved = EpisodeProgress.query.filter_by(episode_id=first.id).one()
    assert (preserved.rating, preserved.note, preserved.watched_at) == (9, 'Keep this', original_date)
    client.patch(f'/api/episodes/{eighth.id}/progress', json={'watched': False, 'include_previous': False})
    assert not EpisodeProgress.query.filter_by(episode_id=eighth.id).one().watched
    assert EpisodeProgress.query.filter_by(episode_id=episodes[6].id).one().watched


def test_marking_later_season_fills_previous_seasons_only_for_this_title(client):
    first, second = Media.query.filter_by(title='Dark').one().seasons
    other = {ep.id for ep in Episode.query.all() if ep.season.media_id != first.media_id}
    other_watched = {row.episode_id for row in EpisodeProgress.query.filter_by(watched=True)} & other
    target = second.episodes[1]
    original = EpisodeProgress.query.filter_by(episode_id=first.episodes[0].id).one().watched_at
    response = client.patch(f'/api/episodes/{target.id}/progress',
                            json={'watched': True, 'include_previous': True})
    assert response.status_code == 200
    watched = {row.episode_id: row.watched_at for row in EpisodeProgress.query.filter_by(watched=True)}
    assert all(ep.id in watched for ep in first.episodes + second.episodes[:2])
    assert watched[first.episodes[0].id] == original
    assert second.episodes[2].id not in watched
    assert watched.keys() & other == other_watched


def test_regular_single_episode_updates_do_not_fill_gaps(client):
    episodes = season_episodes()
    client.patch(f'/api/episodes/{episodes[1].id}/progress', json={'watched': False})
    client.patch(f'/api/episodes/{episodes[7].id}/progress', json={'watched': True})
    assert not EpisodeProgress.query.filter_by(episode_id=episodes[1].id).one().watched
