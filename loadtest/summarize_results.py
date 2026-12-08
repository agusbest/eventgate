#!/usr/bin/env python3
"""Fill the performance tables in loadtest/README.md from the Locust CSV files.

    python loadtest/summarize_results.py

Reads loadtest/results/rush_stats.csv and checkin_stats.csv (written by `locust --csv ...`) and rewrites
the block between the RESULTS markers in loadtest/README.md. Numbers are copied, never estimated.
"""
import csv
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
README = HERE / "README.md"
START, END = "<!-- RESULTS:START -->", "<!-- RESULTS:END -->"


def load(name):
    path = HERE / "results" / f"{name}_stats.csv"
    if not path.exists():
        return None
    with path.open(newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def f(row, key):
    try:
        return float(row.get(key) or 0)
    except ValueError:
        return 0.0


def table(rows):
    lines = [
        "| Endpoint | Requests | Failures | Req/s | p50 (ms) | p95 (ms) | p99 (ms) | Max (ms) |",
        "|---|---|---|---|---|---|---|---|",
    ]
    ordered = [r for r in rows if r.get("Name") != "Aggregated"] + [r for r in rows if r.get("Name") == "Aggregated"]
    for r in ordered:
        if f(r, "Request Count") == 0:
            continue
        if r.get("Name") == "Aggregated":
            name = "**All requests**"
        else:
            kind, label = r.get("Type", ""), r.get("Name", "")
            name = label if (not kind or label.startswith(kind)) else f"{kind} {label}"  # our names already start with the verb
        lines.append(
            f"| {name} | {int(f(r, 'Request Count'))} | {int(f(r, 'Failure Count'))} | {f(r, 'Requests/s'):.1f} "
            f"| {round(f(r, '50%'))} | {round(f(r, '95%'))} | {round(f(r, '99%'))} | {round(f(r, 'Max Response Time'))} |"
        )
    return "\n".join(lines)


def main():
    text = README.read_text(encoding="utf-8")
    if START not in text or END not in text:
        sys.exit(f"Markers {START} / {END} not found in {README}")

    parts = []
    for title, name in (("Ticket rush", "rush"), ("Check-in burst", "checkin")):
        rows = load(name)
        if rows is None:
            parts.append(f"**{title}**: no `results/{name}_stats.csv` found, run that scenario with `--csv loadtest/results/{name}`.")
        else:
            parts.append(f"**{title}** (from `results/{name}_stats.csv`)\n\n{table(rows)}")

    block = f"{START}\n\n" + "\n\n".join(parts) + f"\n\n{END}"
    head, rest = text.split(START, 1)
    _, tail = rest.split(END, 1)
    README.write_text(head + block + tail, encoding="utf-8")
    print("Updated", README)


if __name__ == "__main__":
    main()
