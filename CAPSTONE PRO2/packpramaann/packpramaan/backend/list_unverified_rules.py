from rules import RULESET


def main():
    unverified = [rule for rule in RULESET["rules"] if not rule["verified"]]
    print(f"Unverified rules in ruleset {RULESET['version']}: {len(unverified)}")
    for rule in unverified:
        print(
            f"- {rule['id']}: {rule['title']}\n"
            f"  Source document: {rule['source_document']}\n"
            f"  Clause: pending official verification\n"
            f"  Effective from: pending official verification"
        )


if __name__ == "__main__":
    main()
