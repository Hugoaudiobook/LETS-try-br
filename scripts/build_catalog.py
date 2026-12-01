#!/usr/bin/env python3
"""Build the Portuguese-BR dubbed anime catalogue.

AniList is the primary metadata source. Tenrai (MAL-compatible API) is used as
a fallback for MAL IDs AniList cannot match. Unresolved IDs are retained.
"""
import json
import pathlib
import re
import time
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
DUB = ROOT / "dubs/confidence/low/dubbed_portuguese.json"
OUT = ROOT / "site/data/anime.json"
ANILIST_API = "https://graphql.anilist.co"
TENRAI_API = "https://api.tenrai.org/v1"
ANILIST_QUERY = """query($ids:[Int]){Page(page:1,perPage:50){media(idMal_in:$ids,type:ANIME){id idMal title{romaji english native} synonyms startDate{year} seasonYear episodes nextAiringEpisode{episode} duration genres format status averageScore popularity coverImage{large} studios(isMain:true){nodes{name}}}}}"""


def post_anilist(ids):
    body = json.dumps({"query": ANILIST_QUERY, "variables": {"ids": ids}}).encode()
    req = urllib.request.Request(
        ANILIST_API, body,
        headers={"Content-Type": "application/json", "User-Agent": "LETS-try-br/1.1"},
    )
    with urllib.request.urlopen(req, timeout=30) as response:
        return json.load(response)


