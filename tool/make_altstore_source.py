"""Writes the AltStore source for one build of the iOS app.

AltStore checks the downloaded app against its source entry (bundle ID,
version, build number and privacy permissions), so everything it compares
is read from the built app rather than typed in by hand.

    python tool/make_altstore_source.py --ipa dist/App.ipa \
        --download-url https://github.com/.../App.ipa --notes "What changed" \
        --out dist/altstore-source.json
"""

import argparse
import datetime
import hashlib
import json
import os
import plistlib
import zipfile

TEMPLATE = os.path.join(os.path.dirname(__file__), "..", "altstore", "source.template.json")


def read_info_plist(ipa_path):
    with zipfile.ZipFile(ipa_path) as ipa:
        for name in ipa.namelist():
            parts = name.split("/")
            if len(parts) == 3 and parts[0] == "Payload" and parts[2] == "Info.plist":
                return plistlib.loads(ipa.read(name))
    raise SystemExit(f"No Payload/*.app/Info.plist in {ipa_path}")


def sha256(path):
    digest = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--ipa", required=True)
    parser.add_argument("--download-url", required=True)
    parser.add_argument("--notes", default="")
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    info = read_info_plist(args.ipa)
    with open(TEMPLATE, encoding="utf-8") as f:
        source = json.load(f)
    app = source["apps"][0]
    if app["bundleIdentifier"] != info["CFBundleIdentifier"]:
        raise SystemExit(
            f"Template bundle ID {app['bundleIdentifier']} does not match the app's "
            f"{info['CFBundleIdentifier']}"
        )

    app["versions"] = [
        {
            "version": info["CFBundleShortVersionString"],
            "buildVersion": str(info["CFBundleVersion"]),
            "date": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "localizedDescription": args.notes,
            "downloadURL": args.download_url,
            "size": os.path.getsize(args.ipa),
            "sha256": sha256(args.ipa),
            "minOSVersion": info.get("MinimumOSVersion", "15.1"),
        }
    ]
    # The build is unsigned, so it carries no entitlements of its own.
    app["appPermissions"] = {
        "entitlements": [],
        "privacy": {
            key: value
            for key, value in sorted(info.items())
            if key.startswith("NS") and key.endswith("UsageDescription")
        },
    }

    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(source, f, indent=2, ensure_ascii=False)
        f.write("\n")
    print(f"Wrote {args.out}: {app['name']} {app['versions'][0]['version']} "
          f"({app['versions'][0]['buildVersion']})")


if __name__ == "__main__":
    main()
