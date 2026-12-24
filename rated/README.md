# rated.boping.li

A searchable catalogue of things Boping has rated out of 5. Static, no build, read-only for visitors.
Push to `main` deploys it (its own Vercel project, with Root Directory `rated`).

Add, change or remove an item with `tools/rate.py` from the repository root, then commit and push:

    python3 tools/rate.py "Item name" --rating 4.5 --category "Board games" \
        --photo photo.jpg --alt "What the photo shows" --words "How I liked it."

Every photo gets the same square frame. A photo fills it; for a box or cover, add `--whole` so none of it is cut off.
For something not tried yet, use `--status "Yet to play"` in place of `--rating`.
It shrinks the photo, strips its metadata and writes the entry to `items.json`.
Categories, their buttons and the counts come from the items. Each item can be linked to as `/#item-id`.
