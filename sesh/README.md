# sesh.boping.li

Sesh, a daily 3D skateboarding game. Copied from ping's Claude artifact "Sesh" on 2027-01-02. No build step.

Everything is as it was in the artifact except:
- `board.js` and `schema.sql` are new: the scores, kept in life's Supabase project instead of the artifact's database
- `game.js`: `connect()` asks `BOARD` rather than `claude`, and two messages in `handIn()` no longer mention Claude, plus one for a refused name
- `index.html`: the head (description, icon, link preview) and the `board.js` tag

To bring over a newer version of the artifact, copy its files in and make those changes again.
three.js comes from cdnjs (`three.js`). Models are by Kenney (CC0).
