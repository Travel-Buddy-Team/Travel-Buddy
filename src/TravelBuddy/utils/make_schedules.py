"""
builds schedules.json which is the real scheduled departure/arrival pairs per route

run after data_fetch.py. output feeds schedule() in web/data.py
"""
import glob
import json
import os

import pandas as pd

from TravelBuddy.utils.paths import ARCS, BTS_GLOB, SCHEDULES

COLS = ["Origin", "Dest", "CRSDepTime", "CRSArrTime", "CRSElapsedTime"]

# scheduled depart has to appear this many times across the dataset to
# count as a real recurring flight
MIN_OCCURRENCES = 20

# most departs to keep per route. dropdowns get unusable past this
MAX_PER_ROUTE = 40

def hhmm(v):
 # BTS stores times as ints
    try:
        n = int(v)
    except (TypeError, ValueError):
        return None
    if not 0 <= n <= 2400:
        return None
    n %= 2400                      # BTS midnight = 2400
    h, m = divmod(n, 100)
    if m > 59:
        return None
    return f"{h:02d}:{m:02d}"


def main():
    files = sorted(glob.glob(BTS_GLOB))
    if not files:
        raise SystemExit(f"no BTS CSVs matched {BTS_GLOB}. run data_fetch.py first")

    frames = []
    for f in files:
        df = pd.read_csv(f, usecols=COLS, low_memory=False)
        frames.append(df)
        print(f"  {os.path.basename(f)[-24:]}: {len(df)} rows")
    df = pd.concat(frames, ignore_index=True)
    print(f"total {len(df)} rows across {len(files)} months")

    df["route"] = df.Origin + "-" + df.Dest

    # only routes we actually measure, no point carrying schedules for
    # routes that have no reliability data to pair them with
    measured = {a["route"] for a in json.loads(ARCS.read_text())}
    df = df[df.route.isin(measured)]
    print(f"{len(df)} rows on the {len(measured)} measured routes")

    df["dep"] = df.CRSDepTime.map(hhmm)
    df["arr"] = df.CRSArrTime.map(hhmm)
    before = len(df)
    df = df.dropna(subset=["dep", "arr", "CRSElapsedTime"])
    if before != len(df):
        print(f"dropped {before - len(df)} rows with unparseable scheduled times")

    out = {}
    for route, g in df.groupby("route"):
        pairs = (
            g.groupby(["dep", "arr"])
            .agg(n=("CRSElapsedTime", "size"), block=("CRSElapsedTime", "median"))
            .reset_index()
        )
        pairs = pairs[pairs.n >= MIN_OCCURRENCES]
        if pairs.empty:
            continue

        dominant = (
            pairs.sort_values("n", ascending=False)
            .groupby("dep", as_index=False)
            .first()
        )
        totals = (
            pairs.groupby("dep", as_index=False)["n"].sum().rename(columns={"n": "total"})
        )
        rows = dominant.drop(columns=["n"]).merge(totals, on="dep")

        # rank by how often the flight runs BEFORE shortening then sort by time
        rows = rows.nlargest(MAX_PER_ROUTE, "total").sort_values("dep")

        out[route] = [
            {
                "dep": r.dep,
                "arr": r.arr,
                "block": int(r.block),
                "flights": int(r.total),
            }
            for r in rows.itertuples()
        ]

    SCHEDULES.write_text(json.dumps(out))
    total = sum(len(v) for v in out.values())
    print(f"wrote {total} scheduled departures across {len(out)} routes -> {SCHEDULES}")

    missing = sorted(measured - set(out))
    if missing:
        print(f"NOTE {len(missing)} measured routes have no recurring schedule "
              f"(fewer than {MIN_OCCURRENCES} occurrences): {missing[:6]}")

if __name__ == "__main__":
    main()