"""Build a lightweight crest URL index; no image downloads or API key required."""
import json
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import quote

SOURCES = [
    ("JoseArroyave/football-logos", "main", ".svg"),
    ("luukhopman/football-logos", "master", ".png"),
]

def build():
    entries = []
    for repo, branch, extension in SOURCES:
        url = f"https://api.github.com/repos/{repo}/git/trees/{branch}?recursive=1"
        with urlopen(Request(url, headers={"User-Agent": "PickLabs-personal"}), timeout=40) as response:
            data = json.load(response)
        if data.get("truncated"):
            raise RuntimeError(f"Incomplete tree: {repo}")
        for item in data["tree"]:
            path = item["path"]
            if item["type"] != "blob" or not path.startswith("logos/") or not path.lower().endswith(extension):
                continue
            parts = path.split("/")
            entries.append({"name": Path(path).stem, "region": "/".join(parts[1:-1]),
                            "source": repo, "url": f"https://raw.githubusercontent.com/{repo}/{branch}/{quote(path)}"})
    return entries

if __name__ == "__main__":
    target = Path(__file__).resolve().parents[2] / "public" / "soccer-crests.json"
    entries = build()
    target.write_text(json.dumps(entries, ensure_ascii=False), encoding="utf-8")
    print(f"Indexed {len(entries)} crest references in {target}")
