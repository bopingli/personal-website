#!/usr/bin/env python3
"""Add an item to rated.boping.li, or change one. Needs Pillow (and pillow-heif for .heic photos).

  python3 tools/rate.py "Item name" --rating 4.5 --category "Board games" \\
      --photo ~/photo.jpg --alt "What the photo shows" --words "How I liked it."

For something not tried yet, pass --status "Yet to play" in place of --rating.
Running it again with the same name changes only the fields you pass.
--remove takes the item and its photo off. Commit and push rated/ to publish.
"""
import argparse, datetime, json, pathlib, re, unicodedata

ROOT = pathlib.Path(__file__).resolve().parent.parent / "rated"
FILE = ROOT / "items.json"


def slug(name):
    s = unicodedata.normalize("NFD", name).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"[^a-z0-9]+", "-", s.replace("'", "")).strip("-")
    if not s:
        raise SystemExit("That name has no letters or digits to make an address from; pass --id.")
    return s


def rating(text):
    n = round(float(text), 2)
    # above 5 is allowed on purpose: it gets its own starburst
    if not 0 <= n <= 10:
        raise argparse.ArgumentTypeError("is out of 5; only a joke score may go above it, up to 10")
    return int(n) if n == int(n) else n


def save_photo(src, item_id):
    from io import BytesIO
    from PIL import Image, ImageCms, ImageOps
    if src.lower().endswith((".heic", ".heif")):
        import pillow_heif
        pillow_heif.register_heif_opener()
    im = Image.open(pathlib.Path(src).expanduser())
    profile = im.info.get("icc_profile")
    im = ImageOps.exif_transpose(im)
    clear = im.mode in ("RGBA", "LA", "PA") or "transparency" in im.info
    if profile and im.mode in ("RGB", "RGBA"):
        im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(BytesIO(profile)), ImageCms.createProfile("sRGB"))
    im = im.convert("RGBA" if clear else "RGB")
    im.thumbnail((1400, 1400))
    # a fresh image, so location and other metadata never reach the public site
    out = Image.new(im.mode, im.size)
    out.paste(im)
    # the name changes with the picture, so browsers never show an old one
    name = f"{item_id}-{datetime.datetime.now():%y%m%d%H%M%S}.webp"
    out.save(ROOT / "photos" / name, "WEBP", quality=82, method=6)
    return {"photo": name, "w": out.width, "h": out.height}


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("name")
    p.add_argument("--id", help="the item's address; made from the name if left out")
    p.add_argument("--rename", help="a new name for an existing item")
    p.add_argument("--rating", type=rating)
    p.add_argument("--status", help="shown instead of a score until there is a rating")
    p.add_argument("--category")
    p.add_argument("--words", help="the description; a blank line starts a new paragraph")
    p.add_argument("--photo")
    p.add_argument("--alt")
    p.add_argument("--whole", action=argparse.BooleanOptionalAction, help="show all of the photo in its frame; use it for boxes and covers")
    p.add_argument("--tags", help="extra search words, separated by commas")
    p.add_argument("--date", type=lambda d: datetime.date.fromisoformat(d).isoformat(), help="YYYY-MM-DD, today if left out")
    p.add_argument("--remove", action="store_true")
    a = p.parse_args()

    items = json.loads(FILE.read_text("utf-8"))
    item_id = slug(a.id or a.name)
    item = next((i for i in items if i["id"] == item_id), None)
    old_photo = item and item.get("photo")

    if a.remove:
        if not item:
            raise SystemExit(f"No item called {item_id}")
        items.remove(item)
        done = "Removed"
    else:
        done = "Changed" if item else "Added"
        if not item:
            missing = [] if a.category else ["category"]
            if a.rating is None and not a.status:
                missing.append("rating")
            if a.words is None and a.rating is not None:
                missing.append("words")
            if missing:
                raise SystemExit("A new item needs: " + ", ".join("--" + m for m in missing))
            item = {"id": item_id, "name": a.name, "words": "", "date": datetime.date.today().isoformat()}
            items.append(item)
        # reuse the spelling of a category that is already there
        if a.category:
            a.category = next((i["category"] for i in items if i.get("category", "").lower() == a.category.lower()), a.category)
        for field in ("rating", "category", "words", "alt", "date"):
            if getattr(a, field) is not None:
                item[field] = getattr(a, field)
        if a.rating is not None:
            item.pop("status", None)
        elif a.status:
            item.pop("rating", None)
            item["status"] = a.status
        if a.rename:
            item["name"] = a.rename
        if a.tags is not None:
            item["tags"] = [t.strip() for t in a.tags.split(",") if t.strip()]
        if a.whole is not None:
            item["whole"] = a.whole
        if a.photo:
            item.update(save_photo(a.photo, item_id))

    FILE.write_text(json.dumps(items, indent=2, ensure_ascii=False) + "\n", "utf-8")
    if old_photo and (a.remove or a.photo):
        (ROOT / "photos" / old_photo).unlink(missing_ok=True)
    print(done, item_id, f"({len(items)} in the catalogue)")


if __name__ == "__main__":
    main()
