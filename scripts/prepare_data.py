"""Build the dashboard dataset from the original Satu Data Jakarta CSV."""

import csv
import json
import re
from datetime import date
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
STATIONS = {
    "DKI1": "Bundaran HI",
    "DKI2": "Kelapa Gading",
    "DKI3": "Jagakarsa",
    "DKI4": "Lubang Buaya",
    "DKI5": "Kebon Jeruk",
}


def main():
    observations = []
    keys = set()

    with (ROOT / "data/ispu_jakarta_2023.csv").open(encoding="utf-8-sig", newline="") as source:
        for row in csv.DictReader(source):
            station_match = re.match(r"DKI[1-5]\b", row["stasiun"].strip(), re.IGNORECASE)
            if station_match is None:
                raise ValueError(f"Kode stasiun tidak dikenal: {row['stasiun']}")

            station = station_match.group().upper()
            day = date.fromisoformat(row["tanggal"].strip()).isoformat()
            key = (day, station)
            if key in keys:
                raise ValueError(f"Pengamatan ganda: {key}")
            keys.add(key)

            index = row["max"].strip()
            category = row["kategori"].strip().upper() or "TIDAK ADA DATA"
            observations.append({
                "date": day,
                "station": station,
                "ispu": int(index) if index.isdecimal() else None,
                "category": category,
            })

    observations.sort(key=lambda row: (row["date"], row["station"]))
    data = {
        "stations": [{"id": key, "name": name} for key, name in STATIONS.items()],
        "observations": observations,
    }
    destination = ROOT / "data/ispu_jakarta_2023.json"
    destination.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(observations)} pengamatan disimpan di {destination.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