def fetch_tenrai(mal_id):
    """Fetch one MAL record; respect Tenrai's public 4 req/s limit."""
    url = f"{TENRAI_API}/anime/{mal_id}"
    req = urllib.request.Request(url, headers={"User-Agent": "LETS-try-br/1.1"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=25) as response:
                payload = json.load(response)
            data = payload.get("data", payload)
            return data if isinstance(data, dict) and data else None
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return None
            if error.code == 429 or 500 <= error.code < 600:
                retry_after = error.headers.get("Retry-After")
                try:
                    wait = min(30, max(2, float(retry_after))) if retry_after else 2 ** attempt
                except ValueError:
                    wait = 2 ** attempt
                print(f"Tenrai HTTP {error.code} for MAL {mal_id}; retrying in {wait}s")
                time.sleep(wait)
                continue
            print(f"Tenrai failed for MAL {mal_id}: HTTP {error.code}")
            return None
        except Exception as error:
            print(f"Tenrai failed for MAL {mal_id}: {error}")
            if attempt < 3:
                time.sleep(2 ** attempt)
    return None


def duration_minutes(value):
    if not value:
        return None
    text = str(value)
    hours = re.search(r"(\d+)\s*hr", text, re.I)
    minutes = re.search(r"(\d+)\s*min", text, re.I)
    total = (int(hours.group(1)) * 60 if hours else 0) + (int(minutes.group(1)) if minutes else 0)
    return total or None


def tenrai_record(mal_id, data):
    aired = data.get("aired") or {}
    start = aired.get("from") or ""
    year_match = re.match(r"(\d{4})", str(start))
    year = int(year_match.group(1)) if year_match else None
    if not year:
        season = data.get("season")
        season_year = data.get("year")
        year = season_year if isinstance(season_year, int) else None

    raw_type = data.get("type") or ""
    format_map = {
        "TV": "TV", "Movie": "MOVIE", "OVA": "OVA", "ONA": "ONA",
        "Special": "SPECIAL", "TV Special": "SPECIAL", "Music": "MUSIC",
    }
    raw_status = data.get("status") or ""
    status_map = {
        "Finished Airing": "FINISHED",
        "Currently Airing": "RELEASING",
        "Not yet aired": "NOT_YET_RELEASED",
    }
    genres = [g.get("name") for g in (data.get("genres") or []) if g.get("name")]
    images = data.get("images") or {}
    image_set = images.get("jpg") or images.get("webp") or {}
    score = data.get("score")
    members = data.get("members")
    episodes_aired = data.get("episodes_aired") or data.get("episodesAired") or data.get("episodes_aired_count")
    if not isinstance(episodes_aired, int):
        episodes_aired = None

    return {
        "malId": mal_id,
        "titleEnglish": data.get("title_english"),
        "titleRomaji": data.get("title") or data.get("title_japanese"),
        "titleNative": data.get("title_japanese"),
        "synonyms": data.get("title_synonyms") or [],
        "year": year,
        "episodes": data.get("episodes"),
        "episodesAired": episodes_aired,
        "duration": duration_minutes(data.get("duration")),
        "genres": genres,
        "primaryGenre": genres[0] if genres else None,
        "format": format_map.get(raw_type, raw_type.upper() or None),
        "status": status_map.get(raw_status, raw_status.upper().replace(" ", "_") or None),
        "averageScore": round(float(score) * 10) if score and float(score) > 0 else None,
        "popularity": members if isinstance(members, int) and members > 0 else None,
        "malRank": data.get("rank"),
        "cover": image_set.get("large_image_url") or image_set.get("image_url"),
        "studios": [s.get("name") for s in (data.get("studios") or []) if isinstance(s, dict) and s.get("name")],
        "themes": [t.get("name") for t in (data.get("themes") or []) if isinstance(t, dict) and t.get("name")],
        "metadataSource": "Tenrai/MAL",
    }


def main():
    ids = json.load(open(DUB, encoding="utf8"))["dubbed"]
    by = {}
    for offset in range(0, len(ids), 50):
        try:
            media = post_anilist(ids[offset:offset + 50])["data"]["Page"]["media"]
            for item in media:
                by[item["idMal"]] = item
        except Exception as error:
            print("AniList batch failed", offset, error)
        time.sleep(2.1)

    out = []
    fallback_count = 0
    unresolved = []
    for mal_id in ids:
        item = by.get(mal_id)
        if item:
            titles = item.get("title") or {}
            start_year = (item.get("startDate") or {}).get("year") or item.get("seasonYear")
            genres = item.get("genres") or []
            studios = [s.get("name") for s in ((item.get("studios") or {}).get("nodes") or []) if s.get("name")]
            episodes = item.get("episodes")
            duration = item.get("duration")
            english = titles.get("english")
            average_score = item.get("averageScore")
            # Enrich gaps in AniList with the MAL-compatible catalogue.
            needs_fallback = (
                not english or not start_year or episodes is None or duration is None
                or not genres or average_score is None or not studios
            )
            fallback = None
            if needs_fallback:
                time.sleep(0.26)
                fallback = fetch_tenrai(mal_id)
            if fallback:
                english = english or fallback.get("title_english")
                start = (fallback.get("aired") or {}).get("from") or ""
                year_match = re.match(r"(\\d{4})", str(start))
                fallback_year = int(year_match.group(1)) if year_match else fallback.get("year")
                start_year = start_year or (fallback_year if isinstance(fallback_year, int) else None)
                episodes = episodes if episodes is not None else fallback.get("episodes")
                duration = duration if duration is not None else duration_minutes(fallback.get("duration"))
                if not genres:
                    genres = [g.get("name") for g in (fallback.get("genres") or []) if g.get("name")]
                if not studios:
                    studios = [x.get("name") for x in (fallback.get("studios") or []) if isinstance(x, dict) and x.get("name")]
                if average_score is None and fallback.get("score"):
                    average_score = round(float(fallback["score"]) * 10)
            # Curated genre recovery where the source catalogue has a reliable
            # genre but AniList has no genre record.
            if mal_id == 3776 and not genres:
                genres = ["Comedy"]
            if mal_id == 37370 and not genres:
                genres = ["Music"]
            themes = [t.get("name") for t in (fallback.get("themes") or []) if isinstance(t, dict) and t.get("name")] if fallback else []
            if mal_id == 39478 and not themes:
                themes = ["Military", "Shounen", "Space"]
            out.append({
                "malId": mal_id,
                "anilistId": item["id"],
                "titleEnglish": english,
                "titleRomaji": titles.get("romaji"),
                "titleNative": titles.get("native"),
                "synonyms": item.get("synonyms") or [],
                "year": start_year,
                "episodes": episodes,
                "episodesAired": (
                    max(0, item["nextAiringEpisode"]["episode"] - 1)
                    if item.get("status") == "RELEASING" and item.get("nextAiringEpisode")
                    else None
                ),
                "duration": duration,
                "genres": genres,
                "primaryGenre": genres[0] if genres else None,
                "studios": studios,
                "themes": themes,
                "format": item.get("format"),
                "status": item.get("status"),
                "averageScore": average_score,
                "popularity": item.get("popularity"),
                "cover": (item.get("coverImage") or {}).get("large"),
                "metadataSource": "AniList + Tenrai/MAL" if fallback else "AniList",
            })
            continue

        # AniList did not recognise this MAL ID. Try the compatible MAL catalogue.
        time.sleep(0.26)
        fallback = fetch_tenrai(mal_id)
        if fallback:
            out.append(tenrai_record(mal_id, fallback))
            fallback_count += 1
        else:
            out.append({"malId": mal_id})
            unresolved.append(mal_id)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT, "w", encoding="utf8") as file:
        json.dump({
            "updated": int(time.time()),
            "source": "MyDubList Portuguese (BR) + AniList + Tenrai/MAL fallback",
            "anime": out,
        }, file, ensure_ascii=False, separators=(",", ":"))
    print(
        f"Wrote {len(out)} titles; AniList matched {len(by)}; "
        f"Tenrai recovered {fallback_count}; unresolved {len(unresolved)}"
    )
    if unresolved:
        print("Still unresolved MAL IDs:", ", ".join(map(str, unresolved)))


if __name__ == "__main__":
    main()
