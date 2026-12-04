# FamilyTree
A family tree app that allows people to add themselves and their pictures.

## Run it

No build step or dependencies — just serve the folder:

```bash
python -m http.server 8642
```

Then open http://localhost:8642 (ES modules don't load from `file://`).

Data is stored in your browser (IndexedDB). Use **⋯ → Export backup** to save a `.json` copy.

The UI is available in English and Turkish (picked from the browser language; switch with **⋯ → 🌐**).
Turkish kinship terms follow the family side — amca/dayı, hala/teyze, babaanne/anneanne, yenge/enişte, ağabey/abla.

## How it works

| File | What it does |
| --- | --- |
| `js/model.js` | The family graph: people (with up to 2 `parentIds`) + `unions` (partnerships). Validation and the relationship calculator. |
| `js/layout.js` | Focus-centred "hourglass" layout: ancestors above, descendants below, siblings and partners beside. |
| `js/render.js` | Draws cards + connector lines, pan & zoom. |
| `js/panel.js` | Person detail panel. |
| `js/dialogs.js` | Add / edit / connect dialogs. |
| `js/db.js` | IndexedDB persistence. |

### Large trees
The whole tree is never drawn at once. The view centres on one person and shows N generations up and down
(adjustable in the top bar). ▲ / ▼ buttons on edge cards and the search box move the focus anywhere.

### Cousin marriages & other loops
Relationships are stored as a graph, so loops are valid data. In the view each person is drawn in full once;
if they're reached again (e.g. shared great-grandparents through a cousin marriage) they appear as a dashed
↺ card linked to the original. The relationship calculator follows every path, so it can say things like
"Emily is Noah's mother and 1st cousin once removed". Only true cycles (being your own ancestor) are rejected.
