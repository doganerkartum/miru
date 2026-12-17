from datetime import date
from unittest.mock import patch

from watchtrack.extensions import db
from watchtrack.models import Media, User, WatchEntry, Season, Episode, EpisodeProgress


def test_movie_arc_reuses_existing_season(client, app):
    user = User.query.first()
    series = Media(title='Black Clover', source='tmdb', external_id='73223', media_type='anime')
    arc = Media(title='Spade Kingdom Raid Arc', source='tmdb', external_id='1828693', media_type='movie')
    season = Season(media=series, season_number=2, name='Season 2')
    ep = Episode(season=season, episode_number=1, name='The Battle Begins')
    db.session.add_all([WatchEntry(user=user, media=series), WatchEntry(user=user, media=arc),
                        EpisodeProgress(episode=ep, user=user, watched=True, note='Keep')])
    db.session.commit()
    count = Episode.query.count()
    data = client.get(f'/api/library/{arc.id}').json
    assert data['linked_season']['media_id'] == series.id
    row = data['linked_season']['season']['episodes'][0]
    assert row['id'] == ep.id and row['progress']['note'] == 'Keep'
    assert Episode.query.count() == count


def test_sync_appends_without_replacing_user_data(client, app):
    user = User.query.first()
    media = Media(title='A: B', source='tvtime', external_id='test', media_type='anime',
                  release_date=date(2020, 1, 1), total_episodes=2)
    season = Season(media=media, season_number=1, name='Original season')
    episode = Episode(season=season, episode_number=1, name='Original episode')
    progress = EpisodeProgress(user=user, episode=episode, watched=True, note='Keep', rating=9)
    entry = WatchEntry(user=user, media=media, status='watching', rating=8, is_favorite=True)
    db.session.add_all([entry, progress])
    db.session.commit()
    url = f'/api/library/{media.id}/sync-episodes'
    with (patch('watchtrack.services.episode_sync.resolve_catalog') as resolve,
          patch('watchtrack.services.tmdb.details') as details):
        resolve.return_value = {'id': 42, 'first_air_date': '2020-03-01'}
        assert client.post(url).json['added'] == 0
        details.assert_not_called()
        resolve.return_value['first_air_date'] = '2020-01-01'
        details.return_value = {'seasons': [{'season_number': 1, 'episodes': [
            {'episode_number': 1, 'name': 'Different'}, {'episode_number': 2, 'name': 'New'},
        ]}]}
        assert client.post(url).json['added'] == 1
        assert client.post(url).json['added'] == 0
        details.assert_called_once()
    db.session.expire_all()
    assert [ep.name for ep in season.episodes] == ['Original episode', 'New']
    assert progress.watched and progress.rating == 9 and progress.note == 'Keep'
    assert entry.is_favorite and entry.rating == 8 and entry.status == 'watching'
