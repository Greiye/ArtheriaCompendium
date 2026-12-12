# Artheria Compendium

A reference site and a static JSON API for the world of Artheria, built from the
[Artheria lore repo](https://github.com/Greiye/Artheria-Lore-Repo-2027).

The lore repo is the canon and stays read-only. This project reads `ARTHERIA.md`,
the vault notes (Characters/, Creatures/, Materials/ and the other folders), the Tales of Olde
and the DM's folders, and writes everything it derives (JSON, HTML,
copied pictures) into `dist/` here. Nothing is ever written back to the lore.

## What it builds

- **The site**: an abbey library in walnut and parchment. A sealed entrance, page turns with sound, a 3D bookshelf of tales and session novels, and explorer mode for reading by night vision, candle, torch, lantern or magelight. Places, peoples, characters, groups, gods, creatures, artifacts,
  history and magic, plus every section of the lore book, a timeline, the
  narrators, and every "Sources disagree" note shown in the margin beside the
  text it argues about.
- **The API**: the same content as plain JSON files. No server, no key.

| Endpoint | What it gives you |
|---|---|
| `api/index.json` | Counts, categories, and the lore commit the build came from |
| `api/{category}.json` | A list: `places`, `peoples`, `characters`, `groups`, `gods`, `creatures`, `artifacts`, `history`, `concepts`, `materials`, `legends`. A folder's overview note (e.g. `Artifacts Main.md`) comes as `intro` |
| `api/{category}/{id}.json` | One entry: summary, disagreements, aliases, related entries, pictures, its lore-book section |
| `api/articles.json`, `api/articles/{id}.json` | Every section of `ARTHERIA.md`, rendered |
| `api/timeline.json` | History events in order, and the chronology |
| `api/disagreements.json` | Every "Sources disagree" note and the narrators it cites |
| `api/sources.json`, `api/sources/{id}.json` | The narrators and their leanings |
| `api/names.json` | Canonical spellings and their variants |
| `api/stories.json`, `api/stories/{id}.json` | The bookshelf: the Tales of Olde (`tales_of_olde: true`, with `year`), other session novels (with full text) and the long tales inside the lore book |
| `api/tables.json` | Every roll table in the lore (`title`, `die`, `rows` of `{roll, min, max, text}`), each with the entry it belongs to. Entries carry their own in `tables` |
| `api/lore.json` | Everything in one file, for games that import the whole world |

## Using the lore in a game

Entries describe the world, not game rules. Keep rules in the game that reads them:

```js
const goblin = await fetch('https://greiye.github.io/ArtheriaCompendium/api/creatures/goblins.json').then(r => r.json());

const monster = {
  name: goblin.name,
  flavor: goblin.summary,
  rumors: goblin.disagreements.map(d => d.text), // the narrators who disagree
  // stats come from your own system: Draw Steel, 5e, or your game's
};
```

## Running it

Needs Node 20 or later, and a checkout of the lore repo next to this one
(`../Artheria-Lore-Repo-2027`), or point `LORE_DIR` at it.

```sh
npm install
npm run dev        # build, then serve dist/ at http://localhost:4321
```

| Variable | Default | Use |
|---|---|---|
| `LORE_DIR` | `../Artheria-Lore-Repo-2027` | Where the lore checkout is |
| `LORE_REPO_URL` | `https://github.com/Greiye/Artheria-Lore-Repo-2027` | For "see this in ARTHERIA.md" links |
| `SITE_BASE` | empty | Absolute base for `url` fields in the JSON |

## Featuring a book on the shelf

List lore-repo `.md` files in [`shelf.json`](shelf.json) to put them on the bookshelf:

```json
{
  "books": [
    "Tales of Olde (Past Sessions)/2024/The-Caernes-March-Act-1.md",
    { "path": "Some Folder/My Story.md", "title": "My Story: A Subtitle", "kind": "story" }
  ]
}
```

Paths are as written in the lore repo. The title defaults to the file's first `#` heading (text after a `:` becomes the subtitle), and `kind` defaults to `session`. Remove a line to take a book off the shelf. Missing files are skipped with a warning. Files in the lore repo's `stories/` and `sessions/` folders are shelved automatically, as before. Rare books (like *Variegated*) are notes in the lore repo's `Rare Books/` folder; its overview note explains the format.

## Publishing

`.github/workflows/pages.yml` checks out both repos, builds, and deploys `dist/`
to GitHub Pages on every push to `main`, once a day, and on demand. Turn it on
once in **Settings → Pages → Source: GitHub Actions**.

## How the extraction works

`scripts/build.mjs` reads the lore book's structure; it doesn't guess with AI.

- **Entries** come from *At a Glance*: bold names, bulleted names, numbered history
  steps, and the continent and god tables. Sections with no named entries
  (like *The Patron* or *The Aether*) become one entry each.
- **Lore-book sections** come from every heading in Part I and Part II.
- An entry is linked to the section whose heading matches its name.
- **Disagreements** are the `> ⚖ Sources disagree` quotes. Each is tagged with the
  narrators it names, using the table in *How to read this book*.
- **Aliases** come from *Appendix: Names and their variants*.
- Pictures that exist in the lore repo are copied in. Ones that don't exist yet
  show as a small "not in the lore repo yet" note.

When the lore book keeps those conventions, new lore shows up without code changes.

## Where the lore comes from

| Lore repo | Becomes |
|---|---|
| `ARTHERIA.md` | Entries (from At a Glance), the lore book, timeline, narrators, disagreements |
| `Locations/`, `Peoples/`, `Characters/`, `Groups and Clans/`, `Divinity, Gods/`, `Creatures/`, `Artifacts/`, `Materials/`, `The World/` | One note per entry, shown under "From the notes". A note joins the entry of the same name, or makes a new one. `Locations/<place>/Characters/` notes become characters |
| `Stories and Lore/`, `Songs/` | Legends and songs |
| `Tales of Olde (Past Sessions)/` | The Tales of Olde, by year: in the sidebar, on `#/tales`, and on their own shelf under the rare books |
| `Rare Books/` | One note per rare book, shown face out on the top shelf: its properties, blurb, related links and visions |
| `Dungeon Master Tomes-DM/`, `Story-Magicians-Tomes-DM/`, `* Author.md` | Only the sealed DM's tomes |

The Compendium holds no lore of its own; everything it shows comes from the lore repo. Notes can steer it with Obsidian properties (YAML front matter):

- `aliases`: when a note's file name differs from its entry's name in `ARTHERIA.md` (`Peoples/The Elven.md` has `aliases: [Elves]`). Aliases also work as `[[link]]` targets.
- `type: overview`: the note introduces its folder's category instead of being an entry (as notes named `… Main` do).
- `status`: `idea` marks a note made from a dropped-in idea; its entry shows "An idea, not yet canon" and carries `"status": "idea"` in the API. `tags` are passed through too, `origin` (where an idea came from outside Artheria) and `created_by` (who made a character, when not Mike) are shown on its entry.
- Roll tables: a Markdown table whose first header is a die (`| d6 | Result |`), under a heading naming it. The site gives it a Roll button; the API gives it as data. The lore repo's `CLAUDE.md` ("Dropping in an idea") has the format.
- `symbol` (on a story or session note): a picture in the lore repo, as `"[[file.webp]]"`, shown on the book's cover and spine on the shelf and on its cover in the reader. Books without one bear the diamond of Artheria.
- `frontispiece` (on a story or session note): a picture shown on the page facing the title page, in place of the marbled endpaper.

