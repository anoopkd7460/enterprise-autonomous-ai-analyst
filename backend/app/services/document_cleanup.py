import argparse
import json

from app.auth.auth_db import AuthSessionLocal

from app.services.document_lifecycle import (
    retry_pending_document_cleanup,
)


def main() -> int:

    parser = argparse.ArgumentParser(
        description="Retry pending document storage cleanup."
    )

    parser.add_argument(
        "--limit",
        type=int,
        default=50,
        choices=range(1, 101),
        metavar="1-100",
    )

    args = parser.parse_args()

    with AuthSessionLocal() as session:

        result = retry_pending_document_cleanup(
            session,
            limit=args.limit,
        )

    print(
        json.dumps(
            result,
            indent=2,
        )
    )

    return (
        0
        if result["pending"] == 0
        else 1
    )


if __name__ == "__main__":

    raise SystemExit(main())