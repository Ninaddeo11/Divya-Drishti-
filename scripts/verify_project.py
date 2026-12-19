import json, urllib.request

base = "http://127.0.0.1:8000/api/v1/"


def read(path):
    with urllib.request.urlopen(base + path, timeout=60) as r:
        return r.read()


stats = json.loads(read("health"))
assert stats["segments"] > 0
assert len(json.loads(read("risk-ranking/top10"))) == 10
for fmt in ["csv", "geojson", "pdf"]:
    assert len(read("reports/export/" + fmt)) > 100
print(stats)
