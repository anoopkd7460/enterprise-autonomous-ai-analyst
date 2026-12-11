"""SQL query validation and resource authorization."""

import re
from collections.abc import Collection

import sqlglot
from sqlglot import exp
from sqlglot.errors import ErrorLevel, SqlglotError
from sqlglot.optimizer.scope import Scope, traverse_scope


class SQLPolicyError(PermissionError):
    """SQL query violates an authorization rule."""


TABLE_PATTERN = re.compile(
    r"^[a-z_][a-z0-9_]*$"
)

ALLOWED_FUNCTIONS = frozenset({
    "SUM",
    "AVG",
    "COUNT",
    "MIN",
    "MAX",
    "ROUND",
    "ABS",
    "CEIL",
    "CEILING",
    "FLOOR",
    "COALESCE",
    "NULLIF",
    "LOWER",
    "UPPER",
    "LENGTH",
    "TRIM",
    "SUBSTRING",
    "CONCAT",
    "CAST",
    "EXTRACT",
    "DATE_TRUNC",
    "TIMESTAMP_TRUNC",
    "DATE_PART",
    "CURRENT_DATE",
    "CURRENT_TIMESTAMP",
    "ROW_NUMBER",
    "RANK",
    "DENSE_RANK",
    "LAG",
    "LEAD",
    "FIRST_VALUE",
    "LAST_VALUE",
    "STDDEV",
    "STDDEV_POP",
    "STDDEV_SAMP",
    "VARIANCE",
    "VAR_POP",
    "VAR_SAMP",
    "CASE",
    "IF",
})


def _identifier_name(identifier: exp.Expression) -> str:
    """Resolve a supported PostgreSQL identifier."""

    if not isinstance(identifier, exp.Identifier):
        raise SQLPolicyError(
            "Unsupported SQL identifier"
        )

    name = identifier.name

    if not identifier.args.get("quoted"):
        name = name.lower()

    if not TABLE_PATTERN.fullmatch(name):
        raise SQLPolicyError(
            "Unsupported table or schema identifier"
        )

    return name


def _validate_functions(tree: exp.Expression) -> None:
    """Reject functions outside the analytical allowlist."""

    for function in tree.find_all(exp.Func):
        if isinstance(function.parent, exp.Dot):
            raise SQLPolicyError(
                "Schema-qualified functions are not permitted"
            )

        if isinstance(function, exp.Anonymous):
            name = function.name.upper()
        else:
            name = function.sql_name().upper()

        if name not in ALLOWED_FUNCTIONS:
            raise SQLPolicyError(
                "Unsupported SQL function"
            )


def validate_sql_query(
    query: str,
    allowed_tables: Collection[str],
    *,
    dialect: str = "postgres",
    namespace: str = "public",
) -> set[str]:
    """Validate one analytical query in its server-selected dialect."""

    if not isinstance(query, str) or not query.strip():
        raise SQLPolicyError("Empty SQL query")

    if len(query) > 20000:
        raise SQLPolicyError("SQL query is too large")

    if not allowed_tables:
        raise SQLPolicyError(
            "No authorized SQL tables"
        )

    if dialect not in {"postgres", "mysql"} or not TABLE_PATTERN.fullmatch(namespace):
        raise SQLPolicyError("Unsupported dialect or namespace")
    # Reject executable comments and session state before parsing MySQL.
    if dialect == "mysql" and (
        re.search(r"[/][*]|[#@;\\]|--|:=|\b(into|outfile|dumpfile|procedure|lock|handler|sql_calc_found_rows)\b", query.rstrip().removesuffix(";"), re.I)
        or any(any(c.isupper() for c in name) for name in allowed_tables)
    ):
        raise SQLPolicyError("Unsupported MySQL expression")

    allowed = {
        name.strip().lower()
        for name in allowed_tables
        if isinstance(name, str) and name.strip()
    }

    try:
        statements = sqlglot.parse(
            query,
            read=dialect,
            error_level=ErrorLevel.RAISE,
        )
    except (SqlglotError, ValueError) as exc:
        raise SQLPolicyError(
            "Invalid SQL statement"
        ) from exc

    if len(statements) != 1 or statements[0] is None:
        raise SQLPolicyError(
            "Exactly one SQL statement is allowed"
        )

    tree = statements[0]

    if not isinstance(
        tree,
        (exp.Select, exp.Union, exp.Intersect, exp.Except),
    ):
        raise SQLPolicyError(
            "Only read-only SELECT queries are allowed"
        )

    forbidden = (
        exp.Insert,
        exp.Update,
        exp.Delete,
        exp.Create,
        exp.Drop,
        exp.Alter,
        exp.Command,
        exp.Into,
    )

    if any(
        isinstance(node, forbidden)
        for node in tree.walk()
    ):
        raise SQLPolicyError(
            "Data modification is not permitted"
        )

    for select in tree.find_all(exp.Select):
        if not select.expressions:
            raise SQLPolicyError(
                "SELECT expressions are required"
            )

        if select.args.get("into") or select.args.get("locks"):
            raise SQLPolicyError(
                "SELECT INTO and row locking are not permitted"
            )

    for with_clause in tree.find_all(exp.With):
        if with_clause.args.get("recursive"):
            raise SQLPolicyError(
                "Recursive CTEs are not permitted"
            )

    _validate_functions(tree)

    referenced = set()
    resolved_tables = set()

    try:
        scopes = traverse_scope(tree)

        if not scopes:
            raise SQLPolicyError(
                "Unable to resolve SQL query scope"
            )

        for scope in scopes:
            for _, (node, source) in (
                scope.selected_sources.items()
            ):
                if isinstance(source, Scope):
                    if isinstance(node, exp.Table):
                        if node.db or node.catalog:
                            raise SQLPolicyError(
                                "Invalid qualified CTE reference"
                            )

                        _identifier_name(node.this)
                        resolved_tables.add(id(node))

                    continue

                if not isinstance(source, exp.Table):
                    raise SQLPolicyError(
                        "Unsupported SQL data source"
                    )

                if source.catalog:
                    raise SQLPolicyError(
                        "Cross-database references are not permitted"
                    )

                table_name = _identifier_name(source.this)

                schema_node = source.args.get("db")

                schema = (
                    _identifier_name(schema_node)
                    if schema_node is not None
                    else namespace
                )

                if dialect == "mysql" and (
                    schema != namespace or source.name != table_name
                    or (source.db and source.db != namespace)
                ):
                    raise SQLPolicyError("Invalid MySQL table reference")

                identifier = f"{schema}.{table_name}"

                if identifier not in allowed:
                    raise SQLPolicyError(
                        "SQL table access denied"
                    )

                referenced.add(identifier)
                resolved_tables.add(id(source))

                if isinstance(node, exp.Table):
                    resolved_tables.add(id(node))

    except (SqlglotError, ValueError) as exc:
        raise SQLPolicyError(
            "Unable to resolve SQL query scope"
        ) from exc

    for table in tree.find_all(exp.Table):
        if id(table) not in resolved_tables:
            raise SQLPolicyError(
                "Unresolved SQL table reference"
            )

    if not referenced:
        raise SQLPolicyError(
            "SQL must reference an authorized business table"
        )

    return referenced
